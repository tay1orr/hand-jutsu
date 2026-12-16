// 손 읽는 속도가 느린 컴퓨터에서도 인이 이어지는지: 같은 장면을 초당 15 · 5 · 4 · 3 · 2번만 읽은 것처럼 흘려 본다(끝 자세로 4초 더 들고 있음).
//   node tools/hands/real/4_slow.mjs        (1 · 2 를 먼저 돌려 둘 것)
import fs from 'node:fs';
import { makeCoverMapper } from '../../../js/handmath.js';
const SG = await import(process.env.SIGNS || '../../../js/signs.js'), { HandTracker } = await import(process.env.TRACK || '../../../js/tracker.js');
const D = JSON.parse(fs.readFileSync('tests/real/landmarks.json', 'utf8')), map = makeCoverMapper(960, 540, 1920, 1080, true);
for (const [k, rows] of Object.entries(D)) {
  const out = [];
  for (const hz of [15, 5, 4, 3, 2]) {
    const tr = new HandTracker(), rd = new SG.SignReader(); let next = 0, fired = null, at = 0;
    for (let i = 0; i < (rows.length / 15 + 4) * 60 && !fired; i++) {
      const t = i / 60, fresh = t >= next; if (fresh) next += 1 / hz;
      const r = rd.update(tr.update(rows[Math.min(rows.length - 1, Math.floor(t * 15))], fresh, t, 1 / 60, map), null, 1 / 60);
      if (r.progress >= 1) (fired = r.id), (at = t);
    }
    out.push(`${hz}번 ${fired ? fired + ' ' + at.toFixed(1) + '초' : '안 됨'}`.padEnd(20));
  }
  console.log(k.padEnd(17), out.join(' '));
}
