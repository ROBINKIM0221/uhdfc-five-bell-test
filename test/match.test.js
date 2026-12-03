import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step, bellKind } from '../js/sim/match.js';

const c = (k, n) => ({ k, n });
const pad = (n, k = 4) => Array.from({ length: n }, () => c(k, 1));
// 종을 치지 않고 정확히 1초마다 카드를 내는 AI
const QUIET = { flip: [1, 1], react: [99, 0], miss: 1, fake: 0 };
const DT = 0.05;

function make(hands, tune = QUIET) {
  return createMatch({ opponents: hands.slice(1).map((_, i) => 10 + i), seed: 3, hands, tune });
}
// 조건이 맞는 이벤트가 나올 때까지 돌린다
function until(m, type, input = {}, max = 30) {
  const seen = [];
  for (let t = 0; t < max; t += DT) {
    const ev = step(m, DT, t === 0 ? input : {});
    seen.push(...ev);
    const hit = ev.find(e => e.type === type);
    if (hit) return { hit, seen };
  }
  assert.fail(`${type} 이벤트가 ${max}초 안에 나오지 않았다 (나온 것: ${seen.map(e => e.type).join(',')})`);
}
const run = (m, seconds, input = {}) => { const seen = []; for (let t = 0; t < seconds; t += DT) seen.push(...step(m, DT, t === 0 ? input : {})); return seen; };
const total = m => m.seats.reduce((s, p) => s + p.deck.length + p.up.length, 0);

test('사람이 먼저 내고 시계 방향으로 돈다', () => {
  const m = make([pad(5), pad(5), pad(5)]);
  const first = until(m, 'flip', { flip: true }).hit;
  assert.equal(first.seat, 0);
  assert.equal(until(m, 'flip').hit.seat, 1);
  assert.equal(until(m, 'flip').hit.seat, 2);
  assert.equal(m.turn, 0);
});

test('내 차례가 아닐 때 누른 카드 내기는 무시된다', () => {
  const m = make([pad(5), pad(5)]);
  until(m, 'flip', { flip: true });
  const ev = step(m, DT, { flip: true });
  assert.equal(ev.length, 0);
  assert.equal(m.seats[0].deck.length, 4);
});

test('4초 동안 안 내면 저절로 낸다', () => {
  const m = make([pad(5), pad(5)]);
  assert.equal(run(m, 3.8).length, 0);
  assert.equal(until(m, 'flip', {}, 0.5).hit.seat, 0);
});

test('맨 위 카드의 합이 정확히 5일 때만 맞는 종이다', () => {
  const five = make([[c(0, 2), ...pad(3)], [c(0, 3), ...pad(3)]]);
  until(five, 'flip', { flip: true }); until(five, 'flip');
  assert.equal(bellKind(five), 0);

  const four = make([[c(0, 2), ...pad(3)], [c(0, 2), ...pad(3)]]);
  until(four, 'flip', { flip: true }); until(four, 'flip');
  assert.equal(bellKind(four), -1);

  const six = make([[c(0, 3), ...pad(3)], [c(0, 3), ...pad(3)]]);
  until(six, 'flip', { flip: true }); until(six, 'flip');
  assert.equal(bellKind(six), -1);

  const covered = make([[c(0, 5), c(1, 1), ...pad(3)], [c(2, 1), ...pad(3)]]);
  until(covered, 'flip', { flip: true });
  assert.equal(bellKind(covered), 0);
  until(covered, 'flip'); until(covered, 'flip', { flip: true });
  assert.equal(bellKind(covered), -1, '덮인 카드는 세지 않는다');
});

test('맞게 치면 펼친 카드를 모두 더미 밑에 넣고 다음 카드를 낸다', () => {
  const m = make([[c(0, 2), ...pad(3)], [c(0, 3), ...pad(3)], [c(1, 1), ...pad(3)]]);
  until(m, 'flip', { flip: true }); until(m, 'flip');
  const before = total(m);
  const bell = until(m, 'bell', { ring: true }).hit;
  assert.deepEqual({ seat: bell.seat, kind: bell.kind, cards: bell.cards }, { seat: 0, kind: 0, cards: 2 });
  assert.equal(m.seats[0].deck.length, 5);
  assert.ok(m.seats.every(p => p.up.length === 0));
  assert.equal(total(m), before);
  assert.equal(until(m, 'flip', {}, 8).hit.seat, 0, '종을 친 사람부터 다시 낸다');
  assert.deepEqual(m.seats[0].up[0], c(4, 1), '딴 카드는 더미 밑으로 간다');
});

