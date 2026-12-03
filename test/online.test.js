import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, step, handOver } from '../js/sim/match.js';
import { snapshot, rotate, rotateEvents } from '../js/net/mirror.js';

const c = (k, n) => ({ k, n });
const pad = (n, k = 4) => Array.from({ length: n }, () => c(k, 1));
const QUIET = { flip: [1, 1], react: [99, 0], miss: 1, fake: 0 };
const DT = 0.05;
const people = (...h) => h.map((human, i) => ({ human, no: 10 + i }));

test('온라인: 늦게 온 종이라도 먼저 누른 사람이 이긴다', () => {
  // 0번이 낸 카드가 2벌, 1번 앞에 3벌이 깔려 있는 판을 만든다
  const m = createMatch({ people: people(true, true), hands: [[c(0, 2), ...pad(4)], [c(0, 3), ...pad(4)]], tune: QUIET, window: 0.1 });
  step(m, DT, { flips: [0] });
  for (let i = 0; i < 30 && m.seats[1].up.length === 0; i++) step(m, DT, { flips: [1] });
  assert.equal(m.seats[1].up.length, 1);
  for (let i = 0; i < 6; i++) step(m, DT, {});   // 판이 맞게 된 뒤 0.3초
  // 1번의 종이 먼저 들어왔지만, 0번이 그보다 앞서 눌렀다
  step(m, DT, { rings: [{ seat: 1, at: m.t }] });
  const ev = [];
  ev.push(...step(m, DT, { rings: [{ seat: 0, at: m.t - 0.1 }] }));
  for (let i = 0; i < 4; i++) ev.push(...step(m, DT, {}));
  const bell = ev.find(e => e.type === 'bell');
  assert.equal(bell.seat, 0);
  assert.equal(m.tally[0].bells, 1);
  assert.equal(m.tally[1].bells, 0);
});

test('온라인: 사람이 하나 남아도 AI 가 있으면 판은 이어지고, 사람이 모두 빠지면 끝난다', () => {
  const m = createMatch({ people: people(true, true, false), hands: [pad(1), pad(5), pad(5)], tune: QUIET, window: 0.1 });
  step(m, DT, { flips: [0] });
  for (let i = 0; i < 200 && !m.seats[0].out; i++) step(m, DT, { flips: [0, 1] });
  assert.equal(m.seats[0].out, true);
  assert.equal(m.phase, 'play');
  handOver(m, 1);
  assert.equal(m.phase, 'over');
});

test('친구가 나가 AI 가 된 자리는 차례가 와도 멈추지 않는다', () => {
  const m = createMatch({ people: people(true, true), hands: [pad(5), pad(5)], tune: QUIET, window: 0.1 });
  step(m, DT, { flips: [0] });
  step(m, DT, {});
  assert.equal(m.turn, 1);
  handOver(m, 1);
  const seen = [];
  for (let i = 0; i < 40; i++) seen.push(...step(m, DT, {}));
  assert.ok(seen.some(e => e.type === 'flip' && e.seat === 1));
});

test('친구 화면은 자기 자리를 0번으로 돌려 본다', () => {
  const m = createMatch({ people: people(true, true, false, true), tune: QUIET, window: 0.1 });
  m.turn = 2; m.ranks = [3, 0, 1, 2]; m.winner = 3;
  const r = rotate(JSON.parse(JSON.stringify(snapshot(m))), 3);
  assert.equal(r.seats[0].no, m.seats[3].no);
  assert.equal(r.seats[1].no, m.seats[0].no);
  assert.equal(r.turn, 3);
  assert.deepEqual(r.ranks, [0, 1, 2, 3]);
  assert.equal(r.winner, 0);
  assert.equal(r.stats, r.tally[0]);
  const ev = rotateEvents([{ type: 'wrong', seat: 0, to: [1, 2, 3] }, { type: 'over', winner: 3, ranks: [3, 0, 1, 2] }], 3, 4);
  assert.deepEqual(ev[0], { type: 'wrong', seat: 1, to: [2, 3, 0] });
  assert.deepEqual(ev[1].ranks, [0, 1, 2, 3]);
});
