import * as THREE from 'three';
import { CAMERA_GLSL, cameraUniforms } from '../effects/_kit.js';

export const name = '별의 궤도';

const common = /* glsl */ `
uniform float aspect, age, phase, gather, power, burst, opacity;
uniform vec3 focus[2], dye;
uniform vec4 guard[2];
uniform vec2 face;
varying vec2 screen;  // 위가 0, 화면 높이가 1

varying vec4 track;
varying vec3 tint;
`;
const vertexShader = common + /* glsl */ `
// 한 쌍의 인스턴스가 긴 공전 궤적 하나와 그 앞의 광원 하나를 그린다.
// 원의 기울기와 세차 운동은 광원의 공전보다 훨씬 느리다.
vec2 rotate2(vec2 p, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c*p.x - s*p.y, s*p.x + c*p.y);
}
void main() {
  float k = float(gl_InstanceID);
  float lane = floor(.5 * k), spark = mod(k, 2.);
  float side = mod(lane, 2.) * 2. - 1.;
  float outer = step(1.5, lane);
  vec3 palm = side < 0. ? focus[0] : focus[1];
  vec2 center = mix(vec2(aspect * .5, .506), palm.xy, gather);
  float drift = .34 * age + lane * 2.34;
  float major = min(.752, .419 * aspect) * (1. - .112 * lane);
  float minor = major * (.346 + .138 * lane + .068 * cos(drift));
  float tilt = side * (.435 - outer * .37) + .128 * sin(drift);
  float radius = (.047 + palm.z * (1.21 + .19 * outer)) * (1. - .08 * power);
  vec2 axes = mix(vec2(major, minor), vec2(radius, radius * (.7 + .14 * cos(drift))), gather);
  tilt += gather * (.51 + .22 * lane) * sin(.61 * phase + lane * 1.97);

  // 발동 때 편평한 타원이 밖으로 펴지며 한 번에 씻겨 나간다.
  axes *= 1. + burst * burst * 1.88;
  float head = lane * 3.27 - outer * 1.64 - side * (.59 + .089 * lane) * phase;
  float angle = head + side * 6.2831853 * (1. - uv.x) * (1. - spark);
  vec2 unit = vec2(cos(angle), sin(angle));
  vec2 orbit = center + rotate2(unit * axes, tilt);
  float z = .5 + .5 * unit.y;
  float thickness = (.039 + .027 * z) * (1. + .34 * power) * (1. - .26 * gather);
  vec2 normal = rotate2(normalize(unit * axes.yx), tilt);
  vec2 q = uv * 2. - 1.;
  vec2 offset = normal * q.y * thickness;
  if (spark > .5) {
    float size = (.105 + .035 * z) * (1. + power * .38 - .2 * gather + .54 * burst);
    offset = q * vec2(1.28, .83) * size;
  }
  screen = orbit + offset;
  gl_Position = vec4(2. * screen.x / aspect - 1., 1. - 2. * screen.y, 0., 1.);
  track = vec4(q, spark, z);
  vec3 gold = mix(vec3(1.,.215,.016),vec3(1.,.76,.164),uv.x);
  vec3 ice = mix(vec3(.011,.27,1.),vec3(.044,1.,.93),uv.x);
  vec3 flame = mix(vec3(.36,.041,1.),vec3(1.,.105,.33),uv.x);
  vec3 hue = lane < .5 ? gold : (lane < 1.5 ? ice : flame);
  tint = mix(hue, dye, smoothstep(.02, .98, power));
}
`;
const fragmentShader = CAMERA_GLSL + common + /* glsl */ `
// 몸 뒤에 흐르게 하되, 모은 빛의 일부는 옷 위로 들어온다.
// 사람 마스크가 늦어도 얼굴과 손가락을 가리지 않도록 관절 범위를 따로 뺀다.
float clearance(vec4 box) {
  vec2 d = (screen - box.xy) / box.zw;
  return smoothstep(.8, 1.65, dot(d,d));
}
float veil() {
  float body = smoothstep(.18, .78, maskAt(vec2(screen.x / aspect, 1. - screen.y)));
  vec2 d = (screen - face) * vec2(6.1, 4.8);
  float safe = smoothstep(.68, 1.86, dot(d,d));
  float free = min(clearance(guard[0]), clearance(guard[1]));
  return opacity * safe * free * (1. - body * (1. - .84 * gather));
}

void main() {
  vec2 p = track.xy;
  float z = track.w;
  float shine = 1. + .46 * power + .66 * burst;
  vec3 deep = tint * tint * .14 + vec3(.009,.005,.018);
  vec3 white = mix(vec3(1.), tint, .22);
  float alpha;
  vec3 color;
  if (track.z < .5) {
    float d = abs(p.y);
    float trail = exp2(-3.1 * (1. - p.x));
    float strength = (.54 + .46 * z) * (.44 + .56 * trail);
    float width = max(.028 + .057 * trail, fwidth(p.y));
    float line = 1. - smoothstep(.2 * width, 1.15 * width, d);
    float halo = exp2(-d * 6.3);
    float rim = exp2(-abs(p.y - .24) * 39.) * trail;
    color = deep + (tint * (.7 * halo + .66 * rim) + white * line * (1. + 1.6 * trail)) * shine;
    alpha = min(1., (.42 + .71 * strength) * (line + .74 * halo + .72 * rim + .23 * (1. - d)));
    alpha *= smoothstep(-1., -.88, p.x) * (1. - smoothstep(.63, 1., d));
  } else {
    // 밝은 중심과 가로로 긴 회절광은 따로 계산해 광원이 뒤쪽을 지날 때 가늘어진다.
    vec2 a = abs(p) * vec2(1.54, 1.);
    float r = length(a);
    float haze = exp2(-r * 5.8);
    float core = 1. - smoothstep(.049, .091, r);
    float glint = exp2(-a.x * 3.4 - a.y * 79.) + exp2(-a.y * 6.1 - a.x * 90.);
    float disk = exp2(-abs(r - .165) * 44.);
    color = deep + (tint * (2.5 * haze + .43 * disk) + white * (core * 2.6 + 2.7 * glint)) * shine;
    alpha = min(1., 2.02 * haze + .85 * disk + core + 3. * glint) * (1. - smoothstep(.7,1.,max(abs(p.x), abs(p.y))));
  }
  gl_FragColor = vec4(color, alpha * veil());
}
`;

