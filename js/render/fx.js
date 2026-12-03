// 잠깐 나타났다 사라지는 것들: 종 둘레로 퍼지는 고리, 튀는 조각, 색종이.
import * as THREE from './three.js';

export function createFx(scene) {
  const live = [];
  const ringGeo = new THREE.RingGeometry(0.92, 1, 40).rotateX(-Math.PI / 2);
  const bitGeo = new THREE.BoxGeometry(0.035, 0.035, 0.035);
  const paperGeo = new THREE.PlaneGeometry(0.05, 0.03);

  function add(mesh, life, tick) { scene.add(mesh); live.push({ mesh, life, t: 0, tick }); }

  // 탁자 위에서 퍼지는 고리
  function ring(color, from = 0.14, to = 0.75, life = 0.5) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
    m.position.y = 0.012;
    add(m, life, u => { m.scale.setScalar(from + (to - from) * (1 - (1 - u) ** 3)); m.material.opacity = 0.85 * (1 - u); });
  }

  // 종에서 튀어 나오는 조각
  function burst(color, n = 14) {
    const material = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4, v = 0.9 + Math.random() * 0.8, up = 1.2 + Math.random() * 1.2;
      const m = new THREE.Mesh(bitGeo, material);
      add(m, 0.7, u => {
        const t = u * 0.7;
        m.position.set(Math.cos(a) * v * t, 0.15 + up * t - 4.2 * t * t, Math.sin(a) * v * t);
        m.rotation.set(t * 9, t * 7, 0);
        m.scale.setScalar(1 - u * u);
      });
    }
  }

  // 이겼을 때 탁자 위로 떨어지는 색종이
  function confetti(n = 110) {
    const colors = ['#FFC72C', '#FFFFFF', '#3F8CFF', '#FFE27A'];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(paperGeo, new THREE.MeshBasicMaterial({ color: colors[i % colors.length], side: THREE.DoubleSide }));
      const x = (Math.random() - 0.5) * 2.6, z = (Math.random() - 0.5) * 2.8 - 0.2, h = 2.2 + Math.random() * 1.6, spin = 3 + Math.random() * 6, sway = Math.random() * 6;
      const life = 2.6 + Math.random() * 1.4;
      add(m, life, u => {
        const t = u * life;
        m.position.set(x + Math.sin(t * 2 + sway) * 0.12, Math.max(0.01, h - t * 1.25), z);
        m.rotation.set(t * spin, t * spin * 0.7, sway);
        m.material.opacity = 1; m.visible = u < 0.98;
      });
    }
  }

  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const f = live[i];
      f.t += dt;
      const u = Math.min(1, f.t / f.life);
      f.tick(u);
      if (u >= 1) { scene.remove(f.mesh); live.splice(i, 1); }
    }
  }
  function clear() { for (const f of live) scene.remove(f.mesh); live.length = 0; }
  return { ring, burst, confetti, update, clear };
}
