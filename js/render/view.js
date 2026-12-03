// 판에서 일어난 일(이벤트)을 3D 연출로 바꾼다. 규칙은 js/sim 이 정하고 여기서는 보여 주기만 한다.
import * as THREE from './three.js';
import { seatPos, pilePos, deckPos, myTagAt, CARD_W, CARD_H } from './layout.js';
import { initCards, makeCard, makeStack, THICK } from './cards.js';
import { makeBell, BELL_R } from './bell.js';
import { makeFigure, makeHand } from './figure.js';
import { createFx } from './fx.js';
import { roundRect } from './card-art.js';
import { playerOf } from '../data/players.js';

const FLIP = 0.22, POP = 0.5, FLY = 0.42;   // 카드 넘기기, 종 뒤 뜸 들이기, 카드가 날아가는 시간
const ANY = { k: 0, n: 1 };                  // 엎어진 채 날아가는 카드는 앞면이 보이지 않는다
const out3 = u => 1 - (1 - u) ** 3;
const inOut = u => u * u * (3 - 2 * u);

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = 160; c.height = 224;
  const ctx = c.getContext('2d');
  ctx.shadowColor = '#FFD95A'; ctx.shadowBlur = 16;
  ctx.strokeStyle = '#FFD95A'; ctx.lineWidth = 7;
  roundRect(ctx, 22, 22, 116, 180, 14); ctx.stroke();
  return new THREE.CanvasTexture(c);
}