test('잘못 치면 다른 사람 모두에게 한 장씩 준다', () => {
  const m = make([pad(5), pad(5), pad(5)]);
  const wrong = until(m, 'wrong', { ring: true }).hit;
  assert.deepEqual(wrong, { type: 'wrong', seat: 0, to: [1, 2] });
  assert.deepEqual(m.seats.map(p => p.deck.length), [3, 6, 6]);
});

test('줄 카드가 모자라면 있는 만큼만 준다', () => {
  const m = make([pad(1), pad(5), pad(5)]);
  const wrong = until(m, 'wrong', { ring: true }).hit;
  assert.deepEqual(wrong.to, [1]);
  assert.deepEqual(m.seats.map(p => p.deck.length), [0, 6, 5]);
});

test('종을 연달아 눌러도 벌은 한 번이다', () => {
  const m = make([pad(9), pad(5), pad(5)]);
  const a = step(m, DT, { ring: true });
  const b = step(m, DT, { ring: true });
  const c2 = step(m, DT, { ring: true, flip: true });
  assert.equal([...a, ...b, ...c2].filter(e => e.type === 'wrong').length, 1);
  assert.equal(m.seats[0].deck.length, 7);
});

test('더미가 빈 채 잘못 치면 그 자리에서 탈락한다', () => {
  const m = make([pad(1), pad(5), pad(5)]);
  until(m, 'flip', { flip: true });
  const ev = step(m, DT, { ring: true });
  assert.deepEqual(ev.map(e => e.type), ['wrong', 'out', 'over']);
  assert.equal(m.phase, 'over');
});

test('마지막 카드를 낸 뒤에도 차례가 다시 오기 전에는 종을 쳐서 살아난다', () => {
  const m = make([[c(0, 2)], [c(0, 3), ...pad(5)]]);
  until(m, 'flip', { flip: true }); until(m, 'flip');
  assert.equal(m.seats[0].deck.length, 0);
  const { seen } = until(m, 'bell', { ring: true });
  assert.ok(!seen.some(e => e.type === 'out'));
  assert.equal(m.seats[0].deck.length, 2);
  assert.equal(m.phase, 'play');
});

test('차례가 왔는데 낼 카드가 없으면 탈락하고, 2명 판은 거기서 끝난다', () => {
  const m = make([[c(0, 1)], [c(1, 1), ...pad(5)]]);
  until(m, 'flip', { flip: true }); until(m, 'flip');
  const { hit, seen } = until(m, 'over');
  assert.ok(seen.some(e => e.type === 'out' && e.seat === 0));
  assert.equal(hit.winner, 1);
  assert.deepEqual(hit.ranks, [1, 0]);
});

test('탈락한 사람이 펼쳐 둔 카드는 탁자에 남아 계속 세어진다', () => {
  // 3번 자리(seat 2)가 5벌 카드를 내고 탈락한 뒤에도 그 카드로 종이 맞다
  const m = make([pad(6, 3), pad(6, 4), [c(0, 5)]]);
  until(m, 'flip', { flip: true }); until(m, 'flip'); until(m, 'flip');
  until(m, 'flip', { flip: true }); until(m, 'flip');
  const { seen } = until(m, 'final');
  assert.ok(seen.some(e => e.type === 'out' && e.seat === 2));
  assert.equal(bellKind(m), 0);
});

test('3명 판은 둘이 남으면 결승이고, 맞는 종 한 번에 카드 많은 쪽이 이긴다', () => {
  const m = make([pad(6, 3), pad(6, 4), [c(0, 5)]]);
  until(m, 'final', { flip: true });
  assert.equal(m.final, true);
  const { seen } = until(m, 'over', { ring: true });
  const over = seen.find(e => e.type === 'over');
  assert.equal(seen.find(e => e.type === 'bell').seat, 0);
  assert.equal(over.winner, 0);
  assert.deepEqual(over.ranks, [0, 1, 2]);
});

