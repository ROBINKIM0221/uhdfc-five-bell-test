// 탁자에 앉은 선수: 상자로 만든 몸과, 늘 화면을 보는 사진 머리. 그리고 화면 아래에서 나오는 내 손.
import * as THREE from './three.js';
import { kitOf } from '../data/kits.js';

const TORSO = { w: 0.40, h: 0.46, d: 0.22 };
const SHOULDER_Y = 0.44, ARM = 0.46;   // 어깨에서 손 가운데까지
const HEAD_SIZE = 0.64, CHIN = 0.78;   // 사진 한 변의 크기와, 사진에서 턱이 있는 높이(위에서부터의 비율)
const HEAD_Y = 0.02 + TORSO.h - 0.02;  // 턱이 옷깃에 살짝 묻힌다
const REST = -0.42;                    // 손을 탁자에 올려 둔 팔 각도

const box = (w, h, d, material) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material); m.castShadow = true; return m; };

function jerseyFront(kit, no) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 294;
  const ctx = c.getContext('2d');
  ctx.fillStyle = kit.jersey; ctx.fillRect(0, 0, 256, 294);
  ctx.strokeStyle = kit.trim; ctx.lineWidth = 7;
  for (const d of [18, 34, 50]) {
    ctx.beginPath(); ctx.moveTo(0, d); ctx.lineTo(70, d - 16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(256, d); ctx.lineTo(186, d - 16); ctx.stroke();
  }
  ctx.fillStyle = kit.trim;
  ctx.beginPath(); ctx.moveTo(88, 0); ctx.lineTo(128, 46); ctx.lineTo(168, 0); ctx.lineTo(150, 0); ctx.lineTo(128, 26); ctx.lineTo(106, 0); ctx.fill();
  ctx.fillStyle = kit.number;
  ctx.font = '700 150px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(no), 128, 178);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function makeArm(side, jersey, trim, skin) {
  const pivot = new THREE.Group();
  pivot.position.set(side * (TORSO.w / 2 + 0.065), SHOULDER_Y, 0);
  const sleeve = box(0.13, 0.17, 0.14, jersey); sleeve.position.y = -0.075;
  const cuff = box(0.135, 0.03, 0.145, trim); cuff.position.y = -0.165;
  const fore = box(0.105, 0.25, 0.105, skin); fore.position.y = -0.3;
  const hand = box(0.125, 0.1, 0.135, skin); hand.position.y = -ARM;
  pivot.add(sleeve, cuff, fore, hand);
  pivot.rotation.x = REST;
  return pivot;
}

// 동작마다 0~1 로 흐르는 시간 u 에 따른 자세. 없는 값은 쉬는 자세를 따른다
const ease = u => u * u * (3 - 2 * u);
const hump = u => Math.sin(Math.PI * Math.min(1, Math.max(0, u)));
const ACTS = {
  flip: { dur: 0.34, pose: u => ({ armR: REST - 0.75 * hump(u), stretchR: 1 + 0.25 * hump(u), lean: 0.1 * hump(u) }) },
  // 팔을 쭉 늘여 종을 내려친다
  ring: { dur: 0.6, pose: (u, f) => { const k = u < 0.18 ? ease(u / 0.18) : 1 - ease((u - 0.5) / 0.5) * (u > 0.5); return { armR: REST - 0.95 * k, stretchR: 1 + (f.reach - 1) * k, lean: 0.42 * k }; } },
  cheer: { dur: 1.5, pose: u => ({ armL: -2.75, armR: -2.75, hop: Math.abs(Math.sin(u * Math.PI * 4)) * 0.07 * (1 - u * 0.4), roll: Math.sin(u * Math.PI * 4) * 0.08 }) },
  sad: { dur: 1.3, pose: u => ({ lean: 0.34 * hump(u), drop: 0.07 * hump(u), armL: REST + 0.25, armR: REST + 0.25 }) },
};

