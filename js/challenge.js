// 기록 도전: 기술 5개를 한 장씩 내고, 손 모양을 완성할 때까지 걸린 시간만 더한다(기술이 펼쳐지는 동안은 시계가 멈춤).
// DOM 을 쓰지 않아 node 시험에서도 돈다.

export const PRACTICE_SEC = 90; // 도전 앞의 연습 시간
export const LIMIT_SEC = 20; // 한 장에 쓸 수 있는 시간(못 맺으면 이만큼으로 치고 다음 장)

// 도전에 나오는 기술. 부스 컴퓨터에서 잘 안 잡히는 것은 여기서 빼면 도전에만 안 나온다(연습에는 그대로 있음).
export const LEVELS = {
  easy: ['void', 'perfection', 'purple', 'fuga'],
  normal: ['shrine', 'rasengan', 'chidori', 'fireball'],
  hard: ['garden', 'love', 'clone', 'swell'],
};
// 연습에서 권하는 차례(쉬운 것부터) — 도전에서 뺀 것은 권하지도 않는다
export const PICKS = ['purple', 'void', 'fuga', 'perfection', 'shrine', 'rasengan', 'fireball', 'chidori', 'clone', 'love', 'garden', 'swell'].filter((id) => Object.values(LEVELS).flat().includes(id));
const PLAN = ['easy', 'easy', 'normal', 'normal', 'hard']; // 쉬운 것부터

/** 사람마다 다르게 5개(모두 같은 문제면 뒤에서 구경한 사람이 유리해서) */
export function drawFive(rand = Math.random) {
  const left = Object.fromEntries(Object.entries(LEVELS).map(([k, v]) => [k, [...v]]));
  return PLAN.map((k) => left[k].splice(Math.floor(rand() * left[k].length), 1)[0]);
}

export const secText = (s) => s.toFixed(2);

export class Challenge {
  constructor(ids = drawFive()) {
    this.ids = ids;
    this.times = []; // 끝난 장마다 걸린 시간(초)
    this.missed = []; // 시간 안에 못 맺은 장 번호
    this.t = 0; // 나와 있는 장에서 흐른 시간
    this.open = false; // 장이 나와 있어 시계가 가는 중인지
  }
  get target() {
    return this.ids[this.times.length] ?? null;
  }
  get done() {
    return this.times.length === this.ids.length;
  }
  get total() {
    return this.times.reduce((a, b) => a + b, 0) + (this.open ? this.t : 0);
  }
  /** 다음 장을 냄 — 이 순간부터 시계가 감 */
  show() {
    if (this.done) return;
    this.t = 0;
    this.open = true;
  }
  /** @returns {boolean} 시간이 다 돼 이 장이 넘어갔는지 */
  tick(dt) {
    if (!this.open) return false;
    this.t += dt;
    if (this.t < LIMIT_SEC) return false;
    this.t = LIMIT_SEC;
    this.missed.push(this.times.length);
    this.pass();
    return true;
  }
  /** 손 모양 완성 — 시계를 멈추고 이 장의 시간을 적음 */
  pass() {
    if (!this.open) return;
    this.open = false;
    this.times.push(this.t);
  }
}
