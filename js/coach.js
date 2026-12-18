// 할 일 알려 주기: 술식마다 무엇이 맞아야 하는지를 판정(signs.js)과 같은 규칙으로 적어 두고, 모자란 것을 한 줄로 말한다.
// 어느 손가락이 틀렸는지도 함께 돌려주어 화면의 손 위에 표시하게 한다. DOM 을 쓰지 않아 node 시험에서도 돈다.
// signs.js 의 규칙을 고치면 여기 RULES 도 함께 고칠 것(tests/coach.test.mjs 가 둘이 어긋나면 잡아 줌).
import { smooth, d2 } from './handmath.js';
import { spread, apart, outward, pinkyGap, veeAxis, gap } from './signs.js';

const NAME = { thumb: '엄지', index: '검지', middle: '중지', ring: '약지', pinky: '새끼손가락' };
const FOUR = ['index', 'middle', 'ring', 'pinky'];
const UP = '펴요', DOWN = '접어요';
const OK = 0.62; // 판정 문턱(0.6)보다 조금 높게 — 발동은 안 되는데 할 말도 없는 일이 없게
const near = (x, a, b) => 1 - smooth(a, b, x);
const far = (x, a, b) => smooth(a, b, x);
const dot = (p, q) => p.x * q.x + p.y * q.y;

// 맞아야 하는 것 하나: { v 맞은 정도 0~1, h 손, f 손가락, act 할 일 } 또는 { v, text 할 말, h, fingers 함께 표시할 손가락 }
// core: 이것도 안 되어 있으면 그 술식을 하는 중이 아닌 것 — 그냥 손바닥을 펴 보인 사람에게 다른 술식 이야기를 꺼내지 않게
const finger = (h, f, act, v = act === UP ? h.ext[f] : 1 - h.ext[f]) => ({ v, h, f, act });
const want = (h, up) => FOUR.map((f) => finger(h, f, up.includes(f) ? UP : DOWN));
const all = (h) => want(h, FOUR);
const fist = (h) => FOUR.map((f) => finger(h, f, DOWN, smooth(0.55, 0.8, 1 - h.ext[f])));
const open = (h) => ({ v: spread(h), text: '손가락을 모두 활짝 펴요', h, fingers: FOUR.filter((f) => h.ext[f] < 0.6) });
const say = (v, text, h = null) => ({ v, text, h });
const core = (part) => ({ ...part, core: true });
const level = (a, b, hs, lo, hi) => say(near(Math.abs(a.palm.y - b.palm.y) / hs, lo, hi), '두 손 높이를 맞춰요');
const mean = (parts) => parts.reduce((s, p) => s + p.v, 0) / parts.length;
const closest = (...ways) => ways.reduce((a, b) => (mean(b) > mean(a) ? b : a)); // 더 가까운 쪽 손 배치로 봄

// 한 손 술식은 두 손이 붙어 있으면 판정이 보지 않는다
const lone = (H, hs) => (H.length > 1 ? [say(gap(H[0], H[1], hs) < 2.6 ? 0 : 1, '한 손만 들어요')] : []);
const voidHand = (h) => [...want(h, ['index', 'middle']), say(Math.max(h.imTouch, h.cross), '검지와 중지를 꼬아요', h)];
const ringHand = (h, face) => [
  core(say(h.pinch, '엄지와 검지로 동그라미를 만들어요', h)),
  finger(h, 'middle', DOWN),
  finger(h, 'ring', DOWN),
  face ? say(near(d2(h.pinchPoint, face.mouth) / h.hsS, 1.2, 2.2), '손을 입 앞으로 가져가요', h) : say(0, '얼굴이 보이게 서요'),
];
const bow = (O, F, hs) => [...all(O), ...fist(F), say(far(d2(F.palm, O.wrist) / hs, 1.9, 2.6), '두 손을 더 벌려요'), level(O, F, hs, 1.6, 2.6)];
const grab = (G, O, hs) => [
  ...fist(G),
  say(near(O.fist, 0.7, 0.9), '잡힌 손은 펴요'),
  core(say(near(d2(G.palm, O.wrist) / hs, 0.8, 1.5), '쥔 손으로 다른 손의 손목을 잡아요')),
  say(1 - O.pinch, '엄지와 검지를 떼어요', O),
];
const cross = (S, T, hs) => [
  ...want(S, ['index', 'middle']),
  finger(T, 'index', UP),
  finger(T, 'middle', UP),
  ...['ring', 'pinky'].map((f) => finger(T, f, DOWN, 1 - smooth(0.8, 1, T.ext[f]))),
  say(near(Math.abs(dot(veeAxis(S), veeAxis(T))), 0.4, 0.7), '한 손은 세우고 한 손은 눕혀요'),
  say(near(d2(S.veeMid, T.veeMid) / hs, 0.8, 1.6), '세운 손가락 위에 십자로 겹쳐요'),
];

