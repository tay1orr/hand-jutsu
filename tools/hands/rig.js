// 손 모형(WebXR generic-hand · MIT)을 우리 자세로 구부리는 뼈대 계산.
// 뼈가 모두 형제(위아래가 없음)라, 관절마다 자리를 직접 계산해 넣는다.
import * as THREE from 'three';
import { GLTFLoader } from './jsm/loaders/GLTFLoader.js';

const CHAINS = {
  index: ['index-finger-metacarpal', 'index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate', 'index-finger-phalanx-distal', 'index-finger-tip'],
  middle: ['middle-finger-metacarpal', 'middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate', 'middle-finger-phalanx-distal', 'middle-finger-tip'],
  ring: ['ring-finger-metacarpal', 'ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate', 'ring-finger-phalanx-distal', 'ring-finger-tip'],
  pinky: ['pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate', 'pinky-finger-phalanx-distal', 'pinky-finger-tip'],
  thumb: ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'],
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const D = Math.PI / 180;

export async function loadHand(side) {
  const gltf = await new GLTFLoader().loadAsync(new URL(`./${side}.glb`, import.meta.url).href);
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  let mesh;
  root.traverse((o) => (o.isSkinnedMesh ? (mesh = o) : 0));
  mesh.frustumCulled = false;
  const bones = {};
  for (const b of mesh.skeleton.bones) bones[b.name] = b;
  const parentInv = new THREE.Matrix4().copy(bones.wrist.parent.matrixWorld).invert();
  const rest = {}; // 쉬는 자세(뼈의 부모 좌표)
  for (const [k, b] of Object.entries(bones)) rest[k] = new THREE.Matrix4().multiplyMatrices(parentInv, b.matrixWorld);
  const at = (k) => V().setFromMatrixPosition(rest[k]);
  // 손 좌표: 손목이 원점 · 손가락이 +Y · 손바닥이 +Z(보는 쪽) — 오른손은 엄지가 +X, 왼손은 -X
  const w = at('wrist');
  const up = at('middle-finger-phalanx-proximal').sub(w).normalize();
  const n = at('index-finger-phalanx-proximal').sub(w).cross(at('pinky-finger-phalanx-proximal').sub(w)).normalize();
  if (side === 'left') n.negate();
  const x = V().crossVectors(up, n).normalize();
  const z = V().crossVectors(x, up).normalize();
  const basis = new THREE.Matrix4().makeBasis(x, up, z).setPosition(w);
  const toHand = basis.clone().invert(); // 모형 좌표 → 손 좌표
  return { side, root, mesh, bones, rest, toHand, palmN: z, size: at('middle-finger-phalanx-proximal').distanceTo(w) };
}

/**
 * 자세 넣기(도 단위).
 *   fingers: { index: [뿌리, 가운데, 끝, 벌림] … }  굽힘은 손바닥 쪽 +, 벌림은 엄지 쪽 +
 *   thumb:   { flex: [손바닥뼈, 뿌리, 끝], spread, roll }
 */
export function pose(hand, { fingers = {}, thumb = {} }) {
  const { rest, bones, palmN } = hand;
  const sideSign = hand.side === 'right' ? 1 : -1;
  const pos = (k) => V().setFromMatrixPosition(rest[k]);
  const put = (k, M) => {
    const m = new THREE.Matrix4().multiplyMatrices(M, rest[k]);
    m.decompose(bones[k].position, bones[k].quaternion, bones[k].scale);
  };
  put('wrist', new THREE.Matrix4());
  for (const [name, chain] of Object.entries(CHAINS)) {
    const M = new THREE.Matrix4();
    const turn = (p, axis, deg) => {
      if (!deg) return;
      const a = axis.clone().normalize();
      M.multiply(new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)).multiply(new THREE.Matrix4().makeRotationAxis(a, deg * D)).multiply(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
    };
    if (name === 'thumb') {
      // 엄지: 손바닥뼈에서 접음(flex[0])·벌림(spread)·돌림(roll), 마디에서 flex[1] · flex[2]
      const [m0, p1, p2, tip] = chain;
      const dir = pos(tip).sub(pos(p1)).normalize();
      const dir0 = pos(p1).sub(pos(m0)).normalize();
      const across = V().crossVectors(palmN, V().setFromMatrixColumn(hand.toHand.clone().invert(), 1)).multiplyScalar(sideSign).normalize(); // 새끼 쪽
      const bendAxis = V().crossVectors(dir, V().addVectors(across, palmN.clone().multiplyScalar(0.6)).normalize()).normalize();
      turn(pos(m0), palmN, (thumb.spread || 0) * sideSign * -1);
      turn(pos(m0), bendAxis, (thumb.flex?.[0] || 0));
      turn(pos(m0), dir0, (thumb.roll || 0) * sideSign);
      put(m0, M);
      turn(pos(p1), bendAxis, thumb.flex?.[1] || 0);
      put(p1, M);
      turn(pos(p2), bendAxis, thumb.flex?.[2] || 0);
      put(p2, M);
      put(tip, M);
      continue;
    }
    const [mc, prox, inter, dist, tip] = chain;
    const [b0 = 0, b1 = 0, b2 = 0, sp = 0] = fingers[name] || [];
    put(mc, M);
    const dir = pos(tip).sub(pos(prox)).normalize();
    const axis = V().crossVectors(dir, palmN).normalize(); // 이 축으로 + 만큼 돌면 손바닥 쪽으로 굽음
    turn(pos(prox), palmN, -sp * sideSign);
    turn(pos(prox), axis, b0);
    put(prox, M);
    turn(pos(inter), axis, b1);
    put(inter, M);
    turn(pos(dist), axis, b2);
    put(dist, M);
    put(tip, M);
  }
  hand.root.updateMatrixWorld(true);
}

/** 엄지 끝을 검지 끝에 맞댄다(집게 · 고리). 자세의 엄지 값에서 시작해 조금씩 움직여 가장 가까운 값을 찾는다. */
export function pinchThumb(hand, spec, gap = 0.012) {
  const t = { flex: [...(spec.thumb?.flex || [20, 15, 15])], spread: spec.thumb?.spread || 0, roll: spec.thumb?.roll || 0 };
  const get = () => [t.flex[0], t.flex[1], t.flex[2], t.spread, t.roll];
  const set = (a) => { t.flex = [a[0], a[1], a[2]]; t.spread = a[3]; t.roll = a[4]; };
  const lim = [[-10, 60], [-5, 55], [-5, 60], [-30, 35], [-40, 40]];
  const cost = (a) => {
    set(a);
    pose(hand, { ...spec, thumb: t });
    const p = (k) => new THREE.Vector3().copy(hand.bones[k].position);
    const d = p('thumb-tip').distanceTo(p('index-finger-tip'));
    return Math.abs(d - gap) + 0.00002 * a.reduce((x, v) => x + Math.abs(v), 0);
  };
  let best = get(), bc = cost(best), step = 12;
  while (step > 0.4) {
    let moved = false;
    for (let i = 0; i < 5; i++)
      for (const d of [step, -step]) {
        const a = [...best];
        a[i] = Math.min(lim[i][1], Math.max(lim[i][0], a[i] + d));
        const c = cost(a);
        if (c < bc - 1e-6) (best = a), (bc = c), (moved = true);
      }
    if (!moved) step *= 0.5;
  }
  set(best);
  pose(hand, { ...spec, thumb: t });
  return { thumb: t, miss: bc };
}
