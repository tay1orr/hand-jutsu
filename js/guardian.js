// 수호령: 인을 맺는 동안 사람 뒤에 크고 옅게 나타나, 게이지가 찰수록 또렷해지고 술식이 끝날 때까지 남는다.
// 기술마다 모티프가 다른 동물 신령 — 모두 이 앱을 위해 새로 디자인해 코드로 그린 것이다.
import * as THREE from 'three';
import { CAMERA_GLSL, cameraUniforms } from './effects/_kit.js';

const W = 1000, H = 1200;
// top: 머리 위 모양 · face: 얼굴 폭/길이 · a 바탕 · b 무늬 · c 빛 · mark: 이마와 망토 무늬
export const GUARDIANS = {
  void: { name: '별지도 두루미', top: 'plume', face: [150, 250], beak: 1, a: '#17264f', b: '#dfe9ff', c: '#8ec5ff', mark: 'star' },
  shrine: { name: '등롱 호랑이', top: 'round', face: [235, 215], a: '#5a1712', b: '#f0b25a', c: '#ff6b5e', mark: 'stripe' },
  garden: { name: '달빛 사슴', top: 'antler', face: [160, 260], a: '#1d2447', b: '#b9c3ee', c: '#9d8cff', mark: 'moon' },
  perfection: { name: '조각보 거북', top: 'shell', face: [200, 190], a: '#2f4a2a', b: '#e2d48a', c: '#c7f08a', mark: 'patch' },
  love: { name: '은방울 토끼', top: 'long', face: [180, 215], a: '#6b4a2a', b: '#fff0cf', c: '#ffd36e', mark: 'knot' },
  purple: { name: '쌍뿔 해태', top: 'horn', face: [230, 220], a: '#3a1d5c', b: '#d9b8ff', c: '#c78bff', mark: 'spiral' },
  fuga: { name: '불가마 곰', top: 'round', face: [250, 225], a: '#4a2413', b: '#e08a3c', c: '#ff9a3c', mark: 'flame' },
  rasengan: { name: '소용돌이 고래', top: 'fin', face: [270, 200], a: '#123c5a', b: '#bfeaff', c: '#6fd6ff', mark: 'spiral', side: -1 },
  chidori: { name: '번개 표범', top: 'point', face: [205, 215], a: '#1b2c55', b: '#c8dcff', c: '#9fd3ff', mark: 'bolt' },
  clone: { name: '안개 수달', top: 'small', face: [225, 200], a: '#4d3a24', b: '#f1d3a0', c: '#ffb347', mark: 'patch' },
  fireball: { name: '화롯불 용', top: 'horn', face: [175, 265], a: '#5c1d10', b: '#ffc38a', c: '#ff7a3d', mark: 'flame', side: -1 },
};