// hands 1 · 2: 그림에 나오는 손의 수. parts(손들, 손 크기, 얼굴) — 두 손이면 H[0] 이 화면 왼쪽 손
const RULES = {
  void: { hands: 1, parts: (H, hs) => [...lone(H, hs), ...closest(...H.map(voidHand))] },
  shrine: { hands: 2, parts: ([a, b], hs) => [...want(a, ['index', 'pinky']), ...want(b, ['index', 'pinky']), say(near(d2(a.tip.index, b.tip.index) / hs, 0.9, 1.8), '두 검지 끝을 맞대요')] },
  garden: {
    hands: 2,
    parts: ([a, b], hs) => [
      ...all(a), ...all(b), core(say(near(d2(a.tip.thumb, b.tip.thumb) / hs, 0.8, 1.7), '엄지끼리 걸어요')), level(a, b, hs, 1, 2), core(say(smooth(0.15, 0.45, outward(a, b)), '손가락을 양옆으로 벌려요')),
    ],
  },
  perfection: {
    hands: 2,
    parts: ([a, b], hs) => [
      open(a), open(b),
      ...[a, b].map((h) => say(smooth(0, 0.4, -h.dir.middle.y), '손끝이 위로 가게 들어요', h)),
      core(say(far(gap(a, b, hs), 2.2, 2.9), '두 손을 더 넓게 벌려요')),
      say(Math.max(Math.min(a.ext.thumb, b.ext.thumb), far(gap(a, b, hs), 3, 3.5)), '두 손을 더 넓게 벌려요'),
      level(a, b, hs, 1.8, 3),
    ],
  },
  love: {
    hands: 2,
    parts: ([a, b], hs) => [
      ...[a, b].flatMap((h) => ['index', 'middle', 'ring'].map((f) => finger(h, f, DOWN))),
      say(Math.max(a.ext.pinky, b.ext.pinky), '새끼손가락을 펴요'),
      say(near(pinkyGap(a, b) / hs, 0.6, 1.2), '새끼손가락끼리 걸어요'),
    ],
  },
  purple: { hands: 2, parts: ([a, b]) => [...want(a, ['index']), ...want(b, ['index'])] },
  fuga: { hands: 2, parts: ([a, b], hs) => closest(bow(a, b, hs), bow(b, a, hs)) },
  rasengan: {
    hands: 2,
    parts: ([a, b], hs) => {
      const [U, L] = a.palm.y < b.palm.y ? [a, b] : [b, a], dy = (L.palm.y - U.palm.y) / hs;
      return [
        ...all(L),
        say(near(U.fist, 0.7, 0.9), '위 손도 펴요'),
        core(say(near(Math.abs(L.palm.x - U.palm.x) / hs, 0.9, 1.6), '한 손을 다른 손 위로 가져가요')),
        say(far(dy, 0.6, 1.1), '위 손을 조금 더 들어요'),
        say(near(dy, 3.2, 4.2), '두 손을 더 가까이 모아요'),
        say(1 - apart(U, L), '손가락을 옆으로 눕혀요'),
      ];
    },
  },
  chidori: { hands: 2, parts: ([a, b], hs) => closest(grab(a, b, hs), grab(b, a, hs)) },
  clone: { hands: 2, parts: ([a, b], hs) => closest(cross(a, b, hs), cross(b, a, hs)) },
  fireball: {
    hands: 1,
    parts: (H, hs, face) => {
      const one = [...lone(H, hs), ...closest(...H.map((h) => ringHand(h, face)))];
      if (H.length < 2) return one;
      const [a, b] = H, up = (h) => say(smooth(0.4, 0.75, -veeAxis(h).y), '손끝이 위로 가게 세워요', h);
      const two = [...want(a, ['index', 'middle']), ...want(b, ['index', 'middle']), up(a), up(b), say(far(dot(veeAxis(a), veeAxis(b)), 0.6, 0.85), '두 손을 나란히 세워요'), say(near(gap(a, b, hs), 0.8, 1.5), '두 손을 붙여요')];
      return two.every((p) => p.v >= OK) ? two : one; // 안내 그림은 한 손 — 두 손으로 이미 맞게 했을 때만 그쪽
    },
  },
  swell: {
    hands: 2,
    parts: ([a, b], hs) => {
      const [U, D] = a.palm.y < b.palm.y ? [a, b] : [b, a];
      return [
        open(U), open(D),
        say(smooth(0.2, 0.6, D.dir.middle.y), '아래 손은 손끝이 아래로 가게 돌려요'),
        say(smooth(0.2, 0.6, -U.dir.middle.y), '위 손은 손끝이 위로 가게 세워요'),
        say(far((D.palm.y - U.palm.y) / hs, 0.3, 0.8), '한 손은 위, 한 손은 아래로 벌려요'),
        core(say(near(d2(U.wrist, D.wrist) / hs, 1, 1.8), '두 손목을 붙여요')),
      ];
    },
  },
};
export const handsOf = (id) => RULES[id].hands;

