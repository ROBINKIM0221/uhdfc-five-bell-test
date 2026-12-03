import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seatAngle, seatPos, pilePos, deckPos, tableSize, fitCamera, project, keyPoints, myTagAt, OVAL, CARD_W, CARD_H } from '../js/render/layout.js';

const BELL = 0.125;
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
// 눕힌 카드 사각형 [왼, 오, 먼 쪽, 가까운 쪽]
const box = ([x, z, s = 1]) => [x - s * CARD_W / 2, x + s * CARD_W / 2, z - s * CARD_H / 2, z + s * CARD_H / 2];
const overlap = (a, b) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3];

test('상대는 원탁 둘레에 같은 각도 간격으로 같은 거리에 앉는다', () => {
  for (const count of [2, 3, 4]) {
    const sizes = [];
    for (let i = 1; i < count; i++) {
      const [x, z] = seatPos(count, i);
      const a = Math.atan2(-x, z / OVAL);
      assert.ok(near((a + 2 * Math.PI) % (2 * Math.PI), seatAngle(count, i), 1e-6), `${count}명 ${i}번 각도`);
      assert.ok(near(seatAngle(count, i), (i * 2 * Math.PI) / count));
      sizes.push(Math.hypot(x, z / OVAL));
    }
    for (const s of sizes) assert.ok(near(s, sizes[0], 1e-9), `${count}명 거리 ${sizes}`);
  }
});

test('4명이면 왼쪽·맞은편·오른쪽, 3명이면 좌우 대칭으로 앉는다', () => {
  const [wx, wz] = seatPos(4, 1), [nx, nz] = seatPos(4, 2), [ex, ez] = seatPos(4, 3);
  assert.ok(wx < -0.5 && near(wz, 0, 1e-9) && near(nx, 0, 1e-9) && nz < -0.5 && near(ex, -wx, 1e-9) && near(ez, 0, 1e-9));
  const [ax, az] = seatPos(3, 1), [bx, bz] = seatPos(3, 2);
  assert.ok(ax < 0 && near(bx, -ax, 1e-9) && near(az, bz, 1e-9) && az < 0);
});

test('펼친 카드는 종·서로와 겹치지 않고 탁자 위에 놓인다', () => {
  for (const count of [2, 3, 4]) {
    const piles = [...Array(count).keys()].map(i => box(pilePos(count, i)));
    const [tx, tz] = tableSize(count);
    piles.forEach((c, j) => {
      assert.ok(!overlap(c, [-BELL, BELL, -BELL, BELL]), `${count}명 ${j}번 카드가 종에 닿는다`);
      for (const k of piles.slice(j + 1)) assert.ok(!overlap(c, k), `${count}명 카드끼리 겹친다`);
      for (const [x, z] of [[c[0], c[2]], [c[1], c[2]], [c[0], c[3]], [c[1], c[3]]]) {
        assert.ok((x / tx) ** 2 + (z / tz) ** 2 <= 1.0001, `${count}명 ${j}번 카드가 탁자 밖`);
      }
    });
  }
});

test('내 손에 든 더미는 펼친 카드와 겹치지 않는다', () => {
  for (const count of [2, 3, 4]) {
    const [x, , z, s] = deckPos(count, 0), mine = box([x, z, s]);
    for (let i = 0; i < count; i++) assert.ok(!overlap(mine, box(pilePos(count, i))), `${count}명 ${i}번 카드와 겹친다`);
  }
});

test('상대는 탁자 가장자리 밖에, 자기 카드보다 뒤에 앉는다', () => {
  for (const count of [2, 3, 4]) {
    const [tx, tz] = tableSize(count);
    for (let i = 1; i < count; i++) {
      const [x, z] = seatPos(count, i);
      assert.ok((x / tx) ** 2 + (z / tz) ** 2 > 1, `${count}명 ${i}번이 탁자 안에 앉았다`);
      const [px, pz] = pilePos(count, i);
      assert.ok(Math.hypot(x, z) > Math.hypot(px, pz) + CARD_W / 2, `${count}명 ${i}번이 카드보다 앞에 있다`);
    }
  }
});

test('세로·가로 어느 화면에서도 선수 얼굴·이름표와 모든 카드가 화면 안에 들어온다', () => {
  for (const aspect of [0.42, 0.46, 0.5625, 0.75, 1, 1.33, 1.78, 2.04, 2.3]) {
    for (const count of [2, 3, 4]) {
      const cam = fitCamera(aspect, count);
      for (const p of keyPoints(count)) {
        const [x, y, depth] = project(cam, aspect, p);
        assert.ok(depth > 0 && Math.abs(x) <= 1 && Math.abs(y) <= 1, `비율 ${aspect}, ${count}명, 점 ${p} → ${x.toFixed(2)}, ${y.toFixed(2)}`);
      }
    }
  }
});

// 내 펼친 카드가 화면에서 차지하는 폭(화면 폭 대비)
function cardShare(aspect, count) {
  const cam = fitCamera(aspect, count), [x, z] = pilePos(count, 0);
  const l = project(cam, aspect, [x - CARD_W / 2, 0, z])[0], r = project(cam, aspect, [x + CARD_W / 2, 0, z])[0];
  return (r - l) / 2;
}

test('카드가 폰 세로에서 화면 폭의 5분의 1보다 넓게, 노트북 창에서 1919px 중 145px 보다 넓게 보인다', () => {
  for (const count of [2, 3, 4]) {
    assert.ok(cardShare(390 / 844, count) > 0.2, `폰 ${count}명: ${(cardShare(390 / 844, count) * 390).toFixed(0)}px`);
    assert.ok(cardShare(1919 / 940, count) * 1919 > 145, `노트북 ${count}명: ${(cardShare(1919 / 940, count) * 1919).toFixed(0)}px`);
  }
});

test('화면이 넓어지면 카메라가 다가온다', () => {
  assert.ok(fitCamera(1.78, 4).dist < fitCamera(0.46, 4).dist);
});

test('내 이름표는 어느 화면에서도 펼친 카드를 가리지 않고 화면 안에 들어온다', () => {
  const TW = 170, TH = 50;   // 내 이름표와 차례 막대를 합친 것보다 넉넉한 크기(px)
  const SIZES = [[390, 844], [360, 780], [430, 932], [768, 1024], [844, 390], [667, 375], [1280, 720], [1366, 768], [1919, 1000]];
  for (const count of [2, 3, 4]) for (const [W, H] of SIZES) {
    const a = W / H, cam = fitCamera(a, count);
    const px = p => { const [x, y] = project(cam, a, p); return [(x + 1) / 2 * W, (1 - y) / 2 * H]; };
    const [tx, ty] = px(myTagAt(count)), l = Math.min(Math.max(tx - TW / 2, 6), W - TW - 6);
    const tag = [l, l + TW, ty, ty + TH], name = `${count}명 ${W}x${H}`;
    assert.ok(tag[3] <= H, `${name}: 이름표가 화면 아래로 나간다`);
    for (let i = 0; i < count; i++) {
      const [x, z] = pilePos(count, i), ps = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => px([x + u * CARD_W / 2, 0, z + v * CARD_H / 2]));
      const card = [Math.min(...ps.map(p => p[0])), Math.max(...ps.map(p => p[0])), Math.min(...ps.map(p => p[1])), Math.max(...ps.map(p => p[1]))];
      assert.ok(!overlap(tag, card), `${name}: 이름표가 ${i}번 카드를 가린다`);
    }
  }
});
