// 손가락 도움말 시험: 맞는 손에는 말이 없고, 하나를 일부러 틀리면 그 손가락을 말하는지
import test from 'node:test';
import assert from 'node:assert/strict';
import { describeHand, makeCoverMapper } from '../js/handmath.js';
import { sceneHands } from '../js/handmodel.js';
import { advise, Coach } from '../js/coach.js';
const map = makeCoverMapper(1280, 720, 1920, 1080, true);
const see = (name, opt) => sceneHands(name, opt).map((h) => describeHand(h, map)).sort((a, b) => a.palm.x - b.palm.x);

test('맞는 손에는 아무 말도 하지 않음', () => {
  for (const s of ['void', 'shrine', 'garden', 'perfection', 'love', 'purple', 'fuga', 'clone', 'swell']) assert.equal(advise(see(s)), null, s + ' → ' + advise(see(s))?.text);
});
test('틀린 손가락을 짚어 줌', () => {
  const void1 = see('void');
  void1[0].ext.ring = 1;
  assert.deepEqual(advise(void1), { id: 'void', text: '약지를 접어요' });
  void1[0].ext.pinky = 1;
  assert.equal(advise(void1).text, '약지, 새끼손가락을 접어요');
  assert.deepEqual(advise(see('idleVee')), { id: 'void', text: '검지와 중지를 꼬아요' });
  const sh = see('shrine');
  sh[1].ext.pinky = 0;
  assert.deepEqual(advise(sh), { id: 'shrine', text: '오른쪽 손 새끼손가락을 펴요' });
  const cl = see('clone');
  cl[0].ext.ring = 1;
  assert.deepEqual(advise(cl), { id: 'clone', text: '왼쪽 손 약지를 접어요' });
});
test('편하게 든 손 · 주먹에는 끼어들지 않음', () => {
  for (const s of ['release', 'idleOpen', 'idleRelaxed', 'idlePoint']) assert.equal(advise(see(s)), null, s + ' → ' + advise(see(s))?.text);
});
test('멈춘 채 이어질 때만 보이고, 맺기 시작하면 바로 사라짐', () => {
  const c = new Coach(), h = see('idleVee');
  assert.equal(c.update(h, 0.1, false), null);
  for (let i = 0; i < 12; i++) c.update(h, 0.1, false);
  assert.equal(c.update(h, 0.1, false).id, 'void');
  assert.equal(c.update(h, 0.1, true), null);
});
test('도전에서는 나온 술식에 대해서만 말함', () => {
  const v = see('idleVee');
  assert.equal(advise(v, 'void').id, 'void');
  assert.equal(advise(v, 'shrine'), null);
  const sh = see('shrine');
  sh[1].ext.pinky = 0;
  assert.equal(advise(sh, 'clone')?.id ?? 'clone', 'clone');
});