const seen = (hands) => hands.filter((h) => (h.score ?? 1) > 0.5);
const sizeOf = (H) => H.reduce((s, h) => s + h.hsS, 0) / H.length;

/** 모자란 것 가운데 맨 앞의 것을 한 줄로: 같은 손의 같은 할 일은 묶고, 두 손이 똑같이 틀렸으면 함께 말함 */
function tell(bad, H) {
  const first = bad[0], who = (h) => (H.length < 2 || !h ? '' : h === H[0] ? '왼쪽 손 ' : '오른쪽 손 ');
  if (!first.f) return who(first.h) + first.text;
  const of = (h) => bad.filter((p) => p.f && p.h === h && p.act === first.act).map((p) => p.f);
  const mine = of(first.h), other = H.find((h) => h !== first.h);
  const head = other && of(other).join() === mine.join() ? '두 손 ' : who(first.h);
  if (mine.length === 4) return `${head.trim() || '손'}을 ${first.act === UP ? '활짝 펴요' : '주먹 쥐어요'}`;
  const list = mine.map((f) => NAME[f]);
  return `${head}${list.join(', ')}${list.at(-1).endsWith('지') ? '를' : '을'} ${first.act}`;
}

const marksOf = (bad, hands) => bad.flatMap((p) => (p.f ? [{ i: hands.indexOf(p.h), f: p.f, act: p.act }] : (p.fingers || []).map((f) => ({ i: hands.indexOf(p.h), f, act: UP }))));
/** 표시하던 손가락 가운데 지금도 틀린 것만(고치면 글이 바뀌기 전에 표시부터 사라지게) */
export const stillWrong = (marks, hands) => marks.filter(({ i, f, act }) => hands[i] && (act === UP ? hands[i].ext[f] : 1 - hands[i].ext[f]) < OK);

