// 손 모양(인) 판정. 손 특징(handmath.describeHand)을 받아 인마다 0~1 점수를 매기고,
// 같은 인을 정해진 시간만큼 유지하면 술식을 발동한다. DOM 을 쓰지 않아 node 시험에서도 돈다.
//
// 인을 바꾸고 싶으면 아래 SIGNS 의 score 만 고치면 된다(안내 그림은 handmodel.SIGN_SCENES).

import { smooth, d2 } from './handmath.js';

const AND = (...v) => Math.min(...v);
const near = (x, a, b) => 1 - smooth(a, b, x); // x 가 작을수록 1
const far = (x, a, b) => smooth(a, b, x); // x 가 클수록 1
const dot2 = (a, b) => a.x * b.x + a.y * b.y;

// 한 손 모양
export const pose = {
  vee: (h) => AND(h.ext.index, h.ext.middle, 1 - h.ext.ring, 1 - h.ext.pinky),
  // 검지와 중지를 꼼(끝이 맞붙은 것도 받아 줌)
  crossed: (h) => AND(h.ext.index, h.ext.middle, 1 - h.ext.ring, 1 - h.ext.pinky, Math.max(h.imTouch, h.cross)),
  horns: (h) => AND(h.ext.index, h.ext.pinky, 1 - h.ext.middle, 1 - h.ext.ring),
  pinky: (h) => AND(h.ext.pinky, 1 - h.ext.index, 1 - h.ext.middle, 1 - h.ext.ring),
  point: (h) => AND(h.ext.index, 1 - h.ext.middle, 1 - h.ext.ring, 1 - h.ext.pinky),
  ring: (h) => AND(h.pinch, 1 - h.ext.middle, 1 - h.ext.ring),
  open: (h) => h.open,
  fist: (h) => h.fist,
};

// 십자로 겹친 뒤쪽 손은 접은 손가락이 가려져 반쯤 펴진 것처럼 읽힌다 → 한 손만 또렷하면 다른 손은 조금 봐준다
const veeSoft = (h) => AND(h.ext.index, h.ext.middle, 1 - smooth(0.8, 1, Math.max(h.ext.ring, h.ext.pinky)));
const twoVee = (a, b) => AND(veeSoft(a), veeSoft(b), Math.max(pose.vee(a), pose.vee(b)));

const folded3 = (h) => AND(1 - h.ext.index, 1 - h.ext.middle, 1 - h.ext.ring);

// 두 손 새끼손가락이 얼마나 가까운가(마디 아무 곳끼리)
export function pinkyGap(a, b) {
  let m = Infinity;
  for (const i of [18, 19, 20]) for (const j of [18, 19, 20]) m = Math.min(m, d2(a.raw[i], b.raw[j]));
  return m;
}

// 푸가: 활 쏘는 자세 — 한 손(O)은 활짝 펴고 다른 손(F)은 주먹을 쥐어 옆으로 벌림(손이 겹치지 않아 잘 읽힘)
// 치도리는 주먹이 편 손의 손목에 붙은 것이라, 떨어져 있을 때만 푸가로 본다
const bow = (O, F, hs) => AND(O.flat, smooth(0.55, 0.8, F.fist), far(d2(F.palm, O.wrist) / hs, 1.9, 2.6), near(Math.abs(F.palm.y - O.palm.y) / hs, 1.6, 2.6));
// 예전 모양도 받아 줌: 한 손(P)으로 집게를 만들어 다른 손(B) 가까이
const fugaPair = (P, B, hs) => AND(P.pinch, near(d2(P.pinchPoint, B.palm) / hs, 1.3, 2.4));
// 너울파: 두 손목을 붙이고, 위 손(U)은 손가락이 위로 · 아래 손(D)은 아래로 활짝(손바닥 둘이 다 보여 서로 가리지 않음)
export const apart = (U, D) => Math.min(smooth(0.2, 0.6, -U.dir.middle.y), smooth(0.2, 0.6, D.dir.middle.y));
const fanned = (U, D, hs) => AND(spread(U), spread(D), apart(U, D), far((D.palm.y - U.palm.y) / hs, 0.3, 0.8), near(d2(U.wrist, D.wrist) / hs, 1.0, 1.8));
// 라센간: 아래 손(L)은 펴고, 위 손(U)이 그 위에(손가락이 위아래로 갈라져 있으면 너울파)
const stack = (L, U, hs) =>
  AND(
    1 - apart(U, L),
    L.flat,
    far((L.palm.y - U.palm.y) / hs, 0.6, 1.1),
    near((L.palm.y - U.palm.y) / hs, 3.2, 4.2),
    near(Math.abs(L.palm.x - U.palm.x) / hs, 0.9, 1.6),
    near(U.fist, 0.7, 0.9),
  );
