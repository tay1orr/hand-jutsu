// 손끝 술식 — 본체. 카메라 → 손 읽기 → 인 판정 → 술식(이펙트) 발동 → 그리기.
//
// 주소 뒤에 붙일 수 있는 것
//   ?test       진짜 카메라 대신 그린 방 · 가상 손(시험 · 프레임 찍기용)
//   ?debug      손가락 펴진 정도 · 인 점수 · 인식 시간을 숫자로 봄(Shift+D)
//   ?free       연습 시간 · 도전 없이 자유롭게(교실 앞 시연용)
//   ?quality=low|medium|high   화질(기본 high)
//   ?delegate=cpu|gpu   손 인식 장치를 정함(안 적으면 처음 켤 때 빠른 쪽을 골라 기억)

import * as THREE from 'three';
import { Stage } from './stage.js';
import { AudioEngine } from './audio.js';
import { Vision, openCamera } from './vision.js';
import { Outline } from './outline.js';
import { TestCam } from './testcam.js';
import { makeCoverMapper } from './handmath.js';
import { HandTracker } from './tracker.js';
import { Aura } from './aura.js';
import { SignReader, fistAll } from './signs.js';
import { TECHNIQUES, byId, byKey } from './techniques.js';
import { DemoCam } from './democam.js';
import { Records } from './records.js';
import { Flow } from './flow.js';
import { UI, accentOf, setAccent } from './ui.js';
import { pickVoiceFiles, saveVoiceFiles, loadVoices, storedVoiceIds, savePictureFiles, loadPictures, saveEffectFiles, loadEffects, unpack } from './voices.js';

const params = new URLSearchParams(location.search);
const TEST = params.has('test');
const QUALITIES = ['high', 'medium', 'low'];

const stage = new Stage(document.querySelector('#stage'), { quality: QUALITIES.includes(params.get('quality')) ? params.get('quality') : 'high' });
const audio = new AudioEngine();
const ui = new UI();
// 손 인식 장치: 주소에 적으면 그대로, 아니면 지난번에 고른 빠른 쪽, 처음이면 시작할 때 재서 고름
const DELEGATE_KEY = 'jutsu-delegate-v1';
const forced = { cpu: 'CPU', gpu: 'GPU' }[params.get('delegate')];
const remembered = (() => {
  try {
    const r = JSON.parse(localStorage.getItem(DELEGATE_KEY) || 'null');
    return r && Date.now() - r.at < 30 * 864e5 ? r.delegate : null;
  } catch {
    return null;
  }
})();
const vision = new Vision({ delegate: forced || remembered || 'GPU' });
const outline = new Outline({ delegate: forced || 'GPU' });
const reader = new SignReader();
const quizReader = new SignReader({ hold: {} }); // 도전: 유지 시간을 모든 술식이 똑같이(0.8초)
const tracker = new HandTracker();
const aura = new Aura(stage);
const demo = new DemoCam();
const records = new Records();
let effects = new Map(); // 선생님이 넣은 이펙트 영상(술식 id → { charge, main })
let ambient = null; // 첫 화면의 빛(js/ambient 의 시안 하나)
const DOMAIN_SEC = 3.9; // 영역: 펼쳐지는 0.9초 + 3초 있다가 저절로 풀림
const fxLayer = document.querySelector('#fxLayer');

const clock = { t: 0, last: performance.now(), frozen: false };
const S = {
  running: false,
  mode: 'idle', // idle · casting · releasing · cooldown
  tech: null,
  fx: null,
  env: null,
  since: 0,
  launched: false, // 날아가는 술식이 손을 떠났는지(모으는 그림 → 나가는 그림 · 더 할 동작 안내를 거둠)
  launchAt: 0, // 떠난 때(발동 뒤 초)
  releaseAt: 0,
  fistT: 0,
  cooldown: 0,
  blockId: null,
  charge: { id: null, fx: null, env: null, riser: null },
  hands: [],
  face: null,
  source: null,
  camera: null, // 한 번 연 카메라(첫 화면에 다녀와도 다시 열지 않음)
  map: null,
  dots: true, // 카메라에 비친 손 위의 점과 뼈
  debug: params.has('debug'), // 살펴보기용 숫자
  sign: { id: null, progress: 0, scores: {} },
};
const mods = new Map(); // 술식 id → 이펙트 모듈

