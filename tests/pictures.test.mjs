// 안내 그림 시험: 카드의 손 그림(tools/hands)과 똑같은 손을 하면 그 인이 나오는지 본다.
// 그림을 다시 뽑으면(node tools/hands/render.mjs) 관절 자리 joints.json 도 새로 적힌다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describeHand, makeCoverMapper } from '../js/handmath.js';
import { scoreSigns } from '../js/signs.js';

const J = JSON.parse(fs.readFileSync(new URL('../tools/hands/joints.json', import.meta.url), 'utf8'));
const W = 1280, H = 720;
const map = makeCoverMapper(W, H, 1920, 1080, true);

/** 모형 관절 → 미디어파이프 꼴(정규화 영상 좌표 · 세계 좌표). size: 손 크기 / 영상 높이 */
function toHands(spec, size, jitter = 0, seed = 1) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2 * jitter;
  const all = spec.hands.flatMap((h) => h.pts);
  const cx = all.reduce((a, p) => a + p[0], 0) / all.length, cy = all.reduce((a, p) => a + p[1], 0) / all.length;
  const n = (p) => ({ x: 0.5 + ((p[0] - cx) * size * H) / W, y: 0.5 - (p[1] - cy) * size, z: (-p[2] * size * H) / W });
  const hands = spec.hands.map((h) => {
    const pts = h.pts.map((p) => p.map((v) => v + rnd()));
    return { side: h.side, score: 0.95, n: pts.map(n), w: pts.map((p) => ({ x: p[0] * 0.085, y: -p[1] * 0.085, z: -p[2] * 0.085 })) };
  });
  return { feats: hands.map((h) => describeHand(h, map)), face: spec.mouth ? { mouth: map(n(spec.mouth)) } : null };
}
const show = (s) => Object.entries(s).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => k + '=' + v.toFixed(2)).join(' ');

if (process.argv.includes('--table')) {
  for (const id of Object.keys(J)) console.log(id.padEnd(11), [0, 0.03].map((j) => { const { feats, face } = toHands(J[id], 0.2, j, 7); return show(scoreSigns(feats, face)); }).join('   | 떨림: '));
  process.exit(0);
}
for (const id of Object.keys(J))
  test(`그림대로 ${id}`, () => {
    for (const size of [0.13, 0.2, 0.26])
      for (let k = 0; k < 6; k++) {
        const { feats, face } = toHands(J[id], size, k ? 0.025 : 0, 11 + k * 97); // 손 크기의 2.5%쯤 떨림(인식 흔들림)
        const s = scoreSigns(feats, face);
        const top = Object.entries(s).sort((a, b) => b[1] - a[1])[0];
        assert.ok(top[0] === id && top[1] > 0.65, `크기 ${size} 떨림 ${k}: ${show(s)}`);
      }
  });