export function paintGuardian(d) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), [fw, fh] = d.face, X = W / 2, Y = 440;
  const fill = (path, style, line = 0, stroke = d.c) => { const p = new Path2D(path); g.fillStyle = style; g.fill(p); if (line) { g.lineWidth = line; g.strokeStyle = stroke; g.stroke(p); } };
  const both = (fn) => { for (const s of [1, -1]) { g.save(); g.translate(X, 0); g.scale(s, 1); fn(); g.restore(); } };
  const grad = (y0, y1, c0, c1) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, c0); q.addColorStop(1, c1); return q; };
  g.lineJoin = g.lineCap = 'round';
  // 뒤의 빛 고리
  g.save(); g.shadowColor = d.c; g.shadowBlur = 40; g.strokeStyle = d.c; g.lineWidth = 7; g.globalAlpha = 0.85;
  g.beginPath(); g.arc(X, Y - 20, 350, 0, 7); g.stroke(); g.lineWidth = 3; g.setLineDash([4, 26]); g.beginPath(); g.arc(X, Y - 20, 385, 0, 7); g.stroke(); g.restore();
  // 망토: 어깨에서 아래로 겹겹이
  for (let i = 2; i >= 0; i--) both(() => { const o = i * 62;
    fill(`M0 ${Y + 120 + o} C150 ${Y + 130 + o} ${300 + o * 0.7} ${Y + 190 + o} ${395 + o * 0.6} ${Y + 350 + o} C450 ${Y + 520 + o} 470 ${H} 480 ${H + 20} L0 ${H + 20}Z`, grad(Y + 120, H, i % 2 ? d.b : d.a, '#0a0a14'), 5, i ? d.a : d.b); });
  both(() => { for (let i = 0; i < 4; i++) { g.save(); g.translate(130 + i * 78, Y + 330 + i * 62); g.rotate(0.35); mark(g, d, 30 + i * 3); g.restore(); } });
  // 머리 위 모양
  const ear = { round: 'M120 -150 C130 -260 260 -260 250 -120 C240 -70 170 -70 120 -150Z', small: 'M140 -140 C160 -200 235 -190 222 -110 C205 -80 160 -90 140 -140Z', point: 'M70 -150 L205 -330 C240 -230 235 -140 205 -70Z', long: 'M35 -160 C30 -330 90 -440 150 -425 C205 -400 180 -240 120 -140Z', horn: 'M80 -170 C120 -260 250 -270 270 -400 C330 -270 250 -150 170 -110Z', plume: 'M0 -200 C30 -320 130 -380 210 -372 C150 -320 110 -240 70 -170Z', fin: 'M150 -90 C260 -170 350 -150 395 -220 C390 -90 300 0 200 10Z', shell: 'M0 -330 C190 -330 310 -190 320 -20 C230 -90 120 -120 0 -120Z', antler: 'M60 -190 C90 -300 110 -320 190 -350 M112 -300 C120 -370 110 -400 140 -440 M165 -342 C215 -380 240 -385 285 -380 M95 -265 C160 -270 190 -262 235 -285' }[d.top];
  both(() => { g.translate(0, Y); const p = new Path2D(ear); if (d.top === 'antler') { g.strokeStyle = d.b; g.lineWidth = 24; g.stroke(p); g.strokeStyle = d.c; g.lineWidth = 5; g.stroke(p); } else { fill(ear, grad(-400, 0, d.b, d.a), 8); } });
  // 얼굴
  both(() => { g.translate(0, Y); fill(`M0 ${-fh * 0.86} C${fw * 0.8} ${-fh * 0.9} ${fw * 1.12} ${-fh * 0.25} ${fw} ${fh * 0.12} C${fw * 0.86} ${fh * 0.6} ${fw * 0.42} ${fh * 0.86} 0 ${fh * 0.94}Z`, grad(-fh, fh, d.a, '#0d0d1a')); fill(`M0 ${-fh * 0.1} C${fw * 0.3} ${-fh * 0.2} ${fw * 0.86} ${-fh * 0.02} ${fw * 0.78} ${fh * 0.22} C${fw * 0.6} ${fh * 0.64} ${fw * 0.3} ${fh * 0.82} 0 ${fh * 0.86}Z`, d.b);
    // 눈
    g.save(); g.shadowColor = d.c; g.shadowBlur = 34; fill(`M${fw * 0.2} ${-fh * 0.1} Q${fw * 0.55} ${-fh * 0.42} ${fw * 0.82} ${-fh * 0.2} Q${fw * 0.55} ${fh * 0.02} ${fw * 0.2} ${-fh * 0.1}Z`, '#ffffff', 5); g.restore();
    fill(`M${fw * 0.5} ${-fh * 0.3} Q${fw * 0.6} ${-fh * 0.18} ${fw * 0.5} ${-fh * 0.05} Q${fw * 0.42} ${-fh * 0.18} ${fw * 0.5} ${-fh * 0.3}Z`, d.a);
    if (d.beak) fill(`M0 ${fh * 0.1} C46 ${fh * 0.2} 34 ${fh * 0.8} 0 ${fh * 1.35}Z`, grad(0, fh, d.c, d.a), 4, d.b);
    else { fill(`M0 ${fh * 0.3} C${fw * 0.2} ${fh * 0.28} ${fw * 0.2} ${fh * 0.4} 0 ${fh * 0.48}Z`, d.a); g.strokeStyle = d.a; g.lineWidth = 7; g.beginPath(); g.moveTo(0, fh * 0.48); g.quadraticCurveTo(fw * 0.06, fh * 0.64, fw * 0.36, fh * 0.56); g.stroke(); } });
  g.save(); g.translate(X, Y - fh * 0.56); mark(g, d, 46); g.restore();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function mark(g, d, r) {
  g.save(); g.strokeStyle = g.fillStyle = d.c; g.lineWidth = r * 0.16; g.shadowColor = d.c; g.shadowBlur = r * 0.5; g.beginPath();
  if (d.mark === 'star') { for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, q = i % 2 ? r * 0.3 : r; g.lineTo(Math.sin(a) * q, -Math.cos(a) * q); } g.fill(); }
  else if (d.mark === 'moon') { g.arc(0, 0, r * 0.8, 0.6, 5.2); g.quadraticCurveTo(-r * 0.1, 0, r * 0.66, r * 0.45); g.fill(); }
  else if (d.mark === 'stripe') { for (const y of [-0.6, 0, 0.6]) { g.moveTo(-r * (0.9 - Math.abs(y) * 0.5), y * r); g.quadraticCurveTo(0, y * r + r * 0.35, r * (0.9 - Math.abs(y) * 0.5), y * r); } g.stroke(); }
  else if (d.mark === 'patch') { g.rect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4); g.moveTo(-r * 0.7, -r * 0.7); g.lineTo(r * 0.7, r * 0.7); g.moveTo(r * 0.7, -r * 0.7); g.lineTo(-r * 0.7, r * 0.7); g.stroke(); }
  else if (d.mark === 'knot') { g.ellipse(-r * 0.42, 0, r * 0.45, r * 0.3, 0.5, 0, 7); g.moveTo(r * 0.87, 0); g.ellipse(r * 0.42, 0, r * 0.45, r * 0.3, -0.5, 0, 7); g.stroke(); }
  else if (d.mark === 'bolt') { for (const [x, y] of [[0.2, -1], [-0.5, 0.15], [0, 0.1], [-0.2, 1], [0.55, -0.2], [0.05, -0.15]]) g.lineTo(x * r, y * r); g.fill(); }
  else if (d.mark === 'flame') { g.moveTo(0, -r); g.bezierCurveTo(r * 0.9, -r * 0.1, r * 0.7, r * 0.9, 0, r * 0.9); g.bezierCurveTo(-r * 0.7, r * 0.9, -r * 0.8, 0, -r * 0.25, -r * 0.2); g.quadraticCurveTo(-r * 0.1, -r * 0.6, 0, -r); g.fill(); }
  else { for (let a = 0; a < 13; a += 0.2) g.lineTo(Math.cos(a) * a * r * 0.075, Math.sin(a) * a * r * 0.075); g.stroke(); }
  g.restore();
}

