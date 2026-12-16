// 머리 없는 엣지를 띄워 페이지를 조종하는 작은 도구(시험 · 프레임 찍기용).
// 가짜 카메라(--use-fake-device-for-media-stream)와 GPU 를 켠다.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ port = 9455, gpu = true, extra = [] } = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'jutsu-cdp-'));
  const args = [
    '--headless=new', '--no-first-run', '--mute-audio', '--autoplay-policy=no-user-gesture-required',
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader',
    ...(gpu ? ['--use-angle=d3d11', '--enable-gpu-rasterization'] : ['--disable-gpu']),
    '--remote-debugging-port=' + port, '--user-data-dir=' + profile, ...extra, 'about:blank',
  ];
  const proc = spawn(EDGE, args, { stdio: 'ignore' });
  for (let i = 0; i < 150; i++) {
    try {
      await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
      break;
    } catch {
      await wait(200);
    }
  }
  const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  const bws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((r) => (bws.onopen = r));
  let bid = 0;
  const bwait = new Map();
  bws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (bwait.has(m.id)) bwait.get(m.id)(m), bwait.delete(m.id);
  };
  const browserSend = (method, params) => new Promise((r) => (bwait.set(++bid, r), bws.send(JSON.stringify({ id: bid, method, params }))));

  async function open(url, width = 1920, height = 1080) {
    const { result } = await browserSend('Target.createTarget', { url: 'about:blank', newWindow: true, width, height });
    const ws = new WebSocket(`ws://127.0.0.1:${port}/devtools/page/${result.targetId}`);
    await new Promise((r) => (ws.onopen = r));
    let id = 0;
    const waiting = new Map();
    const logs = [];
    const listeners = [];
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && waiting.has(m.id)) waiting.get(m.id)(m), waiting.delete(m.id);
      for (const [name, fn] of listeners) if (m.method === name) fn(m.params);
      if (m.method === 'Runtime.exceptionThrown') logs.push('예외: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
      if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type))
        logs.push((m.params.type === 'error' ? '오류: ' : '경고: ') + m.params.args.map((a) => a.value ?? a.description).join(' '));
      if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') logs.push('기록: ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
    };
    const send = (method, params = {}) =>
      Promise.race([
        new Promise((r) => (waiting.set(++id, r), ws.send(JSON.stringify({ id, method, params })))),
        new Promise((_, no) => setTimeout(() => no(new Error('브라우저가 60초 안에 답하지 않음: ' + method)), 60000)),
      ]);
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Log.enable');
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url });
    return {
      logs,
      send,
      on: (name, fn) => listeners.push([name, fn]),
      async run(expr) {
        const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
        if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
        return r.result?.result?.value;
      },
      async shot(file, opts = {}) {
        const r = await send('Page.captureScreenshot', { format: opts.format || 'png', quality: opts.quality });
        fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
      },
      async waitFor(expr, ms = 30000) {
        const t0 = Date.now();
        while (Date.now() - t0 < ms) {
          try {
            if (await this.run(`!!(${expr})`)) return true; // 큰 객체를 통째로 옮기지 않게 참 · 거짓만
          } catch {}
          await wait(150);
        }
        throw new Error('기다려도 안 됨: ' + expr);
      },
    };
  }

  return {
    open,
    async close() {
      // 브라우저가 답하기 전에 닫히면 답이 안 오기도 한다 — 2초만 기다리고 끈다
      await Promise.race([browserSend('Browser.close').catch(() => {}), wait(2000)]);
      try { bws.close(); } catch {}
      proc.kill();
      await wait(300);
      try {
        fs.rmSync(profile, { recursive: true, force: true });
      } catch {}
    },
  };
}
