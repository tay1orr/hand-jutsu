// 손 · 사람 · 얼굴 읽기 작업자(모듈 워커). 화면 그리기와 다른 줄에서 돌아, 인식이 오래 걸려도 화면이 멈칫하지 않는다.
// 같은 파일로 둘을 띄운다: 손 · 얼굴(vision.js) 하나, 사람 윤곽(outline.js) 하나. 맡을 일은 tasks 로 받는다.
// 워커에는 import map 이 통하지 않으므로 상대 경로로 부른다.
import { FilesetResolver, HandLandmarker, ImageSegmenter, FaceDetector } from '../vendor/mediapipe/vision_bundle.mjs';

const BASE = new URL('../', import.meta.url).href;
const T = {};
let lastTs = 0;

async function load({ delegate = 'GPU', tasks }) {
  const say = (text) => postMessage({ type: 'step', text });
  for (const k of ['hands', 'seg', 'face']) {
    try {
      T[k]?.close();
    } catch {}
    T[k] = null;
  }
  say('미디어파이프 엔진을 불러오는 중');
  const files = await FilesetResolver.forVisionTasks(BASE + 'vendor/mediapipe/wasm', true);
  // 모듈 워커에서는 엔진 공장(ModuleFactory)이 과제 하나를 만들 때마다 비워진다(모듈은 한 번만 실행되므로 다시 안 채워짐)
  // → 한 번 불러와 들고 있다가 만들기 전마다 다시 넣는다.
  const { default: factory } = await import(BASE + 'vendor/mediapipe/wasm/vision_wasm_module_internal.js');
  const mk = async (Cls, file, extra) => {
    for (const d of delegate === 'CPU' ? ['CPU'] : ['GPU', 'CPU']) {
      try {
        self.ModuleFactory = factory;
        const t = await Cls.createFromOptions(files, { baseOptions: { modelAssetPath: BASE + 'models/' + file, delegate: d }, runningMode: 'VIDEO', ...extra });
        return [t, d];
      } catch (e) {
        if (d === 'CPU') throw e;
      }
    }
  };
  if (tasks.includes('hands')) say('손 인식 모델을 불러오는 중');
  if (tasks.includes('hands')) [T.hands, T.handsOn] = await mk(HandLandmarker, 'hand_landmarker.task', { numHands: 2, minHandDetectionConfidence: 0.55, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
  try {
    if (tasks.includes('seg')) [T.seg, T.segOn] = await mk(ImageSegmenter, 'selfie_segmenter.tflite', { outputCategoryMask: false, outputConfidenceMasks: true });
  } catch (e) {
    postMessage({ type: 'warn', text: '사람 오려 내기 없이 진행: ' + e });
  }
  try {
    if (tasks.includes('face')) [T.face, T.faceOn] = await mk(FaceDetector, 'blaze_face_short_range.tflite', { minDetectionConfidence: 0.5 });
  } catch (e) {
    postMessage({ type: 'warn', text: '얼굴 찾기 없이 진행: ' + e });
  }
  postMessage({ type: 'ready', on: { hands: T.handsOn, seg: T.segOn, face: T.faceOn } });
}

function frame({ bitmap, ts, seg, face }) {
  const stamp = Math.max(lastTs + 1, ts);
  lastTs = stamp;
  const out = { type: 'result', ts: stamp, ms: {} };
  const transfer = [];
  let t = performance.now();
  const r = T.hands?.detectForVideo(bitmap, stamp) || {};
  out.hands = (r.landmarks || []).map((n, i) => {
    const h = (r.handedness || r.handednesses)?.[i]?.[0];
    return { n, w: r.worldLandmarks?.[i] || n, side: h?.categoryName || 'Right', score: h?.score ?? 1 };
  });
  out.ms.hands = performance.now() - t;
  if (seg && T.seg) {
    t = performance.now();
    T.seg.segmentForVideo(bitmap, stamp, (res) => {
      const m = res.confidenceMasks?.[0];
      if (!m) return;
      const f = m.getAsFloat32Array();
      const d = new Uint8Array(f.length);
      for (let i = 0; i < f.length; i++) d[i] = f[i] <= 0 ? 0 : f[i] >= 1 ? 255 : (f[i] * 255) | 0;
      out.mask = { data: d, w: m.width, h: m.height };
      transfer.push(d.buffer);
    });
    out.ms.seg = performance.now() - t;
  }
  if (face && T.face) {
    t = performance.now();
    const d = T.face.detectForVideo(bitmap, stamp).detections?.[0];
    out.face = d && d.keypoints?.length >= 4 ? { mouth: { x: d.keypoints[3].x, y: d.keypoints[3].y }, nose: { x: d.keypoints[2].x, y: d.keypoints[2].y } } : null;
    out.faceRead = true;
    out.ms.face = performance.now() - t;
  }
  bitmap.close?.();
  postMessage(out, transfer);
}

onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'load') await load(m);
    else if (m.type === 'frame') frame(m);
  } catch (err) {
    postMessage({ type: 'error', phase: m.type, text: String(err?.message || err) });
  }
};
