// 손끝 기운: 손에 반응하는 빛 입자. 자리와 빠르기를 그래픽 카드가 셈하고, 지나간 자리에 잔상을 남겨 이어진 물결로 보이게 한다.
//   손이 없을 때  몸 윤곽에서 기운이 타오르고, 빛줄기 넷이 사람 둘레를 크게 돈다
//   손이 보이면   손가락 열 개가 저마다의 색을 뿜는다 · 휘두르면 끌려가고 · 주먹이면 빨려 들고 · 펴면 터지고 · 두 손 사이로 오간다
//   맺는 중       술식 색으로 물들며 손으로 감겨 든다 → 발동하면 터져 나가며 사라진다
import * as THREE from 'three';
import { CAMERA_GLSL, cameraUniforms } from '../effects/_kit.js';

export const name = '손끝 기운';
const SIDE = { high: 300, medium: 240, low: 150 }; // 입자 수 = 제곱(9만 · 5만 8천 · 2만 2천)
const TIPS = [4, 8, 12, 16, 20];
const N = 12; // 뿜는 자리(손마다 손끝 다섯 + 손바닥)

const QUAD_VS = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const NOISE = /* glsl */ `
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec4 h4(vec2 p) { vec4 q = fract(vec4(p.xyxy) * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + 1.), f.x), f.y); }
float psi(vec2 p, float t) { return vn(p * 1.5 + vec2(t * .13, -t * .17)) + .16 * vn(p * 3.4 + vec2(-t * .21, t * .11) + 9.); }
vec2 curl(vec2 p, float t) { float e = .02, a = psi(p, t); return vec2(psi(p + vec2(0., e), t) - a, a - psi(p + vec2(e, 0.), t)) / e; }`;

