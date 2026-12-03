// 탁자 가운데의 종. 구단 색의 각진 장난감 모양으로, 누르면 돔이 눌렸다 튀어 오른다.
import * as THREE from './three.js';

export const BELL_R = 0.125;

export function makeBell() {
  const group = new THREE.Group();
  const navy = new THREE.MeshStandardMaterial({ color: '#0A2A66', roughness: 0.55, flatShading: true });
  const gold = new THREE.MeshStandardMaterial({ color: '#FFC72C', roughness: 0.32, metalness: 0.55, flatShading: true });
  const white = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.4, flatShading: true });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(BELL_R, BELL_R * 1.1, 0.035, 10), navy);
  base.position.y = 0.0175;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(BELL_R * 0.88, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), gold);
  dome.position.y = 0.035;
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.04, 8), white);
  knob.position.y = 0.035 + BELL_R * 0.88 + 0.012;
  for (const m of [base, dome, knob]) { m.castShadow = true; group.add(m); }

  let t = 1;   // 누른 뒤 지난 시간. 0.3초에 걸쳐 되돌아온다
  return {
    group,
    press() { t = 0; },
    update(dt) {
      if (t >= 1) return;
      t = Math.min(1, t + dt / 0.3);
      // 바로 눌렸다가 한 번 출렁이며 돌아온다
      const squash = Math.exp(-5 * t) * Math.cos(t * 11);
      dome.scale.y = 1 - 0.3 * squash;
      knob.position.y = 0.035 + BELL_R * 0.88 * dome.scale.y + 0.012;
    },
  };
}