// ---------- 이펙트 모듈 ----------
async function loadEffect(id) {
  if (mods.has(id)) return mods.get(id);
  let mod;
  try {
    mod = await import(`./effects/${id}/index.js`);
  } catch (e) {
    console.error(`이펙트 ${id} 를 불러오지 못해 기본 이펙트로`, e);
    mod = await import('./effects/_placeholder.js').then((m) => ({ default: m.makePlaceholder(byId[id]) }));
  }
  mods.set(id, mod);
  return mod;
}

async function preloadEffects(onStep) {
  const shared = baseEnv(null);
  await Promise.all(
    TECHNIQUES.map(async (t) => {
      const m = await loadEffect(t.id);
      try {
        await m.preload?.({ ...shared, tech: t, accent: accentOf(t.id) });
      } catch (e) {
        console.error('미리 불러오기 실패', t.id, e);
      }
    }),
  );
  onStep?.('술식 준비 끝');
}

/** 술식마다 한 번 펼쳤다 바로 걷으며 그래픽 프로그램을 미리 만들어 둔다(화면에는 안 보임) */
async function warmEffects() {
  for (const t of TECHNIQUES) {
    const env = makeEnv(t), fx = safe(() => mods.get(t.id).default(env), 'create');
    if (fx !== 'error') {
      safe(() => fx.start?.(frameInfo(0)), 'start');
      stage.warm();
      safe(() => fx.dispose?.(), 'dispose');
    }
    cleanupEnv(env);
  }
  stage.resetAll(0.01);
  for (let i = 0; i < 200 && !stage.warmed; i++) await new Promise((r) => setTimeout(r, 40));
}

// 씨앗이 있는 난수(같은 씨앗이면 같은 연출 — 프레임 찍기에서 같게)
function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const texCache = new Map();
const loader = new THREE.TextureLoader();

function baseEnv(tech) {
  return {
    THREE,
    tech,
    stage,
    renderer: stage.renderer,
    scenes: { back: stage.back, front: stage.front, top: stage.top },
    cameras: { persp: stage.persp, ortho: stage.ortho },
    get size() {
      return stage.size;
    },
    get time() {
      return clock.t;
    },
    get quality() {
      return stage.quality;
    },
    toWorld: (px, py, z) => stage.toWorld(px, py, z),
    toTop: (px, py) => stage.toTop(px, py),
    /** 이펙트 폴더 기준 그림 불러오기(같은 그림은 한 번만) */
    loadTexture(path) {
      const url = new URL(`./effects/${tech ? tech.id : '_shared'}/${path}`, import.meta.url).href;
      if (!texCache.has(url)) {
        const tx = loader.load(url);
        tx.colorSpace = THREE.SRGBColorSpace;
        texCache.set(url, tx);
      }
      return texCache.get(url);
    },
  };
}

