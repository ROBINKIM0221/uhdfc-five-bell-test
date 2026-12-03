// 장면 뼈대: 렌더러, 빛, 탁자, 라커룸. 탁자 윗면이 y = 0 이다.
import * as THREE from './three.js';
import { fitCamera, tableSize } from './layout.js';

const FLOOR_Y = -0.78;

function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// 반지름 1 인 원탁. 사람 수에 맞춰 가로·세로로 늘인다
function makeTable() {
  const group = new THREE.Group(), board = new THREE.Group();
  const felt = canvasTexture(1024, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.05, s / 2, s / 2, s / 2);
    g.addColorStop(0, '#1C63CF'); g.addColorStop(0.7, '#124FAE'); g.addColorStop(1, '#0C3F8E');
    ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(255, 199, 44, 0.9)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.468, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.09, 0, Math.PI * 2); ctx.stroke();
  });
  const top = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshLambertMaterial({ map: felt }));
  top.rotation.x = -Math.PI / 2; top.receiveShadow = true;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.04, 0.09, 64), new THREE.MeshLambertMaterial({ color: '#08224F' }));
  rim.position.y = -0.047; rim.receiveShadow = true;
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, -FLOOR_Y, 10), new THREE.MeshLambertMaterial({ color: '#0A2A66' }));
  leg.position.y = FLOOR_Y / 2 - 0.09;
  board.add(top, rim);
  group.add(board, leg);
  group.userData.board = board;
  return group;
}

function makeRoom() {
  const group = new THREE.Group();
  const tiles = canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#B4C0D8'; ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#BECAE0'; ctx.fillRect(0, 0, s / 2, s / 2); ctx.fillRect(s / 2, s / 2, s / 2, s / 2);
  });
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping; tiles.repeat.set(14, 14);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), new THREE.MeshLambertMaterial({ map: tiles }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = FLOOR_Y; floor.receiveShadow = true;
  group.add(floor);

  // 건너편 벽을 따라 사물함과 긴 의자
  const blue = new THREE.MeshLambertMaterial({ color: '#0B4BB0' }), deep = new THREE.MeshLambertMaterial({ color: '#093F97' });
  const gold = new THREE.MeshLambertMaterial({ color: '#FFC72C' }), dark = new THREE.MeshLambertMaterial({ color: '#082454' });
  const door = new THREE.BoxGeometry(0.62, 2.1, 0.5), plate = new THREE.BoxGeometry(0.2, 0.09, 0.02);
  for (let i = -6; i <= 6; i++) {
    const locker = new THREE.Mesh(door, i % 2 ? deep : blue);
    locker.position.set(i * 0.66, FLOOR_Y + 1.05, -3.3);
    const tag = new THREE.Mesh(plate, gold);
    tag.position.set(i * 0.66, FLOOR_Y + 1.5, -3.04);
    group.add(locker, tag);
  }
  const bench = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.1, 0.5), dark);
  bench.position.set(0, FLOOR_Y + 0.45, -2.6);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(22, 6), new THREE.MeshLambertMaterial({ color: '#0A2F6E' }));
  wall.position.set(0, FLOOR_Y + 3, -3.56);
  group.add(bench, wall);
  return group;
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0A2F6E');
  scene.add(new THREE.HemisphereLight('#FFFFFF', '#8EA3CC', 1.75));
  const sun = new THREE.DirectionalLight('#FFFFFF', 1.5);
  sun.position.set(-1.6, 4.2, 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2.2, bottom: -2, near: 1, far: 9 });
  sun.shadow.bias = -0.0006; sun.shadow.radius = 5;
  const table = makeTable();
  scene.add(sun, table, makeRoom());

  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 40);
  const stage = { scene, camera, renderer, cam: null, count: 2, width: 1, height: 1, drop: 0 };

  // 창 크기와 사람 수에 맞춰 카메라를 다시 놓는다
  stage.fit = (count = stage.count) => {
    stage.count = count;
    const [tx, tz] = tableSize(count);
    table.userData.board.scale.set(tx, 1, tz);
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    stage.width = w; stage.height = h;
    renderer.setSize(w, h, false);
    const cam = stage.cam = fitCamera(w / h, count);
    camera.fov = cam.fov; camera.aspect = w / h;
    camera.position.set(...cam.pos);
    camera.lookAt(...cam.target);
    // drop 만큼(화면 높이의 비율) 장면을 아래로 내려 그린다. 첫 화면에서 제목과 고르는 판 사이에 선수가 오게 한다
    // 렌즈 이동: cam.shift(화면 높이의 절반 단위)와 첫 화면의 drop 만큼 장면을 아래로 내려 그린다
    const down = stage.drop * h + (cam.shift || 0) * h / 2;
    if (down) camera.setViewOffset(w, h, 0, -down, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };
  stage.render = () => renderer.render(scene, camera);
  // 탁자 위 한 점이 화면 어디에 오는지 (CSS 픽셀)
  const v = new THREE.Vector3();
  stage.toScreen = (x, y, z) => {
    v.set(x, y, z).project(camera);   // 투영 행렬에 drop 이 이미 들어 있다
    return [(v.x + 1) / 2 * stage.width, (1 - v.y) / 2 * stage.height];
  };
  return stage;
}
