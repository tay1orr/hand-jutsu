// 안내 카드에 넣을 손 자세(카메라가 사람을 마주 본 그대로 — 마지막에 그림을 좌우로 뒤집어 거울 화면과 같게 한다).
// 손가락: [뿌리, 가운데, 끝 마디 굽힘(도), 엄지 쪽 벌림(도)] · 엄지: { flex:[손바닥뼈, 뿌리, 끝], spread, roll }
// 손 놓기: pos [x, y, z](손목 자리 · 손 크기 ≈ 1) · rot [x, y, z](도) — 손가락 +Y · 손바닥이 보는 쪽(+Z)에서 시작
const S = [3, 5, 3]; // 곧게
const F = [80, 98, 58]; // 접음
const f = (a, sp = 0) => [...a, sp];
const THUMB = {
  out: { flex: [0, 0, 0], spread: 10 },
  rest: { flex: [14, 10, 8], spread: 0 },
  in: { flex: [40, 34, 46], spread: -4 }, // 접은 손가락 위로 가로지름
  up: { flex: [-2, -4, -4], spread: -6 },
  pinch: { flex: [24, 14, 18], spread: 0, touch: true }, // 검지 끝에 맞댐(저절로 맞춤)
};
export const P = {
  open: { fingers: { index: f(S, 5), middle: f(S, 0), ring: f(S, -5), pinky: f(S, -11) }, thumb: THUMB.out },
  bird: { fingers: { index: f(S, 7), middle: f(S, 2), ring: f(S, -4), pinky: f(S, -12) }, thumb: THUMB.up },
  crossed: { fingers: { index: [16, 10, 6, -13], middle: [-2, 8, 6, 14], ring: f(F), pinky: f(F) }, thumb: THUMB.in },
  horns: { fingers: { index: f(S, 1), middle: f(F), ring: f(F), pinky: f(S, -3) }, thumb: THUMB.in },
  pinky: { fingers: { index: f(F), middle: f(F), ring: f(F), pinky: [6, 22, 16, 0] }, thumb: THUMB.in },
  point: { fingers: { index: f(S, 0), middle: f(F), ring: f(F), pinky: f(F) }, thumb: THUMB.in },
  pinch: { fingers: { index: [44, 46, 24, 0], middle: [34, 38, 22, 0], ring: [30, 36, 20, 0], pinky: [28, 34, 18, 0] }, thumb: THUMB.pinch },
  ok: { fingers: { index: [24, 62, 42, 0], middle: [70, 88, 50, 0], ring: [76, 94, 54, 0], pinky: [80, 96, 56, 0] }, thumb: { flex: [8, 14, 18], spread: 10, touch: true } },
  vee: { fingers: { index: f(S, 2), middle: f(S, -1), ring: f(F), pinky: f(F) }, thumb: THUMB.in },
  claw: { fingers: { index: [12, 48, 34, 8], middle: [8, 50, 34, 1], ring: [12, 48, 34, -7], pinky: [16, 44, 32, -15] }, thumb: { flex: [10, 18, 24], spread: 16 } },
  grab: { fingers: { index: [48, 62, 34, 2], middle: [50, 64, 34, 0], ring: [52, 64, 34, -2], pinky: [54, 62, 34, -4] }, thumb: { flex: [26, 22, 20], spread: 4 } },
  fist: { fingers: { index: f(F), middle: f(F), ring: f(F), pinky: f(F) }, thumb: THUMB.in },
  cupUp: { fingers: { index: [10, 16, 10, 3], middle: [8, 16, 10, 0], ring: [10, 16, 10, -3], pinky: [14, 18, 12, -7] }, thumb: { flex: [4, 6, 8], spread: 12 } },
  cupDown: { fingers: { index: [16, 34, 22, 5], middle: [14, 34, 22, 0], ring: [16, 34, 22, -5], pinky: [20, 34, 22, -11] }, thumb: { flex: [12, 14, 18], spread: 14 } },
  flat: { fingers: { index: [4, 8, 5, 2], middle: [2, 7, 4, 0], ring: [4, 8, 5, -2], pinky: [6, 10, 6, -5] }, thumb: THUMB.out },
};

