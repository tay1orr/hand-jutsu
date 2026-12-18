// 안내 카드의 손 그림 뽑기(실제 손 모양 + 관절). 자세는 poses.js 에서 고친다.
//   node tools/hands/render.mjs [내보낼 폴더] [--plain]     (서버 tools/serve.mjs 가 떠 있어야 함)
//   node tools/hands/render.mjs img/hands --big           첫 화면 시범 · 도전 카드에 쓰는 큰 그림 + 관절 자리(points.json)
import fs from 'node:fs';
import path from 'node:path';
import { launch } from '../cdp.mjs';
const OUT = path.resolve(process.argv[2] || 'img/signs');
const plain = process.argv.includes('--plain');
const big = process.argv.includes('--big');
const base = process.env.JUTSU_BASE || 'http://127.0.0.1:8642';
fs.mkdirSync(OUT, { recursive: true });
const b = await launch({ port: 9491 });
let code = 0;
const joints = {}; // 그림 속 관절 → tests/pictures.test.mjs 가 판정기에 넣어 본다
try {
  const p = await b.open(base + '/tools/hands/render.html', 700, 500);
  await p.waitFor('window.handsReady', 40000);
  for (const id of await p.run('window.signIds')) {
    const url = await p.run(`window.drawSign('${id}', { dots: ${!plain}, big: ${big ? 2 : 0} })`);
    fs.writeFileSync(path.join(OUT, id + '.webp'), Buffer.from(url.split(',')[1], 'base64'));
    joints[id] = { hands: await p.run('window.lastJoints'), mouth: id === 'fireball' ? [0.15, -0.02, 0.3] : null };
    if (big) joints[id].view = await p.run('window.lastView');
  }
  fs.writeFileSync(big ? path.join(OUT, 'points.json') : new URL('./joints.json', import.meta.url), JSON.stringify(joints));
  console.log('뽑음:', OUT, fs.readdirSync(OUT).filter((f) => f.endsWith('.webp')).length, '장', p.logs.length ? p.logs.slice(0, 4) : '');
} catch (e) {
  console.log('실패', e.message);
  code = 1;
} finally {
  await b.close();
}
process.exit(code);