// 이펙트 하나에 주는 도구 묶음. 이펙트가 올린 물체 · 단계 · 소리 · 글은 끝날 때 엔진이 한 번 더 치운다.
function makeEnv(tech, seed = 1) {
  const sfx = audio.scope();
  const owned = { passes: [], snap: { back: new Set(stage.back.children), front: new Set(stage.front.children), top: new Set(stage.top.children) } };
  const env = {
    ...baseEnv(tech),
    accent: accentOf(tech.id),
    rand: mulberry32(seed),
    person: {
      set: (v) => stage.personSet(v),
      to: (v, d, e) => stage.personTo(v, d, e),
      reset: (d) => stage.personReset(d),
      get hasMask() {
        return stage.personMat.uniforms.uHasMask.value > 0.5;
      },
    },
    post: {
      set: (v) => stage.postSet(v),
      to: (v, d, e) => stage.postTo(v, d, e),
      reset: (d) => stage.postReset(d),
      flash: (c, a, d) => stage.flash(c, a, d),
      shake: (a, d, f) => stage.shake(a, d, f),
      addPass: (p) => (owned.passes.push(p), stage.addPass(p)),
      removePass: (p) => stage.removePass(p),
      composer: stage.composer,
    },
    audio: sfx,
    voice: {
      has: (part) => audio.hasVoice(tech.id + (part ? '~' + part : '')),
      /** part: 'charge' 면 모으는 음성(자막 없음 · 없으면 0). 나가는 음성을 틀면 모으던 음성은 멈춤 */
      play: ({ part, ...opts } = {}) => {
        audio.lastVoice?.stop(0.12);
        return part ? audio.playVoice(`${tech.id}~${part}`, opts) : playVoice(tech, opts);
      },
      stop: (fade = 0.2) => audio.lastVoice?.stop(fade),
    },
    /** 이 술식에 넣어 둔 이펙트 영상(없으면 null) */
    media: () => effects.get(tech.id) || null,
    /** 손을 떠나는 순간 한 번 부른다 */
    launch: () => {
      if (S.launched) return;
      S.launched = true;
      S.launchAt = S.since;
    },
    ui: {
      layer: fxLayer,
      subtitle: (main, sub, dur) => ui.subtitle(main, sub, dur),
    },
    get hands() {
      return S.hands;
    },
    get face() {
      return S.face;
    },
  };
  env._owned = owned;
  return env;
}

function disposeObject(obj) {
  obj.traverse?.((o) => {
    o.geometry?.dispose?.();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      for (const v of Object.values(m)) if (v && v.isTexture && !texCache.has(v.image?.src)) v.dispose?.();
      m.dispose?.();
    }
  });
}

function cleanupEnv(env) {
  if (!env) return;
  env.audio.stopAll(0.25);
  for (const p of env._owned.passes) stage.removePass(p);
  for (const [name, scene] of Object.entries({ back: stage.back, front: stage.front, top: stage.top })) {
    for (const o of [...scene.children]) {
      if (!env._owned.snap[name].has(o)) {
        scene.remove(o);
        disposeObject(o);
      }
    }
  }
  fxLayer.replaceChildren();
}

function safe(fn, label) {
  try {
    return fn();
  } catch (e) {
    console.error(`이펙트 오류(${label})`, e);
    return 'error';
  }
}

function playVoice(tech, opts = {}) {
  const d = audio.playVoice(tech.id, opts);
  ui.subtitle(tech.chant, tech.hanja, Math.max(2.6, d + 0.9));
  return d;
}

function frameInfo(dt) {
  return { t: clock.t, dt, hands: S.hands, face: S.face, size: stage.size, sign: S.sign };
}

async function setAmbient(id) {
  const m = await import(`./ambient/${id}.js`);
  ambient?.dispose();
  ambient = m.default(stage);
  return m.name;
}

// ---------- 인 맺기 · 발동 · 풀기 ----------
function cancelCharge() {
  const c = S.charge;
  if (c.fx) {
    safe(() => c.fx.dispose?.(), 'dispose');
    cleanupEnv(c.env);
  }
  c.riser?.stop(0.2);
  Object.assign(c, { id: null, fx: null, env: null, riser: null });
}

async function chargeTo(id, progress, dt) {
  const c = S.charge;
  if (c.id !== id) {
    cancelCharge();
    c.id = id;
    const mod = mods.get(id);
    if (mod) {
      c.env = makeEnv(byId[id], Math.floor(clock.t * 1000));
      c.fx = safe(() => mod.default(c.env), 'create');
      if (c.fx === 'error') c.fx = null;
    }
    if (audio.ready) c.riser = audio.riser(1.1, { gain: 0.28, from: 160, to: 2200 });
  }
  if (c.fx?.charge) safe(() => c.fx.charge(progress, frameInfo(dt)), 'charge');
}

