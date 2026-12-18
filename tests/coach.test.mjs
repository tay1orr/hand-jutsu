// 할 일 알려 주기 시험: 맞는 손에는 말이 없고, 틀리면 그 손가락을 말하고, 발동이 안 되는데 할 말도 없는 일은 없는지
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describeHand, makeCoverMapper } from '../js/handmath.js';
import { sceneHands, placeHand, HAND_POSES, SIGN_SCENES } from '../js/handmodel.js';
import { scoreSigns } from '../js/signs.js';
import { TECHNIQUES } from '../js/techniques.js';
import { advise, nextStep, stillWrong, handsOf, Steady } from '../js/coach.js';

const map = makeCoverMapper(1280, 720, 1920, 1080, true);
const see = (name, opt) => sceneHands(name, opt).map((h) => describeHand(h, map)).sort((a, b) => a.palm.x - b.palm.x);
const MOUTH = { mouth: map({ x: 0.5, y: 0.36 }) };
const IDS = TECHNIQUES.map((t) => t.id);

test('맞는 손에는 아무 말도 하지 않음', () => {
  for (const s of IDS) {
    const name = s === 'fireball' ? 'fireballRing' : s, face = s === 'fireball' ? MOUTH : null;
    assert.equal(nextStep(s, see(name), face), null, s + ' → ' + nextStep(s, see(name), face)?.text);
    assert.equal(advise(see(name), face), null, s + ' → ' + advise(see(name), face)?.text);
  }
  assert.equal(nextStep('fireball', see('fireball')), null, '화둔을 두 손으로 해도 됨');
});

test('안내 그림대로 한 손에도 말이 없음(손 크기를 바꿔도)', () => {
  const J = JSON.parse(fs.readFileSync(new URL('../tools/hands/joints.json', import.meta.url), 'utf8'));
  for (const id of IDS)
    for (const size of [0.13, 0.2, 0.26]) {
      const all = J[id].hands.flatMap((h) => h.pts), cx = all.reduce((a, p) => a + p[0], 0) / all.length, cy = all.reduce((a, p) => a + p[1], 0) / all.length;
      const n = (p) => ({ x: 0.5 + ((p[0] - cx) * size * 720) / 1280, y: 0.5 - (p[1] - cy) * size, z: 0 });
      const H = J[id].hands.map((h) => describeHand({ side: h.side, score: 0.95, n: h.pts.map(n), w: h.pts.map((p) => ({ x: p[0] * 0.085, y: -p[1] * 0.085, z: -p[2] * 0.085 })) }, map)).sort((a, b) => a.palm.x - b.palm.x);
      const tip = nextStep(id, H, J[id].mouth ? { mouth: map(n(J[id].mouth)) } : null);
      assert.equal(tip, null, `${id} 크기 ${size} → ${tip?.text}`);
    }
});

test('발동이 안 되면 반드시 할 말이 있고, 할 말이 없으면 반드시 발동됨(아무 손이나 6천 번)', () => {
  let s = 12345;
  const rnd = (a, b) => a + ((s = (s * 48271) % 2147483647) / 2147483647) * (b - a), pick = (l) => l[Math.floor(rnd(0, l.length))];
  const poses = Object.keys(HAND_POSES), scenes = Object.keys(SIGN_SCENES);
  let close = 0;
  for (let i = 0; i < 6000; i++) {
    let raw;
    if (i % 2) raw = sceneHands(pick(scenes), { dx: rnd(-0.1, 0.1), dy: rnd(-0.1, 0.1), size: rnd(0.12, 0.26) }); // 맺으려던 손이 조금씩 어긋난 것
    else raw = Array.from({ length: pick([1, 2, 2]) }, (_, k) => placeHand({ pose: pick(poses), side: k ? 'Left' : 'Right', cx: rnd(0.2, 0.8), cy: rnd(0.3, 0.9), roll: rnd(-120, 120), size: 0.2, back: rnd(0, 1) > 0.7 }));
    const H = raw.map((h) => describeHand(h, map)).sort((a, b) => a.palm.x - b.palm.x), face = rnd(0, 1) > 0.3 ? MOUTH : null;
    if (i % 2) for (const h of H) if (rnd(0, 1) > 0.5) h.ext[pick(['index', 'middle', 'ring', 'pinky'])] = rnd(0, 1);
    for (const h of H) (h.fist = Math.min(...['index', 'middle', 'ring', 'pinky'].map((f) => 1 - h.ext[f]))), (h.flat = Math.min(h.ext.index, h.ext.middle, h.ext.ring, h.ext.pinky));
    const score = scoreSigns(H, face);
    for (const id of IDS) {
      const tip = nextStep(id, H, face);
      if (!tip) close++;
      assert.ok(score[id] >= 0.6 || tip, `${id}: 점수 ${score[id].toFixed(2)} 인데 할 말이 없음`);
      if (tip) assert.ok(tip.text.length > 4 && !/undefined|null/.test(tip.text), id + ' ' + tip.text);
    }
  }
  assert.ok(close > 300, '맞는 손이 너무 적게 나와 시험이 안 됨: ' + close);
});

