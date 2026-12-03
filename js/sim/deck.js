import { shuffle } from './rng.js';

// 유니폼 종류 수와, 한 종류 14장에 그려진 벌 수
export const KINDS = 5;
export const COUNTS = [1, 1, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 5];

// 카드 한 장: k 는 유니폼 종류(0~4), n 은 그려진 벌 수(1~5)
export function buildDeck() {
  const deck = [];
  for (let k = 0; k < KINDS; k++) for (const n of COUNTS) deck.push({ k, n });
  return deck;
}

// 섞어서 n 명에게 똑같이 나눈다. 남는 카드는 쓰지 않는다
export function deal(n, rand) {
  const deck = shuffle(buildDeck(), rand);
  const each = Math.floor(deck.length / n);
  return Array.from({ length: n }, (_, i) => deck.slice(i * each, (i + 1) * each));
}
