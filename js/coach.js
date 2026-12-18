// 손가락 도움말: 손 모양이 거의 맞는데 몇 가지가 모자라면, 어느 손가락을 어떻게 할지 한 줄로 알려 준다.
// 판정(signs.js)과 따로 둔다 — 여기 값은 글을 고르는 데만 쓰고 발동에는 상관없다. DOM 을 쓰지 않아 node 시험에서도 돈다.
import { smooth, d2 } from './handmath.js';

const NAME = { thumb: '엄지', index: '검지', middle: '중지', ring: '약지', pinky: '새끼손가락' };
const FOUR = ['index', 'middle', 'ring', 'pinky'];
const near = (x, a, b) => 1 - smooth(a, b, x);
const far = (x, a, b) => smooth(a, b, x);

// 손가락 하나: [맞은 정도, 손, 손가락, 할 일]
const want = (h, up) => FOUR.map((f) => (up.includes(f) ? [h.ext[f], h, f, '펴요'] : [1 - h.ext[f], h, f, '접어요']));
const all = (h) => want(h, FOUR);
// 손가락이 아닌 것: [맞은 정도, 할 말]
const say = (v, text) => [v, text];
const axis = (h) => Math.atan2(h.dir.index.y + h.dir.middle.y, h.dir.index.x + h.dir.middle.x);
const tipGap = (a, b, f, hs) => d2(a.tip[f], b.tip[f]) / hs;
const palmGap = (a, b, hs) => d2(a.palm, b.palm) / hs;

// 술식마다 무엇이 맞아야 하는지. 두 손이면 a 가 화면 왼쪽 손
const ONE = {
  void: (h) => [...want(h, ['index', 'middle']), say(Math.max(h.imTouch, h.cross), '검지와 중지를 꼬아요')],
};
const TWO = {
  shrine: (a, b, hs) => [...want(a, ['index', 'pinky']), ...want(b, ['index', 'pinky']), say(near(tipGap(a, b, 'index', hs), 0.9, 1.8), '두 검지 끝을 맞대요')],
  garden: (a, b, hs) => [...all(a), ...all(b), say(near(tipGap(a, b, 'thumb', hs), 0.8, 1.7), '엄지끼리 걸어요'), say(smooth(0.1, 0.4, Math.min(-a.dir.middle.x, b.dir.middle.x)), '손가락을 양옆으로 뻗어요')],
  perfection: (a, b, hs) => [...all(a), ...all(b), say(far(palmGap(a, b, hs), 2.2, 2.9), '두 손을 더 넓게 벌려요'), say(smooth(0, 0.4, Math.min(-a.dir.middle.y, -b.dir.middle.y)), '손가락을 위로 세워요')],
  love: (a, b, hs) => [...want(a, ['pinky']), ...want(b, ['pinky']), say(near(tipGap(a, b, 'pinky', hs), 0.6, 1.2), '새끼손가락끼리 걸어요')],
  purple: (a, b) => [...want(a, ['index']), ...want(b, ['index'])],
  fuga: (a, b, hs) => {
    const [open, fist] = a.flat >= b.flat ? [a, b] : [b, a];
    return [...all(open), ...want(fist, []), say(far(d2(fist.palm, open.wrist) / hs, 1.9, 2.6), '두 손을 더 벌려요')];
  },
  swell: (a, b, hs) => {
    const [u, d] = a.palm.y < b.palm.y ? [a, b] : [b, a];
    return [...all(a), ...all(b), say(smooth(0.2, 0.6, d.dir.middle.y), '아래 손은 손가락을 아래로 돌려요'), say(smooth(0.2, 0.6, -u.dir.middle.y), '위 손은 손가락을 위로 세워요'), say(near(d2(u.wrist, d.wrist) / hs, 1, 1.8), '두 손목을 붙여요')];
  },
  clone: (a, b, hs) => [...want(a, ['index', 'middle']), ...want(b, ['index', 'middle']), say(near(Math.abs(Math.cos(axis(a) - axis(b))), 0.4, 0.7), '한 손은 세우고 한 손은 눕혀 십자로 만들어요'), say(near(d2(a.veeMid, b.veeMid) / hs, 0.8, 1.6), '두 손을 더 가까이 겹쳐요')],
};

/** 모자란 것을 한 줄로: 같은 손 · 같은 할 일은 묶는다 */
function line(parts, two, left) {
  const bad = parts.filter(([v]) => v < 0.5);
  const other = bad.find((p) => p.length === 2);
  const first = bad.find((p) => p.length === 4);
  if (!first) return other[1];
  const [, h, , act] = first;
  const list = bad.filter((p) => p[1] === h && p[3] === act).map((p) => NAME[p[2]]);
  const last = list[list.length - 1], josa = last.endsWith('지') ? '를' : '을';
  const who = two ? (h === left ? '왼쪽 손 ' : '오른쪽 손 ') : '';
  return who + list.join(', ') + josa + ' ' + act;
}

/** 가장 가까운 술식 하나와 할 말. 이미 맞거나 너무 멀면 null · only 를 주면 그 술식에 대해서만 */
export function advise(hands, only = null) {
  const H = hands.filter((h) => (h.score ?? 1) > 0.5 && !h.covered);
  if (!H.length || H.every((h) => h.fist > 0.7) || H.every((h) => (h.raw[9].y - h.raw[0].y) / h.hsS > 0.5)) return null; // 주먹 · 늘어뜨린 손(손목이 위)은 쉬는 손
  const two = H.length >= 2, hs = H.reduce((s, h) => s + h.hsS, 0) / H.length;
  let best = null;
  for (const [id, f] of Object.entries(two ? TWO : ONE)) {
    if (only && id !== only) continue;
    const parts = two ? f(H[0], H[1], hs) : f(H[0]);
    const bad = parts.filter(([v]) => v < 0.5).length, part = bad / parts.length;
    if (!bad) return null; // 다 맞음 — 판정이 맡음
    if (!two && bad > 1 && parts.some((q) => q.length === 2 && q[0] < 0.5)) continue; // 한 손: 손가락도 모양도 틀리면 다른 걸 하는 중
    if (bad <= (two ? 3 : 2) && part <= 0.4 && (!best || part < best.part)) best = { id, part, text: line(parts, two, H[0]) };
  }
  return best && { id: best.id, text: best.text };
}

/** 손이 멈춘 채 같은 말이 이어질 때만 내보낸다(손을 움직이는 동안 글이 깜빡이지 않게) */
export class Coach {
  constructor({ wait = 0.9, stay = 0.6 } = {}) {
    Object.assign(this, { wait, stay, key: null, t: 0, off: 0, shown: null, at: null });
  }
  update(hands, dt, quiet, only = null) {
    const now = quiet ? null : advise(hands, only);
    const c = hands.length ? { x: hands[0].palm.x, y: hands[0].palm.y, s: hands[0].hsS } : null;
    const speed = c && this.at ? Math.hypot(c.x - this.at.x, c.y - this.at.y) / c.s / Math.max(dt, 0.004) : 0;
    this.at = c;
    const key = now && speed < 1.2 ? now.id + now.text : null;
    this.t = key && key === this.key ? this.t + dt : 0;
    this.key = key;
    if (key && this.t >= this.wait) (this.shown = now), (this.off = 0);
    else if (!now || now.id + now.text !== (this.shown && this.shown.id + this.shown.text)) {
      this.off += dt;
      if (quiet || this.off > this.stay) this.shown = null;
    }
    return this.shown;
  }
}
