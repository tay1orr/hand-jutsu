// 소리. 효과음은 모두 코드로 만든다(파일 없음). 외침 음성만 파일(음성 폴더)에서 온다.
// 이펙트는 env.audio(이 파일의 Scope)로 소리를 낸다 — 술식이 끝나면 그 술식이 낸 긴 소리는 저절로 멈춘다.

function noiseBuffer(ctx, sec, brown = false) {
  const n = Math.floor(ctx.sampleRate * sec);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w;
    }
  }
  return buf;
}

function impulse(ctx, sec = 3, decay = 2.4) {
  const n = Math.floor(ctx.sampleRate * sec);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
  }
  return buf;
}

const env = (g, t, a, peak, d, floor = 0.0001) => {
  g.gain.cancelScheduledValues(t);
  g.gain.setValueAtTime(floor, t);
  g.gain.exponentialRampToValueAtTime(Math.max(floor, peak), t + Math.max(0.002, a));
  g.gain.exponentialRampToValueAtTime(floor, t + a + Math.max(0.01, d));
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.voices = new Map(); // id → AudioBuffer
    this.live = new Set(); // 소리 손잡이(멈출 수 있는 것)
  }

  get ready() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  async unlock() {
    if (!this.ctx) this.build();
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  build() {
    const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted || this.quiet ? 0 : 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 8;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.25;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -2;
    lim.knee.value = 0;
    lim.ratio.value = 20;
    lim.attack.value = 0.001;
    lim.release.value = 0.12;
    this.master.connect(comp).connect(lim).connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.voiceBus = ctx.createGain();
    this.voiceBus.connect(this.master);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = impulse(ctx, 3.4, 2.6);
    this.reverbIn = ctx.createGain();
    this.reverbIn.connect(this.reverb).connect(this.master);
    const vr = ctx.createGain();
    vr.gain.value = 0.22;
    this.voiceBus.connect(vr).connect(this.reverbIn);
    this.white = noiseBuffer(ctx, 2.5);
    this.brown = noiseBuffer(ctx, 5, true);
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m || this.quiet ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  /** 첫 화면 시범이 도는 동안은 소리를 내지 않는다(소리 끄기 단추와 따로) */
  setQuiet(q) {
    this.quiet = q;
    this.setMuted(this.muted);
  }

  // 효과음 하나가 나갈 길: 바로(sfx) + 울림(reverb) 일부
  out(send = 0.3, pan = 0) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    g.connect(p).connect(this.sfxBus);
    if (send > 0) {
      const s = ctx.createGain();
      s.gain.value = send;
      g.connect(s).connect(this.reverbIn);
    }
    return g;
  }

  noise(brown = false, loop = true) {
    const s = this.ctx.createBufferSource();
    s.buffer = brown ? this.brown : this.white;
    s.loop = loop;
    return s;
  }

  // 멈출 수 있는 소리 손잡이
  handle(nodes, gainNode, endAt = Infinity) {
    const h = {
      stopped: false,
      stop: (fade = 0.3) => {
        if (h.stopped) return;
        h.stopped = true;
        const t = this.ctx.currentTime;
        gainNode.gain.cancelScheduledValues(t);
        gainNode.gain.setValueAtTime(Math.max(0.0001, gainNode.gain.value), t);
        gainNode.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.02, fade));
        for (const n of nodes) try { n.stop(t + fade + 0.05); } catch {}
        this.live.delete(h);
      },
    };
    this.live.add(h);
    if (endAt < Infinity) setTimeout(() => this.live.delete(h), (endAt - this.ctx.currentTime + 0.5) * 1000);
    return h;
  }

  // ---------- 효과음 ----------
  // 모두 { gain, when(초 뒤), pan(-1~1), send(울림 0~1) } 을 받는다.

  /** 기 모으기: 소리가 점점 차오름 */
  riser(dur = 1.2, { gain = 0.45, from = 180, to = 2600, when = 0, pan = 0, send = 0.35 } = {}) {
    const { ctx } = this;
    const t = ctx.currentTime + when;
    const o = this.out(send, pan);
    const n = this.noise();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 4;
    bp.frequency.setValueAtTime(from, t);
    bp.frequency.exponentialRampToValueAtTime(to, t + dur);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(gain, t + dur);
    n.connect(bp).connect(ng).connect(o);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(from / 2, t);
    osc.frequency.exponentialRampToValueAtTime(to / 3, t + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(gain * 0.25, t + dur);
    osc.connect(lp).connect(og).connect(o);
    o.gain.value = 1;
    n.start(t);
    osc.start(t);
    n.stop(t + dur + 0.05);
    osc.stop(t + dur + 0.05);
    return this.handle([n, osc], o, t + dur);
  }

  /** 쿵: 낮게 떨어지는 큰 울림 */
  boom({ gain = 0.9, pitch = 1, when = 0, pan = 0, send = 0.45, length = 1.6 } = {}) {
    const { ctx } = this;
    const t = ctx.currentTime + when;
    const o = this.out(send, pan);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(30 * pitch, t + 0.7);
    const g = ctx.createGain();
    env(g, t, 0.008, gain, length);
    osc.connect(g).connect(o);
    osc.start(t);
    osc.stop(t + length + 0.1);
    const n = this.noise(false, false);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3000, t);
    lp.frequency.exponentialRampToValueAtTime(140, t + 0.5);
    const ng = ctx.createGain();
    env(ng, t, 0.004, gain * 0.8, 0.6);
    n.connect(lp).connect(ng).connect(o);
    n.start(t);
    n.stop(t + 0.8);
  }

  /** 쉭: 바람 가르는 소리 */
  whoosh(dur = 0.6, { gain = 0.5, from = 300, to = 3000, when = 0, pan = 0, send = 0.25 } = {}) {
    const { ctx } = this;
    const t = ctx.currentTime + when;
    const o = this.out(send, pan);
    const n = this.noise();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(from, t);
    bp.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(bp).connect(g).connect(o);
    n.start(t);
    n.stop(t + dur + 0.05);
  }

  /** 반짝: 높은 종소리 여러 겹 */
  shimmer({ gain = 0.35, base = 880, when = 0, pan = 0, send = 0.6, length = 2.4 } = {}) {
    const { ctx } = this;
    const t = ctx.currentTime + when;
    const o = this.out(send, pan);
    [1, 2.01, 3.03, 4.22, 5.43].forEach((m, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = base * m;
      const g = ctx.createGain();
      env(g, t + i * 0.012, 0.005, gain / (1 + i * 0.7), length / (1 + i * 0.3));
      osc.connect(g).connect(o);
      osc.start(t);
      osc.stop(t + length + 0.2);
    });
  }

  /** 깊게 깔리는 소리(영역 안 배경). stop(fade) 로 멈춤 */
  drone({ gain = 0.32, freq = 55, when = 0, pan = 0, send = 0.4, fadeIn = 1.5, cutoff = 420 } = {}) {
    const { ctx } = this;
    const t = ctx.currentTime + when;
    const o = this.out(send, pan);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cutoff;
    lp.Q.value = 3;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.13;
    const lg = ctx.createGain();
    lg.gain.value = cutoff * 0.45;
    lfo.connect(lg).connect(lp.frequency);
    const oscs = [freq, freq * 1.006, freq * 0.5, freq * 1.5].map((f, i) => {
      const x = ctx.createOscillator();
      x.type = i === 2 ? 'sine' : 'sawtooth';
      x.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = i === 2 ? 0.9 : i === 3 ? 0.18 : 0.4;
      x.connect(g).connect(lp);
      x.start(t);
      return x;
    });
    lp.connect(o);
    o.gain.setValueAtTime(0.0001, t);
    o.gain.exponentialRampToValueAtTime(gain, t + fadeIn);
    lfo.start(t);
    return this.handle([...oscs, lfo], o);
  }

  /** 지지직: 전기 튀는 소리. stop 으로 멈춤 */
  crackle({ gain = 0.4, when = 0, pan = 0, send = 0.2, rate = 40, dur = 0 } = {}) {
    const { ctx } = this;
    const t = ctx.currentTime + when;
    const o = this.out(send, pan);
    const n = this.noise();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    const total = dur || 30;
    for (let x = 0; x < total; x += 1 / rate) {
      const tt = t + x + Math.random() / rate;
      const a = gain * (0.3 + Math.random() * 0.7);
      g.gain.setValueAtTime(a, tt);
      g.gain.setValueAtTime(0.0001, tt + 0.004 + Math.random() * 0.012);
    }
    n.connect(hp).connect(g).connect(o);
    n.start(t);
    if (dur) n.stop(t + dur + 0.05);
    return this.handle([n], o, dur ? t + dur : Infinity);
  }

  /** 짹짹: 수많은 새가 우는 듯한 높은 전기 소리(치도리). stop 으로 멈춤 */
  chirp({ gain = 0.32, when = 0, pan = 0, send = 0.25, dur = 0 } = {}) {
    const { ctx } = this;
    const t = ctx.currentTime + when;
    const o = this.out(send, pan);
    const total = dur || 20;
    const nodes = [];
    for (let k = 0; k < 3; k++) {
      const osc = ctx.createOscillator();
      osc.type = k === 0 ? 'square' : 'sawtooth';
      for (let x = 0; x < total; x += 0.018 + Math.random() * 0.02) osc.frequency.setValueAtTime(2200 + Math.random() * 3200, t + x);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 3600;
      bp.Q.value = 0.8;
      const g = ctx.createGain();
      g.gain.value = gain * (k === 0 ? 0.6 : 0.3);
      osc.connect(bp).connect(g).connect(o);
      osc.start(t);
      if (dur) osc.stop(t + dur + 0.05);
      nodes.push(osc);
    }
    o.gain.setValueAtTime(0.0001, t);
    o.gain.exponentialRampToValueAtTime(1, t + 0.15);
    return this.handle(nodes, o, dur ? t + dur : Infinity);
  }

  /** 촥: 베는 소리 */
  slash({ gain = 0.55, when = 0, pan = 0, send = 0.3 } = {}) {
    const { ctx } = this;
    const t = ctx.currentTime + when;
    const o = this.out(send, pan);
    const n = this.noise(false, false);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2;
    bp.frequency.setValueAtTime(7000, t);
    bp.frequency.exponentialRampToValueAtTime(1200, t + 0.16);
    const g = ctx.createGain();
    env(g, t, 0.004, gain, 0.2);
    n.connect(bp).connect(g).connect(o);
    n.start(t);
    n.stop(t + 0.3);
    [3150, 4730].forEach((f) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f + Math.random() * 200;
      const og = ctx.createGain();
      env(og, t + 0.01, 0.002, gain * 0.12, 0.35);
      osc.connect(og).connect(o);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  /** 화르르: 불 타는 소리. stop 으로 멈춤 */
  fire({ gain = 0.5, when = 0, pan = 0, send = 0.2, dur = 0 } = {}) {
    const { ctx } = this;
    const t = ctx.currentTime + when;
    const o = this.out(send, pan);
    const n = this.noise(true);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const g = ctx.createGain();
    const total = dur || 20;
    for (let x = 0; x < total; x += 0.04) g.gain.setValueAtTime(gain * (0.55 + Math.random() * 0.45), t + x);
    n.connect(lp).connect(g).connect(o);
    const c = this.noise();
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2500;
    const cg = ctx.createGain();
    cg.gain.value = 0.0001;
    for (let x = 0; x < total; x += 0.03 + Math.random() * 0.12) {
      cg.gain.setValueAtTime(gain * 0.5 * Math.random(), t + x);
      cg.gain.setValueAtTime(0.0001, t + x + 0.006);
    }
    c.connect(hp).connect(cg).connect(o);
    o.gain.setValueAtTime(0.0001, t);
    o.gain.exponentialRampToValueAtTime(1, t + 0.25);
    n.start(t);
    c.start(t);
    if (dur) {
      n.stop(t + dur + 0.05);
      c.stop(t + dur + 0.05);
    }
    return this.handle([n, c], o, dur ? t + dur : Infinity);
  }

  /** 휘이잉: 빙글빙글 도는 바람(라센간). stop 으로 멈춤 */
  swirl({ gain = 0.45, when = 0, pan = 0, send = 0.3, speed = 5 } = {}) {
    const { ctx } = this;
    const t = ctx.currentTime + when;
    const o = this.out(send, pan);
    const n = this.noise();
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 3;
    bp.frequency.value = 900;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = speed;
    const lg = ctx.createGain();
    lg.gain.value = 600;
    lfo.connect(lg).connect(bp.frequency);
    const g = ctx.createGain();
    g.gain.value = gain;
    n.connect(bp).connect(g).connect(o);
    const hum = ctx.createOscillator();
    hum.type = 'triangle';
    hum.frequency.value = 82;
    const hg = ctx.createGain();
    hg.gain.value = gain * 0.4;
    hum.connect(hg).connect(o);
    o.gain.setValueAtTime(0.0001, t);
    o.gain.exponentialRampToValueAtTime(1, t + 0.6);
    n.start(t);
    lfo.start(t);
    hum.start(t);
    const h = this.handle([n, lfo, hum], o);
    h.setSpeed = (s) => lfo.frequency.setTargetAtTime(s, ctx.currentTime, 0.1);
    return h;
  }

  /** 펑: 연기 터지는 소리 */
  poof({ gain = 0.6, when = 0, pan = 0, send = 0.25 } = {}) {
    const { ctx } = this;
    const t = ctx.currentTime + when;
    const o = this.out(send, pan);
    const n = this.noise(false, false);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(4000, t);
    lp.frequency.exponentialRampToValueAtTime(180, t + 0.45);
    const g = ctx.createGain();
    env(g, t, 0.006, gain, 0.5);
    n.connect(lp).connect(g).connect(o);
    n.start(t);
    n.stop(t + 0.6);
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.25);
    const og = ctx.createGain();
    env(og, t, 0.004, gain * 0.6, 0.3);
    osc.connect(og).connect(o);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  /** 두근: 심장 소리 */
  heartbeat({ gain = 0.7, when = 0, pan = 0, send = 0.15 } = {}) {
    const { ctx } = this;
    [0, 0.2].forEach((dt, i) => {
      const t = ctx.currentTime + when + dt;
      const o = this.out(send, pan);
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(70, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.14);
      const g = ctx.createGain();
      env(g, t, 0.006, gain * (i ? 0.7 : 1), 0.18);
      osc.connect(g).connect(o);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  /** 똑: 짧은 딸깍 */
  tick({ gain = 0.35, when = 0, pan = 0, send = 0.1, freq = 2200 } = {}) {
    const { ctx } = this;
    const t = ctx.currentTime + when;
    const o = this.out(send, pan);
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = freq;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = 5;
    const g = ctx.createGain();
    env(g, t, 0.001, gain, 0.03);
    osc.connect(bp).connect(g).connect(o);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  /** 징: 절의 큰 종(오래 울림) */
  gong({ gain = 0.6, freq = 82, when = 0, pan = 0, send = 0.55, length = 5 } = {}) {
    const { ctx } = this;
    const t = ctx.currentTime + when;
    const o = this.out(send, pan);
    [1, 1.47, 2.09, 2.56, 3.12, 4.18, 5.4].forEach((m, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq * m * (1 + (Math.random() - 0.5) * 0.004);
      const g = ctx.createGain();
      env(g, t, 0.01 + i * 0.004, gain / (1 + i * 0.6), length / (1 + i * 0.25));
      osc.connect(g).connect(o);
      osc.start(t);
      osc.stop(t + length + 0.2);
    });
  }

  /** 쨍그랑: 깨지는 소리 */
  glass({ gain = 0.5, when = 0, pan = 0, send = 0.4 } = {}) {
    const { ctx } = this;
    const t0 = ctx.currentTime + when;
    const o = this.out(send, pan);
    for (let i = 0; i < 22; i++) {
      const t = t0 + Math.random() * 0.35;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 2200 + Math.random() * 5200;
      const g = ctx.createGain();
      env(g, t, 0.001, gain * (0.15 + Math.random() * 0.25), 0.15 + Math.random() * 0.4);
      osc.connect(g).connect(o);
      osc.start(t);
      osc.stop(t + 0.7);
    }
    const n = this.noise(false, false);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3000;
    const ng = ctx.createGain();
    env(ng, t0, 0.002, gain * 0.7, 0.35);
    n.connect(hp).connect(ng).connect(o);
    n.start(t0);
    n.stop(t0 + 0.5);
  }

  // ---------- 외침 음성 ----------

  setVoice(id, buffer) {
    if (buffer) this.voices.set(id, buffer);
    else this.voices.delete(id);
  }

  hasVoice(id) {
    return this.voices.has(id);
  }

  /** 외침을 튼다. 돌려주는 값: 길이(초) · 없으면 0. 트는 동안 효과음을 조금 줄인다. */
  playVoice(id, { gain = 1, when = 0 } = {}) {
    const buf = this.voices.get(id);
    if (!buf || !this.ctx) return 0;
    const { ctx } = this;
    const t = ctx.currentTime + when;
    const s = ctx.createBufferSource();
    s.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = gain;
    s.connect(g).connect(this.voiceBus);
    s.start(t);
    const d = buf.duration;
    this.sfxBus.gain.cancelScheduledValues(t);
    this.sfxBus.gain.setTargetAtTime(0.55, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(1, t + d, 0.2);
    const h = this.handle([s], g, t + d);
    this.lastVoice = h;
    return d;
  }

  stopAll(fade = 0.2) {
    for (const h of [...this.live]) h.stop(fade);
  }

  /** 술식 하나가 쓰는 소리 묶음: 끝날 때 scope.stopAll() 로 그 술식의 긴 소리를 한 번에 멈춘다 */
  scope() {
    const eng = this;
    const mine = new Set();
    const wrap = (fn) => (...args) => {
      if (!eng.ctx) return { stop() {}, setSpeed() {} };
      const h = fn.apply(eng, args);
      if (h && h.stop) mine.add(h);
      return h || { stop() {} };
    };
    const names = ['riser', 'boom', 'whoosh', 'shimmer', 'drone', 'crackle', 'chirp', 'slash', 'fire', 'swirl', 'poof', 'heartbeat', 'tick', 'gong', 'glass'];
    const s = {
      get ctx() { return eng.ctx; },
      /** 직접 소리를 짤 때 여기에 이으면 된다(울림 send 0~1) */
      out: (send = 0.3, pan = 0) => (eng.ctx ? eng.out(send, pan) : null),
      stopAll: (fade = 0.3) => {
        for (const h of mine) h.stop(fade);
        mine.clear();
      },
      /** 직접 만든 소리 노드를 끝에 멈추도록 맡긴다 */
      track: (nodes, gainNode) => {
        const h = eng.handle(nodes, gainNode);
        mine.add(h);
        return h;
      },
    };
    for (const n of names) s[n] = wrap(eng[n]);
    return s;
  }
}
