// 화면(무대). three.js 로 세 겹을 그린 뒤 후처리(빛 번짐 · 색 · 흔들림)를 입힌다.
//   뒤 무대(back) → 사람(카메라 영상 · 사람만 오려 내기 가능) → 앞 무대(front) → 맨 위(top, 화면 px 좌표)
// 술식 이펙트는 이 무대에 물체를 올리고, person · post 로 카메라 영상과 화면 느낌을 바꾼다.

import * as THREE from 'three';
import { MaskSmoother } from './mask.js';
import {
  EffectComposer, Pass, EffectPass, Effect, BlendFunction,
  BloomEffect, ChromaticAberrationEffect, VignetteEffect, NoiseEffect, ToneMappingEffect, ToneMappingMode,
} from 'postprocessing';

const PERSON_VS = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const PERSON_FS = /* glsl */ `
uniform sampler2D tVideo;
uniform sampler2D tMask;
uniform float uHasMask;
uniform vec4 uCover;      // 화면 uv → 영상 uv (xy 배율 · zw 이동)
uniform float uMirror;
uniform float uMode;      // 0 카메라 전체 · 1 사람만
uniform float uOpacity, uSaturation, uBrightness, uContrast, uTintAmt, uRimAmt, uMaskLo, uMaskHi;
uniform vec3 uTint, uRim;
uniform vec2 uMaskTexel;
varying vec2 vUv;
vec2 videoUv(vec2 s) { vec2 v = s * uCover.xy + uCover.zw; if (uMirror > 0.5) v.x = 1.0 - v.x; return v; }
float maskAt(vec2 v) { return texture2D(tMask, vec2(v.x, 1.0 - v.y)).r; }  // 가림판은 위쪽 줄부터
void main() {
  vec2 v = videoUv(vUv);
  vec3 c = texture2D(tVideo, v).rgb;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSaturation);
  c = (c - 0.5) * uContrast + 0.5;
  c *= uBrightness;
  c = mix(c, l * uTint * 1.4, uTintAmt);
  float a = 1.0;
  if (uMode > 0.5) {
    float m = uHasMask > 0.5 ? maskAt(v) : 1.0;
    a = smoothstep(uMaskLo, uMaskHi, m);
    if (uRimAmt > 0.0 && uHasMask > 0.5) {
      vec2 d = uMaskTexel * 2.5;
      float gx = maskAt(v + vec2(d.x, 0.0)) - maskAt(v - vec2(d.x, 0.0));
      float gy = maskAt(v + vec2(0.0, d.y)) - maskAt(v - vec2(0.0, d.y));
      float e = clamp(length(vec2(gx, gy)) * 1.6, 0.0, 1.0);
      c += uRim * e * uRimAmt;
    }
  }
  gl_FragColor = vec4(c, a * uOpacity);
}`;

// 카메라 장면 하나를 무대가 쓰는 그림으로 옮긴다.
// 영상 텍스처는 색 변환 없이 올라와 그대로 쓰면 뿌옇다 → 여기서 한 번 풀고(sRGB → 선형),
// 맨 끝 색 맞춤(NEUTRAL)이 어두운 쪽을 누르는 만큼 미리 올려 두어 카메라 본디 색이 나오게 한다.
const CAM_FS = /* glsl */ `
uniform sampler2D tSrc; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb;
  c = mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c));
  float m = min(c.r, min(c.g, c.b));
  gl_FragColor = vec4(c + (m < .04 ? .4 * sqrt(m) - m : .04), 1.);
}`;

// 섬광 · 색 · 확대 · 흔들림을 한 번에(맨 끝 단계)
const GRADE_FS = /* glsl */ `
uniform vec3 uFlashColor;
uniform float uFlash;
uniform vec3 uTint;
uniform float uTintAmt, uSat, uContrast, uExposure, uInvert, uZoom, uRot;
uniform vec2 uShake, uZoomCenter;
void mainUv(inout vec2 uv) {
  uv = (uv - uZoomCenter) / uZoom + uZoomCenter;
  float s = sin(uRot), c = cos(uRot);
  vec2 p = uv - 0.5;
  uv = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5 + uShake;
}
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = inputColor.rgb * uExposure;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  c = (c - 0.5) * uContrast + 0.5;
  c = mix(c, l * uTint * 1.5, uTintAmt);
  c = mix(c, 1.0 - c, uInvert);
  c = mix(c, uFlashColor, clamp(uFlash, 0.0, 1.0));
  outputColor = vec4(c, inputColor.a);
}`;

