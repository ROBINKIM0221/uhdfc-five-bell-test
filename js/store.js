// 고른 선수·난이도·소리 설정, 온라인에서 내가 고른 선수를 기기에 남긴다.
import { PLAYERS, DEFAULT_OPPONENT } from './data/players.js';
import { LEVELS } from './sim/ai.js';

const KEY = 'uhd-five-bell';

// 저장된 글을 읽는다. 선수 명단이 바뀌었거나 값이 깨졌으면 그 부분만 기본값으로 돌린다
export function parse(raw) {
  let data = null;
  try { data = JSON.parse(raw); } catch { /* 깨진 값은 없는 것으로 본다 */ }
  if (!data || typeof data !== 'object') data = {};
  const known = new Set(PLAYERS.map(p => p.no));
  const opps = [...new Set(Array.isArray(data.opps) ? data.opps : [])].filter(no => known.has(no)).slice(0, 3);
  return {
    opps: opps.length ? opps : [DEFAULT_OPPONENT],
    level: Number.isInteger(data.level) && data.level >= 0 && data.level < LEVELS.length ? data.level : 2,
    me: known.has(data.me) ? data.me : DEFAULT_OPPONENT,   // 온라인에서 내가 앉을 선수
    sound: data.sound !== false,
    seen: data.seen === true,
  };
}

export function load() {
  try { return parse(localStorage.getItem(KEY)); } catch { return parse(null); }
}

export function save(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* 저장이 막힌 브라우저에서는 그 방문 동안만 기억한다 */ }
}

// 고른 순서 → 앉는 순서(시계 방향). 셋이면 처음 고른 선수가 맞은편에 앉는다
export function seatOrder(opps) {
  return opps.length === 3 ? [opps[1], opps[0], opps[2]] : opps.slice();
}
