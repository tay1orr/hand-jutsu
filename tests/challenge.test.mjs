// 기록 도전 · 순위 시험: 문제가 고르게 나오는지, 시계가 손 모양을 만들 때만 가는지, 순위와 시트 보내기가 맞는지
import test from 'node:test';
import assert from 'node:assert/strict';
import { Challenge, drawFive, LEVELS, LIMIT_SEC } from '../js/challenge.js';
import { Records, rankOf, placeOf, cleanName } from '../js/records.js';
import { TECHNIQUES } from '../js/techniques.js';

test('도전에 나오는 기술은 모두 있는 기술이고 겹치지 않음', () => {
  const all = Object.values(LEVELS).flat();
  assert.equal(new Set(all).size, all.length);
  for (const id of all) assert.ok(TECHNIQUES.some((t) => t.id === id), id);
});

test('쉬운 것 2 · 보통 2 · 어려운 것 1 이 겹치지 않게, 사람마다 다르게', () => {
  const seen = new Set(), used = new Set();
  for (let i = 0; i < 500; i++) {
    const five = drawFive();
    assert.equal(new Set(five).size, 5);
    assert.deepEqual(five.map((id) => Object.keys(LEVELS).find((k) => LEVELS[k].includes(id))), ['easy', 'easy', 'normal', 'normal', 'hard']);
    seen.add(five.join());
    five.forEach((id) => used.add(id));
  }
  assert.ok(seen.size > 100, '같은 문제가 너무 자주 나옴');
  assert.equal(used.size, Object.values(LEVELS).flat().length, '안 나오는 기술이 있음');
});

test('시계는 장이 나와 있을 때만 간다(기술이 펼쳐지는 동안은 멈춤)', () => {
  const c = new Challenge(['void', 'purple']);
  c.tick(5);
  assert.equal(c.total, 0, '아직 장이 안 나왔는데 시계가 감');
  c.show();
  c.tick(2);
  c.tick(1.5);
  assert.equal(c.total, 3.5);
  c.pass();
  c.tick(4);
  c.pass();
  assert.deepEqual(c.times, [3.5], '펼쳐지는 동안 시간이 더해지거나 두 번 넘어감');
  assert.equal(c.target, 'purple');
  c.show();
  c.tick(1);
  c.pass();
  assert.ok(c.done && c.target === null);
  c.show();
  c.tick(9);
  assert.equal(c.total, 4.5, '다 끝난 뒤에는 시계가 안 감');
});

test('한 장을 20초 안에 못 맺으면 20초로 치고 넘어간다', () => {
  const c = new Challenge(['void', 'purple']);
  c.show();
  let over = 0;
  for (let i = 0; i < 1000; i++) over += c.tick(0.03);
  assert.equal(over, 1);
  assert.deepEqual(c.times, [LIMIT_SEC]);
  assert.deepEqual(c.missed, [0]);
});

test('순위: 별명마다 가장 빠른 기록 하나 · 같으면 먼저 세운 사람', () => {
  const r = rankOf([{ name: '하늘', value: 21 }, { name: '바다', value: 18.4 }, { name: '하늘', value: 17.9 }, { name: '구름', value: 18.4 }]);
  assert.deepEqual(r, [{ name: '하늘', value: 17.9 }, { name: '바다', value: 18.4 }, { name: '구름', value: 18.4 }]);
  assert.deepEqual(placeOf(r, 18), { rank: 2, above: r[0], below: r[1] });
  assert.deepEqual(placeOf([], 18), { rank: 1, above: null, below: null });
  assert.equal(placeOf(r, 17.9).rank, 2, '같은 기록이면 먼저 세운 사람이 위');
  assert.equal(cleanName('  긴   별명은 열 글자까지만  '), '긴 별명은 열 글자');
});

const memory = () => {
  const m = {};
  return { getItem: (k) => m[k] ?? null, setItem: (k, v) => (m[k] = v) };
};
/** 흉내 낸 점수 시트 */
function sheet() {
  const s = { rows: [], ids: new Set(), down: false, calls: 0 };
  s.net = async (url, o) => {
    s.calls++;
    if (s.down) throw new TypeError('인터넷 끊김');
    if (o.method === 'POST') {
      const q = JSON.parse(o.body);
      if (q.key !== '열쇠') return { json: async () => ({ ok: false, error: 'key' }) };
      if (!s.ids.has(q.id)) s.rows.push({ name: q.name, value: q.value });
      s.ids.add(q.id);
    }
    return { json: async () => ({ ok: true, games: [{ rows: rankOf(s.rows) }] }) };
  };
  return s;
}

test('시트가 없어도 이 컴퓨터에 남고, 다시 열어도 그대로', () => {
  const store = memory();
  const a = new Records({ store });
  a.add({ name: '하늘', value: 18.424 });
  assert.deepEqual(new Records({ store }).board(), [{ name: '하늘', value: 18.42 }]);
});

test('인터넷이 끊기면 담아 두었다가 다시 보냄 · 한 번만 적힘', async () => {
  const s = sheet(), store = memory();
  const r = new Records({ store, net: s.net });
  r.setLink({ url: 'https://example.test/x', key: '열쇠' });
  s.rows.push({ name: '먼저', value: 15 });
  assert.equal(await r.sync(), true);
  s.down = true;
  r.add({ name: '하늘', value: 18.4 });
  assert.equal(await r.sync(), false);
  assert.deepEqual(r.board().map((x) => x.name), ['먼저', '하늘'], '끊겨 있어도 순위에는 보임');
  s.down = false;
  const again = new Records({ store, net: s.net }); // 껐다 켬
  await Promise.all([again.sync(), again.sync(), again.sync()]);
  assert.equal(s.rows.filter((x) => x.name === '하늘').length, 1);
  assert.ok(again.mine.every((x) => x.sent));
});

test('시트에서 지운 기록은 순위에서도 빠짐', async () => {
  const s = sheet();
  const r = new Records({ store: memory(), net: s.net });
  r.setLink({ url: 'https://example.test/x', key: '열쇠' });
  r.add({ name: '이상한말', value: 9 });
  await r.sync();
  s.rows = [];
  await r.sync();
  assert.deepEqual(r.board(), []);
});

test('열쇠가 틀리면 기록은 이 컴퓨터에 남아 있음', async () => {
  const s = sheet();
  const r = new Records({ store: memory(), net: s.net });
  r.setLink({ url: 'https://example.test/x', key: '틀린 열쇠' });
  r.add({ name: '하늘', value: 20 });
  assert.equal(await r.sync(), false);
  assert.equal(r.mine[0].sent, false);
  assert.equal(r.board().length, 1);
});
