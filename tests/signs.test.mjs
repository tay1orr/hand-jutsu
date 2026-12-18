// 인 판정 시험: 가짜 손(handmodel)으로 인마다 맞춤 장면을 만들어, 그 인이 가장 높게 나오고
// 다른 인은 문턱 아래인지 본다. 손 크기 · 자리를 조금씩 바꿔도 같은지 함께 본다.
//   node --test "tests/*.test.mjs"        (코드 폴더에서)
//   node tests/signs.test.mjs --table   (점수 표만 보기)
import test from 'node:test';
import assert from 'node:assert/strict';
import { describeHand, makeCoverMapper } from '../js/handmath.js';
import { sceneHands, SIGN_SCENES } from '../js/handmodel.js';
import { scoreSigns, fistAll, SignReader } from '../js/signs.js';

const W = 1280, H = 720;
const map = makeCoverMapper(W, H, 1920, 1080, true);
const toScreen = (pt) => map(pt);

function featuresFor(name, opts = {}) {
  const hands = sceneHands(name, { aspect: W / H, ...opts });
  const feats = hands.map((h) => describeHand(h, toScreen));
  const sc = SIGN_SCENES[name];
  const face = sc.face ? { mouth: toScreen({ x: 1 - sc.face.mouth.x, y: sc.face.mouth.y }) } : null;
  return { feats, face };
}

const EXPECT = {
  void: 'void', shrine: 'shrine', garden: 'garden', perfection: 'perfection', love: 'love', purple: 'purple',
  fuga: 'fuga', rasengan: 'rasengan', chidori: 'chidori', clone: 'clone', fireball: 'fireball', fireballRing: 'fireball', swell: 'swell',
};
const IDLE = ['release', 'idleOpen', 'idleRelaxed', 'idleTogether', 'idlePoint', 'idleVee'];
const VARIANTS = [
  {},
  { size: 0.15 },
  { size: 0.26 },
  { dx: -0.08, dy: -0.05 },
  { dx: 0.06, dy: 0.04 },
];

function table(name, opts) {
  const { feats, face } = featuresFor(name, opts);
  const s = scoreSigns(feats, face);
  const top = Object.entries(s).sort((a, b) => b[1] - a[1]);
  return { s, top, feats };
}

if (process.argv.includes('--table')) {
  for (const name of Object.keys(SIGN_SCENES)) {
    const { top, feats } = table(name, {});
    const ext = feats.map((f) => Object.entries(f.ext).map(([k, v]) => k[0] + v.toFixed(2)).join(' ') + ` fist${f.fist.toFixed(2)} pinch${f.pinch.toFixed(2)} im${f.imTouch.toFixed(2)}`);
    console.log(name.padEnd(13), top.slice(0, 3).map(([k, v]) => `${k}:${v.toFixed(2)}`).join('  '), '|', ext.join(' || '));
  }
  process.exit(0);
}

for (const [scene, want] of Object.entries(EXPECT)) {
  test(`장면 ${scene} → ${want}`, () => {
    for (const v of VARIANTS) {
      const { s, top } = table(scene, v);
      const msg = `${scene} ${JSON.stringify(v)}: ` + top.slice(0, 4).map(([k, x]) => `${k}=${x.toFixed(2)}`).join(' ');
      assert.equal(top[0][0], want, msg);
      assert.ok(s[want] >= 0.75, '점수가 낮음 — ' + msg);
      assert.ok(top[1][1] < 0.45, '다른 인도 높음 — ' + msg);
    }
  });
}

for (const scene of IDLE) {
  test(`가만있는 손 ${scene} → 아무 인도 아님`, () => {
    for (const v of VARIANTS) {
      const { top } = table(scene, v);
      assert.ok(top[0][1] < 0.45, `${scene} ${JSON.stringify(v)}: ` + top.slice(0, 3).map(([k, x]) => `${k}=${x.toFixed(2)}`).join(' '));
    }
  });
}

test('두 주먹 = 풀기, 펼친 손은 풀기 아님', () => {
  assert.ok(fistAll(featuresFor('release').feats) > 0.8);
  assert.ok(fistAll(featuresFor('idleOpen').feats) < 0.2);
  // 풀기는 보이는 손이 모두 주먹(0.8 넘게)일 때만(main.js 와 같은 문턱)
  assert.ok(fistAll(featuresFor('chidori').feats) < 0.8, '치도리를 풀기로 읽음');
});

test('인을 유지하면 충전되고 끝까지 차면 1', () => {
  const r = new SignReader();
  const { feats } = featuresFor('void');
  let out;
  for (let i = 0; i < 60; i++) out = r.update(feats, null, 1 / 30);
  assert.equal(out.id, 'void');
  assert.equal(out.progress, 1);
  // 손을 내리면 줄어든다
  for (let i = 0; i < 30; i++) out = r.update([], null, 1 / 30);
  assert.ok(out.progress < 0.2);
});

test('도전: 나온 술식 하나만 보고, 유지 시간은 모든 술식이 똑같다', () => {
  const quiz = () => new SignReader({ hold: {} });
  const hold = (r, name, only, sec = 4) => {
    const { feats, face } = featuresFor(name);
    for (let i = 1; i <= sec * 30; i++) if (r.update(feats, face, 1 / 30, only).progress >= 1) return i / 30;
    return null;
  };
  const took = Object.keys(EXPECT).map((scene) => hold(quiz(), scene, EXPECT[scene]));
  assert.ok(took.every(Boolean), '안 잡히는 술식이 있음: ' + took);
  assert.ok(Math.max(...took) - Math.min(...took) < 0.12, '술식마다 걸리는 시간이 다름: ' + took.map((x) => x.toFixed(2)));
  for (const scene of Object.keys(EXPECT)) {
    const other = EXPECT[scene] === 'void' ? 'purple' : 'void';
    assert.equal(hold(quiz(), scene, other), null, `${scene} 손으로 ${other} 가 나감`);
  }
});
