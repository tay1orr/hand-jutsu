// 가짜 손: 손가락 굽힘 값으로 미디어파이프와 같은 꼴의 관절 21점을 만든다.
// 쓰는 곳 — 시험(인 판정), 시험 화면의 가상 손, 안내 카드의 손 그림.
// DOM 을 쓰지 않아 node 에서도 돈다.

// 모형: 오른손 · 손바닥이 카메라를 봄 · 거울 안 한 영상 기준. 손목 (0,0) · 손가락은 위(-y) · 엄지와 검지는 +x 쪽.
// 단위: 손목 ~ 중지 뿌리 = 1 (실제로는 약 8.5cm).
const MCP = { index: [0.33, -0.95], middle: [0.02, -1.0], ring: [-0.27, -0.93], pinky: [-0.5, -0.8] };
const LEN = { index: [0.44, 0.26, 0.21], middle: [0.5, 0.3, 0.23], ring: [0.46, 0.28, 0.22], pinky: [0.35, 0.21, 0.19] };
const SPREAD = { index: 8, middle: 0, ring: -8, pinky: -17 };
const THUMB_CMC = { x: 0.25, y: -0.15, z: 0 };
const METERS = 0.085;

// 손가락 굽힘(뿌리 · 가운데 · 끝 마디, 도)
export const BEND = {
  straight: [0, 0, 0],
  relaxed: [10, 15, 8],
  half: [25, 35, 20],
  claw: [15, 55, 40],
  grab: [60, 80, 40],
  curled: [80, 100, 60],
  ok: [35, 45, 25],
};

// 엄지 자리(모형 단위 · 뿌리 MCP · 마디 IP · 끝). 'pinch' 는 검지 끝에 맞춘다.
const THUMB = {
  out: [{ x: 0.59, y: -0.56, z: -0.04 }, { x: 0.86, y: -0.78, z: -0.06 }, { x: 1.11, y: -0.95, z: -0.08 }],
  up: [{ x: 0.55, y: -0.6, z: -0.04 }, { x: 0.68, y: -0.9, z: -0.05 }, { x: 0.78, y: -1.18, z: -0.06 }],
  in: [{ x: 0.5, y: -0.5, z: -0.15 }, { x: 0.35, y: -0.7, z: -0.3 }, { x: 0.1, y: -0.78, z: -0.35 }],
  side: [{ x: 0.55, y: -0.52, z: -0.08 }, { x: 0.55, y: -0.75, z: -0.15 }, { x: 0.45, y: -0.95, z: -0.2 }],
};

// 손 모양(손가락마다 굽힘 · 더 벌림(도) · 엄지)
export const HAND_POSES = {
  open: { index: ['straight', 4], middle: ['straight', 0], ring: ['straight', -4], pinky: ['straight', -8], thumb: 'out' },
  relaxed: { index: ['relaxed', 2], middle: ['relaxed', 0], ring: ['relaxed', -2], pinky: ['relaxed', -4], thumb: 'side' },
  fist: { index: ['curled'], middle: ['curled'], ring: ['curled'], pinky: ['curled'], thumb: 'in' },
  point: { index: ['straight'], middle: ['curled'], ring: ['curled'], pinky: ['curled'], thumb: 'in' },
  vee: { index: ['straight', 5], middle: ['straight', -4], ring: ['curled'], pinky: ['curled'], thumb: 'in' },
  crossed: { index: ['straight', -18], middle: ['straight', 8.5], ring: ['curled'], pinky: ['curled'], thumb: 'in' },
  horns: { index: ['straight'], middle: ['curled'], ring: ['curled'], pinky: ['straight', -4], thumb: 'in' },
  pinky: { index: ['curled'], middle: ['curled'], ring: ['curled'], pinky: ['straight'], thumb: 'in' },
  pinch: { index: ['half'], middle: ['half', -2], ring: ['half', -4], pinky: ['half', -6], thumb: 'pinch' },
  ok: { index: ['ok'], middle: ['curled'], ring: ['curled'], pinky: ['curled'], thumb: 'pinch' },
  claw: { index: ['claw', 6], middle: ['claw'], ring: ['claw', -5], pinky: ['claw', -10], thumb: 'out' },
  grab: { index: ['grab'], middle: ['grab'], ring: ['grab'], pinky: ['grab'], thumb: 'in' },
  bird: { index: ['straight', 6], middle: ['straight', 2], ring: ['straight', -2], pinky: ['straight', -6], thumb: 'up' },
};

const rad = (d) => (d * Math.PI) / 180;

