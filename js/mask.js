// 사람 윤곽 다듬기. 인식기가 주는 가림판은 성기고(256칸) 경계가 매번 조금씩 달라, 그대로 늘려 쓰면 우글거린다.
// 1) 카메라 색이 비슷한 이웃끼리 모아 실제 윤곽선에 붙이고
// 2) 그림이 변하지 않은 곳은 앞의 윤곽을 거의 그대로 두고, 변한 곳(움직임)은 새 윤곽을 바로 쓴다.
import * as THREE from 'three';

const FS = /* glsl */ `
uniform sampler2D tRaw, tPrev, tVideo; uniform vec2 uTexel; uniform float uFirst;
varying vec2 vUv;
vec3 cam(vec2 m) { return sqrt(texture2D(tVideo, vec2(m.x, 1. - m.y)).rgb); }   // 가림판은 위쪽 줄부터라 세로가 반대
void main() {
  vec3 c0 = cam(vUv), avg = c0; float sum = texture2D(tRaw, vUv).r, n = 1.;
  for (int i = 0; i < 16; i++) {
    float a = float(i) * 2.39996, r = 1.1 + 5.2 * sqrt((float(i) + .5) / 16.);
    vec2 p = vUv + vec2(cos(a), sin(a)) * r * uTexel; vec3 c = cam(p), d = c - c0;
    float w = exp(-dot(d, d) * 55.) * (1. - r * .09) + .04;
    sum += texture2D(tRaw, p).r * w; n += w; avg += c;
  }
  float cur = sum / n; avg /= 17.;
  vec4 P = texture2D(tPrev, vUv);                                  // r 앞 윤곽 · gba 그때의 색
  float moved = max(smoothstep(.025, .07, length(avg - P.gba)), smoothstep(.3, .7, abs(cur - P.r)));
  gl_FragColor = vec4(mix(P.r, cur, max(uFirst, mix(.22, 1., moved))), avg);
}`;

export class MaskSmoother {
  constructor(w = 480, h = 270) {
    const rt = () => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.a = rt(); this.b = rt(); this.first = true; this.texel = new THREE.Vector2(1 / w, 1 / h);
    this.u = { tRaw: { value: null }, tPrev: { value: null }, tVideo: { value: null }, uTexel: { value: this.texel }, uFirst: { value: 1 } };
    this.scene = new THREE.Scene(); this.cam = new THREE.Camera();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.u, fragmentShader: FS, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
    m.frustumCulled = false; this.scene.add(m);
  }
  /** raw 새 가림판 · video 그 가림판을 뽑은 카메라 그림 → 다듬은 가림판(텍스처). 새 가림판이 올 때마다 한 번 */
  run(renderer, raw, video) {
    this.u.tRaw.value = raw; this.u.tPrev.value = this.a.texture; this.u.tVideo.value = video;
    this.u.uFirst.value = this.first ? 1 : 0; this.first = false;
    const old = renderer.getRenderTarget();
    renderer.setRenderTarget(this.b); renderer.render(this.scene, this.cam); renderer.setRenderTarget(old);
    [this.a, this.b] = [this.b, this.a];
    return this.a.texture;
  }
}
