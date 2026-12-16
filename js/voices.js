// 외침 음성 폴더. 음성 파일은 인터넷(공개 저장소)에 올리지 않고, 교실 컴퓨터에서 폴더를 한 번 골라 넣는다.
// 고른 파일은 이 브라우저 안(IndexedDB)에 남아, 다음에 열 때 다시 고르지 않아도 된다.
// 파일 이름에 술식 이름(예: 무량공처.mp3 · void.wav)이 들어 있으면 그 술식의 외침이 된다.

import { TECHNIQUES } from './techniques.js';

const STORE = 'voices';
const PICS = 'pictures'; // 분신 대신 띄울 그림(같은 방식으로 폴더에서 고름)

// 음성 · 그림을 따로 담고 판 번호를 적지 않는다(판을 올리면 옛 탭이 열려 있을 때 새 화면이 열리지 못하고 멈춤)
function openDb(store) {
  return new Promise((res, rej) => {
    const r = indexedDB.open('sonkkeut-' + store);
    r.onupgradeneeded = () => r.result.createObjectStore(store);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function tx(mode, fn, store = STORE) {
  const db = await openDb(store);
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const out = fn(t.objectStore(store));
    t.oncomplete = () => res(out?.result ?? out);
    t.onerror = () => rej(t.error);
  });
}

const norm = (s) => s.toLowerCase().normalize('NFC').replace(/\.[a-z0-9]+$/, '').replace(/[\s_\-.()[\]·]/g, '');

/** 파일 이름 → 술식 id(가장 길게 맞는 이름으로) */
export function matchTechnique(fileName) {
  const n = norm(fileName);
  let best = null, bestLen = 0;
  for (const t of TECHNIQUES)
    for (const v of t.voiceNames) {
      const k = norm(v);
      if (k && n.includes(k) && k.length > bestLen) (best = t.id), (bestLen = k.length);
    }
  return best;
}

/** 모으는 동안 쓸 파일이면 술식 이름표 뒤에 ~charge 를 붙인다 */
const stageOf = (id, name) => (id && /모으기|충전/.test(name.normalize('NFC')) ? id + '~charge' : id);

/** 폴더(또는 파일 여러 개)를 고르게 한다 */
export function pickVoiceFiles(accept = 'audio/*,.mp3,.wav,.ogg,.m4a,.webm') {
  return new Promise((res) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = accept;
    input.setAttribute('webkitdirectory', '');
    input.style.display = 'none';
    document.body.appendChild(input);
    input.addEventListener('change', () => {
      res([...(input.files || [])]);
      input.remove();
    });
    input.addEventListener('cancel', () => {
      res([]);
      input.remove();
    });
    input.click();
  });
}

/** 여는 파일(바탕화면의 손끝 술식.html)이 주소의 # 뒤에 실어 보낸 묶음을 파일들로 푼다. # 뒤는 서버로 가지 않는다. */
export async function unpack(b64) {
  const buf = await (await fetch('data:application/octet-stream;base64,' + b64)).arrayBuffer();
  const n = new DataView(buf).getUint32(0, true);
  let at = 4 + n;
  return JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))).map(([name, type, size]) => new File([buf.slice(at, (at += size))], name, { type }));
}

/** 고른 파일을 이 브라우저에 담는다. 돌려주는 값: 넣은 것 · 못 맞춘 파일 이름 */
export async function saveVoiceFiles(files) {
  const put = [], skipped = [];
  const chosen = new Map();
  for (const f of files) {
    if (/이펙트/.test(f.name.normalize('NFC'))) continue; // 이펙트 영상(webm)은 음성이 아님
    if (!/^audio\//.test(f.type) && !/\.(mp3|wav|ogg|m4a|webm)$/i.test(f.name)) continue;
    const id = stageOf(matchTechnique(f.name), f.name);
    if (!id) {
      skipped.push(f.name);
      continue;
    }
    chosen.set(id, f); // 같은 술식 파일이 여럿이면 나중 것
  }
  for (const [id, f] of chosen) {
    const data = await f.arrayBuffer();
    await tx('readwrite', (s) => s.put({ name: f.name, type: f.type, data, at: Date.now() }, id));
    put.push({ id, name: f.name });
  }
  return { put, skipped };
}

/** 말 사이의 긴 빈틈(0.3초 넘는 것)을 0.16초로 줄인다 — 영역은 3초 남짓이라, 외침이 그 안에 들어오게 */
function tighten(ctx, buf) {
  const n = Math.round(buf.sampleRate * 0.02), x = buf.getChannelData(0), rms = [];
  for (let k = 0; (k + 1) * n <= buf.length; k++) {
    let e = 0;
    for (let i = k * n; i < (k + 1) * n; i++) e += x[i] * x[i];
    rms.push(Math.sqrt(e / n));
  }
  const quiet = Math.max(...rms) * 0.025; // 가장 큰 소리보다 32dB 작으면 빈틈
  const keep = [[0, buf.length]]; // 남길 자리(표본 번호)
  for (let i = 0; i < rms.length; i++) {
    if (rms[i] >= quiet) continue;
    const from = i;
    while (i < rms.length && rms[i] < quiet) i++;
    if (from && i < rms.length && i - from > 15) {
      keep[keep.length - 1][1] = (from + 4) * n;
      keep.push([(i - 4) * n, buf.length]);
    }
  }
  if (keep.length < 2) return buf;
  const out = ctx.createBuffer(buf.numberOfChannels, keep.reduce((s, [a, b]) => s + b - a, 0), buf.sampleRate);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const src = buf.getChannelData(c), dst = out.getChannelData(c);
    let at = 0;
    keep.forEach(([a, b], k) => {
      for (let i = a; i < b; i++) dst[at++] = src[i] * Math.min(1, k ? (i - a) / n : 1, k < keep.length - 1 ? (b - i) / n : 1); // 이은 자리는 0.02초씩 여리게
    });
  }
  return out;
}

