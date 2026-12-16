// 화면 위 안내(글 · 단추). 그림(이펙트)은 stage 가, 글과 단추는 여기서.

import { TECHNIQUES, byId } from './techniques.js';
import { BONES, FINGERS } from './handmath.js';

const $ = (sel) => document.querySelector(sel);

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
      start: $('#start'), startBtn: $('#startBtn'), startMsg: $('#startMsg'), voiceBtn: $('#voiceBtn'), voiceState: $('#voiceState'),
      tools: $('#tools'), guide: $('#guide'), charge: $('#charge'), chargeRing: $('#chargeRing'), chargeName: $('#chargeName'), chargeHint: $('#chargeHint'),
      subtitle: $('#subtitle'), subMain: $('#subMain'), subSub: $('#subSub'), toast: $('#toast'), coach: $('#coach'), debug: $('#debug'), stats: $('#stats'),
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
    this.el.chargeHint.textContent = progress < 1 ? '인을 맺는 중' : '발동';
  }

  /** 손가락 도움말 한 줄(안내 카드 바로 위) · 그 술식의 카드도 밝힘 */
  showCoach(tip) {
    const key = tip ? tip.id + tip.text : '';
    if (key === this.coachKey) return;
    this.coachKey = key;
    this.el.coach.classList.toggle('on', !!tip);
    for (const [cid, card] of this.cards) card.classList.toggle('hint', cid === tip?.id);
    if (!tip) return;
    this.el.coach.style.setProperty('--accent', accentOf(tip.id));
    this.el.coach.innerHTML = `<b>${byId[tip.id].name}</b>${tip.text}`;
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

  /** 손 점 보기: 관절 · 뼈 · 손가락 펴짐(초록) / 접힘(회색) · 인 점수 */
  drawDebug(on, hands, sign, size, extra = '') {
    const cv = this.el.debug;
    if (!on) {
      if (cv.dataset.on === '1') {
        cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
        cv.dataset.on = '0';
        this.el.stats.textContent = '';
      }
      return;
    }
    cv.dataset.on = '1';
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(size.w * dpr)) {
      cv.width = Math.round(size.w * dpr);
      cv.height = Math.round(size.h * dpr);
    }
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, size.w, size.h);
    c.lineCap = 'round';
    for (const h of hands) {
      c.strokeStyle = 'rgba(255,255,255,0.8)';
      c.lineWidth = 3;
      for (const [a, b] of BONES) {
        c.beginPath();
        c.moveTo(h.p[a].x, h.p[a].y);
        c.lineTo(h.p[b].x, h.p[b].y);
        c.stroke();
      }
      const fingerOf = {};
      for (const [k, idx] of Object.entries(FINGERS)) for (const i of idx.slice(1)) fingerOf[i] = k;
      for (const i of [2, 3, 4]) fingerOf[i] = 'thumb';
      for (let i = 0; i < 21; i++) {
        const k = fingerOf[i];
        const e = k ? h.ext[k] : 0.5;
        c.fillStyle = k ? `rgb(${Math.round(120 - e * 80)},${Math.round(130 + e * 125)},${Math.round(130 - e * 30)})` : '#fff';
        c.beginPath();
        c.arc(h.p[i].x, h.p[i].y, i % 4 === 0 && i ? 7 : 5, 0, Math.PI * 2);
        c.fill();
      }
      c.font = '600 15px "Pretendard", "Malgun Gothic", sans-serif';
      c.fillStyle = '#fff';
      c.fillText(`${h.side === 'Right' ? '오른손' : '왼손'}  엄${(h.ext.thumb * 100) | 0} 검${(h.ext.index * 100) | 0} 중${(h.ext.middle * 100) | 0} 약${(h.ext.ring * 100) | 0} 새${(h.ext.pinky * 100) | 0}`, h.wrist.x - 90, h.wrist.y + 28);
    }
    const top = Object.entries(sign.scores || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([k, v]) => `${byId[k]?.name || k} ${(v * 100) | 0}`)
      .join('\n');
    this.el.stats.textContent = `인 점수\n${top}\n${extra}`;
  }
}