// 좌표: 화면 높이가 1, 왼쪽 위가 (0,0)
const SIM = /* glsl */ `
precision highp float;
in vec2 vUv; layout(location = 0) out vec4 oA; layout(location = 1) out vec4 oB;
uniform sampler2D tA, tB; uniform float uT, uDt, uAspect, uHands, uCharge, uBlast, uGate;
uniform vec4 uEm[${N}]; uniform vec4 uEc[${N}];          // 뿜는 자리(지금 xy · 앞 zw) · (색, 세기, 손 번호, 크기)
uniform vec4 uPalm[2]; uniform vec4 uAct[2];             // (xy, 크기, 있음) · (빠르기 xy, 주먹, 터짐)
${CAMERA_GLSL}${NOISE}
float body(vec2 p) { return maskAt(vec2(p.x / uAspect, 1. - p.y)); }
void main() {
  vec4 A = texture(tA, vUv), B = texture(tB, vUv);       // A 자리 xy · 남은 초 · 온 초 | B 빠르기 xy · 색 · 크기
  vec2 id = floor(gl_FragCoord.xy); vec4 r = h4(id + fract(uT * 7.13) * 911.), k = h4(id * 1.7 + 5.);
  if (A.z <= 0.) {
    bool aura = k.x < mix(.42, .2, uHands);
    if (h1(id + fract(uT * 5.31) * 397.) > uGate) { oA = vec4(-9., -9., 0., 1.); oB = B; return; }   // 미리 돌릴 때: 한꺼번에 태어나 뭉치지 않게
    if (aura) {                                          // 몸 윤곽에서 태어남(못 찾으면 다음 장면에 다시)
      vec2 p = vec2(-9.);
      for (int i = 0; i < 7; i++) { vec4 q = h4(id + float(i) * 17.3 + fract(uT * 3.7) * 701.); vec2 c = vec2(q.x * uAspect, q.y); float m = body(c); if (m > .22 && m < .8) { p = c; break; } }
      if (p.x < -1.) { oA = vec4(p, 0., 1.); oB = B; return; }
      float life = 1.1 + 1.5 * r.z * r.z;
      oA = vec4(p, life, life); oB = vec4((r.xy - .5) * .05 + vec2(0., -.05), .55 * p.x / uAspect + .3 * p.y + uT * .035, .5 + 1.1 * k.w * k.w); return;
    }
    int e = int(k.y * ${N}.); vec4 E = uEm[e], C = uEc[e];
    if (r.w > C.y) { oA = vec4(-9., -9., 0., 1.); oB = B; return; }
    vec2 p = mix(E.zw, E.xy, r.x), v = (E.xy - E.zw) / max(uDt, .004);
    float a = r.y * 6.2832, s = sqrt(r.z), life = mix(1.2 + 2.6 * k.z, .5 + 1.5 * k.z * k.z, uHands);
    p += vec2(cos(a), sin(a)) * C.w * mix(s, sqrt(-log(max(r.z, .02))) * .9, 1. - uHands);
    oA = vec4(p, life, life);
    oB = vec4(v * mix(.42, .38, uHands) * (.4 + .9 * r.w) + vec2(cos(a), sin(a)) * s * mix(.012, .12, uHands), C.x + .07 * (r.z - .5), .55 + 1.3 * k.w * k.w * k.w); return;
  }
  vec2 p = A.xy, v = B.xy;
  float age = 1. - A.z / A.w;
  vec2 want = curl(p, uT) * mix(.05, .11, uHands) * (.25 + 1.2 * age);
  if (k.x < mix(.42, .2, uHands)) want = want * .9 + vec2(0., -.1 - .14 * k.z);      // 기운은 위로 타오름
  v += (want - v) * (1. - exp(-uDt * mix(.55, 2.1, uHands)));
  for (int i = 0; i < 2; i++) {
    vec4 P = uPalm[i], Q = uAct[i]; if (P.w < .01) continue;
    vec2 d = p - P.xy; float n = length(d) + 1e-4, z = P.z, near = exp(-n * n / (z * z * 7.)), far = exp(-n * n / (z * z * 60.)); vec2 u = d / n, w = vec2(-u.y, u.x) * (i == 0 ? 1. : -1.);
    v += Q.xy * near * uDt * 5.5;                                                      // 손을 휘두르면 끌려감
    v += w * near * uDt * .9 * (1. - Q.z);                                             // 편 손 둘레로 감돎
    float pull = max(Q.z, uCharge);
    v += (-u * smoothstep(.25, 1.5, n / z) * 5.2 + w * 3.4 + u * (1. - smoothstep(.2, .75, n / z)) * 3.2) * far * pull * uDt * P.w;   // 주먹 · 맺는 중: 감겨 듦
    v *= 1. - pull * near * min(1., uDt * 2.6);
    v += u * Q.w * exp(-n * n / (z * z * 14.)) * uDt * 30. * (.35 + k.w);               // 주먹을 펴는 순간 터짐
    v += u * uBlast * uDt * 26. * (.3 + k.w);                                          // 발동
  }
  if (uPalm[0].w * uPalm[1].w > .5) {                                                  // 두 손 사이로 오가는 빛
    vec2 ab = uPalm[1].xy - uPalm[0].xy; float L = length(ab) + 1e-4; vec2 t = ab / L, m = p - uPalm[0].xy; float s = dot(m, t) / L, off = abs(dot(m, vec2(-t.y, t.x)));
    float on = smoothstep(-.1, .1, s) * smoothstep(1.1, .9, s) * exp(-off * off / (L * L * .05)) * smoothstep(1.3, .25, L);
    v += (t * (k.w > .5 ? 1. : -1.) * .9 - vec2(-t.y, t.x) * dot(m, vec2(-t.y, t.x)) * 5.) * on * uDt * 2.4;
  }
  float sp = length(v); v *= min(1., 3.2 / max(sp, .001));
  p += v * uDt;
  float left = A.z - uDt * (1. + 1.3 * uCharge * step(.5, uHands) * .2);
  if (p.x < -.15 || p.x > uAspect + .15 || p.y < -.2 || p.y > 1.15) left = 0.;
  oA = vec4(p, max(0., left), A.w); oB = vec4(v, B.z, B.w);
}`;

