import * as THREE from 'three';
import { CAMERA_GLSL, cameraUniforms } from '../effects/_kit.js';

export const name = '유리의 숨';

const common = /* glsl */ `
uniform float aspect, age, phase, gather, power, burst, opacity;
uniform vec3 focus[2], dye;
uniform vec4 guard[2];
uniform vec2 face;
varying vec2 screen;  // 위가 0, 화면 높이가 1

varying vec4 facet;
varying vec3 line, local, tint;
`;
const vertexShader = common + /* glsl */ `
attribute vec3 corner;
vec2 rot(vec2 p, float a) {
  return mat2(cos(a), sin(a), -sin(a), cos(a)) * p;
}
vec3 turn(vec3 p, vec3 angle) {
  p.xz = rot(p.xz, angle.x);
  p.yz = rot(p.yz, angle.y);
  p.xy = rot(p.xy, angle.z);
  return p;
}
void main() {
  float i = float(gl_InstanceID);
  float side = mod(i,2.) * 2. - 1.;
  float j = floor(i * .5);
  // 큰 세 면을 서로 다른 높이에 띄운다. 고화질에서는 바깥에 작은 면을 더한다.
  float row = j < .5 ? -1. : j < 1.5 ? 1. : j < 2.5 ? 0. : .52;
  float seed = 2.19 * i + .6;
  float wave = age * (.47 + .081 * mod(i,3.)) + seed;
  float x = .128 + .113 * abs(row) + .043 * cos(wave) + .034 * sin(seed);
  float y = .50 + row * .276 + .052 * sin(wave) + .016 * side;
  if (j > 2.5) x = .058 + .017 * sin(wave);
  vec2 idle = vec2((side < 0. ? x : 1. - x) * aspect, y);
  vec3 palm = side < 0. ? focus[0] : focus[1];
  float a = row * .938 + .165 * sin(phase * .68 + i) + side * (.18 * power + 1.6 * burst);
  vec2 ray = vec2(side * cos(a), sin(a));
  float radius = (.05 + palm.z * (1.29 + .12 * cos(seed))) * (1. - .17 * power);
  vec2 target = palm.xy + ray * radius - vec2(0., palm.z * .12);
  vec2 center = mix(idle, target, gather);
  center = mix(center, mix(vec2(.5 * aspect,.54), palm.xy, gather), burst * burst);

  float scale = .137 + .033 * sin(seed) + .015 * sin(wave);
  scale = mix(scale, (.035 + .30 * palm.z) * (1. + .21 * cos(seed)), gather);
  if (j > 2.5) scale *= .52;
  scale *= (1. - .95 * burst * burst);
  float tilt = side * (.47 + .39 * sin(wave)) + .49 * cos(seed);
  tilt = mix(tilt, side * (.52 * row + .22) + .29 * sin(wave), gather);
  vec3 angle = vec3(phase * (.54 + .05 * i) + seed, .48 * cos(.75 * wave), tilt);
  vec3 p = turn(position, angle);
  vec3 n = turn(normal, angle);
  float halo = 1. - step(.1, dot(normal, normal));
  vec2 beam = rot(position.xy * vec2(2.92 - gather, 1.14), -.43 + .22 * tilt);
  vec2 pos = mix(p.xy / (1. - .19 * p.z), beam, halo);
  screen = center + pos * scale;
  gl_Position = vec4(2. * screen.x / aspect - 1., 1. - 2. * screen.y, 0., 1.);
  facet = vec4(n, dot(n, vec3(0.,0.,5.263) - p));
  line = normal.z > .999 ? vec3(1.) : corner;
  local = vec3(mix(position.xy, position.xy * .98, halo), halo);

  float hue = .5 + .5 * cos(seed + .31 * age);
  vec3 cold = mix(vec3(.125,.051,1.), vec3(.017,.98,.85), hue);
  vec3 hot = mix(vec3(1.,.068,.32), vec3(1.,.58,.064), hue);
  vec3 color = mix(cold, hot, step(.0, sin(2.67 * i - 1.4)));
  tint = mix(color, dye, smoothstep(.02, .95, power));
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
  float alpha = veil();
  if (local.z > .5) {
    // 경사면에 비친 한 줄기와 두 색으로 갈라지는 부채꼴의 투과광.
    vec2 q = local.xy;
    float d = abs(q.x);
    float mist = exp2(-dot(q * vec2(19.,5.6), q));
    float y = q.y - .17 * q.x;
    float fan = (1. - smoothstep(.018, .08 + .52 * d, abs(y))) * (1. - d);
    float caustic = exp2(-abs(y + .16 * q.x) * 68.) * (1. - d);
    vec3 split = mix(tint, tint.brg, smoothstep(-.04,.09,y) * .46 * (1. - power));
    float gain = (.76 * mist + .5 * fan + caustic) * (1. - smoothstep(.64,.98,d));
    gl_FragColor = vec4(split * (.47 + power + 1.8 * caustic), alpha * min(.62, gain));
    return;
  }
  // 3차원에서 카메라를 향한 면만 남겨 반대편 모서리가 비치지 않게 한다.
  if (facet.w <= 0.) discard;
  vec3 n = normalize(facet.xyz);
  vec3 edge = line / max(fwidth(line), vec3(.00001));
  float d = min(edge.x, min(edge.y,edge.z));
  float bevel = exp2(-d * .84);
  float fresnel = (1. - n.z) * (1. - n.z);
  vec3 ray = reflect(vec3(0.,0.,-1.), n);
  float light = dot(ray, vec3(-.46,-.73,.5));
  float gleam = exp2(-abs(light - .56) * 11.) + .72 * exp2(-abs(light + .36) * 21.);
  float band = .5 + .5 * cos(6.6 * local.y + 4.8 * local.x + phase * 1.7 + dot(n.xy,vec2(2.,3.)));
  float slash = smoothstep(.92,.994,band);
  // 광학 유리 속에서 어긋나 보이는 색. 사람 형상이 비치는 곳은 반사광으로 대체한다.
  vec2 uv = vec2(screen.x / aspect, 1. - screen.y);
  vec2 shift = vec2(n.x / aspect, -n.y) * .039;
  vec2 through = clamp(uv + shift, vec2(.001), vec2(.999));
  vec3 refraction = cameraAt(through);
  refraction.r = cameraAt(through + .15 * shift).r;
  refraction.b = cameraAt(through - .15 * shift).b;
  refraction = mix(refraction, tint * .36, smoothstep(.09,.62,maskAt(through)));
  vec3 lightColor = mix(tint, vec3(1.), .72);
  float fire = smoothstep(-.26,.68,n.y + .66 * n.x + band * .66);
  vec3 hue = mix(tint, tint.brg, .54 * (1. - power) * smoothstep(.12,.8,n.x));
  vec3 deep = vec3(.006,.008,.035) + .062 * hue * hue;
  vec3 body = mix(deep, hue * (.77 + .29 * band), fire * fire);
  body += (.064 + .19 * fire) * refraction + .49 * tint * fresnel;
  body += lightColor * (1.42 * bevel + .71 * gleam + .26 * slash);
  float a = min(.98, .86 + .23 * bevel - .12 * fire);
  gl_FragColor = vec4(body * (1. + .82 * power + .72 * burst), a * alpha);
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
  // 앞뒷면의 꼭짓점 높이를 다르게 깎은 유리. 각 삼각형이 따로 빛을 받는다.
  const geo = new THREE.InstancedBufferGeometry();
  const positions = [], corners = [], normals = [];
  function triangle(a, b, c, haze = false) {
    positions.push(...a, ...b, ...c);
    corners.push(1,0,0, 0,1,0, 0,0,1);
    const x = new THREE.Vector3(...a), y = new THREE.Vector3(...b), z = new THREE.Vector3(...c);
    const n = y.sub(x).cross(z.sub(x)).normalize();
    for (let i = 0; i < 3; i++) normals.push(...(haze ? [0,0,0] : n.toArray()));
  }
  triangle([-1,-1,0], [1,-1,0], [1,1,0], true);
  triangle([-1,-1,0], [1,1,0], [-1,1,0], true);
  const girdle = [[-.16,-1,0],[.49,-.45,0],[.55,.12,0],[.14,1,0],[-.51,.45,0],[-.55,-.19,0]];
  const crown = girdle.map(([x, y]) => [.6 * x + .035, .68 * y - .045, .265]);
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    triangle(girdle[i], girdle[j], crown[i]);
    triangle(crown[i], girdle[j], crown[j]);
    triangle(girdle[j], girdle[i], [-.07,.06,-.43]);
  }
  for (let i = 1; i < 5; i++) triangle(crown[0], crown[i], crown[i + 1]);

  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('corner', new THREE.Float32BufferAttribute(corners, 3));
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
        fired = Math.min(1, fired + dt / .38);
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
        pull += ((f.hands.length ? 1 : 0) - pull) * (1 - Math.exp(-dt * (f.hands.length ? 3.1 : 3.8)));
      }
      u.gather.value = pull * pull * (3 - 2 * pull);
      u.phase.value += dt * (1 + .8 * pull + 2.7 * u.power.value);
      geo.instanceCount = stage.quality === 'high' ? 8 : stage.quality === 'medium' ? 6 : 4;
    },
    dispose() {
      stage.top.remove(mesh);
      geo.dispose();
      mat.dispose();
    },
  };
}