/**
 * 이 술식을 맺으려면 지금 무엇을 하면 되는지. 다 맞으면 null
 * @returns {{id, text, marks:{i:number 몇 번째 손, f:string 손가락, act:string 할 일}[], far:boolean}|null} far 면 아직 많이 달라서, 낱낱이 고쳐 주기보다 어떻게 하는 손 모양인지부터 말해 주는 편이 나음
 */
export function nextStep(id, hands, face = null) {
  const H = seen(hands), two = RULES[id].hands === 2;
  if (!H.length) return { id, text: two ? '두 손을 카메라에 보여 주세요' : '손을 카메라에 보여 주세요', marks: [], far: false };
  if (two && H.length < 2) return { id, text: '다른 손도 카메라에 보이게 들어요', marks: [], far: false };
  const parts = RULES[id].parts(H, sizeOf(H), face), bad = parts.filter((p) => p.v < OK);
  return bad.length ? { id, text: tell(bad, H), marks: marksOf(bad, hands), far: bad.length / parts.length > 0.5 } : null;
}

/**
 * 정해진 술식 없이 손을 움직일 때(연습): 거의 맞는 술식이 있으면 그것과 할 말. 이미 맞거나 너무 멀면 null
 * @param {string|null} prefer 화면에서 권하고 있는 술식(비슷하게 가까우면 이것으로 봄)
 */
export function advise(hands, face = null, prefer = null) {
  const H = seen(hands).filter((h) => !h.covered);
  if (!H.length || H.every((h) => h.fist > 0.7) || H.every((h) => (h.raw[9].y - h.raw[0].y) / h.hsS > 0.5)) return null; // 주먹 · 늘어뜨린 손(손목이 위)은 쉬는 손
  const two = H.length >= 2, hs = sizeOf(H);
  let best = null;
  for (const [id, r] of Object.entries(RULES)) {
    if ((r.hands !== (two ? 2 : 1) && !(two && id === prefer)) || (id === 'fireball' && !face)) continue; // 권한 것이 한 손 술식이면 쉬는 손이 함께 보여도 봄
    const parts = r.parts(H, hs, face), bad = parts.filter((p) => p.v < OK);
    if (!bad.length) return null; // 다 맞음 — 판정이 맡음
    if (!two && bad.length > 1 && bad.some((p) => !p.f)) continue; // 한 손: 손가락도 모양도 틀리면 다른 걸 하는 중
    if (id !== prefer && bad.some((p) => p.core)) continue;
    const share = bad.length / parts.length, rank = share - (id === prefer ? 0.15 : 0);
    if (bad.length <= (two ? 3 : 2) && share <= 0.4 && (!best || rank < best.rank)) best = { id, rank, text: tell(bad, H), marks: marksOf(bad, hands), far: false };
  }
  return best;
}

/** 말이 깜빡이지 않게: 같은 말이 wait 초 이어져야 바꾸고, 한 번 나온 말은 조금은 둔다. now 면 바로 바꿈 */
export class Steady {
  constructor(stay = 0.7) {
    this.stay = stay;
    this.reset();
  }
  reset() {
    Object.assign(this, { shown: null, next: null, t: 0, age: 0 });
  }
  /** @param {{kind:string, text:string, wait?:number, now?:boolean}|null} m */
  update(m, dt) {
    const key = (x) => (x ? x.kind + x.text : '');
    this.age += dt;
    if (key(m) === key(this.shown)) {
      this.shown = m; // 같은 말이면 차오르는 정도 같은 것만 새로
      this.next = null;
      return this.shown;
    }
    if (this.next !== key(m)) (this.next = key(m)), (this.t = 0);
    this.t += dt;
    if (m?.now || (this.t >= (m?.wait ?? 0.2) && (!this.shown || this.age >= this.stay))) Object.assign(this, { shown: m, next: null, age: 0 });
    return this.shown;
  }
}