function trigger(id) {
  const tech = byId[id];
  if (!tech || !mods.has(id)) return;
  if (S.mode === 'casting' || S.mode === 'releasing') finish(true);
  let fx, env;
  if (S.charge.id === id && S.charge.fx) {
    fx = S.charge.fx;
    env = S.charge.env;
    S.charge.riser?.stop(0.08);
    Object.assign(S.charge, { id: null, fx: null, env: null, riser: null });
  } else {
    cancelCharge();
    env = makeEnv(tech, Math.floor(clock.t * 1000) + 7);
    fx = safe(() => mods.get(id).default(env), 'create');
    if (fx === 'error') return;
  }
  reader.reset();
  S.mode = 'casting';
  S.launched = false;
  S.tech = tech;
  S.fx = fx;
  S.env = env;
  S.since = 0;
  S.fistT = 0;
  ui.hideCharge();
  ui.setActive(id);
  if (fx.voice !== 'manual') playVoice(tech);
  flow.cast(id);
  if (safe(() => fx.start?.(frameInfo(0)), 'start') === 'error') finish(true);
}

function release() {
  if (S.mode !== 'casting') return;
  const d = safe(() => S.fx.release?.(), 'release');
  S.mode = 'releasing';
  S.releaseAt = typeof d === 'number' ? d : 0.6;
}

function finish(immediate = false) {
  if (!S.fx) return;
  safe(() => S.fx.dispose?.(), 'dispose');
  if (audio.hasVoice(S.tech.id + '~charge')) audio.lastVoice?.stop(0.9); // 두 단계 음성은 길어서, 술식이 끝나면 여리게 줄임
  cleanupEnv(S.env);
  stage.resetAll(immediate ? 0.05 : 0.5);
  S.blockId = S.tech?.id;
  S.fx = null;
  S.env = null;
  S.tech = null;
  S.mode = 'cooldown';
  S.cooldown = immediate ? 0.2 : 0.9;
  ui.setActive(null);
  reader.reset();
}

