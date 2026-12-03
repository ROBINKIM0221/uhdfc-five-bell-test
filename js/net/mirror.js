// 방 만든 기기의 판을 친구 기기로 옮긴다. 친구 화면은 자기 자리가 0번(아래)이 되도록 자리 번호를 돌려서 본다.

// 보낼 판: 화면에 필요한 것만
export function snapshot(m) {
  const { seats, turn, lock, phase, final, auto, t, validAt, ranks, outs, winner, tally, level, start, fresh } = m;
  return { seats, turn, lock, phase, final, auto, t, validAt, ranks, outs, winner, tally, level, start, fresh };
}

// me 번 자리가 0번이 되게 돌린 판
export function rotate(st, me) {
  const n = st.seats.length, at = i => (i < 0 ? i : (i - me + n) % n), spin = a => a.map((_, j) => a[(j + me) % n]);
  const tally = spin(st.tally);
  return { ...st, seats: spin(st.seats), tally, stats: tally[0], turn: at(st.turn), ranks: st.ranks.map(at), outs: st.outs.map(at), winner: at(st.winner) };
}

// 이벤트의 자리 번호도 같이 돌린다
export function rotateEvents(events, me, n) {
  const at = i => (i === undefined || i < 0 ? i : (i - me + n) % n);
  return events.map(e => {
    const r = { ...e };
    if ('seat' in e) r.seat = at(e.seat);
    if (e.to) r.to = e.to.map(at);
    if ('taker' in e) r.taker = at(e.taker);
    if ('winner' in e) r.winner = at(e.winner);
    if (e.ranks) r.ranks = e.ranks.map(at);
    return r;
  });
}