class GradeEffect extends Effect {
  constructor() {
    super('GradeEffect', GRADE_FS, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map([
        ['uFlashColor', new THREE.Uniform(new THREE.Color(1, 1, 1))],
        ['uFlash', new THREE.Uniform(0)],
        ['uTint', new THREE.Uniform(new THREE.Color(1, 1, 1))],
        ['uTintAmt', new THREE.Uniform(0)],
        ['uSat', new THREE.Uniform(1)],
        ['uContrast', new THREE.Uniform(1)],
        ['uExposure', new THREE.Uniform(1)],
        ['uInvert', new THREE.Uniform(0)],
        ['uZoom', new THREE.Uniform(1)],
        ['uRot', new THREE.Uniform(0)],
        ['uShake', new THREE.Uniform(new THREE.Vector2())],
        ['uZoomCenter', new THREE.Uniform(new THREE.Vector2(0.5, 0.5))],
      ]),
    });
  }
}

// 세 겹을 차례로 그리는 첫 단계
class LayersPass extends Pass {
  constructor(stage) {
    super('LayersPass');
    this.stage = stage;
    this.needsSwap = false;
  }
  render(renderer, inputBuffer) {
    const st = this.stage;
    renderer.setRenderTarget(this.renderToScreen ? null : inputBuffer);
    renderer.setClearColor(st.clearColor, 1);
    renderer.clear(true, true, false);
    renderer.render(st.back, st.persp);
    if (st.personMesh.visible && st.personMat.uniforms.uOpacity.value > 0.001) renderer.render(st.personScene, st.ortho);
    renderer.clearDepth();
    renderer.render(st.front, st.persp);
    renderer.clearDepth();
    renderer.render(st.top, st.ortho);
  }
}

const EASE = {
  linear: (t) => t,
  in: (t) => t * t * t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
};

// 값 여러 개를 시간에 따라 바꾸는 작은 도구(엔진 시계를 따름 — 프레임 찍기에서도 똑같이 움직임)
class Tweens {
  constructor() {
    this.list = [];
  }
  to(target, values, dur, ease = 'inOut') {
    const from = {};
    for (const k of Object.keys(values)) from[k] = Array.isArray(target[k]) ? [...target[k]] : target[k];
    // 같은 값을 바꾸던 앞 움직임은 멈춘다
    for (const tw of this.list) if (tw.target === target) for (const k of Object.keys(values)) delete tw.values[k];
    this.list.push({ target, from, values: { ...values }, t: 0, dur: Math.max(1e-4, dur), ease: EASE[ease] || EASE.inOut });
  }
  update(dt) {
    for (const tw of this.list) {
      tw.t = Math.min(tw.dur, tw.t + dt);
      const k = tw.ease(tw.t / tw.dur);
      for (const [key, to] of Object.entries(tw.values)) {
        const f = tw.from[key];
        if (Array.isArray(to)) tw.target[key] = to.map((v, i) => f[i] + (v - f[i]) * k);
        else tw.target[key] = f + (to - f) * k;
      }
    }
    this.list = this.list.filter((tw) => tw.t < tw.dur && Object.keys(tw.values).length);
  }
  clear(target) {
    this.list = target ? this.list.filter((tw) => tw.target !== target) : [];
  }
}

const hexToArr = (c) => {
  if (Array.isArray(c)) return c;
  const col = new THREE.Color(c);
  return [col.r, col.g, col.b];
};

const POST_DEFAULT = {
  bloom: 0.9, threshold: 0.62, aberration: 0, saturation: 1, contrast: 1, exposure: 1,
  tint: [1, 1, 1], tintAmount: 0, invert: 0, zoom: 1, rotate: 0, vignette: 0.42, noise: 0,
};
const PERSON_DEFAULT = {
  mode: 'camera', opacity: 1, saturation: 1, brightness: 1, contrast: 1, tint: [1, 1, 1], tintAmount: 0,
  rim: 0, rimColor: [1, 1, 1], maskLo: 0.42, maskHi: 0.78,
};

