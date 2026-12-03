import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, seatOrder } from '../js/store.js';
import { clampDt } from '../js/loop.js';

const DEFAULTS = { opps: [10], level: 2, me: 10, sound: true, seen: false };

test('저장된 것이 없거나 깨져 있으면 기본값(이동경 한 명, 1군)이다', () => {
  assert.deepEqual(parse(null), DEFAULTS);
  assert.deepEqual(parse('{깨진 글'), DEFAULTS);
  assert.deepEqual(parse('"문자열"'), DEFAULTS);
  assert.deepEqual(parse('{"opps":"10"}'), DEFAULTS);
});

test('명단에 없는 번호와 겹친 번호는 버리고, 아무도 안 남으면 이동경으로 돌아간다', () => {
  assert.deepEqual(parse('{"opps":[10,10,21]}').opps, [10, 21]);
  assert.deepEqual(parse('{"opps":[4,21,12345]}').opps, [21]);
  assert.deepEqual(parse('{"opps":[4,5]}').opps, [10]);
  assert.deepEqual(parse('{"opps":[]}').opps, [10]);
});

test('상대는 세 명까지만 받는다', () => {
  assert.deepEqual(parse('{"opps":[10,14,21,19,9]}').opps, [10, 14, 21]);
});

test('난이도가 범위를 벗어나면 1군으로, 나머지 값은 그대로 읽는다', () => {
  assert.equal(parse('{"level":9}').level, 2);
  assert.equal(parse('{"level":-1}').level, 2);
  assert.equal(parse('{"level":1.5}').level, 2);
  assert.deepEqual(parse('{"opps":[21],"level":4,"me":99,"sound":false,"seen":true}'), { opps: [21], level: 4, me: 99, sound: false, seen: true });
  assert.equal(parse('{"me":12345}').me, 10);
});

test('처음 고른 선수가 맞은편에 앉는다 (자리는 시계 방향: 왼쪽·맞은편·오른쪽)', () => {
  assert.deepEqual(seatOrder([10]), [10]);
  assert.deepEqual(seatOrder([10, 14]), [10, 14]);
  assert.deepEqual(seatOrder([10, 14, 21]), [14, 10, 21]);
});

test('한 프레임의 시간은 0.1초를 넘지 않는다', () => {
  assert.equal(clampDt(16), 0.016);
  assert.equal(clampDt(5000), 0.1);
  assert.equal(clampDt(-3), 0);
});
