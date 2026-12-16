// 거대한 분신: 인을 맺는 동안 시전자 뒤에, 시전자와 똑같이 움직이는 커다란 기운의 몸이 옅게 나타나
// 게이지가 찰수록 또렷해지고 술식이 끝날 때까지 남는다.
// 카메라의 사람 부분(가림판)을 크게 키워 술식 색으로 다시 칠한다. 고른 그림이 있으면 그 그림이 대신 나온다.
import * as THREE from 'three';
import { CAMERA_GLSL, cameraUniforms } from './effects/_kit.js';
import { accentOf } from './ui.js';

const PIC = { w: 1000, h: 1200 }; // 그림을 쓸 때의 칸
const SIDE = { rasengan: -1, fireball: -1 }; // 이펙트가 오른쪽으로 날아가는 술식은 왼쪽에 섬

const FS = /* glsl */ `
${CAMERA_GLSL}
uniform sampler2D tPic; uniform float uHasPic, uShow, uFlash, uT, uScale; uniform vec2 uRes, uFrom, uTo; uniform vec4 uBox; uniform vec3 uColor;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
float fbm(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 3.) * .15; }
float body(vec2 q) { vec2 i = step(vec2(0.), q) * step(q, vec2(1.)); return i.x * i.y * maskAt(q); }
float luma(vec2 q) { return sqrt(dot(cameraAt(clamp(q, .002, .998)), vec3(.3, .59, .11))); }
void main() {
  float front = smoothstep(.35, .7, maskAt(vUv));                    // 시전자가 앞에 서 있음
  vec3 hi = mix(uColor, vec3(1.), .6);
  if (uHasPic > .5) {
    vec2 q = (vUv * uRes - uBox.xy) / uBox.zw + .5;
    if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) discard;
    vec4 p = texture2D(tPic, q);
    gl_FragColor = vec4(mix(uColor * (.35 + dot(p.rgb, vec3(.33))), p.rgb, smoothstep(.15, .85, uShow)) + uColor * uFlash * .5, p.a * uShow * (1. - front));
    return;
  }
  vec2 asp = vec2(uRes.y / uRes.x, 1.), q = uFrom + (vUv - uTo) / uScale;
  float lick = fbm(vec2(vUv.x / asp.x * 5., vUv.y * 4. - uT * 1.5));   // 위로 타오르는 결
  // 몸 둘레: 여러 거리에서 가림판을 더해 부드러운 거리를 얻고, 위쪽으로 길게 끌어 불꽃처럼
  float near = 0., far = 0.;
  for (int i = 0; i < 10; i++) {
    float a = float(i) * .6283; vec2 d = vec2(cos(a), sin(a)) * asp;
    near += body(q + d * .012); far += body(q + d * (.03 + .045 * lick) - vec2(0., .035 + .05 * lick));
  }
  near /= 10.; far /= 10.;
  float inside = smoothstep(.4, .62, body(q));
  // 카메라 밝기를 세 단으로 나눠 칠하고, 밝기가 바뀌는 곳에 빛나는 선을 그음(얼굴 · 손가락이 그대로 드러남)
  vec2 e = 2.6 / uRes;
  float c0 = luma(q), r = luma(q + vec2(e.x, 0.)), l = luma(q - vec2(e.x, 0.)), u = luma(q + vec2(0., e.y)), b = luma(q - vec2(0., e.y));
  float lum = (c0 * 2. + r + l + u + b) / 6., ink = smoothstep(.035, .15, length(vec2(r - l, u - b)));
  float tone = smoothstep(.2, .27, lum) * .4 + smoothstep(.42, .49, lum) * .35 + smoothstep(.64, .72, lum) * .25;
  float stream = fbm(vec2(q.x / asp.x * 7., q.y * 5. - uT * .9) + lick);
  vec3 deep = pow(uColor, vec3(2.2));                                  // 옅은 술식 색도 깊게 배도록
  vec3 col = mix(deep * .06 + vec3(.004, .006, .018), deep * .42, smoothstep(0., .6, tone));
  col = mix(col, deep * .75 + uColor * .12, smoothstep(.55, 1., tone)) * (.55 + .8 * stream) * (.6 + .6 * smoothstep(0., .9, vUv.y));
  col += (uColor * .5 + hi * .35) * ink * .8;
  col += hi * inside * smoothstep(.96, .5, near) * 1.7;                // 몸 가장자리의 밝은 테
  float glow = far * (1. - inside) * (.45 + .9 * lick);                 // 둘레로 타오르는 기운
  col = mix(uColor * (.7 + .8 * lick) + hi * smoothstep(.55, .95, glow) * .7, col, inside) + hi * uFlash * .6;
  gl_FragColor = vec4(col, max(inside * .95, smoothstep(.08, .8, glow) * .8) * uShow * (1. - front));
}`;

