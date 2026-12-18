// 화면 위 안내(글 · 단추). 그림(이펙트)은 stage 가, 글과 단추는 여기서.

import { TECHNIQUES, byId } from './techniques.js';
import { BONES, FINGERS } from './handmath.js';

const $ = (sel) => document.querySelector(sel);

// 관절 번호 → 어느 손가락인지
const FINGER_OF = Object.fromEntries([...Object.entries(FINGERS).flatMap(([f, idx]) => idx.map((i) => [i, f])), ...[2, 3, 4].map((i) => [i, 'thumb'])]);

// 술식마다 안내 그림의 색
const ACCENT = {
  void: '#8ec5ff', shrine: '#ff6b5e', garden: '#9d8cff', perfection: '#c7f08a', love: '#ffd36e',
  purple: '#c78bff', fuga: '#ff9a3c', rasengan: '#6fd6ff', chidori: '#9fd3ff', clone: '#ffb347', fireball: '#ff7a3d',
  swell: '#5fe0b8',
};
export const accentOf = (id) => ACCENT[id] || '#fff';
/** 넣은 이펙트 영상의 색으로 바꿈 */
export const setAccent = (id, color) => {
  ACCENT[id] = color;
  document.querySelector(`.card[data-id="${id}"]`)?.style.setProperty('--accent', color);
};

export class UI {
  constructor() {
    this.el = {
      start: $('#start'), startBtn: $('#startBtn'), startMsg: $('#startMsg'), voiceState: $('#voiceState'),
      tools: $('#tools'), guide: $('#guide'), charge: $('#charge'), chargeRing: $('#chargeRing'), chargeName: $('#chargeName'), chargeHint: $('#chargeHint'),
      subtitle: $('#subtitle'), subMain: $('#subMain'), subSub: $('#subSub'), toast: $('#toast'),
      say: $('#say'), sayBox: $('#say p'), sayName: $('#sayName'), sayText: $('#sayText'), debug: $('#debug'), stats: $('#stats'),
    };
    this.cards = new Map();
    this.guideOn = true;
    this.toastTimer = 0;
    this.buildGuide();
  }

