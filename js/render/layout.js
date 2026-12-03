// 탁자 위 자리와 카메라 맞춤. 탁자 윗면이 y = 0, 내가 +z 쪽에 앉는다. three.js 를 쓰지 않는 계산만 둔다.
// 탁자에는 종과 펼친 카드만 놓고, 엎어 둔 더미는 각자 손에 든다.
export const CARD_W = 0.5, CARD_H = 0.7;   // 사람에 견주어 크게: 폰에서 유니폼 수를 한눈에 세어야 한다

const BELL_CLEAR = 0.16;   // 탁자 가운데에서 카드 가장자리까지 (종 반지름 + 틈)
// 자리는 앞뒤로 조금 긴 타원 위에 고르게 놓는다. 카메라가 비스듬히 내려다보므로 화면에서는 동그란 원탁으로 보인다
export const OVAL = 1.2;
const SEAT_GAP = 0.2;      // 카드 가장자리에서 앉은 선수 몸 가운데까지 (손 놓을 자리 + 몸 두께 절반)
const RIM = 0.12;          // 탁자 가장자리에서 선수 몸 가운데까지

// 자리 번호(0 이 나, 위에서 볼 때 시계 방향)마다 같은 각도
export const seatAngle = (count, i) => (i * 2 * Math.PI) / count;

function frame(count, i) {
  const a = seatAngle(count, i), x = -Math.sin(a), z = OVAL * Math.cos(a), n = Math.hypot(x, z);
  return { u: [x / n, z / n], stretch: n };   // u: 가운데에서 그 자리 쪽
}

// 눕힌 카드가 방향 d 로 가운데에서 얼마나 뻗는지
const reach = ([dx, dz]) => (CARD_W / 2) * Math.abs(dx) + (CARD_H / 2) * Math.abs(dz);

const box = ([x, z]) => [x - CARD_W / 2, x + CARD_W / 2, z - CARD_H / 2, z + CARD_H / 2];
const GAP = 0.03;
const apart = (a, b) => a[1] + GAP <= b[0] || b[1] + GAP <= a[0] || a[3] + GAP <= b[2] || b[3] + GAP <= a[2];

// 펼친 카드 자리 [x, z]: 종을 둘러싸고 각자 자기 쪽에.
// 앞뒤(나·맞은편) 카드가 먼저 자리를 잡고, 옆으로 놓이는 카드는 닿지 않을 만큼 바깥으로 민다
const piles = new Map();
export function pilePos(count, i) {
  if (!piles.has(count)) {
    const order = [...Array(count).keys()].sort((a, b) => Math.abs(frame(count, b).u[1]) - Math.abs(frame(count, a).u[1]));
    const placed = [];
    for (const j of order) {
      const { u } = frame(count, j);
      let d = BELL_CLEAR + reach(u), at;
      while (placed.some(p => !apart(box(p), box(at = [u[0] * d, u[1] * d])))) d += 0.01;
      placed[j] = at ?? [u[0] * d, u[1] * d];
    }
    piles.set(count, placed);
  }
  return piles.get(count)[i].slice();
}

// 모든 상대가 같은 타원 위에 앉도록, 가장 멀리 앉아야 하는 자리에 맞춘 타원 크기
function ring(count) {
  let size = 0;
  for (let i = 1; i < count; i++) {
    const { u, stretch } = frame(count, i), [px, pz] = pilePos(count, i);
    size = Math.max(size, (px * u[0] + pz * u[1] + reach(u) + SEAT_GAP) / stretch);
  }
  // 둘이 할 때도 탁자가 너무 작아 보이지 않게 넷일 때 크기 이상으로 둔다
  return count === 4 ? size : Math.max(size, ring(4));
}

// 선수가 앉는 자리 [x, z]
export function seatPos(count, i) {
  const a = seatAngle(count, i), size = ring(count);
  return [-Math.sin(a) * size, OVAL * Math.cos(a) * size];
}

// 탁자 타원의 반지름 [가로, 세로]: 선수 몸이 가장자리에 닿는다
export function tableSize(count) {
  const size = ring(count);
  return [size - RIM, OVAL * size - RIM];
}

export const MY_DECK = [-0.5, 0.09, 1.04, 0.9];   // 내 왼손에 든 더미 [x, y, z, 크기]
const HAND_IN = 0.3;                              // 상대 몸 가운데에서 카드를 쥐는 손까지