test('결승에서 잘못 치면 상대가 펼친 카드를 모두 가져가고 끝난다', () => {
  const m = make([pad(6, 3), pad(6, 4), [c(1, 1)]]);
  until(m, 'final', { flip: true });
  const upCards = m.seats.reduce((s, p) => s + p.up.length, 0);
  const aiBefore = m.seats[1].deck.length;
  const { seen } = until(m, 'over', { ring: true });
  assert.ok(seen.some(e => e.type === 'wrong' && e.seat === 0));
  assert.equal(m.seats[1].deck.length, aiBefore + upCards);
  assert.equal(seen.find(e => e.type === 'over').winner, 1);
});

test('3명 판에서 사람이 탈락하면 그 자리에서 끝나고 남은 사람은 카드 수로 순위를 매긴다', () => {
  const m = make([[c(0, 1)], pad(4), pad(9)]);
  const { hit } = until(m, 'over', { flip: true });
  assert.equal(hit.winner, 2);
  assert.deepEqual(hit.ranks, [2, 1, 0]);
});

test('AI 는 맞는 종이 생기면 반응 시간 뒤에 친다', () => {
  const quick = { flip: [1, 1], react: [0.5, 0], miss: 0, fake: 0 };
  const m = make([[c(0, 2), ...pad(3)], [c(0, 3), ...pad(3)]], quick);
  until(m, 'flip', { flip: true });
  const flipAt = (until(m, 'flip'), m.t);
  const bell = until(m, 'bell').hit;
  assert.equal(bell.seat, 1);
  assert.ok(Math.abs(m.t - flipAt - 0.5) < 0.11, `반응 ${m.t - flipAt}`);
});

test('AI 는 4벌·6벌에 속아 잘못 치기도 한다', () => {
  const fooled = { flip: [1, 1], react: [0.5, 0], miss: 1, fake: 1 };
  const m = make([[c(0, 2), ...pad(3)], [c(0, 2), ...pad(3)]], fooled);
  until(m, 'flip', { flip: true }); until(m, 'flip');
  assert.equal(until(m, 'wrong', {}, 2).hit.seat, 1);
});

test('판이 바뀌면 AI 의 예약은 사라진다', () => {
  const slow = { flip: [1, 1], react: [1.5, 0], miss: 0, fake: 0 };
  // 5벌이 보였다가 사람이 새 카드로 덮어 4벌이 된다
  const m = make([[c(0, 2), c(0, 1), ...pad(3)], [c(0, 3), ...pad(3)]], slow);
  until(m, 'flip', { flip: true }); until(m, 'flip');
  const seen = [...until(m, 'flip', { flip: true }).seen, ...run(m, 0.8)];
  assert.ok(!seen.some(e => e.type === 'bell' || e.type === 'wrong'));
});