// ---------- 한 장면 ----------
function tick(dt) {
  clock.t += dt;
  // 1) 손 읽기
  const src = S.source;
  if (src) {
    let det;
    if (src.detect) {
      src.update(dt);
      det = src.detect();
    } else {
      det = vision.detect(src);
      // 사람 뒤에 무엇을 그리는 동안(맺는 중 · 펼치는 중)만 윤곽을 쉬지 않고 읽고, 그동안 몸과 윤곽을 같은 장면으로 맞춤
      stage.setSync(S.mode === 'casting' || S.mode === 'releasing' || !!S.charge.id);
      outline.send(src, stage.sync ? 0 : 120);
      det.mask = outline.take();
    }
    if (!S.map || S.map.w !== stage.size.w || S.map.h !== stage.size.h || S.map.vw !== stage.videoSize.w) {
      S.map = makeCoverMapper(stage.videoSize.w, stage.videoSize.h, stage.size.w, stage.size.h, true);
      Object.assign(S.map, { w: stage.size.w, h: stage.size.h, vw: stage.videoSize.w });
    }
    S.hands = tracker.update(det.hands, det.fresh, clock.t, dt, S.map);
    S.face = det.face ? { mouth: S.map(det.face.mouth), nose: det.face.nose && S.map(det.face.nose), raw: det.face } : null;
    if (det.mask) stage.setMask(det.mask.data, det.mask.w, det.mask.h, det.mask.frame);
  }

  // 2) 상태
  if (S.mode === 'idle' || S.mode === 'cooldown') {
    if (S.mode === 'cooldown') {
      S.cooldown -= dt;
      if (S.cooldown <= 0) {
        S.mode = 'idle';
        reader.progress = 0; // 쉬는 동안 쌓인 충전은 버림
        quizReader.reset();
      }
    }
    const want = flow.signs;
    S.sign = want === 'all' ? reader.update(S.hands, S.face, dt) : want ? quizReader.update(S.hands, S.face, dt, want) : { id: null, progress: 0, scores: {} };
    // 방금 끝난 술식의 인을 계속 들고 있으면 다시 발동하지 않는다(한 번 내렸다가 다시 맺어야 함)
    // (바로 읽은 점수와 부드럽게 한 점수가 둘 다 낮아져야 풀림 · 풀릴 때 남은 충전은 버림)
    if (S.blockId && Math.max(S.sign.raw?.[S.blockId] || 0, S.sign.scores?.[S.blockId] || 0) < 0.3) {
      S.blockId = null;
      reader.progress = 0;
      reader.current = null;
      S.sign = { ...S.sign, id: null, progress: 0 }; // 이번 장면에 이미 읽어 둔 값도 비움(안 그러면 손을 내리는 순간 한 번 더 발동)
    }
    const id = S.mode === 'idle' && S.sign.id !== S.blockId ? S.sign.id : null;
    if (id && S.sign.progress > 0) {
      chargeTo(id, S.sign.progress, dt);
      const H = S.hands;
      if (H.length) {
        const cx = H.reduce((s, h) => s + h.palm.x, 0) / H.length;
        const cy = Math.min(...H.map((h) => h.palm.y - h.hsS * 1.7));
        ui.showCharge(id, S.sign.progress, { x: cx, y: Math.max(stage.size.h * 0.26, cy) });
      }
      if (S.sign.progress >= 1) trigger(id);
    } else {
      if (S.charge.id) cancelCharge();
      ui.showCharge(null, 0);
    }
  } else if (S.mode === 'casting') {
    S.since += dt;
    const r = safe(() => S.fx.update?.(dt, frameInfo(dt)), 'update');
    const maxT = S.tech.kind === 'domain' ? DOMAIN_SEC : 16;
    if (r === 'done' || r === 'error') finish(r === 'error');
    else if (S.since > maxT) release();
    else if (S.tech.kind === 'domain') {
      S.fistT = fistAll(S.hands) > 0.8 ? S.fistT + dt : 0;
      if (S.fistT > 0.6) release();
    }
  } else if (S.mode === 'releasing') {
    safe(() => S.fx.update?.(dt, frameInfo(dt)), 'update');
    S.releaseAt -= dt;
    if (S.releaseAt <= 0) finish();
  }

  // 3) 그리기
  const on = S.mode === 'casting';
  const who = on ? S.tech.id : S.charge.id;
  aura.update(dt, { id: S.source === demo && !aura.pics.has(who) ? null : who, // 시범 손의 커다란 분신은 어색해서, 넣어 둔 그림이 있을 때만
    charge: S.sign.progress, casting: on, launched: on && S.launched, face: S.face?.mouth });
  // 손이 나오면 방을 살짝 어둡게(빛 입자가 살아나게) — 술식이 펼쳐지면 이펙트가 맡음
  if (S.source === demo) stage.personValues.brightness = demo.light;
  else if (S.mode === 'idle') {
    const to = S.hands.length ? 0.5 - 0.16 * (S.charge.id ? S.sign.progress : 0) : 0.64;
    stage.personValues.brightness += (to - stage.personValues.brightness) * (1 - Math.exp(-dt * 4));
  }
  ambient?.update(dt, { mode: S.mode, hands: S.hands, face: S.face, charge: S.charge.id ? S.sign.progress : 0, color: S.charge.id ? accentOf(S.charge.id) : null });
  flow.update(dt, {
    hands: S.hands, face: S.face, size: stage.size, mode: S.mode, tech: S.tech, since: S.since, launched: S.launched, launchAt: S.launchAt,
    charging: S.charge.id, progress: S.sign.progress,
  });
  stage.update(dt);
  stage.render(dt);
  ui.drawHands(S.hands, stage.size, {
    dots: S.dots && S.source !== demo, nums: S.debug, marks: flow.marks, tint: S.charge.id ? accentOf(S.charge.id) : null, alpha: S.fx ? 0.35 : 1, // 기술이 펼쳐지는 동안은 흐리게
  });
  ui.showStats(S.debug ? { scores: S.sign.scores, extra: debugLine() } : null);
}

function debugLine() {
  const ms = vision.ms;
  return S.source?.detect ? '시험 화면' : `손 ${ms.hands.toFixed(1)}ms(${vision.on.hands || '-'}), 윤곽 ${outline.ms.toFixed(0)}ms(${outline.on}), 얼굴 ${ms.face.toFixed(1)}ms, 왕복 ${ms.round.toFixed(0)}ms, 해상도 ${Math.round((stage.scale || 1) * 100)}%`;
}

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.1, Math.max(0, (now - clock.last) / 1000));
  clock.last = now;
  if (!S.running || clock.frozen) return;
  stage.tuneResolution(dt * 1000);
  tick(dt);
}

