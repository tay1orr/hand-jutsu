// 손끝 술식 순위. 기록은 먼저 이 브라우저에 담고(인터넷이 끊겨도 안 사라지게), 점수 시트가 이어져 있으면 시트로 보낸다.
// 시트 주소와 쓰기 열쇠는 공개 저장소에 없다 — 바탕화면 여는 파일이 실어 와 이 브라우저에만 남는다.

const MINE = 'jutsu-records-v1'; // 이 컴퓨터에서 세운 기록 [{id, name, value, extra, at, sent}]
const LINK = 'jutsu-sheet-v1'; // 점수 시트 {url, key}
const SEEN = 'jutsu-board-v1'; // 시트에서 마지막으로 읽은 순위 [{name, value}]
const GAME = 'jutsu';
const WAIT = 15000; // 시트가 답할 때까지 기다리는 시간(ms)

export const cleanName = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 10);

/** 별명마다 가장 빠른 기록 하나, 빠른 차례로(같으면 먼저 세운 사람이 위) */
export function rankOf(list) {
  const best = new Map();
  list.forEach((r, i) => {
    const k = r.name.toLowerCase(), old = best.get(k);
    if (!old || r.value < old.value) best.set(k, { name: r.name, value: r.value, i });
  });
  return [...best.values()].sort((a, b) => a.value - b.value || a.i - b.i).map(({ name, value }) => ({ name, value }));
}

/** 방금 세운 기록이 몇 등인지 · 바로 위와 아래 사람 */
export function placeOf(board, value) {
  const at = board.filter((r) => r.value <= value).length;
  return { rank: at + 1, above: board[at - 1] || null, below: board[at] || null };
}

export class Records {
  constructor({ store = globalThis.localStorage, net = (...a) => fetch(...a) } = {}) {
    Object.assign(this, { store, net, busy: null });
    this.mine = this.read(MINE, []);
    this.link = this.read(LINK, null);
    this.seen = this.read(SEEN, null);
  }

  read(k, none) {
    try {
      return JSON.parse(this.store.getItem(k)) ?? none;
    } catch {
      return none;
    }
  }

  write(k, v) {
    try {
      this.store.setItem(k, JSON.stringify(v));
    } catch (e) {
      console.warn('기록을 담지 못함', e);
    }
  }

  setLink(link) {
    if (!link?.url || !link?.key) return;
    if (this.link?.url !== link.url) this.write(SEEN, (this.seen = null));
    this.write(LINK, (this.link = { url: link.url, key: link.key }));
  }

  /** 지금 순위: 시트를 읽은 적이 있으면 시트 + 아직 못 보낸 것, 아니면 이 컴퓨터의 기록 */
  board() {
    return rankOf(this.link && this.seen ? [...this.seen, ...this.mine.filter((r) => !r.sent)] : this.mine);
  }

  add({ name, value, extra = '' }) {
    const r = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, name: cleanName(name), value: Math.round(value * 100) / 100, extra, at: Date.now(), sent: false };
    this.mine.push(r);
    this.write(MINE, this.mine);
    return r;
  }

  async ask(body) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), WAIT);
    try {
      const r = await this.net(body ? this.link.url : `${this.link.url}?game=${GAME}`, body ? { method: 'POST', body: JSON.stringify(body), signal: stop.signal } : { signal: stop.signal });
      return await r.json();
    } finally {
      clearTimeout(t);
    }
  }

  /** 못 보낸 기록을 보내고 순위를 새로 읽는다. 겹쳐 부르면 앞의 것을 함께 기다림. 돌려주는 값: 시트와 이어졌는지 */
  sync() {
    if (!this.link) return Promise.resolve(false);
    return (this.busy ||= this.run().finally(() => (this.busy = null)));
  }

  async run() {
    try {
      let got = null;
      for (const r of this.mine.filter((x) => !x.sent)) {
        const a = await this.ask({ key: this.link.key, game: GAME, name: r.name, value: r.value, extra: r.extra, id: r.id });
        if (!a.ok) throw new Error('시트가 받지 않음: ' + a.error);
        r.sent = true;
        this.write(MINE, this.mine);
        got = a;
      }
      got ||= await this.ask();
      if (!got.ok) throw new Error('순위를 읽지 못함: ' + got.error);
      this.write(SEEN, (this.seen = got.games[0].rows.map(({ name, value }) => ({ name, value }))));
      return true;
    } catch (e) {
      console.warn('점수 시트와 잇지 못함(기록은 이 컴퓨터에 남아 있고 나중에 다시 보냄)', e);
      return false;
    }
  }
}
