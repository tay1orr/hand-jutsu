// 임시 이펙트(뼈대). 엔진이 끝까지 도는지 보려는 것 — 진짜 이펙트는 술식마다 effects/<id>/index.js 에서 바꿔 끼운다.
// 영역: 손에서 동그랗게 퍼져 방을 삼키는 배경 + 사람만 남김 + 큰 제목
// 공격: 손 사이에 빛 구슬이 모였다가 앞으로 날아감

import * as THREE from 'three';
import { makeGlow, makeText, screenQuad, CAMERA_GLSL, cameraUniforms, handsCenter, ease, clamp } from './_kit.js';

const DOMAIN_FS = /* glsl */ `
${CAMERA_GLSL}
uniform vec2 uRes;
uniform vec2 uCenter;   // 화면 px
uniform float uRadius;  // px
uniform float uTime;
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  vec2 px = vUv * uRes;
  vec2 c = vec2(uCenter.x, uRes.y - uCenter.y);
  vec2 d = px - c;
  float r = length(d);
  float a = atan(d.y, d.x);
  float rays = 0.5 + 0.5 * sin(a * 9.0 + uTime * 0.7) * sin(a * 4.0 - uTime * 0.4);
  float waves = 0.5 + 0.5 * sin(r * 0.025 - uTime * 2.2);
  vec3 dom = mix(vec3(0.02, 0.01, 0.03), uColor * 0.85, pow(rays, 3.0) * 0.6 + waves * 0.15);
  dom += uColor * exp(-r / 380.0) * 0.6;
  float edge = smoothstep(uRadius, uRadius - 40.0, r);
  float ring = exp(-pow((r - uRadius) / 18.0, 2.0));
  vec3 cam = cameraAt(vUv);
  vec3 col = mix(cam, dom, edge) + uColor * ring * 1.6;
  gl_FragColor = vec4(col, 1.0);
}`;

export function makePlaceholder(tech) {
  return function create(env) {
    const color = new THREE.Color(env.accent);
    const domain = tech.kind === 'domain';
    let t = 0, phase = 'charge', releaseT = 0;
    const objs = [];
    const add = (o, where) => (env.scenes[where].add(o), objs.push(o), o);

    // 인 맺는 동안: 손에 작은 빛
    const chargeGlow = add(makeGlow(env.accent, 10, 0.9), 'front');

    let bg, mat, title, sub, orb, ring, drone, swirl;
    let center = { x: env.size.w / 2, y: env.size.h / 2 };

    function placeAtHands(obj, frame, z = 0) {
      const c = handsCenter(frame.hands, env.size);
      center = c;
      obj.position.copy(env.toWorld(c.x, c.y, z));
    }

    return {
      charge(p, frame) {
        placeAtHands(chargeGlow, frame);
        const s = 40 + p * 160;
        chargeGlow.scale.set(s, s, 1);
        env.post.set({ bloom: 0.9 + p * 0.8 });
      },

      start(frame) {
        phase = 'on';
        t = 0;
        chargeGlow.visible = false;
        center = handsCenter(frame.hands, env.size);
        env.post.flash(env.accent, 0.8, 0.5);
        env.post.shake(16, 0.5);
        env.audio.boom({ gain: 0.9 });
        if (domain) {
          mat = new THREE.ShaderMaterial({
            uniforms: {
              ...cameraUniforms(env.stage),
              uRes: { value: new THREE.Vector2(env.size.w, env.size.h) },
              uCenter: { value: new THREE.Vector2(center.x, center.y) },
              uRadius: { value: 0 },
              uTime: { value: 0 },
              uColor: { value: color },
            },
            fragmentShader: DOMAIN_FS,
            vertexShader: '',
          });
          bg = add(screenQuad(mat), 'back');
          env.person.set({ mode: 'cutout', rim: 0.9, rimColor: env.accent });
          env.post.to({ bloom: 1.5, aberration: 0.6, vignette: 0.6 }, 0.6);
          drone = env.audio.drone({ gain: 0.3, freq: 49 });
          env.audio.shimmer({ when: 0.2 });
          title = add(makeText(tech.hanja, { size: 150, glow: 30, glowColor: env.accent }), 'top');
          sub = add(makeText(tech.name, { size: 56, font: '"Malgun Gothic", sans-serif', weight: 600, color: '#eaeaea', glow: 12, glowColor: '#000' }), 'top');
          title.material.opacity = 0;
          sub.material.opacity = 0;
          title.position.set(0, env.size.h * 0.18, 0);
          sub.position.set(0, env.size.h * 0.18 - 120, 0);
        } else {
          orb = add(makeGlow(env.accent, 60, 1), 'front');
          ring = add(new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 64), new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })), 'front');
          swirl = env.audio.swirl({ gain: 0.35 });
        }
      },

      update(dt, frame) {
        t += dt;
        if (domain && mat) {
          const grow = phase === 'off' ? 1 - ease.inCubic(releaseT / 0.7) : ease.outCubic(t / 0.9);
          const maxR = Math.hypot(env.size.w, env.size.h);
          mat.uniforms.uRadius.value = grow * maxR;
          mat.uniforms.uTime.value = t;
          mat.uniforms.uRes.value.set(env.size.w, env.size.h);
          const k = clamp((t - 0.5) / 0.6) * (phase === 'off' ? 1 - releaseT / 0.5 : 1);
          title.material.opacity = k;
          sub.material.opacity = k * 0.9;
          if (phase === 'off') releaseT += dt;
        }
        if (!domain && orb) {
          if (t < 1.2) {
            placeAtHands(orb, frame, 20);
            ring.position.copy(orb.position);
            const s = 60 + ease.outCubic(t / 1.2) * 220;
            orb.scale.set(s, s, 1);
            ring.scale.setScalar(s * 0.45 + Math.sin(t * 20) * 6);
            ring.rotation.z += dt * 4;
          } else {
            if (phase === 'on') {
              phase = 'fly';
              swirl?.stop(0.2);
              env.post.flash('#ffffff', 0.9, 0.4);
              env.post.shake(26, 0.6);
              env.audio.boom({ gain: 1, pitch: 0.8 });
              env.audio.whoosh(0.5, { gain: 0.5 });
            }
            const k = (t - 1.2) / 0.7;
            orb.position.z += dt * 2600;
            const s = 280 + ease.inCubic(k) * 1600;
            orb.scale.set(s, s, 1);
            orb.material.opacity = 1 - k;
            ring.material.opacity = 1 - k;
            if (k >= 1) return 'done';
          }
        }
      },

      release() {
        phase = 'off';
        releaseT = 0;
        drone?.stop(0.7);
        env.audio.glass({ gain: 0.35 });
        env.person.to({ rim: 0 }, 0.6);
        env.post.reset(0.7);
        return 0.75;
      },

      dispose() {
        for (const o of objs) {
          o.parent?.remove(o);
          o.geometry?.dispose?.();
          o.material?.map?.dispose?.();
          o.material?.dispose?.();
        }
        env.person.reset(0.3);
      },
    };
  };
}
