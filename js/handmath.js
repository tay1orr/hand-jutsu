// 손 관절 21점에서 손 모양 특징을 뽑는다. 브라우저와 node(시험) 둘 다에서 돈다(DOM 안 씀).
//
// 관절 번호(미디어파이프): 0 손목 · 엄지 1~4 · 검지 5~8 · 중지 9~12 · 약지 13~16 · 새끼 17~20
// (각 손가락은 뿌리(MCP) · 가운데(PIP) · 끝 앞(DIP) · 끝 순서)

export const FINGERS = {
  index: [5, 6, 7, 8],
  middle: [9, 10, 11, 12],
  ring: [13, 14, 15, 16],
  pinky: [17, 18, 19, 20],
};

// 안내 그림 · 손 점 보기에서 이어 그리는 뼈
export const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: (a.z || 0) - (b.z || 0) });
const len = (v) => Math.hypot(v.x, v.y, v.z || 0);
const dist = (a, b) => len(sub(a, b));
const dot = (a, b) => a.x * b.x + a.y * b.y + (a.z || 0) * (b.z || 0);
const unit = (v) => {
  const l = len(v) || 1;
  return { x: v.x / l, y: v.y / l, z: (v.z || 0) / l };
};

/** 부드러운 문턱: x 가 a 이하면 0, b 이상이면 1 */
export const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 화면 두 점 거리(px) */
export const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * 손가락이 펴진 정도 0~1. 세계 좌표(미터)로 잰다 — 손이 카메라 쪽으로 기울어도 덜 흔들린다.
 * 곧게 뻗었는지(마디가 덜 굽음)와 손바닥과 같은 쪽으로 뻗었는지(뿌리에서 접히지 않음)를 함께 본다.
 */
export function fingerExtended(w, [m, p, d, t]) {
  const seg = dist(w[m], w[p]) + dist(w[p], w[d]) + dist(w[d], w[t]);
  const straight = dist(w[m], w[t]) / (seg || 1);
  const cosA = dot(unit(sub(w[m], w[0])), unit(sub(w[t], w[m])));
  return smooth(0.7, 0.9, straight) * smooth(0.15, 0.65, cosA);
}

/** 엄지가 펴진 정도 0~1: 끝이 검지 뿌리에서 멀고 곧음 */
export function thumbExtended(w) {
  const hs = dist(w[0], w[9]) || 1;
  const away = dist(w[4], w[5]) / hs;
  const seg = dist(w[2], w[3]) + dist(w[3], w[4]);
  const straight = dist(w[2], w[4]) / (seg || 1);
  return smooth(0.4, 0.75, away) * smooth(0.8, 0.95, straight);
}

function avg(pts, idx) {
  let x = 0, y = 0;
  for (const i of idx) { x += pts[i].x; y += pts[i].y; }
  return { x: x / idx.length, y: y / idx.length };
}

function dir2(from, to) {
  const x = to.x - from.x, y = to.y - from.y;
  const l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
}

/**
 * 손 하나를 설명한다.
 * @param {{n:{x,y,z}[], w:{x,y,z}[], side:string, score:number}} hand  n: 정규화 영상 좌표 · w: 세계 좌표(미터)
 * @param {(pt:{x,y,z})=>{x,y}} toScreen  정규화 영상 좌표 → 화면 px(거울 · 꽉 채우기 반영)
 * @param {{x,y}[]} [smoothed]  화면 px 로 이미 부드럽게 한 점(그리기용). 없으면 toScreen 결과를 쓴다.
 */
