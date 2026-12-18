// 화면 흐름: 첫 화면(시범 + 순위) → 연습 → 3 · 2 · 1 → 도전 5장 → 결과(별명) → 첫 화면
// 그리고 그때그때 무엇을 하면 되는지 한 줄(direct) — 화면 위쪽에 크게 나온다.
// 시간은 엔진이 넘겨 주는 dt 로만 잰다(프레임 찍기에서 시계를 멈추고 한 장면씩 넘길 수 있게).
// 'free' 는 시간 없이 자유롭게 하는 화면(주소 뒤에 ?free · 시험 도구)

import { byId } from './techniques.js';
import { accentOf } from './ui.js';
import { Challenge, LEVELS, PICKS, PRACTICE_SEC, LIMIT_SEC, secText } from './challenge.js';
import { placeOf, cleanName } from './records.js';
import { advise, nextStep, stillWrong, Steady } from './coach.js';

const $ = (s) => document.querySelector(s);
const TOP = 5; // 첫 화면에 보이는 순위
const COUNT_LEAD = 1.4, COUNT_STEP = 0.9; // 도전 앞: 무엇을 할지 읽는 시간 · 3 2 1 한 숫자
const PICK_SEC = 18; // 연습에서 권한 손 모양을 이만큼 못 맺으면 다른 것을 권함
const LEAVE_SEC = 45; // 결과 화면에서 아무것도 안 누르면 첫 화면으로
const REFRESH_SEC = 60; // 첫 화면에서 점수 시트를 다시 읽는 사이
const SMALL_HAND = 0.06; // 손이 화면 높이의 이만큼보다 작으면 더 가까이 오라고 함

function row(cls, ...cells) {
  const li = document.createElement('li');
  li.className = cls;
  for (const [tag, text] of cells) li.appendChild(document.createElement(tag)).textContent = text;
  return li;
}

