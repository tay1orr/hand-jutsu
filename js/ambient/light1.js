import * as THREE from 'three';
import { CAMERA_GLSL, cameraUniforms } from '../effects/_kit.js';

export const name = '비단 여울';

// 양쪽에서 밀려오는 네 장의 빛. 띠를 따라가는 좌표에서 가장자리와 속결을 칠한다.
const common = /* glsl */ `
uniform float aspect, age, phase, gather, power, burst, opacity;
uniform vec3 focus[2], dye;
uniform vec4 guard[2];
uniform vec2 face;
varying vec2 screen;  // 위가 0, 화면 높이가 1

varying vec2 silk;
varying vec3 tint;
varying vec3 light;
`;
const vertexShader = common + /* glsl */ `
vec2 path(float s, float dir, float fine, vec3 palm) {
  float beat = age * .66 + 2.7 * fine + dir;
  float wave = .24 * sin(6.6 * s - .81 + .8 * sin(beat))
             + .082 * sin(10.5 * s - 1.5 * beat + dir);
  vec2 river = vec2(aspect * (.5 + dir * (.61 - 1.22 * s)),
                    .5 - dir * (wave + .10 - .21 * fine) + .08 * cos(beat + 4. * s));

  // 바깥쪽 끝은 한동안 화면 밖에 붙들고, 안쪽부터 손을 감아 올린다.
  float span = (dir < 0. ? palm.x : aspect - palm.x) + .18;
  float radius = palm.z * (1.16 - .14 * power) + .024;
  float bend = s * s * (4.35 + .59 * sin(.83 * phase + dir) + power * 1.4 + burst * 2.);
  float start = dir * (palm.y - .54) * .78 + .12 * sin(beat);
  float theta = start * (1. - s) + mix(-bend - .12, .89 * bend + .25, fine);
  float r = mix(span, radius * (1. + .11 * fine), 1. - pow(max(0., 1. - s), 2.85))
          + .038 * sin(s * 6. + beat) * sin(s * 3.14159);
  vec2 fold = palm.xy + dir * vec2(cos(theta), -sin(theta)) * r;
  vec2 p = mix(river, fold, gather);
  return mix(p, mix(vec2(.5 * aspect, .56), palm.xy, gather), burst * burst);
}
void main() {
  float id = float(gl_InstanceID);
  float dir = mod(id, 2.) * 2. - 1.;
  float fine = step(1.5, id);
  vec3 palm = dir < 0. ? focus[0] : focus[1];
  float s = uv.x, v = 2. * uv.y - 1.;
  vec2 p = path(s, dir, fine, palm);
  vec2 velocity = path(s + .001, dir, fine, palm) - path(s - .001, dir, fine, palm);
  vec2 normal = normalize(vec2(-velocity.y, velocity.x) + vec2(1.e-7));
  float a = 8. * s - .89 * age + 2.5 * fine + dir * .8;
  float roll = .52 + .48 * cos(a + .51 * sin(a * .8));
  float span = (.062 + .121 * roll) * (1. - .49 * fine);
  span *= (1. - .43 * gather * s) * (1. + power * .27) * (1. - burst * .72);
  screen = p + normal * v * span;
  gl_Position = vec4(2. * screen.x / aspect - 1., 1. - 2. * screen.y, 0., 1.);
  silk = vec2(s,v);

  float hot = .5 + .5 * sin(7.2 * s - phase * 1.48 + dir + fine * 4.);
  float warm = .5 + .5 * cos(s * 6.1 - .51 * age + dir * 1.5 + fine * 2.);
  vec3 sea = mix(vec3(.014,.22,1.), vec3(.016,1.,.78), hot);
  vec3 dawn = mix(vec3(.51,.042,1.), vec3(1.,.094,.48), hot);
  dawn = mix(dawn, vec3(1.,.47,.073), smoothstep(.69,1.,hot));
  vec3 iridescent = mix(sea, dawn, smoothstep(.19,.81,warm));
  tint = mix(iridescent, dye, smoothstep(.0,.99,power));
  float tail = 1. - smoothstep(mix(.74,.82,gather), 1., s);
  float glint = pow(.5 + .5 * cos(14. * s - phase * 3. + id * 2.), 5.);
  float feed = smoothstep(-.02, .065, s) * mix(1., smoothstep(.02, .42, s), power * .8);
  light = vec3(roll, tail * feed * (1. - .29 * fine), glint + gather * smoothstep(.34,.76,s) * .42);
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
  float v = silk.y;
  float flare = light.z;
  float across = v + .19 * light.x - .11;
  float d = abs(across);
  float rim = exp2(-d / max(.017, fwidth(across) * .86));
  float mist = exp2(-d * 6.1);
  float lobe = smoothstep(-.05,.06,across) * (1. - smoothstep(.06,.86,across));
  float fold = abs(across - .085 - .44 * light.x);
  float thread = exp2(-fold / max(.011, fwidth(across) * .68)) * (.19 + .8 * flare);
  float colorBand = .57 * lobe + .9 * mist;
  float glint = (rim * (1.12 + 2.2 * flare) + .77 * thread);
  float brightness = 1. + .83 * power + .62 * burst;
  vec3 ink = tint * tint * .095 + vec3(.005,.003,.023);
  vec3 col = mix(ink, tint * (.52 + .6 * flare), colorBand);
  col += tint * (.5 * mist + .36 * thread) + mix(tint,vec3(1.),.79) * glint;
  float a = (1. - smoothstep(.58, 1., abs(v))) * (.22 + colorBand + thread + rim);
  gl_FragColor = vec4(col * brightness, min(.99, a) * light.y * veil());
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
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1, 168, 6));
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
        fired = Math.min(1, fired + dt / .36);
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
        pull += ((f.hands.length ? 1 : 0) - pull) * (1 - Math.exp(-dt * (f.hands.length ? 3.05 : 3.8)));
      }
      u.gather.value = pull * pull * (3 - 2 * pull);
      u.phase.value += dt * (1 + .8 * pull + 2.7 * u.power.value);
      geo.instanceCount = stage.quality === 'low' ? 2 : 4;
    },
    dispose() {
      stage.top.remove(mesh);
      geo.dispose();
      mat.dispose();
    },
  };
}