export function describeHand(hand, toScreen, smoothed) {
  const { n, w } = hand;
  const raw = n.map(toScreen);
  const p = smoothed || raw;
  const hsS = d2(raw[0], raw[9]) || 1; // 손 크기(px): 손목 ~ 중지 뿌리
  const hsW = dist(w[0], w[9]) || 1; // 손 크기(m)
  const ext = { thumb: thumbExtended(w) };
  for (const [k, f] of Object.entries(FINGERS)) ext[k] = fingerExtended(w, f);
  const four = [ext.index, ext.middle, ext.ring, ext.pinky];
  // 집게: 엄지 끝과 검지 끝이 맞닿음. 주먹에서도 엄지가 검지에 닿으므로,
  // 검지 끝이 중지 끝과 떨어져 있고(주먹은 붙어 있음) 뿌리에서도 떨어져 있을 때만(인식기 실측으로 정한 문턱)
  const pinch =
    (1 - smooth(0.3, 0.5, dist(w[4], w[8]) / hsW)) * smooth(0.22, 0.31, dist(w[8], w[12]) / hsW) * smooth(0.46, 0.6, dist(w[8], w[5]) / hsW);
  const imTouch = 1 - smooth(0.2, 0.42, dist(w[8], w[12]) / hsW);
  // 꼬임: 뿌리에서는 검지가 엄지 쪽에 있는데 끝에서는 자리가 겹치거나 바뀜(브이 · 나란히 편 손은 0)
  const lat = unit(sub(w[5], w[17]));
  const cross = 1 - smooth(0.02, 0.18, dot(sub(w[8], w[12]), lat) / hsW);
  const curl = 1 - four.reduce((a, b) => a + b, 0) / 4;
  const fist = Math.min(...four.map((e) => 1 - e));
  const flat = Math.min(...four); // 네 손가락이 다 펴짐(엄지는 안 봄)
  const open = Math.min(flat, Math.max(ext.thumb, 0.5));
  const dir = {};
  for (const [k, [m, , , t]] of Object.entries(FINGERS)) dir[k] = dir2(raw[m], raw[t]);
  return {
    side: hand.side,
    score: hand.score,
    n,
    w,
    raw,
    p,
    hsS,
    hsW,
    ext,
    pinch,
    imTouch,
    cross,
    curl,
    fist,
    flat,
    open,
    dir,
    palm: avg(raw, [0, 5, 9, 13, 17]),
    wrist: raw[0],
    tip: { thumb: raw[4], index: raw[8], middle: raw[12], ring: raw[16], pinky: raw[20] },
    pinchPoint: { x: (raw[4].x + raw[8].x) / 2, y: (raw[4].y + raw[8].y) / 2 },
    // 검지 · 중지 가운데(십자 · 호랑이 인에서 두 손이 겹치는 곳)
    veeMid: avg(raw, [6, 7, 10, 11]),
  };
}

/**
 * 정규화 영상 좌표 → 화면 px. 영상을 화면에 꽉 채우고(넘치는 쪽은 잘림) 거울처럼 뒤집어 보여 준다.
 */
export function makeCoverMapper(videoW, videoH, screenW, screenH, mirror = true) {
  const s = Math.max(screenW / videoW, screenH / videoH);
  const ox = (screenW - videoW * s) / 2;
  const oy = (screenH - videoH * s) / 2;
  const map = (pt) => ({ x: ox + (mirror ? 1 - pt.x : pt.x) * videoW * s, y: oy + pt.y * videoH * s });
  map.scale = s;
  map.ox = ox;
  map.oy = oy;
  map.mirror = mirror;
  return map;
}

/**
 * 1€ 거르개: 느리게 움직일 때는 떨림을 많이 거르고, 빠르게 움직일 때는 덜 늦게 따라간다.
 * (Casiez 외, 2012)
 */
export class OneEuro {
  constructor(minCutoff = 1.4, beta = 0.012, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.x = null;
    this.dx = 0;
  }
  static alpha(cutoff, dt) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }
  filter(value, dt) {
    if (this.x === null || !(dt > 0)) {
      this.x = value;
      this.dx = 0;
      return value;
    }
    const dx = (value - this.x) / dt;
    this.dx += OneEuro.alpha(this.dCutoff, dt) * (dx - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += OneEuro.alpha(cutoff, dt) * (value - this.x);
    return this.x;
  }
  reset() {
    this.x = null;
    this.dx = 0;
  }
}
