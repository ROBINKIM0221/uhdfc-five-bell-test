import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../js/sim/rng.js';
import { KINDS, COUNTS, buildDeck, deal } from '../js/sim/deck.js';

test('덱은 다섯 종류가 14장씩 70장이다', () => {
  const deck = buildDeck();
  assert.equal(KINDS, 5);
  assert.equal(deck.length, 70);
  for (let k = 0; k < KINDS; k++) {
    const mine = deck.filter(c => c.k === k).map(c => c.n).sort();
    assert.deepEqual(mine, [...COUNTS].sort());
  }
});

test('한 종류의 벌 수 구성은 1벌 5장·2벌 3장·3벌 3장·4벌 2장·5벌 1장이다', () => {
  const tally = [0, 0, 0, 0, 0, 0];
  for (const n of COUNTS) tally[n]++;
  assert.deepEqual(tally.slice(1), [5, 3, 3, 2, 1]);
});

test('똑같이 나누고 남는 카드는 뺀다', () => {
  assert.deepEqual(deal(2, rng(1)).map(h => h.length), [35, 35]);
  assert.deepEqual(deal(3, rng(1)).map(h => h.length), [23, 23, 23]);
  assert.deepEqual(deal(4, rng(1)).map(h => h.length), [17, 17, 17, 17]);
});

test('같은 씨앗이면 같은 패, 다른 씨앗이면 다른 패', () => {
  assert.deepEqual(deal(4, rng(7)), deal(4, rng(7)));
  assert.notDeepEqual(deal(4, rng(7)), deal(4, rng(8)));
});
