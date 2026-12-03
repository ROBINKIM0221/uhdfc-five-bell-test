import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { playTime } from '../js/ui/screens.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const sources = dir => readdirSync(new URL('../' + dir, import.meta.url), { recursive: true }).filter(f => f.endsWith('.js')).map(f => [dir + '/' + f, read(dir + '/' + f)]);

test('캔버스의 둥근 사각형은 직접 그린다 (사파리 15 에는 ctx.roundRect 가 없다)', () => {
  for (const [file, text] of [...sources('js/render'), ...sources('js/ui'), ['js/main.js', read('js/main.js')]]) {
    assert.ok(!/\.roundRect\(/.test(text), `${file} 가 ctx.roundRect 를 부른다`);
  }
});

test('탁자 화면은 두 손가락으로 눌러도 확대되지 않는다', () => {
  assert.match(read('css/style.css'), /#stage\s*\{[^}]*touch-action:\s*none/);
});

test('걸린 시간은 분·초로, 60초가 되면 분으로 올린다', () => {
  assert.equal(playTime(42.3), '42초');
  assert.equal(playTime(119.6), '2분 0초');
  assert.equal(playTime(754.4), '12분 34초');
});
