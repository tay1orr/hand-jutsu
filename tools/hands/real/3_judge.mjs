// 진짜 손 인식기로 인을 시험하기 3/3 — 인식 결과를 앱과 똑같이 이어 따라가고(tracker) 판정해(signs), 그 인이 발동하는지 본다.
import fs from 'node:fs';
import { makeCoverMapper } from '../../../js/handmath.js';
import { SignReader } from '../../../js/signs.js';
import { HandTracker } from '../../../js/tracker.js';

const D = JSON.parse(fs.readFileSync('tests/real/landmarks.json', 'utf8')), M = JSON.parse(fs.readFileSync('tests/real/meta.json', 'utf8'));
const map = makeCoverMapper(960, 540, 1920, 1080, true);
let ok = 0, wrong = 0;
for (const [k, rows] of Object.entries(D)) {
  const id = k.split('_')[0], tr = new HandTracker(), rd = new SignReader();
  const face = M[k]?.mouth ? { mouth: map(M[k].mouth) } : null;
  let fired = null, at = 0;
  for (let i = 0; i < rows.length * 4 && !fired; i++) {
    const r = rd.update(tr.update(rows[i >> 2], i % 4 === 0, i / 60, 1 / 60, map), face, 1 / 60);
    if (r.progress >= 1) (fired = r.id), (at = i / 60);
  }
  if (fired === id) ok++;
  else if (fired) wrong++;
  console.log(k.padEnd(18), fired === id ? `발동 ${at.toFixed(1)}초` : fired ? `다른 술식이 먼저: ${fired}` : '발동 안 됨');
}
console.log(`맞음 ${ok} / ${Object.keys(D).length} · 다른 술식 ${wrong}`);