// ---------- 시작 ----------
// 여는 파일로 열었으면 함께 온 음성 · 그림을 먼저 담는다(폴더를 고르지 않아도 되게)
async function takePack() {
  if (!location.hash.startsWith('#pack=')) return;
  const b64 = location.hash.slice(6);
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const files = await unpack(b64);
    const link = files.find((f) => f.name === '점수시트.json');
    if (link) records.setLink(JSON.parse(await link.text()));
    await saveVoiceFiles(files);
    await savePictureFiles(files);
    await saveEffectFiles(files);
  } catch (e) {
    console.warn('여는 파일에 든 것을 풀지 못함', e);
  }
}

/** 비추는 것을 바꿔 끼운다: 첫 화면은 시범 손, 나머지는 카메라 */
function setSource(src) {
  if (S.source === src) return;
  halt();
  S.source = src;
  Object.assign(S, { hands: [], face: null, map: null, blockId: null });
  for (const x of [tracker, reader, quizReader]) x.reset();
  stage.setSync(false);
  stage.setVideoSource(src.canvas || src);
}

/** 펼치던 것을 바로 걷음(외치던 소리도) */
function halt() {
  cancelCharge();
  if (S.fx) finish(true);
  audio.lastVoice?.stop(0.3);
}

// ---------- 소리 켜기 ----------
// 브라우저는 사람이 화면을 한 번 누르기 전에는 소리를 막는다(소리를 허용해 둔 컴퓨터에서는 열자마자 남).
let voicesIn = null, wokeAt = -1e4;
async function wakeSound() {
  await audio.unlock();
  document.body.classList.remove('nosound');
  return (voicesIn ||= packed.then(() => loadVoices(audio)));
}

function onPress() {
  if (audio.ready) return;
  wokeAt = performance.now();
  wakeSound().then(() => flow.screen === 'home' && !flow.opening && audio.shimmer({ gain: 0.22 }), () => {}); // 켜졌다는 짧은 소리
}
for (const ev of ['pointerdown', 'pointerup', 'keydown']) addEventListener(ev, onPress, true);

/** 누르지 않아도 소리가 나는 컴퓨터인지 — 진짜 소리 길을 막힌 채 만들어 두면 시범 소리가 쌓였다가 한꺼번에 터지므로 따로 확인 */
async function openSound() {
  const probe = new AudioContext();
  const free = await Promise.race([probe.resume().then(() => true), new Promise((r) => setTimeout(r, 1500, false))]);
  probe.close();
  if (free) await wakeSound();
  else document.body.classList.toggle('nosound', !audio.ready);
}

const flow = new Flow({
  ui, audio, records, demo,
  engine: {
    idle: () => S.mode === 'idle',
    trigger: (id) => trigger(id),
    halt,
    source: (name) => name === 'demo' && demo.points && setSource(demo),
    layout() {
      stage.resize();
      if (demo.points) demo.fit(stage.size);
    },
  },
});

let models = null; // 손 · 사람 인식기(첫 화면이 도는 동안 미리 불러 두어 시작하기가 빠르게)
const loadModels = (say) =>
  (models ||= Promise.all([vision.load(say), outline.load()]).catch((e) => {
    models = null; // 못 불러왔으면 시작할 때 다시
    throw e;
  }));

/** 첫 화면을 여는 준비: 이펙트 · 넣어 둔 그림 · 시범 손 */
async function boot() {
  await packed;
  records.sync().then((ok) => ok && flow.renderBoard());
  await loadPictures(aura);
  await readyEffects();
  await Promise.all([preloadEffects(), demo.load()]);
  await setAmbient(params.get('light') || 'sparks');
  await warmEffects();
  S.running = true;
  clock.last = performance.now();
  flow.go('home');
  flow.loadCards();
  openSound().catch((e) => console.warn('소리를 켜지 못함', e));
  if (!TEST) loadModels().catch((e) => console.warn('인식기를 미리 불러오지 못함', e));
}