export class Flow {
  constructor({ ui, audio, records, demo, engine }) {
    Object.assign(this, { ui, audio, records, demo, engine, screen: 'home', t: 0, game: null, opening: false, justSaved: null, rest: 0, played: false, pics: new Map() });
    Object.assign(this, { steady: new Steady(), marks: [], pick: null, pickT: 0, passed: null, tried: new Set(), splashT: 0 });
    this.el = {
      start: $('#start'), startBtn: $('#startBtn'), board: $('#board'), practice: $('#practice'), practiceTime: $('#practiceTime'), tryBtn: $('#tryBtn'),
      splash: $('#splash'), splashTitle: $('#splash b'), splashText: $('#splash p'),
      count: $('#count b'), clock: $('#clock'), marks: $('#marks'), card: $('#card'), cardImg: $('#card img'), cardName: $('#cardName'), cardTime: $('#cardTime'), cardBar: $('#card i'),
      result: $('#result'), resTime: $('#resTime'), resPlace: $('#resPlace'), resList: $('#resList'), form: $('#saveForm'), nick: $('#nick'), nickMsg: $('#nickMsg'), skipBtn: $('#skipBtn'),
    };
    this.el.tryBtn.addEventListener('click', () => this.toChallenge());
    this.el.skipBtn.addEventListener('click', () => this.screen === 'result' && this.go('home'));
    this.el.form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.save();
    });
    this.el.nick.addEventListener('input', () => {
      this.t = 0;
      this.el.nickMsg.textContent = '';
    });
    this.renderBoard();
  }

  /** 카드의 큰 그림을 미리 불러 둔다(카드가 나온 뒤에 불러오면 그림보다 시계가 먼저 감) */
  loadCards() {
    for (const id of Object.values(LEVELS).flat()) {
      const im = new Image();
      im.alt = '';
      im.onerror = () => {
        im.onerror = null;
        im.src = `img/signs/${id}.webp`; // 못 불러오면 안내 카드의 작은 그림으로
      };
      im.src = `img/hands/${id}.webp`;
      this.pics.set(id, im);
    }
  }

  /** 엔진이 읽을 손 모양: 'all' 모두 · 기술 id 그것 하나만 · null 읽지 않음 */
  get signs() {
    if (this.screen === 'quiz') return this.game.open ? this.game.target : null;
    return this.screen === 'count' || this.screen === 'result' ? null : 'all';
  }
  /** 숫자 키 · 안내 카드로 바로 펼쳐도 되는 때(도전에서는 막음) */
  get playing() {
    return this.screen === 'practice' || this.screen === 'free';
  }

  go(screen) {
    const { el, engine } = this;
    this.screen = screen;
    this.t = 0;
    document.body.dataset.screen = screen;
    for (const [p, on] of [[el.start, screen === 'home'], [el.result, screen === 'result']]) {
      p.classList.toggle('gone', !on);
      p.inert = !on;
    }
    engine.layout();
    el.card.classList.remove('in', 'out');
    this.ui.el.subtitle.classList.remove('on'); // 앞 화면의 자막이 남지 않게
    this.flash(null);
    this.steady.reset();
    this.ui.say(null);
    this.marks = [];
    this.pick = null;
    this.pickT = -0.8;
    if (screen === 'home') {
      this.game = null;
      this.rest = 0.3;
      this.played = false;
      engine.source('demo');
      this.renderBoard();
      this.refresh();
    } else if (screen === 'practice') {
      this.tried.clear();
      this.passed = null;
      this.ui.markTried(this.tried);
      this.flash('연습 시간이에요', '왼쪽 그림의 손 모양을 따라 해 보세요', 2.4);
      this.drawPractice();
    } else if (screen === 'count') {
      engine.halt();
      this.last = 0;
      el.count.textContent = '';
    } else if (screen === 'quiz') {
      this.game = new Challenge();
      this.wait = 0;
      el.marks.replaceChildren(...this.game.ids.map((_, i) => Object.assign(document.createElement('li'), { textContent: i + 1 })));
      this.drawClock();
    } else if (screen === 'result') this.openResult();
  }

  /** 엔진이 장면마다 부름. v: 엔진이 본 것 { hands, face, mode, tech, since, launched, charging, progress, size } */
  update(dt, v) {
    this.t += dt;
    const s = this.screen;
    if (s === 'home') this.opening || this.runDemo(dt);
    else if (s === 'practice') this.runPractice(dt);
    else if (s === 'count') this.runCount();
    else if (s === 'quiz') this.runQuiz(dt);
    else if (s === 'result' && this.t > LEAVE_SEC) this.go('home');
    if (this.splashT > 0 && (this.splashT -= dt) <= 0) this.flash(null);
    if (this.screen !== s) return; // 화면이 바뀐 장면은 다음 장면부터
    const m = this.steady.update(this.direct(v), dt);
    this.marks = stillWrong(m?.marks || [], v.hands);
    this.ui.say(m);
  }

  /** 기술 하나가 펼쳐지는 순간 */
  cast(id) {
    this.played = true;
    if (this.screen === 'practice') {
      this.tried.add(id);
      this.ui.markTried(this.tried);
      if (id === this.pick) this.dropPick('성공!', 0.3);
    }
    if (this.screen === 'quiz' && this.game.open && id === this.game.target) {
      this.game.pass();
      this.closeCard(`${secText(this.game.times.at(-1))}초`, true);
    }
  }

  // ---------- 무엇을 하면 되는지 한 줄 ----------
  // kind: do 할 일 · fix 고칠 것 · hold 그대로 유지(차오름) · go 기술이 나간 뒤 더 할 동작 · good 잘됨
  direct(v) {
    const quiz = this.screen === 'quiz', practice = this.screen === 'practice', g = this.game;
    if (this.screen === 'home') {
      const id = this.demo.id;
      return id && !this.opening && v.mode === 'idle' && this.demo.light > 0.4 ? { kind: 'do', id, text: byId[id].how, p: v.charging ? v.progress : 0, now: true } : null;
    }
    if ((!quiz && !this.playing) || this.splashT > 0 || (this.screen === 'free' && !this.ui.guideOn)) return null;
    if (v.mode === 'casting') {
      const { id, name, then } = v.tech;
      if (then && !v.launched) return { kind: 'go', id, text: then, now: true };
      return v.since - (then ? v.launchAt : 0) < 1.5 && this.screen !== 'free' ? { kind: 'good', id, text: quiz ? `성공! ${secText(g.times.at(-1))}초` : `${name} 성공!`, now: true } : null;
    }
    if (v.mode !== 'idle') return null;
    if (v.charging && v.progress > 0.03) return { kind: 'hold', id: v.charging, name: byId[v.charging].name, text: '좋아요, 그대로!', p: v.progress, now: true };
    if (quiz && !g.open) return g.missed.includes(g.times.length - 1) && !g.done ? { kind: 'do', text: '괜찮아요, 다음 손 모양!', now: true } : null;
    const left = PRACTICE_SEC - this.t;
    if (practice && left < 10 && left > 7) return { kind: 'go', text: '곧 도전이 시작돼요!', now: true };
    const target = quiz ? g.target : this.pick, { hands, face, size } = v;
    if (target) {
      if (!hands.length) return { kind: 'fix', text: nextStep(target, hands).text, wait: this.steady.shown ? 0.8 : 0.2 };
      if (Math.max(...hands.map((h) => h.hsS)) < size.h * SMALL_HAND) return { kind: 'fix', text: '카메라에 조금 더 가까이 와요', wait: 0.8 };
    }
    const tip = (quiz ? null : advise(hands, face, target)) || (target && nextStep(target, hands, face)); // 연습에서는 하려는 것에 가장 가까운 술식을 먼저
    if (tip && !tip.far && (!quiz || g.t > 1)) {
      const mine = tip.id === target; // 권한 것(도전에서는 나온 것) — 다른 술식이면 이름을 함께, 조금 더 지켜본 뒤에
      return { kind: 'fix', id: tip.id, name: mine ? '' : byId[tip.id].name, text: tip.text, marks: tip.marks, wait: quiz ? 0.3 : mine ? 0.6 : 1.2 };
    }
    return target ? { kind: 'do', id: target, text: byId[target].how } : null;
  }

  /** 화면 가운데에 잠깐 크게(새 화면이 무엇인지). title 이 null 이면 걷음 */
  flash(title, text = '', sec = 0) {
    const { splash, splashTitle, splashText } = this.el;
    this.splashT = title ? sec : 0;
    if (title) (splashTitle.textContent = title), (splashText.textContent = text);
    splash.classList.toggle('on', !!title);
  }

  // ---------- 첫 화면 ----------
  runDemo(dt) {
    const { demo, engine } = this;
    if (this.t > REFRESH_SEC) {
      this.t = 0;
      this.refresh();
    }
    if (!engine.idle()) return;
    if (demo.id && this.played) {
      demo.hide(); // 기술이 끝났으면 손을 내리고 조금 쉬었다 다음 손
      this.rest = 0.55;
    }
    this.played = false;
    this.rest -= dt;
    if (!demo.id && this.rest <= 0) {
      demo.next();
      this.rest = 6;
      document.body.style.setProperty('--tint', accentOf(demo.id));
    } else if (demo.id && this.rest <= 0) engine.trigger(demo.id); // 혹시 손 모양이 안 읽히면 그냥 펼침
  }

  refresh() {
    this.records.sync().then((ok) => ok && this.screen === 'home' && this.renderBoard());
  }

  renderBoard() {
    const all = this.records.board(), top = all.slice(0, TOP), me = this.justSaved && all.findIndex((r) => r.name.toLowerCase() === this.justSaved.toLowerCase());
    const line = (r, i) => row(i === me ? 'me' : '', ['b', i + 1], ['span', r.name], ['time', `${secText(r.value)}초`]);
    const list = top.map(line);
    if (!all.length) list.push(row('none', ['b', 1], ['span', '첫 기록을 남겨 보세요']));
    while (list.length < TOP) list.push(row('none', ['b', list.length + 1]));
    if (me >= TOP) list.push(line(all[me], me));
    this.el.board.replaceChildren(...list);
  }

  // ---------- 연습 ----------
  runPractice(dt) {
    this.drawPractice();
    if (!this.engine.idle()) return; // 펼치던 기술은 끝까지 보고
    if (this.t >= PRACTICE_SEC) return this.go('count');
    this.pickT += dt;
    if (!this.pick) {
      if (this.pickT < 0) return;
      const id = PICKS.find((x) => !this.tried.has(x) && x !== this.passed) ?? PICKS[Math.floor(Math.random() * PICKS.length)];
      if (!this.showCard(id)) return;
      this.pick = id;
      this.pickT = 0;
    } else if (this.pickT > PICK_SEC) {
      this.passed = this.pick;
      this.dropPick('다른 것도 해 봐요', 1.4);
    }
  }

  /** 권하던 카드를 거둠. rest 초 뒤에 다음 것 */
  dropPick(text, rest) {
    this.el.cardTime.textContent = text;
    this.el.card.classList.add('out');
    this.pick = null;
    this.pickT = -rest;
  }

  drawPractice() {
    const left = Math.max(0, Math.ceil(PRACTICE_SEC - this.t)), text = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (this.el.practiceTime.textContent === text) return;
    this.el.practiceTime.textContent = text;
    this.el.practice.classList.toggle('soon', left <= 10);
  }

  toChallenge() {
    if (this.screen === 'practice') this.go('count');
  }

  runCount() {
    const n = 3 - Math.floor((this.t - COUNT_LEAD) / COUNT_STEP);
    if (n > 3) return;
    if (n <= 0) return this.go('quiz');
    if (n === this.last) return;
    this.last = n;
    const b = this.el.count;
    b.textContent = n;
    b.classList.remove('pop');
    void b.offsetWidth;
    b.classList.add('pop');
    if (this.audio.ready) this.audio.tick({ freq: 900, gain: 0.5 });
  }

  // ---------- 손 모양 카드 · 도전 ----------
  /** 손 모양 한 장을 크게 냄. 그림이 아직 안 왔으면 내지 않고 false */
  showCard(id) {
    const { el } = this, pic = this.pics.get(id);
    if (!pic?.complete) return false;
    el.card.style.setProperty('--accent', accentOf(id));
    el.cardImg.replaceWith(pic);
    el.cardImg = pic;
    el.cardName.textContent = byId[id].name;
    el.cardTime.textContent = '';
    el.card.classList.remove('out');
    void el.card.offsetWidth;
    el.card.classList.add('in');
    if (this.audio.ready) this.audio.whoosh(0.3, { gain: 0.35, from: 500, to: 2600 });
    return true;
  }

  runQuiz(dt) {
    const g = this.game;
    if (g.open) {
      if (g.tick(dt)) {
        this.closeCard('시간이 다 됐어요', false);
        this.wait = 1.6;
      }
      this.drawClock();
      return;
    }
    if (!this.engine.idle()) return; // 기술이 펼쳐지는 동안은 시계도 장도 기다림
    this.wait -= dt;
    if (this.wait > 0) return;
    if (g.done) return this.go('result');
    if (!this.showCard(g.target)) return; // 그림이 다 온 다음에 카드를 내고 시계를 시작
    g.show();
    this.el.marks.children[g.times.length].className = 'now';
  }

  closeCard(text, ok) {
    const { el, game: g } = this, mark = el.marks.children[g.times.length - 1];
    mark.className = ok ? 'ok' : 'miss';
    el.cardTime.textContent = text;
    el.card.classList.add('out');
    this.drawClock();
  }

  drawClock() {
    const g = this.game;
    this.el.clock.textContent = secText(g.total);
    this.el.cardBar.style.transform = `scaleX(${g.open ? 1 - g.t / LIMIT_SEC : 0})`;
  }

  // ---------- 결과 ----------
  openResult() {
    const { el, game: g } = this, total = g.total, { rank, above, below } = placeOf(this.records.board(), Math.round(total * 100) / 100);
    this.saved = false;
    el.resTime.textContent = secText(total);
    const apart = (r) => `${secText(Math.abs(total - r.value))}초`;
    el.resPlace.textContent = above ? `${rank}등이에요. ${rank - 1}등과 ${apart(above)} 차이예요.` : below ? `1등이에요! 2등보다 ${apart(below)} 빨라요.` : '첫 기록이에요!';
    el.resList.replaceChildren(
      ...g.ids.map((id, i) => {
        const li = row(g.missed.includes(i) ? 'miss' : '', ['span', byId[id].name], ['time', `${secText(g.times[i])}초`]);
        li.prepend(Object.assign(new Image(), { src: `img/signs/${id}.webp`, alt: '' }));
        return li;
      }),
    );
    el.nick.value = '';
    el.nickMsg.textContent = '';
    el.nick.focus({ preventScroll: true });
    if (this.audio.ready) this.audio.gong({ freq: 130, gain: 0.5, length: 3 });
  }

  save() {
    const { el, game: g, records } = this;
    if (this.screen !== 'result' || this.saved) return; // 여러 번 눌러도 한 번만
    const name = cleanName(el.nick.value);
    if (!name) {
      el.nickMsg.textContent = '별명을 적어 주세요.';
      el.nick.focus();
      return;
    }
    this.saved = true;
    const r = records.add({ name, value: g.total, extra: g.ids.map((id) => byId[id].name).join(', ') });
    this.justSaved = name;
    this.go('home');
    const best = records.board().find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (best && best.value < r.value) this.ui.toast(`${name}님의 더 빠른 기록 ${secText(best.value)}초가 순위에 남아 있어요`, 5);
  }
}