function finger(name, bendName, extraSpread = 0) {
  const [mx, my] = MCP[name];
  const a = rad(SPREAD[name] + extraSpread);
  const up = { x: Math.sin(a), y: -Math.cos(a), z: 0 };
  const nrm = { x: 0, y: 0, z: -1 }; // 손바닥 쪽(카메라 쪽)으로 굽는다
  const bends = BEND[bendName] || BEND.straight;
  const out = [{ x: mx, y: my, z: 0 }];
  let cur = out[0];
  let phi = 0;
  for (let i = 0; i < 3; i++) {
    phi += rad(bends[i]);
    const c = Math.cos(phi), s = Math.sin(phi);
    const d = { x: up.x * c + nrm.x * s, y: up.y * c + nrm.y * s, z: up.z * c + nrm.z * s };
    cur = { x: cur.x + d.x * LEN[name][i], y: cur.y + d.y * LEN[name][i], z: cur.z + d.z * LEN[name][i] };
    out.push(cur);
  }
  return out; // 뿌리 · 가운데 · 끝 앞 · 끝
}

/** 모형 단위의 관절 21점(오른손 · 손바닥이 카메라 쪽) */
export function modelPoints(poseName) {
  const pose = HAND_POSES[poseName];
  if (!pose) throw new Error('모르는 손 모양: ' + poseName);
  const pts = new Array(21);
  pts[0] = { x: 0, y: 0, z: 0 };
  const idx = { index: 5, middle: 9, ring: 13, pinky: 17 };
  for (const name of Object.keys(idx)) {
    const [bendName, extra] = pose[name];
    finger(name, bendName, extra || 0).forEach((p, i) => (pts[idx[name] + i] = p));
  }
  pts[1] = THUMB_CMC;
  if (pose.thumb === 'pinch') {
    const tip = { x: pts[8].x + 0.03, y: pts[8].y + 0.02, z: pts[8].z + 0.02 };
    const mcp = { x: 0.55, y: -0.55, z: -0.1 };
    const ip = { x: (mcp.x + tip.x) / 2 + 0.12, y: (mcp.y + tip.y) / 2, z: (mcp.z + tip.z) / 2 - 0.08 };
    pts[2] = mcp;
    pts[3] = ip;
    pts[4] = tip;
  } else {
    const t = THUMB[pose.thumb] || THUMB.side;
    pts[2] = t[0];
    pts[3] = t[1];
    pts[4] = t[2];
  }
  return pts;
}

/**
 * 손 하나를 정규화 영상 좌표 · 세계 좌표로 놓는다.
 * @param {object} o
 * @param {string} o.pose  HAND_POSES 이름
 * @param {'Left'|'Right'} o.side  사람 기준 왼손 · 오른손
 * @param {number} o.cx  화면(거울) 기준 가로 자리 0~1 — 영상 좌표로는 1 - cx
 * @param {number} o.cy  세로 자리 0~1(손목 자리)
 * @param {number} [o.roll]  화면에서 본 기울기(도, 시계 방향 +)
 * @param {number} [o.size]  손 크기(손목 ~ 중지 뿌리)를 영상 높이에 대한 비율로
 * @param {number} [o.aspect]  영상 가로 / 세로
 * @param {boolean} [o.back]  손등이 카메라를 봄
 */
export function placeHand({ pose, side = 'Right', cx = 0.5, cy = 0.6, roll = 0, size = 0.2, aspect = 16 / 9, back = false }) {
  const model = modelPoints(pose);
  // 거울 안 한 영상에서 오른손(손바닥이 카메라)은 엄지가 +x. 왼손은 좌우가 반대.
  // 손등이 보이면 다시 반대. 화면은 거울이라 마지막에 x 를 뒤집는다.
  const flip = (side === 'Left') !== back ? -1 : 1;
  const r = rad(-roll); // 화면 시계 방향 + 를 영상 좌표(거울 전)로
  const c = Math.cos(r), s = Math.sin(r);
  const imgCx = 1 - cx;
  const n = [], w = [];
  for (const p of model) {
    const mx = p.x * flip;
    const my = p.y;
    const mz = back ? -p.z : p.z;
    const rx = mx * c - my * s;
    const ry = mx * s + my * c;
    n.push({ x: imgCx + (rx * size) / aspect, y: cy + ry * size, z: (mz * size) / aspect });
    w.push({ x: rx * METERS, y: (ry + 0.5) * METERS, z: mz * METERS });
  }
  return { n, w, side, score: 0.97 };
}