const DRAW_VS = /* glsl */ `
uniform sampler2D tA, tB; uniform float uAspect, uStreak, uPx, uCharge, uSide, uHands; uniform vec3 uDye;
out vec2 q; out vec3 col;
vec3 pal(float t) {                                       // 청록 → 파랑 → 보라 → 분홍 → 주황 → 금빛(탁한 초록은 건너뜀)
  t = fract(t) * 6.; vec3 c[7] = vec3[7](vec3(.02, .95, .85), vec3(.03, .33, 1.), vec3(.42, .08, 1.), vec3(1., .05, .62), vec3(1., .2, .06), vec3(1., .66, .06), vec3(.02, .95, .85));
  int i = int(t); return mix(c[i], c[i + 1], smoothstep(0., 1., fract(t)));
}
void main() {
  int id = gl_InstanceID, s = int(uSide); ivec2 at = ivec2(id % s, id / s);
  vec4 A = texelFetch(tA, at, 0), B = texelFetch(tB, at, 0);
  q = position.xy * 2.; col = vec3(0.);
  if (A.z <= 0. || A.x < -1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float age = 1. - A.z / A.w, sp = length(B.xy), glint = step(1.62, B.w);
  vec2 dir = sp > .002 ? B.xy / sp : vec2(1., 0.), side = vec2(-dir.y, dir.x);
  float w = uPx * mix(.8, 1., uHands) * (1. + mix(.35, .9, uHands) * B.w) * (1. + glint * mix(.2, .9, uHands)) * (1. - .45 * age), len = w + sp * uStreak * mix(2.6, 1., uHands);
  vec2 p = A.xy - dir * (len - w) * .5 + dir * position.x * len * 1.6 + side * position.y * w * 2.;
  gl_Position = vec4(2. * p.x / uAspect - 1., 1. - 2. * p.y, 0., 1.);
  float on = smoothstep(0., .06, age) * pow(1. - age, 1.35);
  vec3 c = mix(pal(B.z + .1 * age), uDye, smoothstep(.0, .75, uCharge) * .9);
  c = mix(c, vec3(1.), .3 * smoothstep(.12, 0., age) + .12 * smoothstep(.8, 2.4, sp) + glint * .3);
  col = c * on * mix(2.3, 1., uHands) * (.5 + .7 * smoothstep(.0, .8, sp) + glint * 1.4) * w / len * (1. + len / w * .35);
}`;
const DRAW_FS = 'in vec2 q; in vec3 col; uniform float uGain; out vec4 o; void main() { float d = dot(q, q); if (d > 1.) discard; o = vec4(col * uGain * exp(-d * 3.2), 1.); }';

const SHOW_FS = /* glsl */ `
uniform sampler2D tGlow; uniform float uAspect, uShow, uHands; uniform vec2 uFace; uniform vec4 uPalm[2];
in vec2 vUv; out vec4 o;
${CAMERA_GLSL}
void main() {
  vec3 c = texture(tGlow, vUv).rgb;
  float b = smoothstep(.3, .75, maskAt(vUv));
  vec2 d = (vec2(vUv.x * uAspect, 1. - vUv.y) - uFace) * vec2(5.6, 4.4);
  float face = 1. - smoothstep(.7, 1.9, dot(d, d));
  c *= (1. - b * mix(.86, .42, uHands)) * (1. - face * mix(.9, .72, uHands)) * uShow;   // 몸과 얼굴은 비쳐 보이게
  float hand = 0.;                                                                       // 손 위에서는 빛을 줄여 손 모양이 보이게
  for (int i = 0; i < 2; i++) { vec2 h = (vec2(vUv.x * uAspect, 1. - vUv.y) - uPalm[i].xy) / max(uPalm[i].z, .01); hand = max(hand, uPalm[i].w * (1. - smoothstep(1.5, 2.6, length(h)))); }
  c *= 1. - .84 * hand * b;
  float l = max(c.r, max(c.g, c.b));
  float k = 1. - exp(-l * 1.5); vec3 hue = c / max(l, 1e-4);
  hue = mix(hue, vec3(1.), smoothstep(1.2, 5., l) * .5);                                // 아주 짙은 속만 희게
  o = vec4(hue * k * 1.12, k * .8);                     // 밝은 벽 앞에서도 색이 살게 뒤를 조금 덮음
}`;

