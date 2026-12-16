// 카메라와 손 · 사람 · 얼굴 읽기. 미디어파이프는 작업자(vision.worker.js)에서 돌고,
// 여기서는 새 영상 장면을 보내고 돌아온 결과를 손에 들고 있다가 화면 쪽에 준다.
// 영상은 이 컴퓨터 안에서만 처리한다(어디에도 보내지 않음).

export async function openCamera() {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user', frameRate: { ideal: 30 } },
  });
  const video = document.createElement('video');
  video.playsInline = true;
  video.muted = true;
  video.srcObject = stream;
  await video.play();
  if (!video.videoWidth) await new Promise((r) => video.addEventListener('loadedmetadata', r, { once: true }));
  return video;
}

export class Vision {
  constructor({ delegate = 'GPU', width = 960 } = {}) {
    this.delegate = delegate;
    this.width = width; // 작업자에 보내는 영상 너비(작게 보내면 빠르고, 너무 작으면 먼 손을 놓침)
    this.worker = null;
    this.busy = false;
    this.frame = 0;
    this.lastVideoTime = -1;
    this.sentAt = 0;
    this.result = { hands: [], mask: null, face: null, at: 0 };
    this.fresh = false;
    this.ms = { hands: 0, seg: 0, face: 0, round: 0 };
    this.on = {};
    this.faceLostAt = 0;
  }

  /** @param {(msg:string)=>void} onStep 불러오는 단계 알림 */
  load(onStep = () => {}) {
    this.worker?.terminate();
    this.ready = false;
    this.busy = false;
    this.rounds = [];
    return new Promise((res, rej) => {
      const w = new Worker(new URL('./vision.worker.js', import.meta.url), { type: 'module' });
      this.worker = w;
      w.onerror = (e) => rej(new Error('손 인식 작업자를 켜지 못함: ' + (e.message || '')));
      w.onmessage = (e) => {
        const m = e.data;
        if (m.type === 'step') onStep(m.text);
        else if (m.type === 'warn') console.warn(m.text);
        else if (m.type === 'ready') {
          this.on = m.on;
          this.ready = true;
          res();
        } else if (m.type === 'error') {
          this.busy = false;
          if (m.phase === 'load') rej(new Error(m.text));
          else console.warn('손 인식 오류', m.text);
        } else if (m.type === 'result') this.take(m);
      };
      w.postMessage({ type: 'load', delegate: this.delegate });
    });
  }

  take(m) {
    this.busy = false;
    const now = performance.now();
    for (const k of ['hands', 'seg', 'face']) if (m.ms[k] !== undefined) this.ms[k] = this.ms[k] * 0.9 + m.ms[k] * 0.1;
    this.ms.round = this.ms.round * 0.9 + (now - this.sentAt) * 0.1;
    this.rounds.push(now - this.sentAt);
    if (this.rounds.length > 60) this.rounds.shift();
    let face = this.result.face;
    if (m.faceRead) {
      if (m.face) {
        face = { ...m.face, at: now };
        this.faceLostAt = 0;
      } else {
        this.faceLostAt = this.faceLostAt || now;
        if (now - this.faceLostAt > 700) face = null;
      }
    }
    this.result = { hands: m.hands, mask: m.mask || this.result.mask, maskFresh: !!m.mask, face, at: now };
    this.fresh = true;
  }

  /**
   * 이 컴퓨터에서 빠른 쪽(그래픽 카드 · CPU)을 고른다. 화면을 그리는 중에 재야 실제와 같다.
   * 처음 몇 장은 준비 때문에 느리니 버리고, 한 번 왕복하는 시간의 가운데 값을 견준다.
   */
  async pickFaster(onStep = () => {}, good = 70) {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const measure = async () => {
      await wait(1200);
      this.rounds = [];
      for (let i = 0; i < 30 && this.rounds.length < 8; i++) await wait(150);
      const a = [...this.rounds].sort((x, y) => x - y);
      return a.length ? a[a.length >> 1] : 9999;
    };
    const g = await measure();
    this.picked = { GPU: Math.round(g) };
    if (g <= good) return this.delegate;
    onStep('이 컴퓨터에 맞추는 중');
    this.delegate = 'CPU';
    await this.load();
    const c = await measure();
    this.picked.CPU = Math.round(c);
    if (c > g) {
      this.delegate = 'GPU';
      await this.load();
    }
    return this.delegate;
  }

  /** 새 영상 장면이 있고 작업자가 쉬고 있으면 보낸다. 돌려주는 값은 가장 최근 결과(fresh = 방금 새로 옴) */
  detect(video) {
    if (this.worker && this.ready && !this.busy && video.readyState >= 2 && video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime;
      this.busy = true;
      const n = this.frame++;
      const w = Math.min(this.width, video.videoWidth);
      const h = Math.round((w * video.videoHeight) / video.videoWidth);
      createImageBitmap(video, { resizeWidth: w, resizeHeight: h, resizeQuality: 'low' })
        .then((bitmap) => {
          this.sentAt = performance.now();
          this.worker.postMessage({ type: 'frame', bitmap, ts: this.sentAt, seg: n % 2 === 0, face: n % 4 === 0 }, [bitmap]);
        })
        .catch(() => (this.busy = false));
    }
    const fresh = this.fresh;
    this.fresh = false;
    return { ...this.result, fresh };
  }
}
