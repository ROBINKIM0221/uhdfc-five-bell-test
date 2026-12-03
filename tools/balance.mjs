// 난이도별 종 다툼 승률·판 승률·판 길이를 잰다.  node tools/balance.mjs [판 수]
// 사람은 모형이다: 맞는 종을 평균 0.85초(편차 0.2)에 알아채고 열 번에 한 번은 놓치며, 자기 차례에 0.5~0.9초 뒤 카드를 낸다.
// 평균 반응은 HUMAN=0.6 처럼 바꿔 잴 수 있다.
import { createMatch, step, bellKind } from '../js/sim/match.js';
import { LEVELS } from '../js/sim/ai.js';
import { rng } from '../js/sim/rng.js';

const GAMES = Number(process.argv[2]) || 300;
const DT = 1 / 30;
const HUMAN = { mean: Number(process.env.HUMAN) || 0.85, sd: 0.2, miss: 0.1 };

function play(level, opps, seed) {
  const m = createMatch({ opponents: [10, 14, 21].slice(0, opps), level, seed });
  const rand = rng(seed * 7919 + 13);
  let seenValid = -1, ringAt = Infinity, flipAt = 0, bells = 0, mine = 0;
  while (m.phase !== 'over' && m.t < 3600) {
    if (m.validAt !== seenValid) {
      seenValid = m.validAt;
      const gauss = Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
      ringAt = m.validAt >= 0 && rand() >= HUMAN.miss ? m.validAt + Math.max(0.35, HUMAN.mean + HUMAN.sd * gauss) : Infinity;
    }
    const myTurn = m.turn === 0 && !m.fresh && m.lock <= 0;
    if (!myTurn) flipAt = m.t + 0.5 + 0.4 * rand();
    const ring = bellKind(m) >= 0 && m.t >= ringAt;
    for (const e of step(m, DT, { ring, flip: myTurn && m.t >= flipAt })) {
      if (e.type === 'bell') { bells++; if (e.seat === 0) mine++; }
    }
  }
  return { win: m.winner === 0, time: m.t, bells, mine, over: m.phase === 'over' };
}

const med = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const p90 = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length * 0.9)];
const mmss = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

console.log('난이도   상대  종 다툼 승률  판 승률  판 길이(중간·90%)  종/판  안 끝난 판');
for (let level = 0; level < LEVELS.length; level++) {
  for (const opps of [1, 2, 3]) {
    const r = Array.from({ length: GAMES }, (_, i) => play(level, opps, 1000 + i));
    const bells = r.reduce((s, x) => s + x.bells, 0), mine = r.reduce((s, x) => s + x.mine, 0);
    console.log(`${LEVELS[level].name.padEnd(6)} ${opps}명   ${(100 * mine / bells).toFixed(0).padStart(4)}%       ${(100 * r.filter(x => x.win).length / GAMES).toFixed(0).padStart(3)}%    ${mmss(med(r.map(x => x.time)))} · ${mmss(p90(r.map(x => x.time)))}        ${(bells / GAMES).toFixed(0).padStart(3)}    ${r.filter(x => !x.over).length}`);
  }
}