export default function create(stage) {
  const R = stage.renderer, cam = new THREE.Camera(), quad = new THREE.PlaneGeometry(2, 2);
  const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
  const G3 = { glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false };
  const shared = { uAspect: { value: 1 }, uHands: { value: 0 }, uCharge: { value: 0 } };
  const sim = { ...cameraUniforms(stage), ...shared, tA: { value: null }, tB: { value: null }, uT: { value: 0 }, uDt: { value: 0 }, uBlast: { value: 0 }, uGate: { value: 1 }, uEm: { value: v4(N) }, uEc: { value: v4(N) }, uPalm: { value: v4(2) }, uAct: { value: v4(2) } };
  const draw = { ...shared, tA: { value: null }, tB: { value: null }, uStreak: { value: 0.02 }, uPx: { value: 0.0016 }, uSide: { value: 1 }, uGain: { value: 1 }, uDye: { value: new THREE.Color('#fff') } };
  const show = { ...cameraUniforms(stage), ...shared, uPalm: sim.uPalm, tGlow: { value: null }, uShow: { value: 1 }, uFace: { value: new THREE.Vector2(0.9, 0.3) } };
  const one = (geo, mat) => { const s = new THREE.Scene(), m = new THREE.Mesh(geo, mat); m.frustumCulled = false; s.add(m); return s; };
  const simScene = one(quad, new THREE.ShaderMaterial({ ...G3, uniforms: sim, vertexShader: QUAD_VS, fragmentShader: SIM, blending: THREE.NoBlending }));
  const fadeMat = new THREE.ShaderMaterial({ ...G3, uniforms: { uA: { value: 0 } }, vertexShader: QUAD_VS, fragmentShader: 'uniform float uA; out vec4 o; void main() { o = vec4(0., 0., 0., uA); }', transparent: true });
  const fadeScene = one(quad, fadeMat);
  const bits = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  const drawScene = one(bits, new THREE.ShaderMaterial({ ...G3, uniforms: draw, vertexShader: DRAW_VS, fragmentShader: DRAW_FS, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }));
  const mesh = new THREE.Mesh(quad, new THREE.ShaderMaterial({ ...G3, uniforms: show, vertexShader: QUAD_VS, fragmentShader: SHOW_FS, transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  mesh.frustumCulled = false;
  stage.top.add(mesh);

  const glow = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
  let a = null, b = null, size = 0, warm = false, fade = 1, gone = 0, t = 0, charge = 0, held = 0;
  const slots = [0, 1].map(() => ({ on: 0, x: 0, y: 0, vx: 0, vy: 0, z: 0.1, fist: 0, burst: 0, tips: TIPS.map(() => ({ x: 0, y: 0, px: 0, py: 0, e: 0 })), px: 0, py: 0 }));
  const comet = (i, at) => { const A = shared.uAspect.value, w = at * (0.62 + 0.07 * i) * (i % 2 ? -1 : 1) + i * 1.7; return [A * (0.5 + 0.43 * Math.cos(w) * (1 - 0.1 * i)), 0.47 + (0.36 - 0.04 * i) * Math.sin(w * (i < 2 ? 1 : 2) + i)]; };

  function pass(scene, rt) { R.setRenderTarget(rt); R.render(scene, cam); }
  function build() {
    const s = SIDE[stage.quality] || SIDE.medium;
    if (s === size) return;
    size = s; a?.dispose(); b?.dispose();
    const mk = () => new THREE.WebGLRenderTarget(s, s, { count: 2, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    a = mk(); b = mk(); bits.instanceCount = s * s; draw.uSide.value = s; draw.uGain.value = 0.2 * (240 / s) ** 2; warm = false;
  }
  function stepSim(dt) {
    sim.uDt.value = dt; sim.uT.value = t; sim.tA.value = a.textures[0]; sim.tB.value = a.textures[1];
    pass(simScene, b); [a, b] = [b, a];
  }
  // 손이 없을 때: 큰 빛줄기 넷이 열두 자리를 나눠 맡음
  function comets(dt) {
    for (let i = 0; i < N; i++) { const c = i % 4, [x, y] = comet(c, t), [px, py] = comet(c, t - dt); sim.uEm.value[i].set(x, y, px, py); sim.uEc.value[i].set(c * 0.25 + t * 0.03, 1, 0, 0.014 + 0.02 * (i >> 2)); }
  }

  function readHands(dt, hands, h) {
    const live = hands.length === 2 && hands[0].covered !== hands[1].covered ? hands.filter((x) => !x.covered) : hands.slice(0, 2);
    // 가까웠던 자리에 이어 붙임
    const d = (s, x) => (s.on > 0.05 ? Math.hypot(s.x - x.palm.x / h, s.y - x.palm.y / h) : 0.6);
    const to = [null, null];
    if (live.length === 2) { const keep = d(slots[0], live[0]) + d(slots[1], live[1]) <= d(slots[0], live[1]) + d(slots[1], live[0]); [to[0], to[1]] = keep ? live : [live[1], live[0]]; }
    else if (live.length) to[d(slots[0], live[0]) <= d(slots[1], live[0]) ? 0 : 1] = live[0];
    slots.forEach((s, i) => {
      const x = to[i], fresh = x && s.on < 0.05, k = fresh ? 1 : 1 - Math.exp(-dt * 16);
      s.on += ((x ? 1 : 0) - s.on) * (1 - Math.exp(-dt * (x ? 12 : 7)));
      if (fresh) s.on = Math.max(s.on, 0.1);
      const ox = s.x, oy = s.y;
      if (x) {
        s.x += (x.palm.x / h - s.x) * k; s.y += (x.palm.y / h - s.y) * k; s.z += (Math.min(0.3, Math.max(0.05, x.hsS / h)) - s.z) * k;
        const was = s.fist; s.fist += (x.fist - s.fist) * (1 - Math.exp(-dt * 11));
        s.peak = Math.max((s.peak || 0) * Math.exp(-dt * 2.2), s.fist);
        if (s.peak > 0.7 && s.fist < 0.4 && was >= 0.4) { s.burst = 1; s.peak = 0; }
        const pts = x.p ?? x.raw, ext = [x.ext.thumb, x.ext.index, x.ext.middle, x.ext.ring, x.ext.pinky];
        s.tips.forEach((q, j) => { const nx = pts[TIPS[j]].x / h, ny = pts[TIPS[j]].y / h; q.px = fresh ? nx : q.x; q.py = fresh ? ny : q.y; q.x += (nx - q.x) * (fresh ? 1 : k); q.y += (ny - q.y) * (fresh ? 1 : k); q.e = ext[j]; });
      } else { s.tips.forEach((q) => { q.px = q.x; q.py = q.y; }); s.fist *= Math.exp(-dt * 6); }
      s.px = fresh ? s.x : ox; s.py = fresh ? s.y : oy;
      const vk = 1 - Math.exp(-dt * 14);
      s.vx += ((fresh || !x ? 0 : (s.x - ox) / Math.max(dt, 0.004)) - s.vx) * vk; s.vy += ((fresh || !x ? 0 : (s.y - oy) / Math.max(dt, 0.004)) - s.vy) * vk;
      s.burst *= Math.exp(-dt * 7);
      sim.uPalm.value[i].set(s.x, s.y, s.z, s.on); sim.uAct.value[i].set(s.vx, s.vy, s.fist, s.burst);
    });
    const any = live.length > 0;
    held += ((any ? 1 : 0) - held) * (1 - Math.exp(-dt * (any ? 7 : 1.6)));
    if (any || held > 0.5) for (let i = 0; i < N; i++) {
      let g = i < 6 ? 0 : 1; if (slots[g].on < 0.3) g = 1 - g;
      const s = slots[g], j = i % 6, q = s.tips[j];
      const on = any ? 1 : 0;
      if (j < 5) { sim.uEm.value[i].set(q.x, q.y, q.px, q.py); sim.uEc.value[i].set(j * 0.17 + g * 0.5 + t * 0.05, on * (0.12 + 0.88 * q.e), g, s.z * 0.045); }
      else { sim.uEm.value[i].set(s.x, s.y, s.px, s.py); sim.uEc.value[i].set(t * 0.11 + g * 0.5, on * (0.25 + 0.75 * s.fist), g, s.z * (0.55 - 0.2 * s.fist)); }
    } else comets(dt);
  }

  return {
    update(dt, f) {
      const casting = f.mode === 'casting' || f.mode === 'releasing';
      gone = casting ? Math.min(1, gone + dt / 0.5) : 0;
      fade = casting ? Math.min(fade, 1 - gone * gone) : Math.min(1, fade + dt / 0.8);
      mesh.visible = fade > 0.002;
      if (!mesh.visible) return;
      const { w, h } = stage.size, old = R.getRenderTarget();
      dt = Math.min(dt, 0.05);
      shared.uAspect.value = w / h;
      build();
      const gh = Math.round(Math.min(720, h * 0.62)), gw = Math.round((gh * w) / h);
      if (glow.width !== gw || glow.height !== gh) { glow.setSize(gw, gh); draw.uPx.value = 1.05 / gh; warm = false; }
      if (!warm) {
        warm = true; // 처음부터 다 흐르고 있는 모습이게 미리 몇 초를 돌려 둠
        R.setRenderTarget(glow); R.setClearColor(0, 1); R.clear(true, false, false);
        for (let i = 0; i < 110; i++) { t += 0.034; sim.uGate.value = i < 80 ? 0.03 : 1; comets(0.034); stepSim(0.034); }
        sim.uGate.value = 1;
      }
      t += dt;
      charge += (f.charge - charge) * (1 - Math.exp(-dt * 10));
      if (f.color) draw.uDye.value.set(f.color);
      if (!casting) readHands(dt, f.hands, h);
      shared.uHands.value = held; shared.uCharge.value = casting ? 1 : charge;
      sim.uBlast.value = casting ? 1 - gone : 0;
      const mouth = f.face?.mouth;
      show.uFace.value.set(mouth ? mouth.x / h : w / (2 * h), mouth ? mouth.y / h - 0.084 : 0.29);
      stepSim(dt);
      fadeMat.uniforms.uA.value = 1 - Math.exp(-dt * (5.2 - 1.4 * held)); // 잔상이 사라지는 빠르기
      pass(fadeScene, glow);
      draw.tA.value = a.textures[0]; draw.tB.value = a.textures[1]; draw.uStreak.value = Math.max(dt, 0.016) * 1.15;
      pass(drawScene, glow);
      R.setRenderTarget(old);
      show.tGlow.value = glow.texture; show.uShow.value = fade * fade * (3 - 2 * fade);
    },
    dispose() {
      stage.top.remove(mesh);
      for (const s of [simScene, fadeScene, drawScene]) s.children[0].material.dispose();
      mesh.material.dispose(); quad.dispose(); bits.dispose(); glow.dispose(); a?.dispose(); b?.dispose();
    },
  };
}