async function start(free = params.has('free')) {
  const btn = ui.el.startBtn;
  if (btn.disabled || flow.screen !== 'home') return;
  btn.disabled = true;
  btn.textContent = '여는 중…';
  const say = (m) => (ui.el.startMsg.textContent = m), usual = ui.el.startMsg.textContent;
  try {
    await wakeSound().catch(() => {});
    await booted;
    flow.opening = true;
    if (!S.camera) {
      if (TEST) S.camera = new TestCam();
      else {
        say('카메라를 여는 중');
        const video = await openCamera();
        say('손 인식기를 준비하는 중');
        await loadModels(say);
        S.camera = video;
      }
      setSource(S.camera);
      if (!TEST && !forced && !remembered) {
        await vision.pickFaster(say); // 시작 화면 뒤에서 그리는 중에 재야 실제와 같은 부담으로 고름
        try {
          localStorage.setItem(DELEGATE_KEY, JSON.stringify({ delegate: vision.delegate, at: Date.now(), ms: vision.picked }));
        } catch {}
      }
    } else setSource(S.camera);
    flow.go(free ? 'free' : 'practice');
    say(usual);
  } catch (e) {
    console.error(e);
    const denied = /NotAllowed|Permission/i.test(e?.name || '') || /denied/i.test(e?.message || '');
    say(denied ? '카메라를 쓸 수 없어요. 주소창 왼쪽의 자물쇠를 눌러 카메라를 허용한 뒤 다시 눌러 주세요.' : '여는 중 문제가 생겼어요: ' + (e?.message || e));
  } finally {
    flow.opening = false;
    btn.disabled = false;
    btn.textContent = '시작하기';
  }
}