// 치도리: 한 손(G)이 주먹 쥐듯 다른 손(O)의 손목을 잡음. 다른 손은 주먹이 아님(두 주먹 = 풀기와 헷갈리지 않게)
const grab = (G, O, hs) => AND(smooth(0.55, 0.8, G.fist), near(d2(G.palm, O.wrist) / hs, 0.8, 1.5), near(O.fist, 0.7, 0.9), 1 - O.pinch);
// 검지 · 중지를 세운 손의 축(두 손가락 방향의 평균)
export const veeAxis = (h) => {
  const x = h.dir.index.x + h.dir.middle.x, y = h.dir.index.y + h.dir.middle.y;
  const l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
};
const pointingUp = (h) => smooth(0.4, 0.75, -veeAxis(h).y);
// 두 손의 손가락이 서로 바깥쪽을 향하는 정도(새 날개)
export const outward = (a, b) => {
  const ux = a.palm.x - b.palm.x, uy = a.palm.y - b.palm.y, l = Math.hypot(ux, uy) || 1;
  const u = { x: ux / l, y: uy / l };
  return Math.min(dot2(a.dir.middle, u), -dot2(b.dir.middle, u));
};
// 손가락이 위로(손을 들어 올림) — 벌리면 손이 바깥으로 기울므로 비스듬해도 됨
const upright = (h) => smooth(0, 0.4, -h.dir.middle.y);
// 대강 편 손: 한 손가락쯤 덜 펴져도 됨(벌린 손은 비스듬히 보여 새끼나 검지가 굽은 것처럼 읽힘)
export const spread = (h) => {
  const v = [h.ext.index, h.ext.middle, h.ext.ring, h.ext.pinky].sort((a, b) => a - b);
  return AND(smooth(0.3, 0.6, (v[0] + v[1]) / 2), v[2]);
};
export const gap = (a, b, hs) => d2(a.palm, b.palm) / hs;

/**
 * 인 목록. hands: 1 이면 score(손, 얼굴) · 2 이면 score(손A, 손B, 평균 손 크기 px).
 * keep 이 있으면, 그 인을 이미 맺는 중일 때만 더 너그러운 이 점수도 쳐 준다(손가락이 서로 가려지는 인).
 * 같은 술식에 길이 여럿이면(예: 두 손 · 한 손) 가장 높은 점수를 쓴다.
 */