export default function create(stage) {
  const focus = [new THREE.Vector3(), new THREE.Vector3()];
  const guard = [new THREE.Vector4(-2, -2, 1, 1), new THREE.Vector4(-2, -2, 1, 1)];
  const u = {
    ...cameraUniforms(stage), focus: { value: focus }, guard: { value: guard },
    face: { value: new THREE.Vector2() }, dye: { value: new THREE.Color() },
    aspect: { value: 1 }, age: { value: 0 }, phase: { value: 0 }, gather: { value: 0 },
    power: { value: 0 }, burst: { value: 0 }, opacity: { value: 1 },
  };
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1, 160, 2));
  const mat = new THREE.ShaderMaterial({
    uniforms: u, vertexShader, fragmentShader,
    transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  stage.top.add(mesh);
  let fade = 1, fired = 0, pull = 0;
  return {
    update(dt, f) {
      const casting = f.mode === 'casting' || f.mode === 'releasing';
      if (casting) {
        fired = Math.min(1, fired + dt / .32);
        fade = Math.min(fade, 1 - fired * fired);
      } else {
        fired = 0;
        fade = Math.min(1, fade + dt / .72);
      }
      mesh.visible = fade > .001;
      if (!mesh.visible) return;

      const { w, h } = stage.size;
      u.aspect.value = w / h;
      u.age.value += dt;
      u.burst.value = fired;
      u.opacity.value = fade * fade * (3 - 2 * fade);
      const mouth = f.face?.mouth;
      u.face.value.set(mouth ? mouth.x / h : w / (2 * h), mouth ? mouth.y / h - .084 : .29);

      if (!casting) {
        const k = 1 - Math.exp(-dt * 15);
        if (f.color) u.dye.value.set(f.color);
        u.power.value += (f.charge - u.power.value) * (f.charge > 0 ? 1 : k);
        // 두 손 중 하나가 가려졌을 때 남아 있는 옛 좌표로 빛이 새지 않게 한다.
        const hands = f.hands.length === 2 && f.hands[0].covered !== f.hands[1].covered
          ? f.hands.filter(hand => !hand.covered) : f.hands;
        for (let i = 0; i < 2 && hands.length; i++) {
          const hand = hands[i] || hands[0], { x, y } = hand.palm;
          const size = THREE.MathUtils.clamp(hand.hsS / h, .065, .26);
          const p = focus[i], a = pull < .01 ? 1 : k;
          p.x += (x / h - p.x) * a;
          p.y += (y / h - p.y) * a;
          p.z += (size - p.z) * a;
          let l = x, r = x, t = y, b = y;
          // 엔진의 화면 좌표는 p 또는 raw, 문서의 형식은 lm이다.
          for (const q of hand.lm ?? hand.p ?? hand.raw ?? []) {
            l = Math.min(l, q.x); r = Math.max(r, q.x);
            t = Math.min(t, q.y); b = Math.max(b, q.y);
          }
          guard[i].set((l + r) / (2 * h), (t + b) / (2 * h),
            .59 * (r - l) / h + size * .19, .59 * (b - t) / h + size * .19);
        }
        if (!f.hands.length) for (const g of guard) g.set(-2, -2, 1, 1);
        pull += ((f.hands.length ? 1 : 0) - pull) * (1 - Math.exp(-dt * (f.hands.length ? 3.6 : 3.8)));
      }
      u.gather.value = pull * pull * (3 - 2 * pull);
      u.phase.value += dt * (1 + .8 * pull + 2.7 * u.power.value);
      geo.instanceCount = stage.quality === 'low' ? 4 : 6;
    },
    dispose() {
      stage.top.remove(mesh);
      geo.dispose();
      mat.dispose();
    },
  };
}
