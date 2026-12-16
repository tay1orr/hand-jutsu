// 속도 재기: 가짜 카메라 + 실제 손 인식 · 사람 오려 내기 · 얼굴 찾기를 켠 채 술식마다 초당 프레임과 가장 긴 멈칫을 잰다.
//   node tools/perf.mjs [화질 high|medium|low] [술식 id ...]
import { launch } from './cdp.mjs';
const q = ['high', 'medium', 'low'].includes(process.argv[2]) ? process.argv[2] : 'high';
const only = process.argv.slice(3).length ? process.argv.slice(3) : null;
const URL = `http://127.0.0.1:8642/?quality=${q}${process.env.JUTSU_TEST ? '&test' : ''}${process.env.JUTSU_DELEGATE ? '&delegate=' + process.env.JUTSU_DELEGATE : ''}`; // JUTSU_TEST=1 이면 인식 없이(그리기만)
const b = await launch({ port: 9463 });
const FPS = `(ms) => new Promise((r) => { let n = 0, last = performance.now(), worst = 0; const t0 = last; const f = (t) => { n++; worst = Math.max(worst, t - last); last = t; if (t - t0 < ms) requestAnimationFrame(f); else r({ fps: +(n * 1000 / (t - t0)).toFixed(1), worst: Math.round(worst) }); }; requestAnimationFrame(f); })`;
try {
  const p = await b.open(URL, 1920, 1080);
  await p.waitFor('window.__jutsu');
  const gl = await p.run(`(() => { const c = document.createElement('canvas').getContext('webgl2'); const e = c.getExtension('WEBGL_debug_renderer_info'); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; })()`);
  console.log('GPU:', gl, '· 화질', q);
  await p.run('__jutsu.start()');
  await p.waitFor("document.querySelector('#start').classList.contains('gone')", 90000);
  console.log('고른 장치:', await p.run("localStorage.getItem('jutsu-delegate-v1')"));
  await p.run(`(${FPS})(6000)`); // 모델 · 셰이더 준비가 끝날 때까지
  console.log('기다리는 중   ', JSON.stringify(await p.run(`(${FPS})(2500)`)));
  const ids = only || (await p.run('__jutsu.techniques'));
  for (const id of ids) {
    await p.run(`__jutsu.trigger('${id}')`);
    await new Promise((r) => setTimeout(r, 500));
    const r = await p.run(`(${FPS})(2300)`);
    console.log(id.padEnd(12), JSON.stringify(r));
    await p.run('__jutsu.finish()');
    await new Promise((r) => setTimeout(r, 900));
  }
  const ms = await p.run(`document.querySelector('#stats').textContent`);
  await p.run('__jutsu.debug(true)');
  await new Promise((r) => setTimeout(r, 400));
  console.log('인식 시간:', await p.run(`document.querySelector('#stats').textContent.split('\\n').pop()`));
  console.log('오류', p.logs.length, p.logs.slice(0, 5));
} finally {
  await b.close();
}
process.exit(0);