// still: 움직임 줄이기. 화면 흔들림과 당김만 뺀다
export function createView(stage, { emblem, heads, still }) {
  initCards(stage.renderer, emblem);
  const root = new THREE.Group();
  const bell = makeBell(), fx = createFx(stage.scene);
  const right = makeHand(1), left = makeHand(-1);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W * 1.38, CARD_H * 1.33).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false }));
  glow.position.y = 0.004;
  stage.scene.add(root, bell.group, right.group, left.group, glow);

  let seats = [], tweens = [], clock = 0, zoom = 0, shake = 0, winner = -1;

  function tween(dur, tick, done, delay = 0, tag = '') { tweens.push({ t: -delay, dur, tick, done, tag }); }
  function flush(tag) {
    for (const tw of tweens.filter(x => x.tag === tag)) { tw.tick?.(1); tw.done?.(); }
    tweens = tweens.filter(x => x.tag !== tag);
  }

  // drop: 장면을 화면 아래로 내리는 비율 (첫 화면용)
  function setup(m, drop = 0) {
    stage.drop = drop;
    for (const s of seats) s.fig?.dispose();
    root.clear(); fx.clear(); tweens = []; winner = -1; zoom = shake = 0;
    const count = m.seats.length;
    seats = m.seats.map((s, i) => {
      const at = deckPos(count, i), [dx, dy, dz, ds] = at, pileAt = pilePos(count, i), [px, pz] = pileAt;
      const deck = makeStack(true), pile = makeStack(false);
      deck.group.position.set(dx, dy, dz); deck.group.scale.setScalar(ds); deck.set(s.deck.length);
      pile.group.position.set(px, 0, pz);
      root.add(pile.group);
      if (i === 0) root.add(deck.group);   // 상대의 더미는 손 안에 있다고 보고 그리지 않는다. 장수는 이름표에 보인다
      let fig = null;
      if (i) { fig = makeFigure(playerOf(s.no), heads.get(s.no)); fig.place(...seatPos(count, i)); root.add(fig.group); }
      return { at, pileAt, deck, pile, fig, top: null, ups: 0, incoming: 0 };
    });
    // 내 왼손이 더미를 받치고, 오른손은 그 옆에서 기다린다
    const [mx, , mz] = seats[0].at;
    left.rest(mx, 0.04, mz + 0.06); right.rest(-mx + 0.08, 0.05, mz + 0.12);
    stage.fit(count);
  }

  const deckTop = (s, count) => { const [x, y, z, scale] = s.at; return new THREE.Vector3(x, y + count * THICK * scale + 0.004, z); };

  function flip(e, m) {
    const s = seats[e.seat], scale = s.at[3], [px, pz] = s.pileAt;
    const card = makeCard(e.card), from = deckTop(s, m.seats[e.seat].deck.length + 1);
    const to = new THREE.Vector3(px, (s.ups + 0.5) * THICK + 0.002, pz), yaw = (Math.random() - 0.5) * 0.18;
    s.ups++;
    card.position.copy(from); card.rotation.z = Math.PI; card.scale.setScalar(scale);
    root.add(card);
    if (s.fig) s.fig.play('flip'); else right.reach(from.x, from.y + 0.07, from.z + 0.06, 0.1);
    tween(FLIP, u => {
      const k = out3(u);
      card.position.lerpVectors(from, to, k); card.position.y += Math.sin(Math.PI * u) * 0.2;
      card.rotation.set(0, yaw * k, Math.PI * (1 - k));
      card.scale.setScalar(scale + (1 - scale) * k);
    }, () => {
      if (s.top) root.remove(s.top);
      s.top = card; s.pile.set(s.ups - 1);
    }, 0, 'flip');
  }

  // 펼쳐진 카드를 모두 to 자리의 더미로 날려 보낸다
  function collect(to, m) {
    const w = seats[to], goal = deckTop(w, m.seats[to].deck.length), scale = w.at[3];
    let n = 0;
    for (const s of seats) {
      if (!s.ups) continue;
      for (let j = 0; j < Math.min(3, s.ups); j++) {
        const card = j === 0 && s.top ? s.top : makeCard(ANY);
        if (card !== s.top) { card.position.set(s.pileAt[0], j * THICK, s.pileAt[1]); card.rotation.z = Math.PI; root.add(card); }
        const from = card.position.clone(), turn = card.rotation.z, yaw = card.rotation.y;
        tween(FLY, u => {
          const k = inOut(u);
          card.position.lerpVectors(from, goal, k); card.position.y += Math.sin(Math.PI * u) * 0.28;
          card.rotation.set(0, yaw * (1 - k), turn + (Math.PI - turn) * k);
          card.scale.setScalar(1 + (scale - 1) * k);
        }, () => { root.remove(card); w.incoming = 0; }, n++ * 0.05, 'fly');
      }
      s.top = null; s.ups = 0; s.pile.set(0);
    }
    w.fig?.play('cheer');
  }

  function rung(e, m) {
    flush('flip');
    bell.press(); fx.ring('#FFD95A'); fx.burst('#FFC72C');
    const w = seats[e.seat];
    if (w.fig) w.fig.play('ring'); else tapBell();
    for (const s of seats) {
      const card = s.top;
      if (!card || card.userData.card.k !== e.kind) continue;
      const y = card.position.y;
      tween(POP, u => { const k = Math.sin(Math.PI * Math.min(1, u * 1.4)); card.scale.setScalar(1 + 0.12 * k); card.position.y = y + 0.05 * k; }, null, 0, 'pop');
    }
    w.incoming = e.cards;
    if (!still) zoom = 1;
    tween(POP, null, () => { flush('pop'); collect(e.seat, m); });
  }

  function wrong(e, m) {
    flush('flip');
    bell.press(); fx.ring('#FF6B6B', 0.14, 0.5, 0.4);
    const r = seats[e.seat];
    if (r.fig) r.fig.play('sad'); else tapBell();
    if (!still) shake = 1;
    e.to.forEach((j, n) => {
      const t = seats[j], card = makeCard(ANY);
      const from = deckTop(r, m.seats[e.seat].deck.length + e.to.length - n), goal = deckTop(t, m.seats[j].deck.length);
      const a = r.at[3], b = t.at[3];
      t.incoming++;
      card.visible = false; card.rotation.z = Math.PI; root.add(card);
      tween(0.4, u => {
        const k = inOut(u);
        card.visible = true;
        card.position.lerpVectors(from, goal, k); card.position.y += Math.sin(Math.PI * u) * 0.1;
        card.scale.setScalar(a + (b - a) * k);
      }, () => { root.remove(card); t.incoming--; }, 0.25 + n * 0.12, 'fly');
    });
    // 결승에서 잘못 치면 상대가 펼친 카드를 모두 가져간다
    if (e.taker !== undefined) {
      seats[e.taker].incoming = seats.reduce((sum, s) => sum + s.ups, 0);
      tween(0.3, null, () => collect(e.taker, m));
    }
  }

  function apply(events, m) {
    for (const e of events) {
      if (e.type === 'flip') flip(e, m);
      else if (e.type === 'bell') rung(e, m);
      else if (e.type === 'wrong') wrong(e, m);
      else if (e.type === 'out') seats[e.seat].fig?.setOut();
      else if (e.type === 'over') { winner = e.winner; if (winner === 0) tween(0.9, null, () => fx.confetti()); }
    }
  }

  function update(dt, m) {
    clock += dt;
    for (const tw of tweens) { tw.t += dt; if (tw.t >= 0) tw.tick?.(Math.min(1, tw.t / tw.dur)); }
    const done = tweens.filter(tw => tw.t >= tw.dur);
    tweens = tweens.filter(tw => tw.t < tw.dur);
    for (const tw of done) tw.done?.();

    seats.forEach((s, i) => {
      s.deck.set(Math.max(0, m.seats[i].deck.length - s.incoming));
      s.fig?.update(dt, stage.camera);
    });
    // 판이 끝나면 이긴 선수가 계속 기뻐한다
    const champ = seats[winner]?.fig;
    if (champ && !champ.act) champ.play('cheer');
    bell.update(dt); fx.update(dt); right.update(dt); left.update(dt);

    const playing = m.phase === 'play' && m.lock <= 0;
    glow.visible = playing;
    if (playing) {
      // 차례 표시: 내 차례면 내 더미 밑, 상대 차례면 그 사람 카드가 놓일 자리 밑
      const s = seats[m.turn], [x, y, z, scale] = m.turn === 0 ? s.at : [s.pileAt[0], 0, s.pileAt[1], 1];
      glow.position.set(x, y + 0.002, z);
      glow.scale.setScalar(scale * (1 + 0.04 * Math.sin(clock * 7)));
      glow.material.opacity = m.turn === 0 ? 0.75 + 0.25 * Math.sin(clock * 7) : 0.45;
    }

    if (zoom > 0.001 || shake > 0.001) {
      zoom *= Math.exp(-dt * 9); shake *= Math.exp(-dt * 11);
      const [x, y, z] = stage.cam.pos;
      stage.camera.position.set(x + Math.sin(clock * 70) * 0.03 * shake, y, z + Math.cos(clock * 83) * 0.03 * shake);
      stage.camera.fov = stage.cam.fov - 1.4 * zoom;
      stage.camera.updateProjectionMatrix();
    }
  }

  // 내 손이 종으로 뻗는다. 남이 먼저 쳐서 내 종이 무시될 때도 손은 나간다(늦게 친 손은 남의 손 위에 얹힌다)
  function tapBell() { right.reach(0.03, 0.13, 0.07, 0.2); }

  // 화면의 한 점이 종인지, 내 더미 쪽인지
  function hit(x, y) {
    const [bx, by] = stage.toScreen(0, 0.07, 0), [rx] = stage.toScreen(BELL_R * 2.1, 0.07, 0);
    if (Math.hypot(x - bx, y - by) < Math.max(44, rx - bx)) return 'bell';
    return y > stage.toScreen(0, 0, seats[0].at[2] - CARD_H * seats[0].at[3] / 2 - 0.04)[1] ? 'deck' : null;
  }

  // 이름표를 붙일 화면 자리. 0번은 내 펼친 카드 바로 아래(이름표 위끝)
  function anchors() {
    return seats.map((s, i) => stage.toScreen(...(s.fig ? s.fig.top() : myTagAt(seats.length))));
  }

  return { setup, apply, update, hit, anchors, tapBell, shown: i => seats[i].deck.count };
}
