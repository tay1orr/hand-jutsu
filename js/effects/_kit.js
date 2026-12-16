// 이펙트를 만들 때 쓰면 편한 작은 도구 모음(안 써도 된다).

import * as THREE from 'three';

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const ease = {
  outCubic: (t) => 1 - Math.pow(1 - clamp(t), 3),
  inCubic: (t) => Math.pow(clamp(t), 3),
  inOutCubic: (t) => {
    t = clamp(t);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  },
  outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp(t))),
  outBack: (t) => {
    t = clamp(t);
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
};

const glowCache = new Map();
/** 가운데가 밝고 가장자리로 사라지는 둥근 빛 그림 */
export function glowTexture(color = '#ffffff', size = 128, falloff = 2.2) {
  const key = color + size + falloff;
  if (glowCache.has(key)) return glowCache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const col = new THREE.Color(color);
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - size / 2 + 0.5, y - size / 2 + 0.5) / (size / 2);
      const a = Math.pow(clamp(1 - d), falloff);
      const i = (y * size + x) * 4;
      img.data[i] = Math.min(255, col.r * 255 + a * 90);
      img.data[i + 1] = Math.min(255, col.g * 255 + a * 90);
      img.data[i + 2] = Math.min(255, col.b * 255 + a * 90);
      img.data[i + 3] = a * 255;
    }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  glowCache.set(key, tex);
  return tex;
}

/** 더해지는(밝아지는) 빛 점 */
export function makeGlow(color = '#ffffff', size = 200, opacity = 1) {
  const m = new THREE.SpriteMaterial({ map: glowTexture(color), color: 0xffffff, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
  const s = new THREE.Sprite(m);
  s.scale.set(size, size, 1);
  return s;
}

/** 글자 그림(캔버스) — 큰 제목 · 한자 */
export function makeText(text, { size = 120, color = '#ffffff', font = '"Yu Mincho", "Noto Serif KR", "Malgun Gothic", serif', weight = 700, glow = 0, glowColor = color, padding = 0.4 } = {}) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = `${weight} ${size}px ${font}`;
  const w = Math.ceil(g.measureText(text).width + size * padding * 2);
  const h = Math.ceil(size * (1 + padding * 2));
  c.width = w;
  c.height = h;
  g.font = `${weight} ${size}px ${font}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (glow) {
    g.shadowColor = glowColor;
    g.shadowBlur = glow;
  }
  g.fillStyle = color;
  g.fillText(text, w / 2, h / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
  const s = new THREE.Sprite(m);
  s.scale.set(w, h, 1);
  s.userData.aspect = w / h;
  return s;
}

/** 화면 전체를 덮는 판(뒤 무대 배경 등). 정점 셰이더는 카메라를 무시하고 화면에 꽉 찬다. */
export function screenQuad(material, z = 0.999) {
  material.depthWrite = false;
  material.depthTest = false;
  if (material.isShaderMaterial && !material.vertexShader.includes('SCREEN_QUAD')) {
    material.vertexShader = `// SCREEN_QUAD\nvarying vec2 vUv;\nvoid main(){ vUv = uv; gl_Position = vec4(position.xy, ${z.toFixed(3)}, 1.0); }`;
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * 셰이더에서 카메라 영상(거울 · 꽉 채우기 맞춤)을 읽는 조각.
 * uniforms 에 cameraUniforms(stage) 를 펼쳐 넣고, 셰이더 앞에 CAMERA_GLSL 을 붙이면 cameraAt(화면uv) 를 쓸 수 있다.
 * maskAt(화면uv) 은 사람 가림판(사람 = 1).
 */
export const CAMERA_GLSL = /* glsl */ `
uniform sampler2D tVideo;
uniform sampler2D tMask;
uniform vec4 uCover;
uniform float uMirror;
uniform float uHasMask;
vec2 camUv(vec2 s) { vec2 v = s * uCover.xy + uCover.zw; if (uMirror > 0.5) v.x = 1.0 - v.x; return v; }
vec3 cameraAt(vec2 s) { return texture2D(tVideo, camUv(s)).rgb; }
float maskAt(vec2 s) { vec2 v = camUv(s); return uHasMask > 0.5 ? texture2D(tMask, vec2(v.x, 1.0 - v.y)).r : 0.0; }
`;

export function cameraUniforms(stage) {
  const u = stage.personMat.uniforms;
  return { tVideo: u.tVideo, tMask: u.tMask, uCover: u.uCover, uMirror: u.uMirror, uHasMask: u.uHasMask };
}

/** 손 여럿의 가운데(화면 px). 없으면 화면 가운데 */
export function handsCenter(hands, size) {
  if (!hands?.length) return { x: size.w / 2, y: size.h * 0.55 };
  return { x: hands.reduce((s, h) => s + h.palm.x, 0) / hands.length, y: hands.reduce((s, h) => s + h.palm.y, 0) / hands.length };
}

/** 이펙트가 직접 만든 물체 치우기 */
export function disposeDeep(obj) {
  obj?.parent?.remove(obj);
  obj?.traverse?.((o) => {
    o.geometry?.dispose?.();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) m.dispose?.();
  });
}