test('틀린 손가락을 짚어 주고, 화면에 표시할 손가락도 같음', () => {
  const v = see('void');
  v[0].ext.ring = 1;
  assert.equal(nextStep('void', v).text, '약지를 접어요');
  v[0].ext.pinky = 1;
  const tip = nextStep('void', v);
  assert.equal(tip.text, '약지, 새끼손가락을 접어요');
  assert.deepEqual(tip.marks, [{ i: 0, f: 'ring', act: '접어요' }, { i: 0, f: 'pinky', act: '접어요' }]);
  v[0].ext.ring = 0; // 하나를 고치면 그 표시만 바로 사라짐
  assert.deepEqual(stillWrong(tip.marks, v).map((m) => m.f), ['pinky']);
  assert.deepEqual(stillWrong(tip.marks, []), []);
  const sh = see('shrine');
  sh[1].ext.pinky = 0;
  assert.equal(nextStep('shrine', sh).text, '오른쪽 손 새끼손가락을 펴요');
  const pu = see('purple');
  for (const h of pu) h.ext.middle = 1;
  assert.equal(nextStep('purple', pu).text, '두 손 중지를 접어요');
  const fu = see('fuga'), open = fu.findIndex((h) => h.flat > 0.5);
  for (const f of ['index', 'middle', 'ring', 'pinky']) fu[1 - open].ext[f] = 1;
  assert.equal(nextStep('fuga', fu).text, (open ? '왼쪽' : '오른쪽') + ' 손을 주먹 쥐어요');
});

test('도움말이 없던 라센간 · 치도리 · 화둔도 할 일을 말함', () => {
  const side = (a, b, ax, bx, y = 0.6) => [placeHand({ pose: a, side: 'Right', cx: ax, cy: y }), placeHand({ pose: b, side: 'Left', cx: bx, cy: y })].map((h) => describeHand(h, map)).sort((p, q) => p.palm.x - q.palm.x);
  assert.equal(nextStep('rasengan', side('open', 'open', 0.75, 0.25)).text, '한 손을 다른 손 위로 가져가요');
  assert.equal(nextStep('chidori', side('open', 'fist', 0.75, 0.25)).text, '쥔 손으로 다른 손의 손목을 잡아요');
  assert.equal(nextStep('fireball', see('idleOpen'), MOUTH).text, '엄지와 검지로 동그라미를 만들어요');
  const ring = [describeHand(placeHand({ pose: 'ok', side: 'Right', cx: 0.75, cy: 0.9 }), map)];
  assert.equal(nextStep('fireball', ring, MOUTH).text, '손을 입 앞으로 가져가요');
});

test('손이 안 보이거나 한 손만 보이면 그것부터 말함', () => {
  assert.equal(nextStep('void', []).text, '손을 카메라에 보여 주세요');
  assert.equal(nextStep('purple', []).text, '두 손을 카메라에 보여 주세요');
  assert.equal(nextStep('purple', see('idlePoint')).text, '다른 손도 카메라에 보이게 들어요');
});