async function chooseVoices(btn) {
  if (btn) btn.disabled = true;
  try {
    const files = await pickVoiceFiles();
    if (!files.length) return;
    const { put, skipped } = await saveVoiceFiles(files);
    if (audio.ctx) await loadVoices(audio);
    ui.toast(`외침 음성 ${put.length}개를 넣었어요` + (skipped.length ? `, 이름이 안 맞는 파일 ${skipped.length}개는 건너뛰었어요` : ''), 4);
    showVoiceState();
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function readyEffects() {
  effects = await loadEffects();
  for (const [id, m] of effects) setAccent(id, m.color);
}

async function choosePictures(btn) {
  if (btn) btn.disabled = true;
  try {
    const files = await pickVoiceFiles('image/*,video/*');
    const n = await savePictureFiles(files);
    if (n) await loadPictures(aura);
    if (await saveEffectFiles(files)) await readyEffects();
    ui.toast(n ? `그림 ${n}장을 넣었어요` : '기술 이름이나 캐릭터 이름이 들어간 그림 파일이 없어요', 4);
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function showVoiceState() {
  const ids = await storedVoiceIds();
  ui.el.voiceState.textContent = ids.length ? `외침 음성 ${ids.length}개가 들어 있어요.` : '외침 음성이 없어 효과음만 나요.';
}

// ---------- 단추 · 키 ----------
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

const tools = {
  home: () => flow.go('home'),
  guide: () => {
    ui.showGuide(!ui.guideOn);
    ui.setToolState('guide', ui.guideOn);
  },
  dots: () => {
    S.dots = !S.dots;
    ui.setToolState('dots', S.dots);
  },
  sound: () => {
    if (performance.now() - wokeAt < 800) return; // 이 단추를 누른 것으로 소리가 막 켜졌으면 끄지 않음
    audio.setMuted(!audio.muted);
    ui.setToolState('sound', !audio.muted);
    ui.toast(audio.muted ? '소리 끔' : '소리 켬');
  },
  quality: () => {
    const q = QUALITIES[(QUALITIES.indexOf(stage.quality) + 1) % QUALITIES.length];
    stage.setQuality(q);
    ui.toast({ high: '화질 높음', medium: '화질 보통', low: '화질 낮음(가벼움)' }[q]);
  },
  voice: (btn) => chooseVoices(btn),
  picture: (btn) => choosePictures(btn),
  full: () => toggleFullscreen(),
};

ui.el.startBtn.addEventListener('click', () => start());
ui.el.tools.addEventListener('click', (e) => {
  const b = e.target.closest('[data-tool]');
  if (b) tools[b.dataset.tool]?.(b);
});
ui.el.guide.addEventListener('click', (e) => {
  const card = e.target.closest('.card');
  if (card && flow.playing && S.mode !== 'releasing') trigger(card.dataset.id);
});

const TEST_KEYS = { '!': 'void', '@': 'shrine', '#': 'garden', $: 'perfection', '%': 'love', '^': 'purple', '&': 'fuga', '*': 'rasengan', '(': 'chidori', ')': 'clone', _: 'fireball', '+': 'swell' };
addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input')) return; // 별명을 적는 중
  const k = e.key;
  if (k === 'Enter' && !e.target.closest?.('button')) return flow.screen === 'home' ? start() : flow.toChallenge();
  if (TEST && TEST_KEYS[k]) return S.source.setScene(TEST_KEYS[k]);
  if (TEST && k.toLowerCase() === 'r' && e.shiftKey) return S.source.setScene('release');
  if (TEST && k.toLowerCase() === 'n' && e.shiftKey) return S.source.setScene(null);
  if (byKey[k] && flow.playing) return trigger(byKey[k].id);
  if (e.shiftKey && k.toLowerCase() === 'd') return void (S.debug = !S.debug);
  if (k === 'Escape' && flow.playing) return S.mode === 'casting' ? release() : cancelCharge();
  const m = { h: 'home', g: 'guide', d: 'dots', m: 'sound', q: 'quality', v: 'voice', p: 'picture', f: 'full' }[k.toLowerCase()];
  if (m) tools[m]();
});

// 발표 화면: 마우스를 가만두면 커서를 숨김
let idleT;
addEventListener('mousemove', () => {
  document.body.classList.remove('nocursor');
  clearTimeout(idleT);
  idleT = setTimeout(() => document.body.classList.add('nocursor'), 2500);
});

// ---------- 시험 손잡이(프레임 찍기 · 이펙트 만들기) ----------
window.__jutsu = {
  techniques: TECHNIQUES.map((t) => t.id),
  start: () => start(true),
  play: () => start(false),
  get flow() {
    return flow;
  },
  trigger: (id) => trigger(id),
  release: () => release(),
  finish: () => finish(true),
  state: () => ({ mode: S.mode, tech: S.tech?.id || null, since: S.since, sign: S.sign.id, progress: S.sign.progress, hands: S.hands.length, t: clock.t }),
  freeze: () => (clock.frozen = true),
  resume: () => ((clock.frozen = false), (clock.last = performance.now())),
  /** 멈춘 시계를 ms 만큼 n 번 나아가며 그린다 */
  step: (ms = 1000 / 60, n = 1) => {
    for (let i = 0; i < n; i++) tick(ms / 1000);
  },
  scene: (name, opts) => S.source?.setScene?.(name, opts),
  ambient: (id) => setAmbient(id),
  hands: (raw) => S.source?.setRaw?.(raw),
  debug: (on) => (S.debug = on),
  guide: (on) => ui.showGuide(on),
  voices: () => TECHNIQUES.filter((t) => audio.hasVoice(t.id)).map((t) => t.id),
  get stage() {
    return stage;
  },
  get source() {
    return S.source;
  },
  vision: () => ({ on: { ...vision.on, seg: outline.on }, picked: vision.picked, ms: { ...vision.ms, seg: outline.ms }, hands: vision.result.hands.length, face: vision.result.face }),
  get running() {
    return S.running && flow.screen !== 'home';
  },
};

ui.setToolState('sound', true);
ui.setToolState('dots', true);
ui.setToolState('guide', true);
requestAnimationFrame(loop);
const packed = takePack().then(showVoiceState);
const booted = boot();
booted.catch((e) => console.error('첫 화면 준비를 끝내지 못함', e));
addEventListener('resize', () => flow.screen === 'home' && demo.points && demo.fit(stage.size));
if (TEST && params.has('autostart')) start(true);
