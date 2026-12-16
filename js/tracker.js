// 손 이어 따라가기. 인식기는 초당 15~30번 답하고 화면은 60번이라 그 사이를 이어 준다(DOM 안 씀 — node 시험에서도 돈다).
// - 손은 왼손 · 오른손 이름이 아니라 자리로 이어 붙인다(두 손이 겹치면 이름이 자주 뒤바뀜).
// - 두 손이 가까이 모이다 한쪽이 안 보이면 가려진 것으로 보고, 마지막 모양을 잠깐 붙들어 둔다(새끼 걸기 · 십자 인 등).

import { describeHand } from './handmath.js';

const LOST = 0.25; // 그냥 안 보이게 된 손을 남겨 두는 시간(초) — 손을 드문드문 읽는 컴퓨터에서는 읽는 간격에 맞춰 늘어남
const COVERED = 1.3; // 다른 손에 가려졌다고 볼 때 남겨 두는 시간
const BOTH = 0.6; // 두 손이 겹친 채 함께 안 보이게 됐을 때

const wristGap = (a, b) => Math.hypot(a.n[0].x - b.n[0].x, (a.n[0].y - b.n[0].y) * 0.5625);
const copy = (pts) => pts.map((p) => ({ x: p.x, y: p.y, z: p.z || 0 }));
const palmOf = (n) => ({ x: (n[0].x + n[5].x + n[9].x + n[17].x) / 4, y: (n[0].y + n[5].y + n[9].y + n[17].y) / 4 });
const sizeOf = (n) => Math.hypot(n[0].x - n[9].x, (n[0].y - n[9].y) * 0.5625);

export class HandTracker {
  constructor({ lost = LOST, covered = COVERED, both = BOTH } = {}) {
    Object.assign(this, { lost, covered, both, base: lost, gap: 0, last: null });
    this.slots = [];
  }

  reset() {
    this.slots = [];
  }

  /** 새 인식 결과를 앞의 손과 짝지음: 손목이 가까운 것끼리 */
  take(raw, now) {
    // 손 읽는 간격(초)을 재어, 다음 결과가 오기도 전에 손이 사라진 것으로 치지 않게(멀리 벌린 두 손이 계속 끊기던 까닭)
    if (this.last !== null) this.gap += (Math.min(1, now - this.last) - this.gap) * 0.4;
    this.last = now;
    this.lost = Math.min(1, Math.max(this.base, this.gap * 1.8));
    const free = [...this.slots];
    const pairs = [];
    for (const h of raw) for (const s of free) pairs.push({ h, s, d: wristGap(h, s.target) });
    pairs.sort((a, b) => a.d - b.d);
    const usedH = new Set(), usedS = new Set();
    for (const { h, s, d } of pairs) {
      if (usedH.has(h) || usedS.has(s) || d > 0.3) continue;
      usedH.add(h);
      usedS.add(s);
      s.speed = d / Math.max(0.016, now - s.seen);
      s.target = h;
      s.seen = now;
      s.score = h.score;
      // 왼손 · 오른손 이름은 여러 번 본 쪽을 따름
      s.right = Math.max(-3, Math.min(3, s.right + (h.side === 'Right' ? 1 : -1)));
    }
    for (const h of raw) if (!usedH.has(h)) this.slots.push({ n: copy(h.n), w: copy(h.w), target: h, right: h.side === 'Right' ? 1 : -1, score: h.score, seen: now, speed: 0, close: false });
    // 두 손이 다 보일 때 얼마나 가까운지 적어 둠(나중에 하나가 안 보이면 가려진 것인지 판단)
    const here = this.slots.filter((s) => s.seen === now);
    if (here.length === 2) {
      const [a, b] = here.map((s) => s.target.n);
      const pa = palmOf(a), pb = palmOf(b);
      const close = Math.hypot(pa.x - pb.x, (pa.y - pb.y) * 0.5625) < 3.2 * ((sizeOf(a) + sizeOf(b)) / 2);
      for (const s of here) s.close = close;
    } else if (here.length === 1 && !this.slots.some((s) => s !== here[0] && s.close)) here[0].close = false;
  }

  /**
   * @param raw 인식 결과 [{n, w, side, score}] · fresh 이번에 새로 온 결과인지 · now 엔진 시각(초) · dt · map 화면 좌표로 바꾸는 함수
   * @returns 손 특징 목록(화면 왼쪽부터). covered 가 true 면 지금은 가려져 마지막 모양을 붙들고 있는 손
   */
  update(raw, fresh, now, dt, map) {
    if (fresh) this.take(raw, now);
    const visible = this.slots.filter((s) => now - s.seen <= this.lost);
    this.slots = this.slots.filter((s) => {
      const gone = now - s.seen;
      if (gone <= this.lost) return true;
      if (!s.close) return false;
      return gone <= (visible.length ? this.covered : this.both);
    });
    const out = [];
    for (const s of this.slots) {
      const fast = Math.min(1, s.speed / 1.2); // 빠르게 움직이면 바로 따라가고, 느리면 떨림을 많이 거름
      const k = dt > 0 ? 1 - Math.exp(-dt / (0.055 - 0.037 * fast)) : 1;
      for (let i = 0; i < 21; i++)
        for (const [cur, to] of [[s.n[i], s.target.n[i]], [s.w[i], s.target.w[i]]]) {
          cur.x += (to.x - cur.x) * k;
          cur.y += (to.y - cur.y) * k;
          cur.z += ((to.z || 0) - cur.z) * k;
        }
      const f = describeHand({ n: s.n, w: s.w, side: s.right >= 0 ? 'Right' : 'Left', score: s.score }, map);
      f.covered = now - s.seen > this.lost;
      out.push(f);
    }
    return out.sort((a, b) => a.palm.x - b.palm.x).slice(0, 2);
  }
}