// 엎어 둔 더미 [x, y, z, 크기]. 내 것은 왼손에 들고 보인다. 상대 것은 보이지 않고(장수는 이름표에),
// 카드가 나오고 들어가는 손 자리만 정한다
export function deckPos(count, i) {
  if (i === 0) return MY_DECK.slice();
  const { u } = frame(count, i), [x, z] = seatPos(count, i);
  return [x - u[0] * HAND_IN, 0.12, z - u[1] * HAND_IN, 0.5];
}

// 내 이름표 위끝 자리: 가로는 내 더미 가운데, 앞뒤는 내 펼친 카드 앞 가장자리 바로 아래(카드가 살짝 돌아가도 닿지 않게 틈을 둔다)
export const myTagAt = count => [MY_DECK[0], 0, pilePos(count, 0)[1] + CARD_H / 2 + 0.04];

export const HEAD_Y = 0.64;     // 사진 머리 가운데 높이
export const FACE = 0.15;       // 얼굴이 가로로 차지하는 절반 폭
const TAG_TOP = 1.18;           // 이름표 위끝 높이

// 화면 안에 꼭 들어와야 하는 점들. 내 손은 화면 아래로 조금 잘려도 된다
export function keyPoints(count) {
  const corners = ([x, y, z, s]) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => [x + a * s * CARD_W / 2, y, z + b * s * CARD_H / 2]);
  const pile = i => { const [x, z] = pilePos(count, i); return [x, 0, z, 1]; };
  const pts = [...corners(pile(0)), ...corners(deckPos(count, 0))];
  for (let i = 1; i < count; i++) {
    const [x, z] = seatPos(count, i);
    pts.push([x, TAG_TOP, z], [x - FACE, HEAD_Y, z], [x + FACE, HEAD_Y, z], ...corners(pile(i)));
  }
  return pts;
}

const rad = deg => deg * Math.PI / 180;

// 카메라 { pos, target, fov, pitch, dist, shift } 로 점을 화면 좌표(-1~1)와 깊이로 옮긴다.
// shift 는 그림 틀을 위아래로 옮긴 양이다(렌즈 이동: 크기와 원근은 그대로 두고 화면 속 자리만 내린다)
export function project(cam, aspect, [x, y, z]) {
  const p = rad(cam.pitch), t = Math.tan(rad(cam.fov) / 2);
  const vx = x - cam.pos[0], vy = y - cam.pos[1], vz = z - cam.pos[2];
  const depth = -vy * Math.sin(p) - vz * Math.cos(p);
  const up = vy * Math.cos(p) - vz * Math.sin(p);
  return [vx / (depth * t * aspect), up / (depth * t) - (cam.shift || 0), depth];
}

const FOV = 42;
const EDGE_X = 0.97, EDGE_TOP = 0.86, EDGE_BOTTOM = -0.94;   // 위쪽은 버튼 줄 몫을 남긴다
const BOTTOM_GAP = 0.04;   // 내리고 나서 화면 아래에 남길 틈

// 모든 점이 들어오는 가장 가까운 카메라. 세로 화면은 카드가 잘 읽히게 더 위에서 내려다보고,
// 폭에 맞추느라 남는 높이는 위쪽(라커룸)으로 돌려 내 더미가 화면 아래에 붙게 한다
export function fitCamera(aspect, count) {
  const pitch = aspect < 0.8 ? 64 : aspect > 1.3 ? 50 : 64 - 14 * (aspect - 0.8) / 0.5;
  const p = rad(pitch), pts = keyPoints(count);
  for (let dist = 1.4; dist < 12; dist += 0.02) {
    let best = null;
    for (let tz = -1.6; tz <= 0.6; tz += 0.02) {
      const cam = { pos: [0, dist * Math.sin(p), tz + dist * Math.cos(p)], target: [0, 0, tz], fov: FOV, pitch, dist };
      let lo = Infinity, hi = -Infinity, ok = true;
      for (const pt of pts) {
        const [x, y, depth] = project(cam, aspect, pt);
        if (depth <= 0 || Math.abs(x) > EDGE_X) { ok = false; break; }
        lo = Math.min(lo, y); hi = Math.max(hi, y);
      }
      if (!ok || lo < EDGE_BOTTOM || hi > EDGE_TOP) continue;
      const off = lo - EDGE_BOTTOM;   // 가장 아래 점이 화면 아래에 가까울수록 작다
      if (!best || off < best.off) best = { cam, off };
    }
    if (best) return { ...best.cam, shift: Math.max(0, best.off - BOTTOM_GAP) };
  }
  throw new Error(`카메라를 맞출 수 없다: 비율 ${aspect}, ${count}명`);
}
