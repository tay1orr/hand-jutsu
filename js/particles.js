// 기다리는 화면의 빛 입자. 평소엔 화면 가득 흘러 다니다가, 손이 보이면 손으로 빨려 들어 소용돌이치고,
// 인을 맺으면 더 빠르고 촘촘해지며, 발동하는 순간 터져 나가며 사라진다.
// 자리는 모두 정점 셰이더가 시각에서 바로 계산한다(입자가 많아도 CPU 를 쓰지 않음).
import * as THREE from 'three';
import { CAMERA_GLSL, cameraUniforms } from './effects/_kit.js';

const COUNT = { high: 14000, medium: 7000, low: 3500 };

const VS = /* glsl */ `
attribute vec4 seed;
uniform float uT, uGather, uCharge, uBurst, uHands;
uniform vec2 uRes;
uniform vec3 uHand[2];   // 화면 가운데가 0,0 인 px · z 는 손 크기
varying vec2 vQ; varying vec2 vScreen; varying float vLife, vBehind, vPull, vTone;
const float TAU = 6.2831853;
float pull() { return step(seed.z, .86) * smoothstep(seed.w * .55, seed.w * .55 + .45, uGather); }
vec2 at(float t) {
  vec2 v = vec2(.018 + .05 * seed.w, .012 + .035 * seed.z) * vec2(fract(seed.z * 13.7) > .5 ? 1. : -1., 1.);  // 방향은 출발 자리와 상관없이(안 그러면 가운데가 빔)
  vec2 p = (fract(seed.xy + v * t) - .5) * uRes * 1.16;
  p += 46. * vec2(sin(t * .7 + seed.z * 40.), cos(t * .55 + seed.w * 40.));
  vec3 h = (uHands > 1.5 && fract(seed.x * 91.7) > .5) ? uHand[1] : uHand[0];
  float a = seed.z * 57. + t * (1.4 + 2.6 * seed.w) * (1. + uCharge * 1.1);
  float r = h.z * (.35 + 2.3 * seed.y * seed.y) * (1. - .5 * uCharge) * (1. + .12 * sin(t * 3. + seed.x * 30.));
  vec2 o = h.xy + r * vec2(cos(a), .82 * sin(a));
  vec2 q = mix(p, o, pull());
  return q + normalize(q - h.xy + .001) * uBurst * uRes.y * (.25 + .9 * seed.x);
}
void main() {
  vec2 p = at(uT), b = at(uT - .03), d = p - b;
  float n = length(d);
  vLife = n > 260. ? 0. : 1.;                       // 화면 끝에서 되돌아온 입자는 그 장면만 숨김
  vec2 dir = n > .01 ? d / n : vec2(1., 0.), side = vec2(-dir.y, dir.x);
  float big = step(.985, seed.w), w = mix(1.6 + 2.4 * seed.x, 9. + 12. * seed.y, big);
  float len = w + min(n * 1.1, 70.);
  vec2 q = p + dir * position.x * len + side * position.y * w;
  vQ = position.xy * 2.; vPull = pull(); vTone = seed.y; vBehind = step(seed.x, .42);
  vLife *= mix(.35 + .5 * seed.z, .9, vPull) * mix(1., .38, big) * (.7 + .3 * sin(uT * 4. + seed.w * 60.));
  vec2 ndc = q / (uRes * .5); vScreen = ndc * .5 + .5;
  gl_Position = vec4(ndc, 0., 1.);
}`;

const FS = /* glsl */ `
${CAMERA_GLSL}
uniform vec3 uColor; uniform float uAlpha, uCharge;
varying vec2 vQ; varying vec2 vScreen; varying float vLife, vBehind, vPull, vTone;
void main() {
  float g = exp(-3.2 * dot(vQ, vQ)) * (1. - smoothstep(.8, 1., max(abs(vQ.x), abs(vQ.y))));
  float hide = vBehind * smoothstep(.35, .7, maskAt(vScreen)) * (1. - .6 * vPull); // 일부는 사람 뒤로 지나감
  vec3 calm = mix(vec3(.55, .75, 1.), vec3(1., .86, .6), vTone);
  vec3 c = mix(calm, uColor, clamp(vPull * .55 + uCharge, 0., 1.));
  gl_FragColor = vec4(c * 1.5, g * vLife * (1. - hide) * uAlpha);
}`;

export class Particles {
  constructor(stage) {
    this.stage = stage;
    const max = COUNT.high;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    let s = 20261216;
    const rnd = () => (s = (Math.imul(s, 48271) >>> 0) % 2147483647) / 2147483647;
    geo.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: max * 4 }, rnd), 4));
    this.geo = geo;
    this.u = {
      ...cameraUniforms(stage),
      uT: { value: 0 }, uGather: { value: 0 }, uCharge: { value: 0 }, uBurst: { value: 0 }, uHands: { value: 0 }, uAlpha: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) }, uHand: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uColor: { value: new THREE.Color('#9fc4ff') },
    };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.mesh.frustumCulled = false;
    stage.top.add(this.mesh);
    this.target = new THREE.Color('#9fc4ff');
  }

  /** hands: 손 특징 · casting: 술식이 펼쳐지는 중 · charge: 충전 0~1 · color: 맺는 중인 술식 색(없으면 null) */
  update(dt, { hands, casting, charge, color }) {
    const { u } = this, { w, h } = this.stage.size, ease = (v, to, sp) => v + (to - v) * (1 - Math.exp(-dt * sp));
    u.uT.value += dt * (1 + u.uCharge.value * 0.6);
    u.uRes.value.set(w, h);
    this.geo.instanceCount = COUNT[this.stage.quality] || COUNT.high;
    const seen = hands.length;
    if (seen) {
      hands.slice(0, 2).forEach((f, i) => {
        const v = u.uHand.value[i], x = f.palm.x - w / 2, y = h / 2 - f.palm.y;
        if (u.uGather.value < 0.02 || i >= u.uHands.value) v.set(x, y, f.hsS);
        else v.set(ease(v.x, x, 16), ease(v.y, y, 16), ease(v.z, f.hsS, 8));
      });
      u.uHands.value = Math.min(2, seen);
    }
    u.uGather.value = ease(u.uGather.value, seen && !casting ? 1 : casting ? u.uGather.value : 0, seen ? 2.6 : 1.5);
    u.uCharge.value = ease(u.uCharge.value, casting ? 1 : charge, 9);
    u.uBurst.value = casting ? ease(u.uBurst.value, 1, 4.5) : 0;
    u.uAlpha.value = ease(u.uAlpha.value, casting ? 0 : 1, casting ? 5 : 1.6);
    this.target.set(color || '#9fc4ff');
    u.uColor.value.lerp(this.target, 1 - Math.exp(-dt * 6));
    this.mesh.visible = u.uAlpha.value > 0.01;
  }
}