// 거울로 뒤집기 전: 사람의 오른손(right)이 그림 왼쪽에 온다.
// tilt: 마지막에 보는 쪽으로 기울임(도) · arm: 소매 앞에 보이는 팔 길이 · gap: 화면 여백
export const SIGNS = {
  void: { color: '#8ec5ff', hands: [{ side: 'right', pose: 'crossed', pos: [0, 0, 0], rot: [0, -6, 2] }] },
  shrine: {
    color: '#ff6b5e',
    hands: [
      { side: 'right', pose: 'horns', pos: [-0.58, 0, 0], rot: [0, 10, -9] },
      { side: 'left', pose: 'horns', pos: [0.58, 0, 0], rot: [0, -10, 9] },
    ],
  },
  // 손등이 보이고, 손목에서 엇갈려 엄지끼리 걸림
  garden: {
    color: '#9d8cff',
    hands: [
      { side: 'right', pose: 'bird', pos: [-0.2, 0, 0.16], rot: [0, 180, -50] },
      { side: 'left', pose: 'bird', pos: [0.2, 0, -0.16], rot: [0, 180, 50] },
    ],
  },
  perfection: {
    color: '#c7f08a',
    hands: [
      { side: 'right', pose: 'open', pos: [-1.5, 0, 0], rot: [0, 6, 12] },
      { side: 'left', pose: 'open', pos: [1.5, 0, 0], rot: [0, -6, -12] },
    ],
  },
  love: {
    color: '#ffd36e',
    hands: [
      { side: 'right', pose: 'pinky', pos: [-1.02, 0, 0.1], rot: [0, 180, -44] },
      { side: 'left', pose: 'pinky', pos: [1.02, 0, -0.1], rot: [0, 180, 44] },
    ],
  },
  purple: {
    color: '#c78bff',
    hands: [
      { side: 'right', pose: 'point', pos: [-0.95, 0, 0], rot: [0, 10, -4] },
      { side: 'left', pose: 'point', pos: [0.95, 0, 0], rot: [0, -10, 4] },
    ],
  },
  // 활 쏘는 자세: 앞 손은 활짝 펴고, 뒤 손은 시위를 당긴 주먹
  fuga: {
    color: '#ff9a3c',
    bow: 1.25,
    hands: [
      { side: 'left', pose: 'open', pos: [1.35, -0.2, 0], rot: [0, -8, 4] },
      { side: 'right', pose: 'fist', pos: [-1.35, -0.1, 0.1], rot: [0, 8, -4] },
    ],
  },
  // 아래 손은 손바닥이 위, 위 손은 손바닥이 아래
  rasengan: {
    color: '#6fd6ff',
    ball: [0, 0.18, 0, 0.42],
    hands: [
      { side: 'right', pose: 'cupUp', pos: [-0.95, -0.62, 0], rot: [-90, -90, 0], tilt: 26 },
      { side: 'left', pose: 'cupDown', pos: [0.95, 0.98, 0], rot: [90, -90, 0], tilt: 26 },
    ],
  },
  chidori: {
    color: '#9fd3ff',
    hands: [
      { side: 'right', pose: 'claw', pos: [0, 0.35, 0], rot: [0, -6, 0], arm: 1.05 },
      { side: 'left', pose: 'grab', pos: [1.02, -0.08, 0.18], rot: [0, -30, 90] },
    ],
  },
  clone: {
    color: '#ffb347',
    hands: [
      { side: 'right', pose: 'vee', pos: [-0.1, -0.95, 0], rot: [0, 14, 0] },
      { side: 'left', pose: 'vee', pos: [1.55, 0.38, 0.3], rot: [0, 166, 90] },
    ],
  },
  // 두 손목을 붙이고 위 손은 위로, 아래 손은 아래로(손바닥은 앞)
  swell: {
    color: '#5fe0b8',
    hands: [
      { side: 'right', pose: 'open', pos: [0.08, 0.22, 0], rot: [0, 0, -14] },
      { side: 'left', pose: 'open', pos: [-0.08, -0.22, 0], rot: [0, 0, 166] },
    ],
  },
  fireball: { color: '#ff7a3d', face: true, hands: [{ side: 'right', pose: 'ok', ringAt: [0.15, -0.02, 0.6], rot: [0, -120, -10] }] },
};