test('많이 다르면 far — 낱낱이 고쳐 주는 대신 손 모양을 먼저 설명하게', () => {
  assert.equal(nextStep('purple', see('perfection')).far, true);
  const pu = see('purple');
  pu[0].ext.middle = 1;
  assert.equal(nextStep('purple', pu).far, false);
});

test('연습: 거의 맞는 술식만 짚어 주고, 편하게 든 손 · 주먹에는 끼어들지 않음', () => {
  const tip = advise(see('idleVee'));
  assert.deepEqual([tip.id, tip.text], ['void', '검지와 중지를 꼬아요']);
  // 다른 손이 쉬고 있어도(주먹 · 늘어뜨린 손) 한 손 술식을 알아봄. 두 손 다 브이면 두 손 술식으로 봄
  const pair = (a, b, opt = {}) => [placeHand({ pose: a, side: 'Right', cx: 0.75, cy: 0.6 }), placeHand({ pose: b, side: 'Left', cx: 0.25, cy: 0.7, ...opt })].map((h) => describeHand(h, map)).sort((p, q) => p.palm.x - q.palm.x);
  for (const other of [pair('vee', 'fist'), pair('vee', 'relaxed', { roll: 180 })]) assert.deepEqual([advise(other, MOUTH).id, advise(other, MOUTH).text], ['void', '오른쪽 손 검지와 중지를 꼬아요']);
  assert.equal(advise(pair('vee', 'vee'), MOUTH)?.id, 'clone');
  const cl = see('clone');
  cl[0].ext.ring = 1;
  assert.deepEqual([advise(cl).id, advise(cl).text], ['clone', '왼쪽 손 약지를 접어요']);
  // 그냥 편 두 손바닥은 가장 쉬운 자폐원돈과로 이끎
  for (const gap of [0.16, 0.24]) {
    const palms = [0.5 - gap / 2, 0.5 + gap / 2].map((cx, i) => describeHand(placeHand({ pose: 'open', side: i ? 'Right' : 'Left', cx, cy: 0.6 }), map)).sort((a, b) => a.palm.x - b.palm.x);
    assert.deepEqual([advise(palms, MOUTH)?.id, advise(palms, MOUTH)?.text], ['perfection', '두 손을 더 넓게 벌려요']);
  }
  // 주먹이나 가리키는 손 하나로 치도리 · 화둔 이야기를 꺼내지 않음
  assert.notEqual(advise(pair('open', 'fist'), MOUTH)?.id, 'chidori');
  for (const s of ['release', 'idleOpen', 'idleRelaxed', 'idlePoint']) assert.equal(advise(see(s), MOUTH), null, s + ' → ' + advise(see(s), MOUTH)?.text);
});

test('술식마다 어떻게 하는지 한 줄이 있고, 화면 한 줄에 들어갈 길이 · 그림과 손 수가 맞음', () => {
  for (const t of TECHNIQUES) {
    assert.ok(t.how?.length > 5 && t.how.length <= 26, `${t.name}: ${t.how}`);
    assert.ok(!t.then || t.then.length <= 20, t.then);
    assert.equal(handsOf(t.id), SIGN_SCENES[t.id === 'fireball' ? 'fireballRing' : t.id].hands.length, t.name);
  }
});

test('말은 잠깐 스치는 손에 바뀌지 않고, 급한 말은 바로 바뀜', () => {
  const s = new Steady(0.7), how = { kind: 'do', text: '검지만 세워요' }, fix = { kind: 'fix', text: '중지를 접어요', wait: 0.3 };
  const run = (m, sec) => { let r; for (let i = 0; i < Math.round(sec * 20); i++) r = s.update(m, 0.05); return r?.text ?? null; };
  assert.equal(run(how, 1), '검지만 세워요');
  assert.equal(run(fix, 0.1), '검지만 세워요', '스친 손');
  assert.equal(run(how, 0.5), '검지만 세워요');
  assert.equal(run(fix, 0.5), '중지를 접어요');
  assert.equal(run({ kind: 'hold', text: '그대로!', now: true }, 0.05), '그대로!');
  assert.equal(run(null, 0.3), '그대로!', '나온 말은 조금은 둠');
  assert.equal(run(null, 0.8), null);
});