/** 담아 둔 음성을 모두 풀어 소리 엔진에 건다 */
export async function loadVoices(audioEngine) {
  if (!audioEngine.ctx) return [];
  let keys = [], vals = [];
  try {
    keys = await tx('readonly', (s) => s.getAllKeys());
    vals = await tx('readonly', (s) => s.getAll());
  } catch {
    return [];
  }
  const ok = [];
  for (let i = 0; i < keys.length; i++) {
    try {
      const buf = await audioEngine.ctx.decodeAudioData(vals[i].data.slice(0));
      const domain = TECHNIQUES.find((t) => t.id === keys[i])?.kind === 'domain';
      audioEngine.setVoice(keys[i], domain ? tighten(audioEngine.ctx, buf) : buf);
      ok.push(keys[i]);
    } catch (e) {
      console.warn('음성을 풀지 못함', keys[i], e);
    }
  }
  return ok;
}

export async function clearVoices(audioEngine) {
  await tx('readwrite', (s) => s.clear());
  for (const t of TECHNIQUES) audioEngine.setVoice(t.id, null);
}

/** 담아 둔 음성의 술식 id 목록(소리 엔진 없이도 읽힘) */
export async function storedVoiceIds() {
  try {
    return await tx('readonly', (s) => s.getAllKeys());
  } catch {
    return [];
  }
}

/** 그림 폴더: 파일 이름에 술식 이름이 있으면 그 술식에, 쓰는 사람 이름(성이나 이름만이라도)이 있으면 그 사람의 술식 모두에 쓴다. 이 브라우저 안에만 남는다. */
export async function savePictureFiles(files) {
  const chosen = new Map();
  const pics = files.filter((f) => /^image\//.test(f.type));
  for (const f of pics) for (const t of TECHNIQUES) if (t.user.split(' ').filter(Boolean).some((n) => f.name.normalize('NFC').includes(n))) chosen.set(t.id, f);
  for (const f of pics) if (matchTechnique(f.name)) chosen.set(stageOf(matchTechnique(f.name), f.name), f); // 술식 이름이 먼저
  for (const [id, f] of chosen) {
    const data = await f.arrayBuffer();
    await tx('readwrite', (s) => s.put({ type: f.type, data }, id), PICS);
  }
  return chosen.size;
}

// 이펙트 영상(검은 배경): 모으기 · 나가기 둘이 다 있어야 씀
const FX = 'effects';
export async function saveEffectFiles(files) {
  let n = 0;
  for (const f of files) {
    const id = stageOf(matchTechnique(f.name), f.name);
    if (!id || !/^video\//.test(f.type)) continue;
    const data = await f.arrayBuffer();
    await tx('readwrite', (s) => s.put({ type: f.type, data }, id), FX);
    n++;
  }
  return n;
}

/** 담아 둔 이펙트 영상을 바로 틀 수 있게 준비해 돌려준다: Map(술식 id → { charge, main, color }) */
export async function loadEffects() {
  const out = new Map();
  try {
    const keys = await tx('readonly', (s) => s.getAllKeys(), FX), vals = await tx('readonly', (s) => s.getAll(), FX);
    const els = {};
    for (let i = 0; i < keys.length; i++) {
      const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', src: URL.createObjectURL(new Blob([vals[i].data], { type: vals[i].type })) });
      await new Promise((res, rej) => ((v.onloadeddata = res), (v.onerror = () => rej(new Error('영상을 열지 못함: ' + keys[i])))));
      els[keys[i]] = v;
    }
    for (const id of Object.keys(els)) if (els[id + '~charge']) out.set(id, { main: els[id], charge: els[id + '~charge'], color: tone(els[id + '~charge']) });
  } catch (e) {
    console.warn('이펙트 영상을 불러오지 못함', e);
  }
  return out;
}

/** 영상에서 가장 짙은 색(고리 · 카드 · 입자 색을 이펙트에 맞추려고) */
function tone(v) {
  const c = Object.assign(document.createElement('canvas'), { width: 64, height: 36 }), g = c.getContext('2d');
  g.drawImage(v, 0, 0, 64, 36);
  const d = g.getImageData(0, 0, 64, 36).data, s = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) {
    const w = (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) ** 2;
    for (let k = 0; k < 3; k++) s[k] += d[i + k] * w;
  }
  const m = Math.max(...s) || 1;
  return '#' + s.map((x) => Math.round(90 + 165 * (x / m)).toString(16).padStart(2, '0')).join('');
}

export async function loadPictures(aura) {
  try {
    const keys = await tx('readonly', (s) => s.getAllKeys(), PICS), vals = await tx('readonly', (s) => s.getAll(), PICS);
    for (let i = 0; i < keys.length; i++) await aura.setPicture(keys[i], new Blob([vals[i].data], { type: vals[i].type }));
    return keys.length;
  } catch (e) {
    console.warn('그림을 불러오지 못함', e);
    return 0;
  }
}
