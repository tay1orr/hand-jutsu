// 시험 화면(?test): 진짜 카메라 대신 그린 방 · 사람 · 가상 손을 쓴다.
// 프레임 찍기 · 이펙트 만들기를 카메라 없이 할 수 있게 하려는 것(가상 손은 인 판정에도 그대로 들어간다).

import { sceneHands } from './handmodel.js';
import { BONES } from './handmath.js';

const W = 1280, H = 720;
const MW = 256, MH = 256;

export class TestCam {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d');
    this.maskCanvas = document.createElement('canvas');
    this.maskCanvas.width = MW;
    this.maskCanvas.height = MH;
    this.mctx = this.maskCanvas.getContext('2d', { willReadFrequently: true });
    this.scene = null;
    this.opts = {};
    this.raw = null; // 직접 넣은 손
    this.face = { mouth: { x: 0.5, y: 0.37 } };
    this.t = 0;
    this.videoWidth = W;
    this.videoHeight = H;
    this.mask = this.drawMask();
  }

  // 사람 실루엣(거울 안 한 영상 좌표 · 가운데 서 있음)
  personPath(ctx, sx, sy) {
    ctx.beginPath();
    ctx.ellipse(0.5 * sx, 0.3 * sy, 0.075 * sx * (H / W) * 1.6, 0.13 * sy, 0, 0, Math.PI * 2);
    ctx.moveTo(0.3 * sx, 1.02 * sy);
    ctx.bezierCurveTo(0.3 * sx, 0.62 * sy, 0.36 * sx, 0.5 * sy, 0.5 * sx, 0.48 * sy);
    ctx.bezierCurveTo(0.64 * sx, 0.5 * sy, 0.7 * sx, 0.62 * sy, 0.7 * sx, 1.02 * sy);
    ctx.closePath();
  }

  drawMask() {
    const c = this.mctx;
    c.fillStyle = '#000';
    c.fillRect(0, 0, MW, MH);
    c.fillStyle = '#fff';
    this.personPath(c, MW, MH);
    c.fill();
    const img = c.getImageData(0, 0, MW, MH).data;
    const data = new Uint8Array(MW * MH);
    for (let i = 0; i < data.length; i++) data[i] = img[i * 4];
    return { data, w: MW, h: MH };
  }

  setScene(name, opts = {}) {
    this.scene = name;
    this.opts = opts;
    this.raw = null;
  }

  setRaw(hands) {
    this.raw = hands;
    this.scene = null;
  }

  currentHands() {
    if (this.raw) return this.raw;
    if (!this.scene) return [];
    const bob = this.opts.still ? 0 : Math.sin(this.t * 1.3) * 0.004;
    return sceneHands(this.scene, { aspect: W / H, size: this.opts.size || 0.2, dx: this.opts.dx || 0, dy: (this.opts.dy || 0) + bob });
  }

  /** 한 장면 그리기 · 손 읽기 흉내 */
  update(dt) {
    this.t += dt;
    const c = this.ctx;
    // 교실 벽 · 칠판 · 창
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#c9c3b6');
    g.addColorStop(1, '#a59d8f');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#2f4a3c';
    c.fillRect(W * 0.08, H * 0.12, W * 0.5, H * 0.36);
    c.fillStyle = '#dfe9f2';
    c.fillRect(W * 0.68, H * 0.1, W * 0.22, H * 0.42);
    c.fillStyle = '#8a7a64';
    c.fillRect(0, H * 0.86, W, H * 0.14);
    // 사람
    c.fillStyle = '#3d4b66';
    this.personPath(c, W, H);
    c.fill();
    c.fillStyle = '#e3b896';
    c.beginPath();
    c.ellipse(0.5 * W, 0.3 * H, 0.075 * W * (H / W) * 1.6, 0.13 * H, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#2a1f1a';
    c.beginPath();
    c.ellipse(0.5 * W, 0.22 * H, 0.08 * W * (H / W) * 1.6, 0.07 * H, 0, Math.PI, 0);
    c.fill();
    // 가상 손(굵은 살색 선)
    const hands = this.currentHands();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const h of hands) {
      const size = Math.hypot((h.n[0].x - h.n[9].x) * W, (h.n[0].y - h.n[9].y) * H);
      c.strokeStyle = '#e8bd9b';
      c.lineWidth = size * 0.24;
      for (const [a, b] of BONES) {
        c.beginPath();
        c.moveTo(h.n[a].x * W, h.n[a].y * H);
        c.lineTo(h.n[b].x * W, h.n[b].y * H);
        c.stroke();
      }
      c.fillStyle = '#e8bd9b';
      c.beginPath();
      c.moveTo(h.n[0].x * W, h.n[0].y * H);
      for (const i of [1, 5, 9, 13, 17]) c.lineTo(h.n[i].x * W, h.n[i].y * H);
      c.closePath();
      c.fill();
    }
    this.hands = hands;
    // 가림판에도 손을 그린다(진짜 사람 오려 내기는 손까지 사람으로 본다)
    const m = this.mctx;
    m.fillStyle = '#000';
    m.fillRect(0, 0, MW, MH);
    m.fillStyle = '#fff';
    m.strokeStyle = '#fff';
    this.personPath(m, MW, MH);
    m.fill();
    m.lineCap = 'round';
    for (const h of hands) {
      const size = Math.hypot((h.n[0].x - h.n[9].x) * MW, (h.n[0].y - h.n[9].y) * MH);
      m.lineWidth = Math.max(2, size * 0.3);
      for (const [a, b] of BONES) {
        m.beginPath();
        m.moveTo(h.n[a].x * MW, h.n[a].y * MH);
        m.lineTo(h.n[b].x * MW, h.n[b].y * MH);
        m.stroke();
      }
    }
    const img = m.getImageData(0, 0, MW, MH).data;
    for (let i = 0; i < this.mask.data.length; i++) this.mask.data[i] = img[i * 4];
  }

  detect() {
    const sc = this.scene;
    let face = null;
    if (sc === 'fireballRing') face = { mouth: { x: 0.5, y: 0.36 }, at: performance.now() };
    else face = { mouth: { x: 0.5, y: 0.37 }, at: performance.now() };
    return { hands: this.hands || [], mask: this.mask, face, fresh: true };
  }
}