export function makeFigure(player, headImage) {
  const kit = kitOf(player);
  const group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  const jersey = new THREE.MeshLambertMaterial({ color: kit.jersey });
  const trim = new THREE.MeshLambertMaterial({ color: kit.trim });
  const skin = new THREE.MeshLambertMaterial({ color: player.skin });
  const front = new THREE.MeshLambertMaterial({ map: jerseyFront(kit, player.no) });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(TORSO.w, TORSO.h, TORSO.d), [jersey, jersey, jersey, jersey, front, jersey]);
  torso.position.y = 0.02 + TORSO.h / 2; torso.castShadow = true;
  const armL = makeArm(-1, jersey, trim, skin), armR = makeArm(1, jersey, trim, skin);

  // 머리: 턱이 목에 붙은 채 화면을 향해 돈다
  const headMap = new THREE.Texture(headImage);
  headMap.colorSpace = THREE.SRGBColorSpace; headMap.needsUpdate = true;
  const headMaterial = new THREE.MeshBasicMaterial({ map: headMap, alphaTest: 0.5 });
  const head = new THREE.Mesh(new THREE.PlaneGeometry(HEAD_SIZE, HEAD_SIZE).translate(0, (CHIN - 0.5) * HEAD_SIZE, 0), headMaterial);
  head.position.y = HEAD_Y;
  body.add(torso, armL, armR, head);

  const fig = { group, player, reach: 1, out: false, act: null, t: 0 };
  const now = { armL: REST, armR: REST, stretchR: 1, lean: 0, hop: 0, roll: 0, drop: 0 };
  const idle = { armL: REST, armR: REST, stretchR: 1, lean: 0, hop: 0, roll: 0, drop: 0 };
  let clock = Math.random() * 10;
  const q = new THREE.Quaternion(), parentQ = new THREE.Quaternion(), rollQ = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);

  // 자리에 앉혀 탁자 가운데를 보게 하고, 종까지 팔을 얼마나 늘여야 닿는지 잰다
  fig.place = (x, z) => {
    group.position.set(x, 0, z);
    group.rotation.y = Math.atan2(-x, -z);
    fig.reach = Math.max(1, (Math.hypot(x, z) - 0.2) / ARM);
  };
  fig.play = name => { if (!fig.out) { fig.act = ACTS[name]; fig.t = 0; } };
  fig.setOut = () => {
    fig.out = true; fig.act = null;
    headMaterial.color.set('#6E7480');
    for (const m of [jersey, trim, front, skin]) m.color.multiplyScalar(0.45);
  };
  fig.update = (dt, camera) => {
    clock += dt;
    let goal = idle;
    if (fig.out) goal = { ...idle, lean: 0.3, drop: 0.06, armL: REST + 0.3, armR: REST + 0.3 };
    else if (fig.act) {
      fig.t += dt;
      goal = { ...idle, ...fig.act.pose(Math.min(1, fig.t / fig.act.dur), fig) };
      if (fig.t >= fig.act.dur) fig.act = null;
    }
    const k = 1 - Math.exp(-dt * 26);
    for (const key in now) now[key] += (goal[key] - now[key]) * k;
    const breath = fig.out ? 0 : Math.sin(clock * 1.7) * 0.006;
    body.position.y = now.hop + breath;
    body.rotation.x = now.lean;
    armL.rotation.x = now.armL; armR.rotation.x = now.armR;
    armR.scale.y = now.stretchR;
    head.position.y = HEAD_Y - now.drop;
    body.getWorldQuaternion(parentQ);
    rollQ.setFromAxisAngle(Z, now.roll + (fig.out ? 0.12 : Math.sin(clock * 0.9) * 0.03));
    head.quaternion.copy(parentQ.invert()).multiply(q.copy(camera.quaternion)).multiply(rollQ);
  };
  // 선수마다 따로 만든 모양·재질·그림을 돌려준다. 판을 새로 만들 때마다 부른다
  fig.dispose = () => group.traverse(o => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    for (const mt of [].concat(o.material)) { mt.map?.dispose(); mt.dispose(); }
  });
  // 이름표를 붙일 머리 위 자리
  fig.top = () => [group.position.x, HEAD_Y + CHIN * HEAD_SIZE * 0.95, group.position.z];
  return fig;
}

// 내 손: 화면 아래 밖 팔꿈치에서 뻗어 나온 팔. 손을 옮기면 팔이 따라 돈다
export function makeHand(side) {
  const group = new THREE.Group();
  const skin = new THREE.MeshLambertMaterial({ color: '#E3BDA4' });
  const sleeve = new THREE.MeshLambertMaterial({ color: '#004098' }), trim = new THREE.MeshLambertMaterial({ color: '#FFD21F' });
  const palm = box(0.15, 0.055, 0.16, skin);
  const thumb = box(0.045, 0.05, 0.09, skin); thumb.position.set(-side * 0.095, 0, 0.02);
  const cuff = box(0.15, 0.085, 0.035, trim); cuff.position.z = 0.1;
  const arm = box(0.14, 0.08, 2.6, sleeve); arm.position.z = 1.415;
  group.add(palm, thumb, cuff, arm);
  const elbow = new THREE.Vector3(side * 0.62, 0.5, 2.9), home = new THREE.Vector3(), goal = new THREE.Vector3();
  const hand = {
    group,
    rest(x, y, z) { home.set(x, y, z); goal.copy(home); group.position.copy(home); },
    // 손을 to 로 보냈다가 hold 초 뒤 제자리로
    reach(x, y, z, hold = 0.16) { goal.set(x, y, z); hand.back = hold; },
    back: 0,
    update(dt) {
      if (hand.back > 0 && (hand.back -= dt) <= 0) goal.copy(home);
      group.position.lerp(goal, 1 - Math.exp(-dt * 30));
      group.lookAt(elbow);   // +z 가 팔꿈치 쪽
    },
  };
  return hand;
}
