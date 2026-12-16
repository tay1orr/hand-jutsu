// 프레임 찍기: 시험 화면(?test)에서 술식마다 인 맺기 → 발동 → (영역이면) 풀기를 정해진 시각에 찍는다.
//   node tools/shots.mjs [내보낼 폴더] [술식 id ...]
// 서버(tools/serve.mjs)가 먼저 떠 있어야 한다. 결과: PNG 들 + report.json(오류 · 상태)
import fs from 'node:fs';
import path from 'node:path';
import { launch } from './cdp.mjs';

const OUT = path.resolve(process.argv[2] || 'tests/shots');
const only = process.argv.slice(3);
const URL = process.env.JUTSU_URL || 'http://127.0.0.1:8642/?test';
const FPS = 30;
const DOMAIN_TIMES = [0.12, 0.45, 1.0, 2.0, 3.5];
const ATTACK_TIMES = [0.15, 0.6, 1.1, 1.5, 2.0];
fs.mkdirSync(OUT, { recursive: true });

const b = await launch({ gpu: process.env.JUTSU_GPU !== '0' });
const report = { url: URL, items: [], logs: [] };
try {
  const p = await b.open(URL, 1920, 1080);
  await p.waitFor('window.__jutsu');
  await p.shot(path.join(OUT, '00_start.png'));
  await p.run('__jutsu.start()');
  await p.waitFor('__jutsu.running', 60000);
  await p.run('__jutsu.freeze()');
  await p.run(`__jutsu.scene('idleRelaxed'); __jutsu.step(${1000 / FPS}, 15)`);
  await p.shot(path.join(OUT, '01_idle.png'));
  const ids = only.length ? only : await p.run('__jutsu.techniques');
  for (const id of ids) {
    const item = { id, viaSign: null, frames: [] };
    // 1) 인으로 발동되는지(가상 손)
    await p.run(`__jutsu.finish(); __jutsu.scene(null); __jutsu.step(${1000 / FPS}, 40)`);
    await p.run(`__jutsu.scene(${JSON.stringify(id)})`);
    let shotCharge = false;
    for (let i = 0; i < 60; i++) {
      await p.run(`__jutsu.step(${1000 / FPS}, 1)`);
      const st = await p.run('__jutsu.state()');
      if (!shotCharge && st.progress > 0.45 && st.mode !== 'casting') {
        await p.shot(path.join(OUT, `${id}_0charge.png`));
        shotCharge = true;
      }
      if (st.mode === 'casting') {
        item.viaSign = st.tech;
        break;
      }
    }
    // 2) 발동 뒤 정해진 시각마다 찍기
    if (item.viaSign !== id) {
      await p.run(`__jutsu.finish(); __jutsu.step(${1000 / FPS}, 30); __jutsu.trigger(${JSON.stringify(id)})`);
    }
    const kind = await p.run(`(${JSON.stringify(id)}, ['void','shrine','garden','perfection','love'].includes(${JSON.stringify(id)}) ? 'domain' : 'attack')`);
    const times = kind === 'domain' ? DOMAIN_TIMES : ATTACK_TIMES;
    let t = 0;
    for (const target of times) {
      const n = Math.max(0, Math.round((target - t) * FPS));
      if (n) await p.run(`__jutsu.step(${1000 / FPS}, ${n})`);
      t += n / FPS;
      const st = await p.run('__jutsu.state()');
      const f = path.join(OUT, `${id}_${target.toFixed(2)}s.png`);
      await p.shot(f);
      item.frames.push({ t: +t.toFixed(2), file: path.basename(f), mode: st.mode, tech: st.tech });
    }
    if (kind === 'domain') {
      await p.run(`__jutsu.scene('release')`);
      await p.run(`__jutsu.step(${1000 / FPS}, ${Math.round(0.9 * FPS)})`);
      const st = await p.run('__jutsu.state()');
      await p.shot(path.join(OUT, `${id}_9release.png`));
      item.release = st.mode;
      await p.run(`__jutsu.step(${1000 / FPS}, ${Math.round(1.0 * FPS)})`);
      item.after = (await p.run('__jutsu.state()')).mode;
    } else {
      await p.run(`__jutsu.step(${1000 / FPS}, ${Math.round(5.0 * FPS)})`);
      item.after = (await p.run('__jutsu.state()')).mode;
    }
    report.items.push(item);
    console.log(id, '인으로 발동:', item.viaSign === id ? '됨' : `안 됨(${item.viaSign})`, '· 끝난 뒤:', item.after);
  }
  report.logs = p.logs;
} finally {
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  await b.close();
}
console.log('오류 · 경고', report.logs.length, '개');
for (const l of report.logs.slice(0, 30)) console.log(' ', l.slice(0, 300));