export const SIGNS = [
  { id: 'void', hands: 1, score: (h) => pose.crossed(h) },
  { id: 'shrine', hands: 2, score: (a, b, hs) => AND(pose.horns(a), pose.horns(b), near(d2(a.tip.index, b.tip.index) / hs, 0.9, 1.8)) },
  { id: 'shrine', hands: 1, score: (h) => 0.9 * pose.horns(h) },
  {
    id: 'garden',
    hands: 2,
    // 새 그림자: 엄지끼리 걸고 두 손의 손가락은 날개처럼 바깥으로
    score: (a, b, hs) =>
      AND(a.flat, b.flat, near(d2(a.tip.thumb, b.tip.thumb) / hs, 0.8, 1.7), near(Math.abs(a.palm.y - b.palm.y) / hs, 1.0, 2.0), smooth(0.15, 0.45, outward(a, b))),
  },
  {
    id: 'perfection',
    hands: 2,
    score: (a, b, hs) =>
      // 두 손을 펴서 벌리면 됨. 가까이 든 손은 엄지까지 벌려야 하고(편하게 든 두 손과 가름), 넓게 벌렸으면 엄지는 안 봄
      AND(spread(a), spread(b), upright(a), upright(b), far(gap(a, b, hs), 2.2, 2.9), Math.max(Math.min(a.ext.thumb, b.ext.thumb), far(gap(a, b, hs), 3.0, 3.5)), near(Math.abs(a.palm.y - b.palm.y) / hs, 1.8, 3)),
  },
  // 새끼를 걸면 한쪽 새끼는 상대 손가락 뒤에 가려진다 → 새끼는 한 손만 또렷해도 됨(나머지 손가락은 둘 다 접음)
  // 이미 맺기 시작했으면(keep) 건 새끼가 완전히 가려져 두 주먹이 붙은 것처럼 보여도 이어 준다
  {
    id: 'love',
    hands: 2,
    score: (a, b, hs) => AND(folded3(a), folded3(b), Math.max(a.ext.pinky, b.ext.pinky), near(pinkyGap(a, b) / hs, 0.6, 1.2)),
    keep: (a, b, hs) => AND(folded3(a), folded3(b), near(pinkyGap(a, b) / hs, 0.4, 0.8)),
  },
  { id: 'love', hands: 1, score: (h) => 0.85 * pose.pinky(h) },
  { id: 'purple', hands: 2, score: (a, b) => AND(pose.point(a), pose.point(b)) },
  { id: 'fuga', hands: 2, score: (a, b, hs) => Math.max(bow(a, b, hs), bow(b, a, hs), fugaPair(a, b, hs), fugaPair(b, a, hs)) },
  { id: 'rasengan', hands: 2, score: (a, b, hs) => Math.max(stack(a, b, hs), stack(b, a, hs)) },
  { id: 'swell', hands: 2, score: (a, b, hs) => Math.max(fanned(a, b, hs), fanned(b, a, hs)) },
  { id: 'chidori', hands: 2, score: (a, b, hs) => Math.max(grab(a, b, hs), grab(b, a, hs)) },
  {
    id: 'clone',
    hands: 2,
    score: (a, b, hs) =>
      AND(twoVee(a, b), near(Math.abs(dot2(veeAxis(a), veeAxis(b))), 0.4, 0.7), near(d2(a.veeMid, b.veeMid) / hs, 0.8, 1.6)),
  },
  {
    id: 'fireball',
    hands: 2,
    score: (a, b, hs) =>
      AND(pose.vee(a), pose.vee(b), far(dot2(veeAxis(a), veeAxis(b)), 0.6, 0.85), pointingUp(a), pointingUp(b), near(d2(a.palm, b.palm) / hs, 0.8, 1.5)),
  },
  {
    id: 'fireball',
    hands: 1,
    needFace: true,
    score: (h, face) => (face ? AND(pose.ring(h), near(d2(h.pinchPoint, face.mouth) / h.hsS, 1.2, 2.2)) : 0),
  },
];

/** 술식마다 인을 유지해야 하는 시간(초) */
export const HOLD = {
  // 두 손을 펴서 드는 것은 다른 인을 맺기 전에 저절로 거쳐 가는 자세라, 자폐원돈과는 더 오래 유지해야 한다
  // 게이지가 차는 동안 분신이 나타나므로 1초 남짓
  // 푸가는 한 손을 쥐고 한 손을 편 것이라, 입자를 가지고 놀다 실수로 나가지 않게 조금 더 길게
  void: 1.1, shrine: 1.1, garden: 1.1, perfection: 1.6, love: 1.0,
  purple: 0.9, fuga: 1.25, rasengan: 0.9, chidori: 0.9, clone: 0.9, fireball: 0.9, swell: 0.9,
};