const FS = /* glsl */ `
${CAMERA_GLSL}
uniform sampler2D tPic; uniform float uShow, uGlow, uT; uniform vec2 uRes; uniform vec4 uBox; uniform vec3 uColor;
varying vec2 vUv;
void main() {
  vec2 q = (vUv * uRes - uBox.xy) / uBox.zw + .5;
  if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) discard;
  vec4 c = texture2D(tPic, q);
  float front = smoothstep(.35, .7, maskAt(vUv));                 // 사람이 앞에 서 있음
  float sweep = exp(-pow((q.y - fract(uT * .55) * 1.4 + .2) * 9., 2.)) * .35;
  vec3 col = mix(uColor * (.35 + dot(c.rgb, vec3(.33))), c.rgb, smoothstep(.15, .85, uShow)); // 옅을 때는 기운 색, 또렷해지면 제 색
  gl_FragColor = vec4(col + uColor * (sweep * (1. - uGlow) + uGlow * .5), c.a * uShow * (1. - front));
}`;

export class Guardian {
  constructor(stage) {
    this.stage = stage; this.pics = new Map(); this.show = 0; this.glow = 0; this.id = null; this.side = 1; this.grow = 0;
    this.u = { ...cameraUniforms(stage), tPic: { value: null }, uShow: { value: 0 }, uGlow: { value: 0 }, uT: { value: 0 }, uRes: { value: new THREE.Vector2() }, uBox: { value: new THREE.Vector4() }, uColor: { value: new THREE.Color() } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.u, fragmentShader: FS, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', transparent: true, depthTest: false, depthWrite: false }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -10; this.mesh.visible = false; stage.top.add(this.mesh);
  }
  /** 선생님이 고른 그림으로 바꿔 건다(없애려면 null) */
  async setPicture(id, blob) {
    this.pics.get(id)?.dispose(); this.pics.delete(id);
    if (!blob) return;
    const im = await createImageBitmap(blob), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const k = Math.min(W / im.width, H / im.height), w = im.width * k, h = im.height * k;
    cv.getContext('2d').drawImage(im, (W - w) / 2, H - h, w, h); // 발치를 화면 아래에 맞춤
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; this.pics.set(id, t);
  }
  pic(id) { if (!this.pics.has(id)) this.pics.set(id, paintGuardian(GUARDIANS[id])); return this.pics.get(id); }
  /** id: 맺는 중이거나 펼친 술식(없으면 null) · charge 0~1 · casting 발동 뒤 · faceX 사람 얼굴 자리(px) */
  update(dt, { id, charge, casting, faceX }) {
    const { w, h } = this.stage.size, u = this.u;
    if (id && id !== this.id) { this.id = id; this.show = 0; this.grow = 0; u.tPic.value = this.pic(id); u.uColor.value.set(GUARDIANS[id].c); this.side = GUARDIANS[id].side || ((faceX ?? w / 2) > w * 0.54 ? -1 : 1); } // side: 이펙트가 날아가는 쪽을 비켜 섬
    const to = !id ? 0 : casting ? 1 : 0.1 + 0.72 * charge * charge;
    if (id && casting && !this.was) this.glow = 1;
    this.was = !!id && casting;
    this.show += (to - this.show) * (1 - Math.exp(-dt * (id ? 11 : 6)));
    this.glow *= Math.exp(-dt * 4); this.grow += ((casting ? 1 : charge * 0.6) - this.grow) * (1 - Math.exp(-dt * 7));
    if (!id && this.show < 0.01) this.id = null;
    this.mesh.visible = this.show > 0.01;
    u.uShow.value = Math.min(1, this.show); u.uGlow.value = this.glow; u.uT.value += dt; u.uRes.value.set(w, h);
    const bh = h * (1.0 + 0.1 * this.grow + 0.05 * this.glow), bw = (bh * W) / H;
    u.uBox.value.set(w / 2 + this.side * w * 0.235, h * 0.5 - h * 0.03 + Math.sin(u.uT.value * 1.6) * h * 0.006, bw, bh);
  }
}
