// 화면 흐름 시험: 카메라 없이(?test) 첫 화면 → 연습 → 도전 5장 → 결과 → 순위까지 실제 단추로 돌려 보고 장면을 찍는다.
// 보통 브라우저처럼 화면을 누르기 전에는 소리가 막힌 채로 연다.
//   node tools/flow.mjs [내보낼 폴더] [너비] [높이]        (서버 tools/serve.mjs 가 떠 있어야 함 · 주소는 JUTSU_BASE)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launch } from './cdp.mjs';

const OUT = path.resolve(process.argv[2] || 'tests/shots/flow');
const W = Number(process.argv[3]) || 1920, H = Number(process.argv[4]) || 1080;
const BASE = process.env.JUTSU_BASE || 'http://127.0.0.1:8642';
const FPS = 30, MS = 1000 / FPS;
fs.mkdirSync(OUT, { recursive: true });
const bad = [];
const check = (ok, what) => {
  console.log(ok ? '  됨' : '  안 됨', what);
  if (!ok) bad.push(what);
};
console.log('남은 메모리', (os.freemem() / 2 ** 30).toFixed(2), 'GB');
const b = await launch({ port: 9483, extra: ['--autoplay-policy=document-user-activation-required'] });
try {
  const p = await b.open(`${BASE}/?test`, W, H);
  let n = 0;
  const shot = (name) => p.shot(path.join(OUT, `${String(n++).padStart(2, '0')}_${name}.png`));
  const step = (sec) => p.run(`__jutsu.step(${MS}, ${Math.max(1, Math.round(sec * FPS))})`);
  const screen = () => p.run('__jutsu.flow.screen');
  const state = () => p.run('__jutsu.state()');
  const click = (sel, times = 1) => p.run(`for (let i = 0; i < ${times}; i++) document.querySelector('${sel}').click()`);
  const text = (sel) => p.run(`document.querySelector('${sel}').textContent`);
  const seen = (sel) => p.run(`(() => { const s = getComputedStyle(document.querySelector('${sel}')); return s.display !== 'none' && s.visibility !== 'hidden'; })()`);
  // 지금 나와 있는 안내: [종류, 글]
  const say = () => p.run("(() => { const s = __jutsu.flow.steady.shown; return s ? [s.kind, s.text] : [null, null]; })()");
  const hands = (list) => p.run(`import('/js/handmodel.js').then((m) => { __jutsu.hands(${list}); })`);
  const until = async (expr, sec, what) => {
    for (let i = 0; i < sec * FPS; i += 3) {
      if (await p.run(`!!(${expr})`)) return true;
      await p.run(`__jutsu.step(${MS}, 3)`);
    }
    check(false, what + ` (${sec}초 안에)`);
    return false;
  };

  await p.waitFor('window.__jutsu');
  await p.run('document.fonts.ready');
  if (!process.env.JUTSU_EMPTY)
    await p.run(`for (const [name, value] of [['하늘바라기', 19.38], ['중산고 손빠른애', 22.07], ['라면먹고갈래', 24.91], ['김중산', 31.4], ['3학년', 33.02], ['물만두', 41.77]]) __jutsu.flow.records.add({ name, value }); __jutsu.flow.renderBoard()`);
  await p.waitFor('__jutsu.source && __jutsu.state().t > 0', 60000);
  await p.run('__jutsu.freeze()');
  console.log('첫 화면');
  check((await screen()) === 'home', '첫 화면에서 시작');
  check((await p.run("document.querySelectorAll('#board li').length")) === 5, '순위 다섯 줄');
  // 소리: 막힌 브라우저에서는 눌러 달라고 하고, 어디를 누르든 켜짐(소리 단추를 맨 먼저 눌러도 꺼지지 않게)
  await p.run('__jutsu.resume()');
  await p.waitFor("document.body.classList.contains('nosound')", 8000);
  check((await seen('#soundAsk')) && !(await p.run('!!__jutsu.flow.audio.ctx')), '소리가 막혀 있으면 화면을 누르라고 알림');
  const at = await p.run("(() => { const r = document.querySelector('#tools [data-tool=sound]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()");
  for (const type of ['mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x: at[0], y: at[1], button: 'left', clickCount: 1 });
  await p.waitFor('__jutsu.flow.audio.ready', 8000);
  check(!(await p.run('__jutsu.flow.audio.muted')) && !(await seen('#soundAsk')), '한 번 누르면 소리가 켜짐');
  await new Promise((r) => setTimeout(r, 2600)); // 켜졌다는 소리가 사라진 뒤
  await p.waitFor("__jutsu.state().mode === 'casting'", 20000);
  const loud = await p.run(`(async () => {
    const a = __jutsu.flow.audio, an = a.ctx.createAnalyser(), buf = new Float32Array(2048);
    a.master.connect(an);
    let top = 0;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 50));
      an.getFloatTimeDomainData(buf);
      for (const v of buf) top = Math.max(top, Math.abs(v));
    }
    a.master.disconnect(an);
    return top;
  })()`);
  check(loud > 0.05, '첫 화면 시범에서 소리가 남(가장 큰 값 ' + loud.toFixed(2) + ')');
  await p.waitFor("__jutsu.state().mode === 'idle'", 20000);
  await p.run('__jutsu.freeze()');
  const shown = [];
  for (let i = 0; i < Number(process.env.JUTSU_DEMOS || 2); i++) {
    await until("__jutsu.flow.demo.light === 1 && __jutsu.state().progress > 0.55 && __jutsu.state().mode === 'idle'", 8, '시범 손 모양이 읽힘');
    check((await say())[1] === (await p.run("import('/js/techniques.js').then((m) => m.byId[__jutsu.flow.demo.id].how)")), '시범 손 모양을 어떻게 하는지 적힘: ' + (await say())[1]);
    await shot(`첫화면_${i + 1}손`);
    await until("__jutsu.state().mode === 'casting'", 3, '시범 기술이 펼쳐짐');
    shown.push((await state()).tech);
    for (const t of [0.5, 1.3, 1.6]) {
      await step(t);
      await shot(`첫화면_${i + 1}기술_${t}`);
    }
    await until("__jutsu.state().mode === 'idle'", 10, '시범 기술이 끝남');
  }
  check(new Set(shown).size === shown.length, '시범이 다른 기술로 넘어감: ' + shown.join(', '));

  console.log('연습');
  await p.run('__jutsu.resume()');
  await click('#startBtn', 5);
  await p.waitFor("__jutsu.flow.screen === 'practice'", 30000);
  await p.run('__jutsu.freeze()');
  await step(0.6);
  await new Promise((r) => setTimeout(r, 700)); // 지면이 밀려 나가는 CSS 움직임
  await shot('연습_처음');
  check((await text('#practiceTime')).startsWith('1:'), '연습 시계 ' + (await text('#practiceTime')));
  await step(2.4);
  check((await say())[1] === '두 손을 카메라에 보여 주세요', '손이 안 보이면 보여 달라고 함');
  check((await p.run('__jutsu.flow.pick')) === 'purple' && (await text('#cardName')).startsWith('허식'), '따라 할 손 모양을 한 장 권함');
  await hands("m.sceneHands('idleRelaxed')");
  await step(1.6);
  check((await say())[1] === '두 손 모두 검지만 세워요', '쉬는 손이면 어떻게 하는지: ' + (await say())[1]);
  await hands("[m.placeHand({ pose: 'point', side: 'Right', cx: 0.72, cy: 0.62, roll: -8 }), m.placeHand({ pose: 'vee', side: 'Left', cx: 0.28, cy: 0.62, roll: 8 })]");
  await step(1.6);
  check((await say()).join() === 'fix,왼쪽 손 중지를 접어요' && (await p.run('__jutsu.flow.marks.map((m) => m.f).join()')) === 'middle', '틀린 손가락을 글과 손 위에 표시: ' + (await say())[1]);
  await shot('연습_고칠것');
  await p.run("__jutsu.scene('rasengan')");
  await until("__jutsu.state().mode === 'casting'", 4, '연습에서 손 모양으로 발동');
  check((await state()).tech === 'rasengan', '맞는 기술이 나감');
  await step(1.2);
  check((await say()).join() === 'go,손을 앞으로 쭉 밀어요!' || (await say())[0] === 'good', '기술이 나간 뒤 할 동작: ' + (await say())[1]);
  await shot('연습_기술');
  await p.run('__jutsu.scene(null)');
  await until("__jutsu.state().mode === 'idle'", 12, '기술이 끝남');
  await p.run("dispatchEvent(new KeyboardEvent('keydown', { key: '1' }))");
  check((await state()).tech === 'void', '연습에서는 숫자 키로도 나감');
  check((await p.run("[...document.querySelectorAll('#guide .card.done')].map((c) => c.dataset.id).join()")) === 'void,rasengan', '해 본 카드에 표시');
  await p.run('__jutsu.finish()');
  await step(0.5);
  await click('#tryBtn', 4);
  check((await screen()) === 'count', '도전하기를 여러 번 눌러도 한 번만 넘어감');
  await step(0.3);
  check((await text('#count b')) === '', '먼저 무엇을 할지 읽을 시간');
  await step(1.3);
  check((await text('#count b')) === '3', '그다음 셋 · 둘 · 하나');
  await shot('셋둘하나');
  await p.waitFor('[...__jutsu.flow.pics.values()].every((x) => x.complete)', 20000);
  // 그림이 늦게 오면 카드도 시계도 기다리는지
  await p.run('{ const { pics } = __jutsu.flow; window.__pics = new Map(pics); for (const id of pics.keys()) pics.set(id, { complete: false }); }');
  await until("__jutsu.flow.screen === 'quiz'", 6, '도전이 시작됨');
  await step(1.5);
  check(!(await p.run('__jutsu.flow.game.open')) && (await text('#clock')) === '0.00', '그림이 안 왔으면 시계가 안 감');
  await p.run('for (const [id, im] of window.__pics) __jutsu.flow.pics.set(id, im)');

  console.log('도전');
  const want = [];
  for (let k = 0; k < 5; k++) {
    if (!(await until('__jutsu.flow.game.open', 12, `${k + 1}번째 장이 나옴`))) break;
    const id = await p.run('__jutsu.flow.game.target');
    check(await p.run(`(() => { const im = document.querySelector('#card img'); return im.complete && im.naturalWidth === 1320 && im.src.endsWith('/img/hands/${id}.webp'); })()`), `${id} 큰 그림이 카드에 있음`);
    if (k === 0) {
      await p.run("dispatchEvent(new KeyboardEvent('keydown', { key: '1' })); document.querySelector('#guide .card').click()");
      check((await state()).mode !== 'casting', '도전에서는 키 · 안내 카드로 기술이 안 나감');
      await p.run(`__jutsu.scene('${id === 'perfection' ? 'void' : 'perfection'}')`); // 다른 손 모양
      await step(2);
      check((await state()).mode !== 'casting', '다른 손 모양에는 안 나감');
      check(['do', 'fix'].includes((await say())[0]), '도전에서도 할 일을 알려 줌: ' + (await say())[1]);
      await new Promise((r) => setTimeout(r, 500));
      await shot('도전_카드');
    }
    const skip = k === 3; // 한 장은 일부러 못 맺음
    if (skip) {
      await p.run('__jutsu.scene(null)');
      await step(20.2);
      check((await p.run('__jutsu.flow.game.times.at(-1)')) === 20, '20초가 지나면 다음 장으로');
      want.push(20);
      continue;
    }
    await p.run(`__jutsu.scene('${id}')`);
    const t0 = await p.run('__jutsu.flow.game.t');
    await until("__jutsu.state().mode === 'casting'", 5, `${id} 손 모양으로 발동`);
    const took = await p.run('__jutsu.flow.game.times.at(-1)');
    want.push(took);
    await until("__jutsu.flow.steady.shown?.kind === 'good'", 6, '성공을 알림');
    check((await say())[1] === `성공! ${took.toFixed(2)}초`, (await say())[1]);
    if (k === 0) await shot('도전_성공');
    const before = await p.run('__jutsu.flow.game.total');
    await step(1.5);
    check((await p.run('__jutsu.flow.game.total')) === before, `${id}: 기술이 펼쳐지는 동안 시계가 멈춤(맺는 데 ${(took - t0).toFixed(2)}초)`);
    await p.run('__jutsu.scene(null)');
  }
  await until("__jutsu.flow.screen === 'result'", 12, '결과 화면으로');
  const sum = want.reduce((a, c) => a + c, 0).toFixed(2);
  check((await text('#resTime')) === sum, `합친 시간 ${await text('#resTime')} = ${sum}`);
  await step(0.3);
  await new Promise((r) => setTimeout(r, 700));
  await shot('결과');

  console.log('순위에 올리기');
  await click('#saveForm button');
  check((await screen()) === 'result' && (await text('#nickMsg')) !== '', '별명이 비면 알려 줌');
  await p.run("document.querySelector('#nick').focus()");
  for (const ch of '1h번개손') await p.send('Input.dispatchKeyEvent', { type: 'char', text: ch });
  check((await p.run("document.querySelector('#nick').value")) === '1h번개손' && (await screen()) === 'result', '별명 칸에서는 단축키가 안 먹음');
  const had = await p.run('__jutsu.flow.records.mine.length');
  await click('#saveForm button', 6);
  check((await p.run('__jutsu.flow.records.mine.length')) === had + 1, '여러 번 눌러도 한 번만 적힘');
  check((await screen()) === 'home', '첫 화면으로 돌아옴');
  check((await text('#board .me span')) === '1h번개손', '내 기록이 순위에 표시됨: ' + (await text('#board .me')));
  await step(1.8);
  await new Promise((r) => setTimeout(r, 700));
  await shot('첫화면_내기록');
  console.log('다시 시작');
  await p.run('__jutsu.resume()');
  await click('#startBtn');
  await p.waitFor("__jutsu.flow.screen === 'practice'", 8000);
  await p.run('__jutsu.freeze()');
  await step(91);
  await until("__jutsu.flow.screen === 'count'", 8, '연습 시간이 끝나면 저절로 도전으로');
  await p.run("dispatchEvent(new KeyboardEvent('keydown', { key: 'h' }))");
  check((await screen()) === 'home', 'H 키로 처음 화면');
  check(p.logs.length === 0, `오류 · 경고 ${p.logs.length}개 ${p.logs.slice(0, 4).join(' / ').slice(0, 600)}`);
} catch (e) {
  bad.push(e.message);
  console.log('멈춤:', e.stack);
} finally {
  await b.close();
}
console.log(bad.length ? `안 된 것 ${bad.length}개` : '모두 됨');
process.exit(bad.length ? 1 : 0);
