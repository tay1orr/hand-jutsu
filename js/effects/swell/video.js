// 선생님이 구해 온 이펙트 영상(검은 배경)을 손 자리에 겹쳐 트는 길. 영상이 있는 컴퓨터에서만 쓰고, 없으면 index.js 의 물결이 나온다.
//   모으는 영상: 게이지가 찰 때부터 두 손 사이에서 커지며 되풀이 · 나가는 영상: 손에서 시작해 화면 끝까지(왼쪽으로)
// 검은 곳은 비치고 밝은 속은 뒤를 덮는다. 공은 영상 한가운데 있다고 본다.
import { disposeDeep } from '../_kit.js';

const GATHER = 1.3, TAIL = 2.5; // 모으는 음성이 없을 때 저절로 나가는 초 · 나간 뒤 끝날 때까지
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export default function create(env, media) {
  const { THREE, stage } = env;
  const layers = {};
  const at = { x: 0, y: 0, s: 0 };
  let chant = null, first = null, held = 0, t = 0, fly = -1, auto = GATHER, grow = 0;

  function layer(name) {
    if (layers[name]) return layers[name];
    const el = media[name];
    const tex = new THREE.VideoTexture(el);
    const mat = new THREE.ShaderMaterial({
      uniforms: { tex: { value: tex }, k: { value: 0 } },
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      // 영상은 색 변환 없이 올라오므로 여기서 풀고, 네모난 가장자리가 보이지 않게 테두리를 여리게
      fragmentShader: 'uniform sampler2D tex; uniform float k; varying vec2 v; void main() { vec3 c = pow(max(texture2D(tex, v).rgb - .02, 0.) / .98, vec3(2.2)); vec2 e = smoothstep(0., .05, v) * smoothstep(0., .05, 1. - v); c *= k * e.x * e.y; gl_FragColor = vec4(c * 1.25, clamp(max(c.r, max(c.g, c.b)) * 1.1, 0., 1.)); }',
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, // 밝은 속은 뒤를 덮고, 검은 곳은 그대로 비침
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    env.scenes.top.add(mesh);
    return (layers[name] = { el, tex, mat, mesh, ratio: (el.videoWidth || 16) / (el.videoHeight || 9) });
  }
  // 영상 시계를 앱 시계에 맞춤(멈춰 놓고 한 장면씩 넘길 때도 맞게)
  function play(l, sec, loop) {
    const d = l.el.duration || 1, want = loop ? sec % d : Math.min(sec, d - 0.04);
    if (l.el.paused) l.el.play().catch(() => {});
    if (Math.abs(l.el.currentTime - want) > 0.25 && Math.abs(l.el.currentTime - want) < d - 0.25) l.el.currentTime = want;
  }
  function follow(f, dt) {
    const H = f.hands, { w, h } = f.size;
    const x = H.length ? H.reduce((s, q) => s + (H.length > 1 ? q.wrist.x : q.palm.x), 0) / H.length : at.x || w / 2;
    const y = H.length ? H.reduce((s, q) => s + (H.length > 1 ? q.wrist.y : q.palm.y), 0) / H.length : at.y || h * 0.56;
    const s = H.length ? H.reduce((q, v) => q + v.hsS, 0) / H.length : at.s || h * 0.2;
    const k = at.s ? 1 - Math.exp(-dt * 18) : 1;
    at.x += (x - at.x) * k;
    at.y += (y - at.y) * k;
    at.s += (clamp(s, h * 0.1, h * 0.34) - at.s) * k;
  }
  function place(l, height, flip, k) {
    const p = env.toTop(at.x, at.y);
    l.mesh.position.set(p.x, p.y, 0);
    l.mesh.scale.set(height * l.ratio * (flip ? -1 : 1), height, 1);
    l.mat.uniforms.k.value = k;
    l.mesh.visible = k > 0.002;
  }
  function speak(now) {
    if (chant || !env.voice.has('charge')) return;
    chant = { at: now, d: env.voice.play({ part: 'charge' }) };
  }
  function gather(f, dt, power) {
    follow(f, dt);
    grow += (power - grow) * (1 - Math.exp(-dt * 7));
    const l = layer('charge');
    l.el.loop = true;
    place(l, at.s * (2.2 + 3.4 * grow), false, 0.35 + 0.65 * grow);
    play(l, f.t, true);
  }
  function launch(f) {
    fly = 0;
    chant = null;
    env.launch();
    env.voice.play();
    env.post.flash('#ffffff', 0.75, 0.3);
    env.post.shake(16, 0.7, 20);
    env.audio.boom({ pitch: 0.7, gain: 0.5 });
    env.audio.whoosh(0.9, { gain: 0.4, from: 400, to: 3200 });
    const l = layer('main');
    l.el.loop = false;
    l.el.currentTime = 0;
    l.el.playbackRate = clamp((l.el.duration || 3) / TAIL, 1, 1.6);
  }

  return {
    voice: 'manual',
    charge(p, f) {
      if (p > 0.2) speak(f.t);
      gather(f, f.dt, 0.15 + 0.45 * p);
    },
    start(f) {
      speak(f.t);
      if (chant) auto = Math.max(0.4, chant.at + chant.d - f.t - 0.08);
      env.person.to({ brightness: 0.5 }, 0.5);
      env.post.to({ bloom: 0.75, vignette: 0.6 }, 0.5);
    },
    update(dt, f) {
      t += dt;
      if (fly < 0) {
        gather(f, dt, 0.6 + 0.4 * clamp(t / Math.max(0.4, auto)));
        const [a, b] = f.hands;
        if (a && b && !a.covered && !b.covered) {
          const s = a.hsS + b.hsS;
          first ??= s;
          held = s / first > 1.14 ? held + Math.min(dt, 1 / 30) : 0;
        } else held = 0;
        if (held >= 0.065 || t >= auto) launch(f);
        return undefined;
      }
      fly += dt;
      follow(f, dt);
      const rate = layers.main.el.playbackRate, out = 1 - clamp((fly - TAIL + 0.35) / 0.35);
      // 나가는 빛이 화면 왼쪽 끝에 닿게 크기를 맞춤
      const reach = (at.x * 2.1) / layers.main.ratio;
      place(layers.main, Math.max(at.s * 5.6, reach), true, out);
      play(layers.main, fly * rate, false);
      if (layers.charge) place(layers.charge, at.s * (5.6 + fly * 14), false, clamp(1 - fly / 0.16));
      if (fly > TAIL - 0.5) env.person.to({ brightness: 0.64 }, 0.4);
      return fly >= TAIL ? 'done' : undefined;
    },
    dispose() {
      if (chant) env.voice.stop(0.15);
      for (const l of Object.values(layers)) {
        l.el.pause();
        l.el.playbackRate = 1;
        l.tex.dispose();
        disposeDeep(l.mesh);
      }
    },
  };
}