  buildGuide() {
    const g = this.el.guide;
    g.innerHTML = '';
    for (const t of TECHNIQUES) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'card';
      card.dataset.id = t.id;
      card.style.setProperty('--accent', accentOf(t.id));
      // 손 그림은 tools/hands 에서 뽑은 것(실제 손 모양 + 관절). 설명은 마우스를 올리면 나온다.
      card.title = `${t.user || t.work} · ${t.guide.replaceAll('\n', ' ')}`;
      card.innerHTML = `<img class="hand" src="img/signs/${t.id}.webp" alt="" draggable="false"><span class="nm">${t.name}</span><kbd>${t.key}</kbd><i class="fill"></i>`;
      g.appendChild(card);
      this.cards.set(t.id, card);
    }
  }

  showGuide(on) {
    this.guideOn = on;
    this.el.guide.dataset.mode = on ? 'strip' : 'hidden';
  }

  /** 인을 맺는 중: 손 가까이에 고리 · 이름 */
  showCharge(id, progress, at) {
    const el = this.el.charge;
    for (const [cid, card] of this.cards) card.style.setProperty('--p', cid === id ? progress.toFixed(3) : 0);
    if (!id || progress <= 0.02) {
      el.classList.remove('on');
      return;
    }
    const t = byId[id];
    el.classList.add('on');
    el.style.setProperty('--accent', accentOf(id));
    el.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`;
    this.el.chargeRing.style.strokeDashoffset = String(100 - progress * 100);
    if (this.el.chargeName.textContent !== t.name) this.el.chargeName.textContent = t.name;
    this.el.chargeHint.textContent = progress < 1 ? '그대로 유지해요' : '발동';
  }

  /**
   * 지금 할 일 한 줄(화면 위쪽에 크게). 말이 바뀔 때마다 톡 튀어 눈에 띄게 하고, 그 술식의 안내 카드도 밝힌다
   * @param {{kind:string, text:string, id?:string, name?:string, p?:number}|null} m
   */
  say(m) {
    const { say, sayBox, sayName, sayText } = this.el, key = m ? [m.kind, m.name, m.text].join() : '';
    if (m) say.style.setProperty('--p', (m.p ?? 0).toFixed(3));
    if (key === this.sayKey) return;
    this.sayKey = key;
    say.classList.toggle('on', !!m);
    for (const [cid, card] of this.cards) card.classList.toggle('hint', cid === m?.id);
    if (!m) return;
    say.dataset.kind = m.kind;
    if (m.id) say.style.setProperty('--accent', accentOf(m.id));
    sayName.textContent = m.name || '';
    sayText.textContent = m.text;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) sayBox.animate([{ transform: 'scale(.82)' }, { transform: 'scale(1.06)', offset: 0.6 }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
  }

  /** 연습에서 해 본 술식의 카드에 표시 */
  markTried(ids) {
    for (const [id, card] of this.cards) card.classList.toggle('done', ids.has(id));
  }

  hideCharge() {
    this.el.charge.classList.remove('on');
    for (const card of this.cards.values()) card.style.setProperty('--p', 0);
  }

  setActive(id) {
    for (const [cid, card] of this.cards) card.classList.toggle('active', cid === id);
    document.body.classList.toggle('casting', !!id);
  }

  subtitle(main, sub = '', dur = 3) {
    const s = this.el.subtitle;
    this.el.subMain.textContent = main;
    this.el.subSub.textContent = sub;
    s.classList.remove('on');
    void s.offsetWidth;
    s.classList.add('on');
    clearTimeout(this.subTimer);
    this.subTimer = setTimeout(() => s.classList.remove('on'), dur * 1000);
  }

  toast(msg, dur = 2.6) {
    const t = this.el.toast;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.remove('on'), dur * 1000);
  }

  setToolState(name, on) {
    const b = this.el.tools.querySelector(`[data-tool="${name}"]`);
    if (b) b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  /**
   * 카메라에 비친 손 위의 점과 뼈: 펴진 손가락은 초록 점, 접힌 손가락은 회색 점
   * @param {{i:number, f:string, act:string}[]} marks 고칠 손가락 — 빨갛게 하고 손끝에 할 일을 적음
   * @param {string|null} tint 맺는 중인 술식의 색
   * @param {boolean} nums 살펴보기용 숫자도(Shift+D)
   */
  drawHands(hands, size, { dots, nums, marks, tint, alpha }) {
    const cv = this.el.debug;
    if (!dots && !nums) hands = [];
    if (!hands.length && !this.drawn) return;
    this.drawn = hands.length > 0;
    const w = Math.round(size.w), h = Math.round(size.h);
    if (cv.width !== w || cv.height !== h) Object.assign(cv, { width: w, height: h });
    const c = cv.getContext('2d');
    c.globalAlpha = alpha;
    c.clearRect(0, 0, w, h);
    c.lineCap = c.lineJoin = 'round';
    for (const [i, hand] of hands.entries()) {
      if (dots) this.drawHand(c, hand, marks.filter((m) => m.i === i), tint, size.h);
      if (!nums) continue;
      const pct = (f) => (hand.ext[f] * 100) | 0;
      c.font = '600 15px "Pretendard", "Malgun Gothic", sans-serif';
      c.textAlign = 'center';
      c.fillStyle = '#fff';
      c.fillText(`${hand.side === 'Right' ? '오른손' : '왼손'}  엄${pct('thumb')} 검${pct('index')} 중${pct('middle')} 약${pct('ring')} 새${pct('pinky')}`, hand.wrist.x, hand.wrist.y + 28);
    }
  }

  drawHand(c, hand, marks, tint, screenH) {
    const k = Math.max(0.7, Math.min(1.7, hand.hsS / 100)), fix = new Set(marks.map((m) => m.f)); // 손이 크게 보이면 선도 굵게
    const line = (bones, color, width) => {
      c.strokeStyle = color;
      c.lineWidth = width * k;
      c.beginPath();
      for (const [a, b] of bones) {
        c.moveTo(hand.p[a].x, hand.p[a].y);
        c.lineTo(hand.p[b].x, hand.p[b].y);
      }
      c.stroke();
    };
    const bad = BONES.filter(([a, b]) => fix.has(FINGER_OF[b]) && FINGER_OF[a] === FINGER_OF[b]);
    line(BONES, 'rgba(0,0,0,.5)', 8);
    line(BONES, tint || '#fff', 4);
    if (bad.length) line(bad, '#fff', 15), line(bad, '#e5321c', 10);
    for (let i = 0; i < 21; i++) {
      const f = FINGER_OF[i], e = f ? hand.ext[f] : 1, tip = i % 4 === 0 && i > 0;
      c.beginPath();
      c.arc(hand.p[i].x, hand.p[i].y, (tip ? 9 : 5.5) * k, 0, Math.PI * 2);
      c.fillStyle = fix.has(f) ? '#e5321c' : tint || (f ? `rgb(${Math.round(120 - e * 80)},${Math.round(130 + e * 125)},${Math.round(130 - e * 30)})` : '#fff');
      c.fill();
      c.lineWidth = (tip ? 2.5 : 1.5) * k;
      c.strokeStyle = fix.has(f) || tint ? '#fff' : 'rgba(0,0,0,.6)';
      c.stroke();
    }
    if (marks.length > 2) return; // 여러 손가락이면 색만(글은 위 안내에 있음)
    const px = Math.round(screenH * 0.028);
    c.font = `800 ${px}px "Pretendard", "Malgun Gothic", sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const { f, act } of marks) {
      const tip = hand.p[FINGERS[f][3]], root = hand.p[FINGERS[f][0]], len = Math.hypot(tip.x - root.x, tip.y - root.y) || 1;
      const x = tip.x + ((tip.x - root.x) / len) * px * 2.1, half = c.measureText(act).width / 2 + px * 0.5;
      const y = Math.max(screenH * 0.24, tip.y + ((tip.y - root.y) / len) * px * 1.5); // 위 안내판에 가리지 않게
      c.fillStyle = '#e5321c';
      c.fillRect(x - half, y - px * 0.78, half * 2, px * 1.5);
      c.fillStyle = '#fff';
      c.fillText(act, x, y);
    }
    c.textBaseline = 'alphabetic';
  }

  /** 살펴보기용 숫자: 인 점수 위에서 넷 · 인식 시간 */
  showStats(s) {
    const top = s && Object.entries(s.scores).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${byId[k].name} ${(v * 100) | 0}`);
    const text = s ? ['인 점수', ...top, s.extra].join('\n') : '';
    if (this.el.stats.textContent !== text) this.el.stats.textContent = text;
  }
}