/** 이번 장면의 인별 점수(부드럽게 하기 전) */
export function scoreSigns(hands, face = null, current = null) {
  const H = hands.filter((h) => (h.score ?? 1) > 0.5);
  const out = {};
  for (const s of SIGNS) out[s.id] = out[s.id] || 0;
  if (!H.length) return out;
  const hs = H.reduce((s, h) => s + h.hsS, 0) / H.length;
  const two = H.length >= 2;
  // 두 손이 붙어 있으면 한 손 인은 보지 않는다(두 손 인의 한쪽을 한 손 인으로 잘못 읽지 않게)
  const close = two && d2(H[0].palm, H[1].palm) / hs < 2.6;
  for (const s of SIGNS) {
    let v = 0;
    if (s.hands === 2 && two) {
      v = s.score(H[0], H[1], hs);
      if (s.keep && s.id === current) v = Math.max(v, s.keep(H[0], H[1], hs));
    }
    if (s.hands === 1 && !close) for (const h of H) v = Math.max(v, s.score(h, face));
    out[s.id] = Math.max(out[s.id], v);
  }
  return out;
}

/** 보이는 손이 모두 주먹이면 1 에 가깝다(영역 풀기) */
export const fistAll = (hands) => {
  const H = hands.filter((h) => (h.score ?? 1) > 0.5);
  return H.length ? Math.min(...H.map((h) => h.fist)) : 0;
};

/**
 * 시간을 따라 인을 읽는다. 점수를 부드럽게 한 뒤 가장 높은 인을 고르고, 같은 인이 이어지면 충전한다.
 */
export class SignReader {
  constructor({ threshold = 0.6, keep = 0.45, rate = 12, hold = HOLD } = {}) {
    this.threshold = threshold;
    this.keep = keep;
    this.rate = rate;
    this.hold = hold;
    this.smoothed = {};
    this.current = null;
    this.progress = 0;
  }
  reset() {
    this.smoothed = {};
    this.current = null;
    this.progress = 0;
  }
  /**
   * @param {string|null} only 이 술식 하나만 본다(도전 — 비슷한 다른 인으로 새지 않게)
   * @returns {{id:string|null, progress:number, scores:object, raw:object}}
   */
  update(hands, face, dt, only = null) {
    const raw = scoreSigns(hands, face, this.current);
    if (only) for (const id of Object.keys(raw)) if (id !== only) raw[id] = 0;
    const k = Math.min(1, dt * this.rate);
    for (const [id, v] of Object.entries(raw)) this.smoothed[id] = (this.smoothed[id] || 0) + (v - (this.smoothed[id] || 0)) * k;
    let best = null, bestV = 0;
    for (const [id, v] of Object.entries(this.smoothed)) if (v > bestV) (best = id), (bestV = v);
    const keep = this.current && (this.smoothed[this.current] || 0) > this.keep && (best === this.current || bestV < this.threshold + 0.1);
    const cand = keep ? this.current : bestV > this.threshold ? best : null;
    this.lost = cand ? 0 : (this.lost || 0) + dt;
    if (cand && cand === this.current) this.progress = Math.min(1, this.progress + dt / (this.hold[cand] || 0.8));
    else if (cand) {
      this.current = cand;
      this.progress = dt / (this.hold[cand] || 0.8);
    } else if (!(this.progress > 0.25 && this.lost < 0.45)) {
      // 꽤 찼을 때 손이 잠깐 흔들리거나 가려지면 0.45초는 그대로 기다려 준다
      this.progress -= dt * 2.5;
      if (this.progress <= 0) {
        this.progress = 0;
        this.current = null;
      }
    }
    return { id: this.current, progress: Math.min(1, Math.max(0, this.progress)), scores: this.smoothed, raw, active: !!cand };
  }
}