// 인마다 맞춤 손 배치(화면 기준 자리). 시험 · 가상 손 · 안내 그림이 함께 쓴다.
// 화면에서 왼쪽에 보이는 손 = 사람의 오른손(거울).
export const SIGN_SCENES = {
  void: { hands: [{ pose: 'crossed', side: 'Right', cx: 0.62, cy: 0.66, roll: 6 }] },
  shrine: {
    hands: [
      { pose: 'horns', side: 'Right', cx: 0.53, cy: 0.66, roll: 2 },
      { pose: 'horns', side: 'Left', cx: 0.47, cy: 0.66, roll: -2 },
    ],
  },
  garden: {
    hands: [
      { pose: 'bird', side: 'Right', cx: 0.57, cy: 0.62, roll: -60, back: true },
      { pose: 'bird', side: 'Left', cx: 0.43, cy: 0.62, roll: 60, back: true },
    ],
  },
  perfection: {
    hands: [
      { pose: 'open', side: 'Right', cx: 0.8, cy: 0.58, roll: 18 },
      { pose: 'open', side: 'Left', cx: 0.2, cy: 0.58, roll: -18 },
    ],
  },
  love: {
    hands: [
      { pose: 'pinky', side: 'Right', cx: 0.56, cy: 0.62, roll: -60 },
      { pose: 'pinky', side: 'Left', cx: 0.44, cy: 0.62, roll: 60 },
    ],
  },
  purple: {
    hands: [
      { pose: 'point', side: 'Right', cx: 0.72, cy: 0.62, roll: -8 },
      { pose: 'point', side: 'Left', cx: 0.28, cy: 0.62, roll: 8 },
    ],
  },
  fuga: {
    hands: [
      { pose: 'open', side: 'Left', cx: 0.27, cy: 0.56, roll: 0 },
      { pose: 'fist', side: 'Right', cx: 0.68, cy: 0.58, roll: 0 },
    ],
  },
  rasengan: {
    hands: [
      { pose: 'open', side: 'Right', cx: 0.52, cy: 0.86, roll: 0 },
      { pose: 'claw', side: 'Left', cx: 0.5, cy: 0.3, roll: 180, back: true },
    ],
  },
  chidori: {
    hands: [
      { pose: 'claw', side: 'Right', cx: 0.6, cy: 0.62, roll: 0 },
      { pose: 'grab', side: 'Left', cx: 0.58, cy: 0.8, roll: 90 },
    ],
  },
  clone: {
    hands: [
      { pose: 'vee', side: 'Right', cx: 0.53, cy: 0.74, roll: 0 },
      { pose: 'vee', side: 'Left', cx: 0.33, cy: 0.4, roll: 90 },
    ],
  },
  fireball: {
    hands: [
      { pose: 'vee', side: 'Right', cx: 0.52, cy: 0.7, roll: -3 },
      { pose: 'vee', side: 'Left', cx: 0.48, cy: 0.7, roll: 3 },
    ],
  },
  // 고리 손을 입 앞에(얼굴이 보일 때) — 화둔의 다른 길
  fireballRing: {
    face: { mouth: { x: 0.5, y: 0.36 } },
    hands: [{ pose: 'ok', side: 'Right', cx: 0.47, cy: 0.52, roll: 75 }],
  },
  swell: {
    hands: [
      { pose: 'open', side: 'Right', cx: 0.5, cy: 0.56, roll: 8 },
      { pose: 'open', side: 'Left', cx: 0.5, cy: 0.6, roll: 188 },
    ],
  },
  // 풀기: 두 손 다 주먹
  release: {
    hands: [
      { pose: 'fist', side: 'Right', cx: 0.62, cy: 0.66 },
      { pose: 'fist', side: 'Left', cx: 0.38, cy: 0.66 },
    ],
  },
  idleOpen: { hands: [{ pose: 'open', side: 'Right', cx: 0.62, cy: 0.66 }] },
  // 손을 옆에 늘어뜨림(손가락이 아래)
  idleRelaxed: {
    hands: [
      { pose: 'relaxed', side: 'Right', cx: 0.7, cy: 0.72, roll: 172 },
      { pose: 'relaxed', side: 'Left', cx: 0.3, cy: 0.72, roll: -172 },
    ],
  },
  // 두 손을 앞에 모아 편하게 듦
  idleTogether: {
    hands: [
      { pose: 'relaxed', side: 'Right', cx: 0.58, cy: 0.8, roll: -30 },
      { pose: 'relaxed', side: 'Left', cx: 0.42, cy: 0.8, roll: 30 },
    ],
  },
  idlePoint: { hands: [{ pose: 'point', side: 'Right', cx: 0.62, cy: 0.66 }] },
  idleVee: { hands: [{ pose: 'vee', side: 'Right', cx: 0.62, cy: 0.66 }] },
};

/** 장면 하나를 손 목록으로(정규화 영상 좌표 · 세계 좌표) */
export function sceneHands(name, { aspect = 16 / 9, size = 0.2, dx = 0, dy = 0 } = {}) {
  const sc = SIGN_SCENES[name];
  if (!sc) throw new Error('모르는 장면: ' + name);
  // 손 크기를 바꾸면 두 손 사이 거리도 같은 비율로(맞닿는 인이 떨어지지 않게). 기준 크기는 0.2.
  const k = size / 0.2;
  const mx = sc.hands.reduce((s, h) => s + h.cx, 0) / sc.hands.length;
  const my = sc.hands.reduce((s, h) => s + h.cy, 0) / sc.hands.length;
  return sc.hands.map((h) =>
    placeHand({ ...h, cx: mx + (h.cx - mx) * k + dx, cy: my + (h.cy - my) * k + dy, size: (h.size || 0.2) * k, aspect }),
  );
}
