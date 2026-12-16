// 첫 화면의 빛 찍기: 기다림 → 손이 보임 → 게이지 → 발동을 정해진 시각에 찍고, 한 장면 그리는 시간을 잰다.
//   node tools/light_shots.mjs <내보낼 폴더> <시안 id ...>      (서버가 떠 있어야 함 · JUTSU_URL 로 주소 바꾸기)
import fs from 'node:fs';
import path from 'node:path';
import { launch } from './cdp.mjs';
const [out, ...ids] = process.argv.slice(2);
const OUT = path.resolve(out);
fs.mkdirSync(OUT, { recursive: true });
const b = await launch({ port: Number(process.env.JUTSU_CDP || 9470), gpu: process.env.JUTSU_GPU !== '0' });
try {
  const p = await b.open(process.env.JUTSU_URL || 'http://127.0.0.1:8642/?test', 1920, 1080);
  await p.waitFor('window.__jutsu', 60000);
  await p.run('__jutsu.start()');
  await p.waitFor('__jutsu.running', 60000);
  await p.run('__jutsu.freeze(); __jutsu.guide(false)');
  const go = (sec) => p.run(`__jutsu.step(1000 / 30, ${Math.round(sec * 30)})`);
  for (const id of ids) {
    const shot = (n) => p.shot(path.join(OUT, `${id}_${n}.png`));
    await p.run('__jutsu.finish(); __jutsu.scene(null)');
    const name = await p.run(`__jutsu.ambient('${id}')`);
    await go(1), await shot('1_기다림_1초');
    await go(4), await shot('2_기다림_5초');
    await p.run("__jutsu.scene('idleTogether')"), await go(0.4), await shot('3_손_0.4초');
    await go(1.6), await shot('4_손_2초');
    // 손을 바꾸면 가려진 손을 잠시 붙들고 있으므로, 시각이 아니라 실제 게이지 값에 맞춰 찍는다
    const until = (cond) => p.run(`(() => { for (let i = 0; i < 150; i++) { __jutsu.step(1000 / 30, 1); const s = __jutsu.state(); if (${cond}) break; } })()`);
    await p.run("__jutsu.scene('void')"), await until('s.progress >= 0.5'), await shot('5_게이지_절반');
    await until('s.progress >= 0.93'), await shot('6_게이지_끝');
    await until("s.mode === 'casting'"), await go(0.2), await shot('7_발동_0.2초');
    await p.run('__jutsu.finish(); __jutsu.scene(null)'), await go(3);
    // 한 장면 그리는 시간: 빛이 있을 때 − 없을 때(그래픽 카드가 끝낼 때까지 기다려 잼)
    const ms = `(() => { const gl = __jutsu.stage.renderer.getContext(), px = new Uint8Array(4), t = []; for (let i = 0; i < 40; i++) { const a = performance.now(); __jutsu.step(1000 / 60, 1); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); } return t.sort((x, y) => x - y)[20]; })()`;
    const withLight = await p.run(ms);
    await p.run("__jutsu.ambient('_sample')");
    console.log(id, name, '· 빛 때문에 더 드는 시간', (withLight - (await p.run(ms))).toFixed(1) + 'ms');
  }
  console.log('오류', p.logs.length, p.logs.slice(0, 5));
} finally {
  await b.close();
}
process.exit(0);
