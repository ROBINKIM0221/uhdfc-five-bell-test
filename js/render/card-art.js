// 카드 앞면·뒷면 그림. 2D 캔버스에만 그리므로 3D 카드와 설명 화면이 같은 그림을 쓴다.
import { CARD_KITS } from '../data/kits.js';

export const FACE_W = 384, FACE_H = 538;   // 카드 0.34 : 0.476 과 같은 비율

// 벌 수마다 유니폼을 놓는 자리 [x, y, 크기]. 주사위 눈처럼 놓아 한눈에 세어진다
const SPOTS = {
  1: [[192, 240, 236]],
  2: [[192, 138, 176], [192, 342, 176]],
  3: [[104, 112, 150], [192, 240, 150], [280, 368, 150]],
  4: [[106, 134, 152], [278, 134, 152], [106, 346, 152], [278, 346, 152]],
  5: [[98, 108, 136], [286, 108, 136], [192, 240, 136], [98, 372, 136], [286, 372, 136]],
};

function shirtPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(36, 8); ctx.quadraticCurveTo(50, 24, 64, 8);
  ctx.lineTo(96, 24); ctx.lineTo(100, 48); ctx.lineTo(80, 56); ctx.lineTo(76, 42);
  ctx.lineTo(76, 96); ctx.lineTo(24, 96); ctx.lineTo(24, 42); ctx.lineTo(20, 56);
  ctx.lineTo(0, 48); ctx.lineTo(4, 24);
  ctx.closePath();
}

// 가로세로 100 인 칸에 유니폼 한 벌. 종류를 가르는 특징(옆판·어깨 줄·깃·소매 끝·줄무늬)을 크게 그린다
export function drawShirt(ctx, kit, cx, cy, size) {
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 100, size / 100);
  ctx.save();
  shirtPath(ctx); ctx.clip();
  ctx.fillStyle = kit.jersey; ctx.fillRect(0, 0, 100, 100);
  if (kit.stripe) { ctx.fillStyle = kit.stripe; for (const x of [27, 40, 53, 66]) ctx.fillRect(x, 0, 7, 100); }
  if (kit.sleeve) { ctx.fillStyle = kit.sleeve; ctx.fillRect(0, 0, 24, 100); ctx.fillRect(76, 0, 24, 100); }
  ctx.fillStyle = kit.panel; ctx.fillRect(24, 42, 9, 60); ctx.fillRect(67, 42, 9, 60);
  ctx.strokeStyle = kit.shoulder; ctx.lineWidth = 2.6;
  for (const d of [5, 10, 15]) {
    ctx.beginPath(); ctx.moveTo(64, 8 + d); ctx.lineTo(98, 25 + d); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(36, 8 + d); ctx.lineTo(2, 25 + d); ctx.stroke();
  }
  ctx.strokeStyle = kit.cuff; ctx.lineWidth = 13;
  ctx.beginPath(); ctx.moveTo(101, 48); ctx.lineTo(79, 57); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-1, 48); ctx.lineTo(21, 57); ctx.stroke();
  ctx.restore();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(7, 26, 69, 0.6)'; ctx.lineWidth = 2.4;
  shirtPath(ctx); ctx.stroke();
  ctx.strokeStyle = kit.collar; ctx.lineWidth = 6.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(36, 8); ctx.quadraticCurveTo(50, 24, 64, 8); ctx.stroke();
  ctx.restore();
}

// 둥근 사각형 경로. ctx.roundRect 는 사파리 16 부터라 직접 그린다
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// 앞면: 흰 카드에 kind 종류 유니폼 n 벌과 아래 글자
export function drawFace(ctx, kind, n) {
  const kit = CARD_KITS[kind];
  ctx.clearRect(0, 0, FACE_W, FACE_H);
  roundRect(ctx, 0, 0, FACE_W, FACE_H, 30);
  ctx.fillStyle = '#FFFFFF'; ctx.fill();
  roundRect(ctx, 5, 5, FACE_W - 10, FACE_H - 10, 26);
  ctx.strokeStyle = '#DCE3EE'; ctx.lineWidth = 3; ctx.stroke();
  for (const [x, y, size] of SPOTS[n]) drawShirt(ctx, kit, x, y, size);
  ctx.fillStyle = 'rgba(7, 26, 69, 0.5)';
  ctx.font = '700 38px "Barlow Condensed", "Arial Narrow", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(kit.label, FACE_W / 2, 494);
}

// 뒷면: 구단 파랑에 금색 선과 엠블럼
export function drawBack(ctx, emblem) {
  ctx.clearRect(0, 0, FACE_W, FACE_H);
  roundRect(ctx, 0, 0, FACE_W, FACE_H, 30);
  const g = ctx.createLinearGradient(0, 0, 0, FACE_H);
  g.addColorStop(0, '#0B4BB0'); g.addColorStop(1, '#062C73');
  ctx.fillStyle = g; ctx.fill();
  roundRect(ctx, 20, 20, FACE_W - 40, FACE_H - 40, 18);
  ctx.strokeStyle = '#FFC72C'; ctx.lineWidth = 4; ctx.stroke();
  if (emblem) {
    const s = 190;
    ctx.drawImage(emblem, (FACE_W - s) / 2, (FACE_H - s * emblem.height / emblem.width) / 2, s, s * emblem.height / emblem.width);
  }
}