test('무작위로 600판을 돌려도 카드 수가 보존되고 모두 끝난다', () => {
  for (let seed = 1; seed <= 600; seed++) {
    const n = 1 + (seed % 3);
    const m = createMatch({ opponents: [10, 14, 21].slice(0, n), level: seed % 5, seed });
    const cards = total(m);
    let pick = seed * 2654435761 >>> 0;
    const roll = () => ((pick = (pick * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    let guard = 0;
    while (m.phase !== 'over' && guard++ < 400000) {
      const valid = bellKind(m) >= 0;
      step(m, DT, { flip: roll() < 0.2, ring: valid ? roll() < 0.05 : roll() < 0.001 });
      if (guard % 97 === 0) assert.equal(total(m), cards, `씨앗 ${seed}`);
    }
    assert.equal(m.phase, 'over', `씨앗 ${seed} 가 끝나지 않았다`);
    assert.equal(total(m), cards);
    assert.equal(m.ranks.length, n + 1);
    assert.equal(new Set(m.ranks).size, n + 1);
  }
});

test('자기 차례에 빈 더미로 잘못 친 AI 는 한 번만 탈락하고 차례가 다음 사람에게 간다', () => {
  const fooled = { flip: [1, 1], react: [0.5, 0], miss: 1, fake: 1 };
  const m = make([pad(9, 0), [c(1, 1), c(1, 4), ...pad(6, 1)], [c(2, 1)]], fooled);
  const seen = run(m, 12, { flip: true });
  const outs = seen.filter(e => e.type === 'out').map(e => e.seat);
  assert.deepEqual(outs.filter(s => s === 2), [2], `탈락 이벤트: ${outs}`);
  assert.deepEqual(m.outs, [2]);
});

test('4벌·6벌에 속아 잡은 예약은 판이 맞게 바뀌면 버리고, AI 는 0.3초보다 빨리 치지 않는다', () => {
  const fooled = { flip: [1, 1], react: [0.5, 0], miss: 0, fake: 1 };
  const m = make([[c(0, 2), c(0, 3), ...pad(4)], [c(0, 2), ...pad(5)]], fooled);
  until(m, 'flip', { flip: true }); until(m, 'flip');
  run(m, 0.35);   // 속은 예약(0.5초 뒤)이 오기 전에 사람이 5벌을 만든다
  until(m, 'flip', { flip: true });
  assert.equal(bellKind(m), 0);
  const validAt = m.t;
  const bell = until(m, 'bell', {}, 2).hit;
  assert.equal(bell.seat, 1);
  assert.ok(m.t - validAt >= 0.3 - 1e-9, `${(m.t - validAt).toFixed(2)}초 만에 쳤다`);
});

test('카드가 넘어가는 0.25초 안에 친 종은 넘어가기 전 판으로 판정한다', () => {
  const m = make([[c(0, 2), c(2, 1), ...pad(4)], [c(0, 3), ...pad(5)]]);
  until(m, 'flip', { flip: true }); until(m, 'flip');
  assert.equal(bellKind(m), 0);
  until(m, 'flip', { flip: true });
  assert.equal(bellKind(m), -1, '새 카드가 5벌을 덮었다');
  const ev = step(m, DT, { ring: true });
  assert.deepEqual(ev.map(e => e.type), ['bell']);
  assert.equal(m.stats.bells, 1);
});

test('넘어간 뒤 0.25초가 지나 친 종은 새 판으로 판정한다', () => {
  const m = make([[c(0, 2), c(2, 1), ...pad(4)], [c(0, 3), ...pad(5)]]);
  until(m, 'flip', { flip: true }); until(m, 'flip');
  until(m, 'flip', { flip: true });
  run(m, 0.3);
  assert.deepEqual(step(m, DT, { ring: true }).map(e => e.type), ['wrong']);
});

test('종을 치려던 AI 가 그 사이 탈락하면 남은 AI 가 대신 노린다', () => {
  const slow = { flip: [1, 1], react: [1.6, 0], miss: 0, fake: 0 };
  // 2번 AI 의 마지막 카드 한 장이 5벌이다. 다른 사람은 다른 종류만 내므로 2번이 탈락한 뒤에도 판이 맞다
  const m = make([pad(6, 4), pad(6, 3), [c(0, 5)]], slow);
  until(m, 'flip', { flip: true }); until(m, 'flip'); until(m, 'flip');
  assert.equal(bellKind(m), 0);
  m.plan = { seat: 2, at: m.t + 50 };   // 2번이 아주 늦게 치기로 했다고 둔다
  const seen = run(m, 12);
  assert.ok(seen.some(e => e.type === 'out' && e.seat === 2));
  const bell = seen.find(e => e.type === 'bell');
  assert.ok(bell && bell.seat === 1, `종: ${JSON.stringify(bell)}`);
});

test('결승에서 잘못 치면 이벤트에 카드를 가져가는 사람이 적힌다', () => {
  const m = make([pad(6, 3), pad(6, 4), [c(1, 1)]]);
  until(m, 'final', { flip: true });
  const wrong = until(m, 'wrong', { ring: true }).hit;
  assert.equal(wrong.taker, 1);
});
