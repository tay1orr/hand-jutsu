// 외침 음성 폴더. 음성 파일은 인터넷(공개 저장소)에 올리지 않고, 교실 컴퓨터에서 폴더를 한 번 골라 넣는다.
// 고른 파일은 이 브라우저 안(IndexedDB)에 남아, 다음에 열 때 다시 고르지 않아도 된다.
// 파일 이름에 술식 이름(예: 무량공처.mp3 · void.wav)이 들어 있으면 그 술식의 외침이 된다.

import { TECHNIQUES } from './techniques.js';

const DB = 'sonkkeut-voices';
const STORE = 'voices';

function openDb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

async function tx(mode, fn) {
  const db = await openDb();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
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

/** 폴더(또는 파일 여러 개)를 고르게 한다 */
export function pickVoiceFiles() {
  return new Promise((res) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = 'audio/*,.mp3,.wav,.ogg,.m4a,.webm';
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

/** 고른 파일을 이 브라우저에 담는다. 돌려주는 값: 넣은 것 · 못 맞춘 파일 이름 */
export async function saveVoiceFiles(files) {
  const put = [], skipped = [];
  const chosen = new Map();
  for (const f of files) {
    if (!/^audio\//.test(f.type) && !/\.(mp3|wav|ogg|m4a|webm)$/i.test(f.name)) continue;
    const id = matchTechnique(f.name);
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
      audioEngine.setVoice(keys[i], buf);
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
