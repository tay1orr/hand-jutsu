// 외침 음성 폴더 시험: 단추를 눌러 폴더를 고르고, 새로고침 뒤에도 남아 있는지 · 술식마다 걸리는지 본다.
//   node tools/voice_test.mjs <음성 폴더>      (서버 tools/serve.mjs 가 떠 있어야 함)
import fs from 'node:fs';
import path from 'node:path';
import { launch } from './cdp.mjs';

const DIR = path.resolve(process.argv[2] || '../음성_자른것');
const URL = process.env.JUTSU_URL || 'http://127.0.0.1:8642/?test';
const files = fs.readdirSync(DIR).filter((f) => /\.(mp3|wav|m4a|ogg)$/i.test(f)).map((f) => path.join(DIR, f));
console.log('폴더 파일', files.length, '개');
const b = await launch({ port: 9461 });
let ok = true;
try {
  const p = await b.open(URL, 1280, 720);
  await p.waitFor('window.__jutsu');
  await p.send('Page.setInterceptFileChooserDialog', { enabled: true });
  const chosen = new Promise((res) => p.on('Page.fileChooserOpened', res));
  const r = await p.run(`(() => { const b = document.querySelector('#tools [data-tool=voice]').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
  for (const type of ['mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x: r[0], y: r[1], button: 'left', clickCount: 1 });
  const ev = await Promise.race([chosen, new Promise((_, no) => setTimeout(() => no(new Error('파일 고르는 창이 안 열림')), 8000))]);
  // 폴더 고르기 입력(webkitdirectory)에는 폴더 경로를 준다(실제로 폴더를 고른 것과 같음)
  const set = await p.send('DOM.setFileInputFiles', { files: [DIR], backendNodeId: ev.backendNodeId });
  if (set.error) console.log('파일 넣기 오류', set.error);
  try {
    await p.waitFor(`document.querySelector('#voiceState').textContent.includes('들어 있어요')`, 15000);
  } catch (e) {
    console.log('상태:', await p.run(`document.querySelector('#voiceState').textContent`), '/ 알림:', await p.run(`document.querySelector('#toast').textContent`), '/ 기록:', p.logs.slice(0, 8));
    throw e;
  }
  console.log('고른 뒤:', await p.run(`document.querySelector('#toast').textContent`), '/', await p.run(`document.querySelector('#voiceState').textContent`));
  await p.send('Page.reload');
  await p.waitFor('window.__jutsu');
  await new Promise((r) => setTimeout(r, 800));
  console.log('새로고침 뒤:', await p.run(`document.querySelector('#voiceState').textContent`));
  await p.run('__jutsu.start()');
  await p.waitFor('__jutsu.running', 60000);
  const loaded = await p.run('__jutsu.voices()');
  const all = await p.run('__jutsu.techniques');
  const missing = all.filter((x) => !loaded.includes(x));
  ok = missing.length === 0;
  console.log('걸린 외침', loaded.length, '/', all.length, missing.length ? '없음: ' + missing.join(', ') : '');
  console.log('오류', p.logs.length, p.logs.slice(0, 5));
} finally {
  await b.close();
}
process.exit(ok ? 0 : 1);