export class Aura {
  constructor(stage) {
    Object.assign(this, { stage, pics: new Map(), show: 0, flash: 0, grow: 0, id: null, side: 1 });
    this.from = new THREE.Vector2(0.5, 0.62);
    this.u = {
      ...cameraUniforms(stage), tPic: { value: null }, uHasPic: { value: 0 }, uShow: { value: 0 }, uFlash: { value: 0 }, uT: { value: 0 }, uScale: { value: 1.5 },
      uRes: { value: new THREE.Vector2() }, uFrom: { value: this.from }, uTo: { value: new THREE.Vector2() }, uBox: { value: new THREE.Vector4() }, uColor: { value: new THREE.Color() },
    };
    const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader, fragmentShader: FS, transparent: true, depthTest: false, depthWrite: false }));
    Object.assign(this.mesh, { frustumCulled: false, renderOrder: -10, visible: false });
    stage.top.add(this.mesh);
  }

  /** 고른 그림으로 바꿔 건다(없애려면 null) */
  async setPicture(id, blob) {
    this.pics.get(id)?.dispose();
    this.pics.delete(id);
    if (!blob) return;
    const im = await createImageBitmap(blob), cv = Object.assign(document.createElement('canvas'), { width: PIC.w, height: PIC.h });
    const k = Math.min(PIC.w / im.width, PIC.h / im.height), w = im.width * k, h = im.height * k;
    cv.getContext('2d').drawImage(im, (PIC.w - w) / 2, PIC.h - h, w, h); // 발치를 화면 아래에 맞춤
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    this.pics.set(id, t);
  }

  /** 모으는 그림이 따로 있으면(id~charge) 나가기 전까지는 그 그림 */
  picture(id, launched) {
    const t = (!launched && this.pics.get(id + '~charge')) || this.pics.get(id) || null;
    if (this.u.tPic.value && t && t !== this.u.tPic.value && this.show > 0.5) this.flash = 1;
    this.u.tPic.value = t;
    this.u.uHasPic.value = t ? 1 : 0;
  }

  /** id: 맺는 중이거나 펼친 술식(없으면 null) · charge 0~1 · casting 발동 뒤 · launched 손에서 떠남 · face 시전자 얼굴(화면 px, 없으면 null) */
  update(dt, { id, charge, casting, launched, face }) {
    const { w, h } = this.stage.size, u = this.u, ease = (v, to, sp) => v + (to - v) * (1 - Math.exp(-dt * sp));
    const fx = face ? face.x / w : 0.5, fy = face ? 1 - face.y / h : 0.62;
    const fresh = id && id !== this.id;
    if (fresh) {
      Object.assign(this, { id, show: 0, grow: 0, side: SIDE[id] || (fx > 0.54 ? -1 : 1) });
      u.uColor.value.set(accentOf(id));
    }
    if (id) this.picture(id, launched);
    this.from.set(fresh ? fx : ease(this.from.x, fx, 5), fresh ? fy : ease(this.from.y, fy, 5));
    if (id && casting && !this.was) this.flash = 1;
    this.was = !!id && casting;
    this.show = ease(this.show, !id ? 0 : casting ? 1 : 0.1 + 0.72 * charge * charge, id ? 11 : 6);
    this.flash *= Math.exp(-dt * 4);
    this.grow = ease(this.grow, casting ? 1 : charge * 0.6, 7);
    if (!id && this.show < 0.01) this.id = null;
    this.mesh.visible = this.show > 0.01;
    u.uShow.value = this.show;
    u.uFlash.value = this.flash;
    u.uT.value += dt;
    u.uRes.value.set(w, h);
    u.uScale.value = 1.42 + 0.16 * this.grow + 0.06 * this.flash;
    u.uTo.value.set(this.from.x + this.side * 0.235, Math.min(0.78, this.from.y + 0.06 + 0.04 * this.grow));
    const bh = h * (1 + 0.1 * this.grow + 0.05 * this.flash);
    u.uBox.value.set(w / 2 + this.side * w * 0.235, h * 0.47, (bh * PIC.w) / PIC.h, bh);
  }
}
