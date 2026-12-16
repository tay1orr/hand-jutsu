// 진짜 손 인식기로 인을 시험하기 1/3 — 편 손에서 인을 맺는 장면을 웹캠처럼 찍는다(손 모형 · 960×540 · 초당 15장).
//   node tools/hands/real/1_film.mjs 0.14,0.2,0.27 [술식 …]      (서버 tools/serve.mjs 가 떠 있어야 함 · 결과는 tests/real/)
//   python tools/hands/real/2_detect.py                          (pip install mediapipe)
//   node tools/hands/real/3_judge.mjs                            (앱과 똑같이 이어 따라가고 판정)
import fs from 'node:fs';
import { launch } from '../../cdp.mjs';
const SIZES = (process.argv[2] || '0.2').split(',').map(Number); const only = process.argv.slice(3);
const out = 'tests/real/film'; fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const b = await launch({ port: 9494 }); const meta = {};
try {
  const p = await b.open('http://127.0.0.1:8642/tools/hands/render.html', 700, 500);
  await p.waitFor('window.handsReady', 40000);
  const ids = only.length ? only : await p.run('window.signIds');
  for (const id of ids) for (const size of SIZES) {
    const cam = { w: 960, h: 540, size };
    await p.run(`window.drawSign('${id}', { camera: ${JSON.stringify(cam)} }).then(() => 1)`);
    const center = await p.run('window.lastCenter');
    for (let f = 0; f < 45; f++) { // 15fps: 0.8초 펴고 있다가 0.8초 동안 맺고 1.4초 유지
      const k = Math.min(1, Math.max(0, (f - 12) / 12));
      const url = await p.run(`window.drawMotion('${id}', ${k}, ${JSON.stringify({ ...cam, center })})`);
      fs.writeFileSync(`${out}/${id}_${size}_${String(f).padStart(3, '0')}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
    }
    meta[`${id}_${size}`] = { mouth: await p.run('window.lastMouth') };
  }
  fs.writeFileSync('tests/real/meta.json', JSON.stringify(meta)); console.log('장면', Object.keys(meta).length, p.logs.filter((l) => !l.includes('favicon')).slice(0, 3));
} finally { await b.close(); }
process.exit(0);
