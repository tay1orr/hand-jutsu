// 약속을 보여 주는 가장 짧은 본보기(은은한 고리 하나). 따라 할 필요 없음.
import * as THREE from 'three';
export const name = '본보기';
export default function create(stage) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 96), new THREE.MeshBasicMaterial({ color: '#9fc4ff', transparent: true, opacity: 0.6, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  stage.top.add(m);
  return {
    update(dt, f) {
      m.visible = f.mode !== 'casting' && f.mode !== 'releasing';
      const h = f.hands[0];
      m.position.copy(h ? stage.toTop(h.palm.x, h.palm.y) : new THREE.Vector3());
      m.scale.setScalar((h ? h.hsS * 1.4 : stage.size.h * 0.42) * (1 - 0.3 * f.charge));
    },
    dispose() {
      stage.top.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    },
  };
}
