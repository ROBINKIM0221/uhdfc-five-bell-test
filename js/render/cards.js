// 3D 카드와 카드 더미. 카드는 탁자에 누워 있고, 그림 위쪽이 탁자 건너편(-z)을 향한다.
import * as THREE from './three.js';
import { CARD_W, CARD_H } from './layout.js';
import { FACE_W, FACE_H, drawFace, drawBack } from './card-art.js';

export const THICK = 0.0035;   // 카드 한 장의 두께
const RADIUS = 0.026;

let anisotropy = 1, emblem = null;
const faces = new Map();
let back = null;

export function initCards(renderer, emblemImage) {
  anisotropy = renderer.capabilities.getMaxAnisotropy();
  emblem = emblemImage;
}

function texture(draw) {
  const canvas = document.createElement('canvas');
  canvas.width = FACE_W; canvas.height = FACE_H;
  draw(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;   // 비스듬히 누운 카드의 그림이 뭉개지지 않게
  return map;
}

function faceMaterial(kind, n) {
  const key = kind * 8 + n;
  if (!faces.has(key)) faces.set(key, new THREE.MeshLambertMaterial({ map: texture(ctx => drawFace(ctx, kind, n)), transparent: true }));
  return faces.get(key);
}
function backMaterial() {
  return back ??= new THREE.MeshLambertMaterial({ map: texture(ctx => drawBack(ctx, emblem)), transparent: true });
}

function outline() {
  const w = CARD_W / 2, h = CARD_H / 2, r = RADIUS, s = new THREE.Shape();
  s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r);
  s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h);
  s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r);
  s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
  return s;
}

// 위(up)나 아래를 보는 납작한 면. 그림이 0~1 에 꽉 차게 uv 를 다시 매긴다
function cap(up) {
  const g = new THREE.ShapeGeometry(outline(), 4);
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) / CARD_W + 0.5, v = pos.getY(i) / CARD_H + 0.5;
    // 아랫면은 카드를 z 축으로 뒤집었을 때 바로 보이도록 돌려 둔다
    uv.setXY(i, up ? u : 1 - u, up ? v : 1 - v);
  }
  g.rotateX(up ? -Math.PI / 2 : Math.PI / 2);
  return g;
}

let topCap, bottomCap, slab, edge;
function parts() {
  if (!topCap) {
    topCap = cap(true); bottomCap = cap(false);
    slab = new THREE.ExtrudeGeometry(outline(), { depth: 1, bevelEnabled: false, curveSegments: 4 });
    slab.rotateX(-Math.PI / 2);   // 두께 1 인 기둥이 y 0~1 로 선다
    edge = new THREE.MeshLambertMaterial({ color: '#E7ECF4' });
  }
  return { topCap, bottomCap, slab, edge };
}

// 카드 한 장. 가운데가 원점이고 앞면이 +y. rotation.z = π 면 엎어진다
export function makeCard(card) {
  const p = parts(), g = new THREE.Group();
  const body = new THREE.Mesh(p.slab, p.edge);
  body.scale.y = THICK; body.position.y = -THICK / 2; body.castShadow = true;
  const face = new THREE.Mesh(p.topCap, faceMaterial(card.k, card.n));
  face.position.y = THICK / 2 + 0.0004;
  const rear = new THREE.Mesh(p.bottomCap, backMaterial());
  rear.position.y = -THICK / 2 - 0.0004;
  g.add(body, face, rear);
  g.userData.card = card;
  return g;
}

// 카드 더미: 장수만큼 두꺼워지는 기둥. 엎어 둔 더미(back)는 맨 위에 뒷면이 보이고, 펼친 더미는 맨 위 카드를 따로 올린다
export function makeStack(back = true) {
  const p = parts(), g = new THREE.Group();
  const body = new THREE.Mesh(p.slab, p.edge);
  body.castShadow = true; body.receiveShadow = true;
  const top = new THREE.Mesh(p.topCap, back ? backMaterial() : p.edge);
  g.add(body, top);
  const stack = {
    group: g, count: -1,
    set(count) {
      if (count === stack.count) return;
      stack.count = count;
      g.visible = count > 0;
      body.scale.y = Math.max(count, 1) * THICK;
      top.position.y = Math.max(count, 1) * THICK + 0.0004;
    },
    height() { return stack.count * THICK; },
  };
  stack.set(0);
  return stack;
}