export class Stage {
  constructor(canvas, { quality = 'high' } = {}) {
    this.canvas = canvas;
    this.quality = quality;
    this.clearColor = new THREE.Color(0x000000);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: true, alpha: false, preserveDrawingBuffer: false });
    renderer.autoClear = false;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = renderer;

    this.back = new THREE.Scene();
    this.front = new THREE.Scene();
    this.top = new THREE.Scene();
    this.personScene = new THREE.Scene();
    this.persp = new THREE.PerspectiveCamera(40, 1, 1, 1e5);
    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -5000, 5000);

    // 사람(카메라) 층
    const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    blank.needsUpdate = true;
    const maskBlank = new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat);
    maskBlank.needsUpdate = true;
    this.personMat = new THREE.ShaderMaterial({
      vertexShader: PERSON_VS,
      fragmentShader: PERSON_FS,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tVideo: { value: blank }, tMask: { value: maskBlank }, uHasMask: { value: 0 },
        uCover: { value: new THREE.Vector4(1, 1, 0, 0) }, uMirror: { value: 1 }, uMode: { value: 0 },
        uOpacity: { value: 1 }, uSaturation: { value: 1 }, uBrightness: { value: 1 }, uContrast: { value: 1 },
        uTint: { value: new THREE.Color(1, 1, 1) }, uTintAmt: { value: 0 }, uRim: { value: new THREE.Color(1, 1, 1) }, uRimAmt: { value: 0 },
        uMaskLo: { value: 0.35 }, uMaskHi: { value: 0.7 }, uMaskTexel: { value: new THREE.Vector2(1 / 256, 1 / 256) },
      },
    });
    this.personMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.personMat);
    this.personMesh.frustumCulled = false;
    this.personScene.add(this.personMesh);
    this.videoSize = { w: 1280, h: 720 };
    this.camMat = new THREE.ShaderMaterial({ vertexShader: PERSON_VS, fragmentShader: CAM_FS, uniforms: { tSrc: { value: null } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    this.camScene = new THREE.Scene();
    this.camScene.add(new THREE.Mesh(this.personMesh.geometry, this.camMat));
    this.camScene.children[0].frustumCulled = false;
    this.frameTex = new THREE.VideoFrameTexture();
    this.sync = this.synced = false;

    // 후처리
    const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
    this.composer = composer;
    this.layersPass = new LayersPass(this);
    composer.addPass(this.layersPass);
    this.bloom = new BloomEffect({ mipmapBlur: true, intensity: POST_DEFAULT.bloom, luminanceThreshold: POST_DEFAULT.threshold, luminanceSmoothing: 0.25, radius: 0.78 });
    this.tone = new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL });
    this.bloomPass = new EffectPass(this.persp, this.bloom, this.tone);
    this.chroma = new ChromaticAberrationEffect({ offset: new THREE.Vector2(0, 0), radialModulation: true, modulationOffset: 0.15 });
    this.chromaPass = new EffectPass(this.persp, this.chroma);
    this.grade = new GradeEffect();
    this.vignette = new VignetteEffect({ darkness: POST_DEFAULT.vignette, offset: 0.32 });
    this.noise = new NoiseEffect({ premultiply: true });
    this.noise.blendMode.opacity.value = 0;
    this.gradePass = new EffectPass(this.persp, this.grade, this.vignette, this.noise);
    composer.addPass(this.bloomPass);
    composer.addPass(this.chromaPass);
    composer.addPass(this.gradePass);

    this.tweens = new Tweens();
    this.postValues = { ...POST_DEFAULT, tint: [...POST_DEFAULT.tint] };
    this.personValues = { ...PERSON_DEFAULT, tint: [...PERSON_DEFAULT.tint], rimColor: [...PERSON_DEFAULT.rimColor] };
    this.flashes = []; // {color, amount, t, dur}
    this.shakes = []; // {amp, t, dur, freq, seed}
    this.flashColor = [1, 1, 1];
    this.time = 0;
    this.extraPasses = [];
    this.size = { w: 1, h: 1 };
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  get dpr() {
    const cap = this.quality === 'low' ? 0.75 : this.quality === 'medium' ? 1 : 1.5;
    return Math.min(devicePixelRatio || 1, cap) * (this.scale || 1);
  }

  /**
   * 해상도 저절로 맞추기. 화면 간격(ms)을 보다가 1초 가까이 느리면 한 단계(10%) 낮추고, 오래 넉넉하면 되돌린다.
   * 낮춰도 빨라지지 않으면(그리기가 아니라 다른 것이 느린 것) 원래대로 두고 한동안 건드리지 않는다.
   */
  tuneResolution(ms) {
    if (!(ms > 0) || ms > 250) return; // 탭을 떠났다 온 긴 틈은 빼고
    const t = (this.tune ||= { ema: 16.7, slow: 0, fast: 0, hold: 0, check: null });
    this.scale ||= 1;
    t.ema += (ms - t.ema) * 0.08;
    t.hold = Math.max(0, t.hold - ms);
    if (t.check) {
      t.check.left -= ms;
      if (t.check.left <= 0) {
        if (t.ema > t.check.before * 0.93) {
          this.scale = t.check.from;
          this.resize();
          t.hold = 30000;
        }
        t.check = null;
      }
      return;
    }
    if (t.ema > 24) (t.slow += ms), (t.fast = 0);
    else if (t.ema < 18) (t.fast += ms), (t.slow = 0);
    else (t.slow = Math.max(0, t.slow - ms)), (t.fast = 0);
    if (t.slow > 900 && !t.hold && this.scale > 0.6) {
      const from = this.scale;
      this.scale = Math.max(0.6, +(this.scale - 0.1).toFixed(2));
      t.slow = 0;
      t.check = { before: t.ema, from, left: 1300 };
      this.resize();
    } else if (t.fast > 5000 && this.scale < 1) {
      this.scale = Math.min(1, +(this.scale + 0.1).toFixed(2));
      t.fast = 0;
      this.resize();
    }
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    this.size = { w, h };
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h, false);
    const fov = this.persp.fov;
    this.camDist = h / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
    this.persp.aspect = w / h;
    this.persp.position.set(0, 0, this.camDist);
    this.persp.near = 1;
    this.persp.far = this.camDist * 40;
    this.persp.lookAt(0, 0, 0);
    this.persp.updateProjectionMatrix();
    Object.assign(this.ortho, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 });
    this.ortho.updateProjectionMatrix();
    this.updateCover();
  }

  setQuality(q) {
    this.quality = q;
    this.scale = 1;
    this.tune = null;
    this.resize();
  }

  /** 카메라 영상(video 요소나 canvas)을 사람 층에 건다 */
  setVideoSource(el) {
    const tex = el instanceof HTMLVideoElement ? new THREE.VideoTexture(el) : new THREE.CanvasTexture(el); // 색 변환은 CAM_FS 가 함
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    this.videoTex?.dispose();
    this.videoTex = tex;
    this.videoEl = el;
    this.camVersion = -1;
    this.personMat.uniforms.uHasMask.value = 0;
    const w = el.videoWidth || el.width || 1280;
    const h = el.videoHeight || el.height || 720;
    this.videoSize = { w, h };
    this.camRT?.dispose();
    this.camRT = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.personMat.uniforms.tVideo.value = this.camRT.texture;
    this.updateCover();
  }

  drawCamera(tex) {
    this.camMat.uniforms.tSrc.value = tex;
    this.renderer.setRenderTarget(this.camRT);
    this.renderer.render(this.camScene, this.ortho);
    this.renderer.setRenderTarget(null);
  }

  /** 사람을 오려 보이는 동안 켠다: 카메라 그림을 윤곽이 온 장면으로만 바꿔, 몸과 윤곽이 늘 같은 순간의 것이 되게 한다 */
  setSync(on) {
    this.sync = on;
    if (!on) this.synced = false;
  }

  updateCover() {
    const { w, h } = this.size;
    const { w: vw, h: vh } = this.videoSize;
    const s = Math.max(w / vw, h / vh);
    const dw = vw * s, dh = vh * s;
    this.personMat.uniforms.uCover.value.set(w / dw, h / dh, (dw - w) / (2 * dw), (dh - h) / (2 * dh));
  }

  /** 사람 가림판(0~1, 위쪽 줄부터) · frame 은 그 가림판을 뽑은 장면(VideoFrame, 여기서 닫음) */
  setMask(data, w, h, frame = null) {
    let tex = this.maskTex;
    if (!tex || tex.image.width !== w || tex.image.height !== h) {
      tex?.dispose();
      tex = new THREE.DataTexture(new Uint8Array(w * h), w, h, THREE.RedFormat, THREE.UnsignedByteType);
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      this.maskTex = tex;
    }
    tex.image.data.set(data);
    tex.needsUpdate = true;
    this.personMat.uniforms.uHasMask.value = 1;
    if (frame) {
      if (this.sync) {
        this.frameTex.setFrame(frame);
        this.drawCamera(this.frameTex);
        this.synced = true;
      }
      frame.close();
    }
    this.maskNew = true;
  }

  // ---------- 이펙트가 쓰는 도구 ----------

  /** 화면 px(왼쪽 위 0,0) → 원근 무대 좌표. z 를 주면 그 깊이에서도 같은 화면 자리에 보이게 */
  toWorld(px, py, z = 0) {
    const k = (this.camDist - z) / this.camDist;
    return new THREE.Vector3((px - this.size.w / 2) * k, (this.size.h / 2 - py) * k, z);
  }

  /** 화면 px → 맨 위(top) 무대 좌표 */
  toTop(px, py) {
    return new THREE.Vector3(px - this.size.w / 2, this.size.h / 2 - py, 0);
  }

  /** 후처리 값을 바로 바꾼다. 이름은 POST_DEFAULT 와 같다(tint 는 '#rrggbb' 도 됨). */
  postSet(values) {
    const v = { ...values };
    if (v.tint) v.tint = hexToArr(v.tint);
    this.tweens.clear(this.postValues);
    Object.assign(this.postValues, v);
  }

  /** 후처리 값을 dur 초 동안 바꾼다 */
  postTo(values, dur = 0.5, ease = 'inOut') {
    const v = { ...values };
    if (v.tint) v.tint = hexToArr(v.tint);
    this.tweens.to(this.postValues, v, dur, ease);
  }

  postReset(dur = 0.6) {
    this.postTo({ ...POST_DEFAULT, tint: [...POST_DEFAULT.tint] }, dur);
  }

  flash(color = '#ffffff', amount = 1, dur = 0.35) {
    this.flashes.push({ color: hexToArr(color), amount, t: 0, dur });
  }

  /** 화면 흔들기(px · 초) */
  shake(amp = 12, dur = 0.4, freq = 22) {
    this.shakes.push({ amp, t: 0, dur, freq, seed: Math.random() * 100 });
  }

  personSet(values) {
    const v = { ...values };
    if (v.tint) v.tint = hexToArr(v.tint);
    if (v.rimColor) v.rimColor = hexToArr(v.rimColor);
    this.tweens.clear(this.personValues);
    Object.assign(this.personValues, v);
  }

  personTo(values, dur = 0.5, ease = 'inOut') {
    const v = { ...values };
    if (v.tint) v.tint = hexToArr(v.tint);
    if (v.rimColor) v.rimColor = hexToArr(v.rimColor);
    if ('mode' in v) {
      this.personValues.mode = v.mode;
      delete v.mode;
    }
    this.tweens.to(this.personValues, v, dur, ease);
  }

  personReset(dur = 0.6) {
    this.personValues.mode = 'camera';
    const { mode, ...rest } = PERSON_DEFAULT;
    this.personTo({ ...rest, tint: [...rest.tint], rimColor: [...rest.rimColor] }, dur);
  }

  /** 후처리 단계를 더한다(빛 번짐 앞 — 그래서 더한 단계에도 빛 번짐 · 색이 입혀짐) */
  addPass(pass) {
    const idx = this.composer.passes.indexOf(this.bloomPass);
    this.composer.addPass(pass, idx);
    this.extraPasses.push(pass);
    return pass;
  }

  removePass(pass) {
    if (!pass) return;
    this.composer.removePass(pass);
    this.extraPasses = this.extraPasses.filter((p) => p !== pass);
  }

  /**
   * 지금 올라와 있는 물체의 그래픽 프로그램을 만들기 시작하고 계속 들고 있는다.
   * (three 는 재료를 버리면 프로그램도 버려서, 술식이 터지는 순간마다 새로 만드느라 0.2~1초씩 멈췄음)
   */
  warm() {
    const R = this.renderer;
    R.setRenderTarget(this.composer.inputBuffer); // 실제로 그리는 곳과 같은 꼴이어야 같은 프로그램이 됨
    for (const [scene, cam] of [[this.back, this.persp], [this.front, this.persp], [this.top, this.ortho]]) R.compile(scene, cam);
    R.setRenderTarget(null);
    for (const p of R.info.programs) if (!p.kept) (p.kept = true), p.usedTimes++;
  }

  /** 만들기 시작한 프로그램이 다 됐는지 */
  get warmed() {
    return this.renderer.info.programs.every((p) => p.isReady());
  }

  // ---------- 매 프레임 ----------

  update(dt) {
    this.time += dt;
    if (this.videoTex && !this.synced && this.videoTex.version !== this.camVersion) {
      this.camVersion = this.videoTex.version;
      this.drawCamera(this.videoTex);
    }
    if (this.maskNew) {
      // 새 윤곽이 오면 다듬어 건다(이펙트 · 첫 화면의 빛 · 분신도 모두 이 가림판을 함께 씀)
      this.maskNew = false;
      this.smoother ||= new MaskSmoother();
      this.personMat.uniforms.tMask.value = this.smoother.run(this.renderer, this.maskTex, this.camRT.texture);
      this.personMat.uniforms.uMaskTexel.value.copy(this.smoother.texel);
    }
    this.tweens.update(dt);
    const P = this.postValues;
    const g = this.grade.uniforms;
    // 섬광
    let fl = 0;
    let fc = this.flashColor;
    for (const f of this.flashes) {
      f.t += dt;
      const k = Math.max(0, 1 - f.t / f.dur);
      const a = f.amount * k * k;
      if (a > fl) (fl = a), (fc = f.color);
    }
    this.flashes = this.flashes.filter((f) => f.t < f.dur);
    // 흔들림
    let sx = 0, sy = 0, rot = 0;
    for (const s of this.shakes) {
      s.t += dt;
      const k = Math.max(0, 1 - s.t / s.dur);
      const ph = (s.t + s.seed) * s.freq;
      sx += Math.sin(ph * 1.7) * s.amp * k;
      sy += Math.cos(ph * 2.3) * s.amp * k;
      rot += Math.sin(ph * 1.1) * s.amp * k * 0.0004;
    }
    this.shakes = this.shakes.filter((s) => s.t < s.dur);
    g.get('uFlash').value = fl;
    g.get('uFlashColor').value.setRGB(fc[0], fc[1], fc[2]);
    g.get('uTint').value.setRGB(P.tint[0], P.tint[1], P.tint[2]);
    g.get('uTintAmt').value = P.tintAmount;
    g.get('uSat').value = P.saturation;
    g.get('uContrast').value = P.contrast;
    g.get('uExposure').value = P.exposure;
    g.get('uInvert').value = P.invert;
    g.get('uZoom').value = P.zoom;
    g.get('uRot').value = P.rotate + rot;
    g.get('uShake').value.set(sx / this.size.w, sy / this.size.h);
    this.bloom.intensity = P.bloom;
    this.bloom.luminanceMaterial.threshold = P.threshold;
    this.chroma.offset.set(P.aberration * 0.006, P.aberration * 0.004);
    this.vignette.darkness = P.vignette;
    this.noise.blendMode.opacity.value = P.noise;
    // 사람 층
    const V = this.personValues;
    const u = this.personMat.uniforms;
    u.uMode.value = V.mode === 'cutout' ? 1 : 0;
    this.personMesh.visible = V.mode !== 'hidden';
    u.uOpacity.value = V.opacity;
    u.uSaturation.value = V.saturation;
    u.uBrightness.value = V.brightness;
    u.uContrast.value = V.contrast;
    u.uTint.value.setRGB(V.tint[0], V.tint[1], V.tint[2]);
    u.uTintAmt.value = V.tintAmount;
    u.uRim.value.setRGB(V.rimColor[0], V.rimColor[1], V.rimColor[2]);
    u.uRimAmt.value = V.rim;
    u.uMaskLo.value = V.maskLo;
    u.uMaskHi.value = V.maskHi;
    if (this.videoTex && !(this.videoEl instanceof HTMLVideoElement) && this.videoEl.dirty !== false) {
      this.videoTex.needsUpdate = true;
      if (this.videoEl.dirty) this.videoEl.dirty = false; // 시범 손은 바뀐 때만 올린다(장면마다 올리면 느림)
    }
  }

  render(dt) {
    this.composer.render(dt);
  }

  /** 술식이 끝날 때: 후처리 · 사람 층을 처음으로(빨리) */
  resetAll(dur = 0.5) {
    this.postReset(dur);
    this.personReset(dur);
  }
}
