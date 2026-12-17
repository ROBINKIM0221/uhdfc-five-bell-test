// 시작점: 자료를 불러오고 첫 화면 → 경기 → 결과를 잇는다. 온라인은 방 → 경기 → 결과 → 방.
import { createMatch, step, bellKind, handOver, AUTO_FLIP } from './sim/match.js';
import { snapshot, rotate, rotateEvents } from './net/mirror.js';
import { LEVELS } from './sim/ai.js';
import { createScene } from './render/scene.js';
import { createView } from './render/view.js';
import { createLoop } from './loop.js';
import { createSound } from './sound.js';
import { createScreens } from './ui/screens.js';
import { createHud } from './ui/hud.js';
import { load, save, seatOrder } from './store.js';
import { playerOf } from './data/players.js';

// 주소 뒤 ?debug 는 점검용: speed 배속, auto 는 사람 자리를 자동으로 조종
const query = new URLSearchParams(location.search);
const DEBUG = query.has('debug'), SPEED = (DEBUG && Number(query.get('speed'))) || 1, AUTO = DEBUG && query.has('auto');

const canvas = document.getElementById('stage');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const state = load();
const sound = createSound();
sound.setOn(state.sound);
const screens = createScreens(document.getElementById('overlay'));

function image(src, tries = 2) {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => (tries > 1 ? image(src, tries - 1).then(ok, fail) : fail(new Error(src)));
    img.src = src;
  });
}

// 엠블럼을 못 받으면 카드 뒷면을 엠블럼 없이 그린다
const [emblem] = await Promise.all([
  image('img/emblem.png').catch(() => null),
  // 카드와 유니폼 번호를 그리는 글꼴. 못 받아도 기기 글꼴로 그린다
  Promise.race([document.fonts.load('700 40px "Barlow Condensed"'), new Promise(r => setTimeout(r, 2500))]).catch(() => {}),
]);
const heads = new Map();
// 머리 사진을 못 받으면 등번호 동그라미를 대신 붙여 판은 계속 돌게 한다
function numberHead(no) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#004098'; ctx.beginPath(); ctx.arc(128, 96, 84, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#FFD21F'; ctx.font = '700 96px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(no), 128, 100);
  return c;
}
const loadHeads = nos => Promise.all(nos.filter(no => !heads.has(no)).map(no => image(`img/head/${no}.png`).catch(() => numberHead(no)).then(img => heads.set(no, img))));

const stage = createScene(canvas);
const view = createView(stage, { emblem, heads, still });
const hud = createHud(document.getElementById('hud'), { onPause: pause, onSound: toggleSound });

let m = null, mode = 'menu', input = {}, guide = false;
const nameOf = seat => (seat ? playerOf(m.seats[seat].no).name : '나');

// ---- 온라인 ----
// net = { host, room, seat(판에서 내 자리, 방 만든 사람은 0), seats(id → 자리), inbox(친구가 보낸 손길), sent(마지막으로 판을 보낸 시각), picking }
let net = null;
const WINDOW = 0.12;   // 종 판정을 기다리는 시간: 친구의 종이 인터넷을 거쳐 오는 사이 먼저 누른 사람을 가린다
const FAIL = {
  full: ['방이 가득 찼어요', '이미 네 명이 앉아 있어요.'],
  playing: ['이미 게임 중이에요', '판이 끝나면 다시 들어와 주세요.'],
  old: ['새로 고침이 필요해요', '게임이 새로 바뀌었어요. 모두 새로 고침한 뒤 다시 들어와 주세요.'],
  'no-room': ['방을 찾을 수 없어요', '방을 만든 친구가 게임 화면을 켜 두었는지 확인해 주세요.'],
  unreachable: ['연결하지 못했어요', '두 기기 사이에 길을 찾지 못했어요. 와이파이를 바꾸거나 잠시 뒤 다시 해 주세요.'],
  unsupported: ['이 브라우저에서는 온라인을 할 수 없어요', '크롬이나 사파리로 열어 주세요.'],
  network: ['연결하지 못했어요', '인터넷 연결을 확인해 주세요.'],
  server: ['지금은 온라인에 들어갈 수 없어요', '연결을 이어 주는 서버가 잠시 멈췄어요. 잠시 뒤 다시 해 주세요.'],
};
const stored = (store, key, make) => { try { let v = store.getItem(key); if (!v) { v = make(); store.setItem(key, v); } return v; } catch { return make(); } };   // 사생활 모드 등
let rooms = null;   // net/room.js: PeerJS(87KB)는 온라인을 열 때만 받는다
async function roomKit() { return (rooms ??= await import('./net/room.js')); }
const clientId = () => stored(localStorage, 'uhd-five-bell.cid', () => rooms.randomCode(10));   // 이 브라우저의 표: 새로 고침해도 같은 사람으로 알아본다
// 이 브라우저에서 지금 방을 연 창 { code, tab }: 방장이 보낸 링크를 자기 폰에서 다시 누르면 새 창이 방을 이어받는다
const HOST = 'uhd-five-bell.host', TAB = Math.random().toString(36).slice(2);
const hostMark = () => { try { return JSON.parse(localStorage.getItem(HOST)) || {}; } catch { return {}; } };
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('uhd-five-bell-room') : null;   // 같은 브라우저의 다른 창에 "이 방은 내가 이어받았다"를 알린다
if (channel) channel.onmessage = e => { if (net?.host && e.data?.take === net.room.code) handover(); };
function handover() {
  net.room.close(); net = null;
  try { sessionStorage.removeItem('uhd-five-bell.room'); } catch { /* 사생활 모드 */ }
  dropRoomQuery();
  mode = 'notice'; hud.hide();
  screens.notice('다른 창에서 이 방을 열었어요', '방은 새로 열린 창에서 이어져요. 이 창은 닫아도 돼요.', () => menu());
}
function dropRoomQuery() {
  const q = new URLSearchParams(location.search);
  if (q.has('room')) { q.delete('room'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '')); }   // 새로 고침해도 닫힌 방에 다시 들어가려 하지 않게
}

// 방 만들기: 지금 고른 상대들을 AI 자리에 앉혀 두고 친구를 기다린다.
// claim = { code, peer }: 링크로 들어왔는데 방이 없어 내가 그 방 번호를 쥐었다(방장이 보낸 링크를 자기 폰에서 다시 누른 경우 등)
// takeover: 이 브라우저의 다른 창이 쥐고 있는 방 번호를 넘겨받는다
async function openRoom(claim = null, takeover = false) {
  const kit = await roomKit();
  if (claim) try { sessionStorage.setItem('uhd-five-bell.room', claim.code); } catch { /* 사생활 모드 */ }
  const code = claim ? claim.code : stored(sessionStorage, 'uhd-five-bell.room', () => kit.randomCode());   // 방 만든 사람이 새로 고침해도 보낸 링크가 그대로 통한다
  try { localStorage.setItem(HOST, JSON.stringify({ code, tab: TAB })); } catch { /* 사생활 모드 */ }
  channel?.postMessage({ take: code });
  const lobby = { phase: 'lobby', people: [{ id: clientId(), no: state.me }], ais: state.opps.filter(no => no !== state.me).slice(0, kit.MAX - 1), level: state.level };
  net = { host: true, seat: 0, seats: {}, inbox: [], sent: 0, picking: false };
  net.room = kit.hostRoom({ code, id: clientId(), lobby, peer: claim?.peer, patient: takeover, onChange: paintRoom, onInput: (id, msg) => net?.inbox.push({ id, msg }), onLeave: left });
  enterRoom();
}
async function joinOnline(code) {
  const kit = await roomKit();
  net = { host: false, seat: -1, seats: {}, inbox: [], sent: 0, picking: false };
  net.room = kit.joinRoom({ code, id: clientId(), no: state.me, onChange: paintRoom, onMessage: guestMessage, onClaim: peer => { net = null; openRoom({ code, peer }); } });
  enterRoom();
}
function enterRoom() {
  mode = 'lobby';
  hud.hide();
  paintRoom();
}
function leaveRoom() {
  if (!net) return;
  if (net.host && hostMark().tab === TAB) { try { localStorage.removeItem(HOST); } catch { /* 사생활 모드 */ } }
  net.room.close(); net = null;
  try { sessionStorage.removeItem('uhd-five-bell.room'); } catch { /* 사생활 모드 */ }
  dropRoomQuery();
  menu();
}
// 방 상태가 바뀔 때마다: 방 화면을 다시 그리고, 친구 쪽은 방이 닫혔는지 본다
function paintRoom() {
  if (!net) return;
  const r = net.room;
  // 자리를 비운 사이 다른 화면(같은 링크를 연 내 폰 등)이 이 방을 열었다 → 그 방에 들어간다
  if (net.host && r.state === 'failed' && r.why === 'taken' && hostMark().code === r.code && hostMark().tab !== TAB) return handover();   // 멈춰 있던 사이 이 브라우저의 다른 창이 이어받았다
  if (net.host && r.state === 'failed' && r.why === 'taken' && mode === 'lobby') { const code = r.code; r.close(); net = null; joinOnline(code); return; }
  if (!net.host && (r.state === 'failed' || r.state === 'closed')) {
    const [title, text] = r.state === 'failed' ? (FAIL[r.why] || FAIL.network) : ['방이 닫혔어요', '방을 만든 친구가 나갔어요.'];
    net.room.close(); net = null; dropRoomQuery();
    mode = 'notice'; hud.hide();
    screens.notice(title, text, () => menu());
    return;
  }
  if (mode !== 'lobby' || net.picking) return;
  const L = r.lobby, max = rooms.MAX;
  const friends = L ? L.people.slice(1) : [], ready = friends.filter(p => p.ready).length, me = L?.people.find(p => p.id === clientId());
  const status = net.host
    ? r.state === 'failed' ? (FAIL[r.why] || FAIL.network).join('. ') : r.state !== 'open' ? '방을 여는 중…'
      : !friends.length ? '친구를 기다리는 중…' : ready < friends.length ? `준비 완료 ${ready}/${friends.length}명. 모두 준비하면 시작할 수 있어요.` : '모두 준비했어요. 게임을 시작하세요!'
    : r.state !== 'open' ? '방에 들어가는 중… 방장 폰이 이 게임 화면으로 돌아오면 바로 들어가요.'
      : me?.ready ? '준비 완료! 방장이 시작하면 바로 시작돼요.' : '내 선수를 고르고 준비를 눌러 주세요.';
  const invite = net.host && r.state === 'open' ? location.origin + location.pathname + '?room=' + r.code : '';
  screens.lobby({ host: net.host, me: clientId(), lobby: L, status, invite, max, levels: LEVELS.map(l => l.name),
    canStart: net.host && r.state === 'open' && L.people.length + L.ais.length >= 2 && ready === friends.length }, {
    onMine: () => pickFor('mine'),
    onAi: i => pickFor(i),
    onDropAi: i => { L.ais.splice(i, 1); r.setLobby(); },
    onLevel: i => { L.level = i; r.setLobby(); },
    onStart: hostStart,
    onReady: () => { sound.play('tap'); r.send({ t: 'ready', on: !me?.ready }); },
    onShare: () => navigator.share?.({ title: 'UHDFC FIVE BELL', text: '울산 HD FC 선수들과 할리갈리 같이해요!', url: invite }).catch(() => {}),
    onLeave: leaveRoom,
  });
}
// 선수 고르기: 'mine' 은 내 선수, 숫자는 그 번째 AI 자리(-1 이면 새로 앉힌다). 이미 앉은 선수는 못 고른다
function pickFor(slot) {
  const L = net.room.lobby, mine = L.people.find(p => p.id === clientId());
  const all = [...L.people.map(p => p.no), ...L.ais];
  const current = slot === 'mine' ? mine.no : L.ais[slot];
  net.picking = true;
  const done = () => { if (!net) return; net.picking = false; paintRoom(); };
  screens.picker({ title: slot === 'mine' ? '내 선수 고르기' : 'AI 선수 고르기', taken: all.filter(no => no !== current), onClose: done, onPick: no => {
    if (slot === 'mine') {
      state.me = no; save(state);
      if (net.host) { mine.no = no; net.room.setLobby(); } else net.room.send({ t: 'pick', no });
    } else if (slot < 0) L.ais.push(no);
    else L.ais[slot] = no;
    if (net.host) net.room.setLobby();
    done();
  } });
}
// 방 만든 쪽: 판을 만들어 친구마다 자기 자리를 알려 준다
async function hostStart() {
  const r = net.room, L = r.lobby;
  L.people = L.people.filter((p, i) => i === 0 || r.guests.has(p.id));   // 지난 판에 나간 친구는 뺀다
  if (L.people.length + L.ais.length < 2 || L.people.some((p, i) => i && !p.ready)) return;
  sound.unlock(); sound.play('tap');
  const people = [...L.people.map(p => ({ human: true, no: p.no })), ...L.ais.map(no => ({ human: false, no }))];
  await loadHeads(people.map(p => p.no));
  if (!net || net.room !== r) return;
  m = createMatch({ people, level: L.level, seed: (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0, window: WINDOW });
  net.seats = Object.fromEntries(L.people.map((p, i) => [p.id, i]));
  net.inbox = [];
  r.playing = true; L.phase = 'play'; r.setLobby();
  const st = snapshot(m);
  L.people.forEach((p, i) => { if (i) r.sendTo(p.id, { t: 'start', seat: i, st }); });
  playOnline();
}
// 친구 쪽이 받은 말
async function guestMessage(msg) {
  if (!net) return;
  if (msg.t === 'lobby') { if (msg.lobby.phase === 'lobby' && mode !== 'lobby') enterRoom(); else paintRoom(); }
  else if (msg.t === 'start') {
    net.seat = msg.seat;
    await loadHeads(msg.st.seats.map(s => s.no));
    if (!net) return;
    m = rotate(msg.st, net.seat);
    playOnline();
  } else if (msg.t === 's' && m && (mode === 'play' || mode === 'pause' || mode === 'over')) {
    const n = msg.st.seats.length, events = rotateEvents(msg.ev, net.seat, n);
    m = rotate(msg.st, net.seat);
    view.apply(events, m);
    announce(events);
  }
}
function playOnline() {
  net.picking = false;
  view.setup(m);
  screens.clear();
  hud.build(m.seats.map((s, i) => ({ name: nameOf(i), no: s.no, ai: s.kind === 'ai' })), state.sound);
  input = {}; guide = false;
  mode = 'play';
}
// 방 만든 쪽: 경기 중에 친구가 나갔다 → 그 자리는 AI 가 잇는다
function left(id) {
  if (!net || !m || !(id in net.seats) || m.phase !== 'play') return;
  const seat = net.seats[id];
  delete net.seats[id];
  handOver(m, seat);
  hud.banner(`${nameOf(seat)} 선수가 나가 AI가 이어서 해요`);
}
// 한 프레임: 방 만든 쪽은 모두의 손길로 판을 돌려 친구들에게 보낸다. 친구 쪽은 손길만 보낸다
function onlineStep(dt) {
  if (!net.host) {
    if (input.flip && m.turn === 0 && m.lock <= 0) net.room.send({ t: 'in', flip: 1 });
    if (input.ring) net.room.send({ t: 'in', ring: 1 });
    input = {};
    if (m.phase === 'play') { m.lock = Math.max(0, m.lock - dt); if (m.seats[m.turn]?.kind === 'human') m.auto -= dt; }   // 다음 판이 올 때까지 시계만 흘린다
    return [];
  }
  const rings = [], flips = [];
  if (input.ring) rings.push({ seat: 0, at: m.t });
  if (input.flip) flips.push(0);
  for (const { id, msg } of net.inbox) {
    const seat = net.seats[id];
    if (seat === undefined) continue;
    // 친구는 카드를 늦게 보고(오는 길) 종도 늦게 온다(가는 길): 왕복 시간만큼 앞당겨 방장과 같은 조건으로 견준다. 너무 큰 값은 믿지 않는다
    if (msg.ring) rings.push({ seat, at: m.t - Math.min(0.3, net.room.rtt(id) / 1000) });
    if (msg.flip) flips.push(seat);
  }
  net.inbox = []; input = {};
  const events = step(m, dt, { rings, flips });
  const now = performance.now();
  if (events.length || now - net.sent > 150) { net.sent = now; net.room.broadcast({ t: 's', st: snapshot(m), ev: events }); }
  return events;
}

// 사진을 받는 동안 다른 선수를 또 고르면 앞의 준비는 버린다. 버렸으면 false
let dealing = 0;
async function deal(seed, drop = 0) {
  const mine = ++dealing;
  await loadHeads(state.opps);
  if (mine !== dealing) return false;
  m = createMatch({ opponents: seatOrder(state.opps), level: state.level, seed });
  view.setup(m, drop);
  return true;
}

// 첫 화면: 고른 선수들이 탁자에 앉아 있는 모습을 그대로 보여 준다
async function menu() {
  if (net) { net.room.close(); net = null; }
  mode = 'menu';
  hud.hide();
  if (!(await deal(1, innerWidth < innerHeight ? 0.09 : 0))) return;
  screens.menu(state, {
    onChange() { save(state); menu(); },
    onStart() { sound.unlock(); sound.play('tap'); if (state.seen) begin(); else screens.how(begin); },
    onOnline() { sound.unlock(); sound.play('tap'); openRoom(); },
  });
}

async function begin() {
  guide = !state.seen;
  if (!(await deal((Date.now() ^ (Math.random() * 2 ** 31)) >>> 0))) return;
  screens.clear();
  hud.build(m.seats.map((s, i) => ({ name: nameOf(i), no: s.no })), state.sound);
  input = {};
  mode = 'play';
}

function pause() {
  if (mode !== 'play') return;
  mode = 'pause';
  screens.pause({ onResume: resume, onQuit: net ? leaveRoom : menu, online: !!net });
}

// 아이폰은 앱을 내렸다 오면 소리가 멈춘 채로 있다. 계속하기를 누른 손길로 다시 깨운다
function resume() { sound.unlock(); screens.clear(); mode = 'play'; }

function toggleSound() {
  state.sound = !state.sound; save(state);
  sound.setOn(state.sound); hud.setSound(state.sound);
  sound.unlock(); sound.play('tap');
}

function share(say) {
  const place = m.ranks.indexOf(0) + 1, url = location.origin + location.pathname;
  const names = m.seats.slice(1).map(s => playerOf(s.no).name).join(', ');
  const text = `UHDFC FIVE BELL에서 ${names} 선수와 붙어 ${place === 1 ? '이겼어요' : place + '등 했어요'}!`;
  if (navigator.share) navigator.share({ title: 'UHDFC FIVE BELL', text, url }).catch(() => {});
  else if (navigator.clipboard) navigator.clipboard.writeText(`${text} ${url}`).then(() => say('주소를 복사했어요.'), () => say('복사하지 못했어요. 주소창의 주소를 복사해 주세요.'));
  else say('주소창의 주소를 복사해 주세요.');
}

// 이벤트마다 소리와 알림
function announce(events) {
  const anchors = view.anchors(), [bx, by] = stage.toScreen(0, 0.3, 0);
  const at = seat => (seat ? anchors[seat] : [bx, by]);
  for (const e of events) {
    if (e.type === 'flip') sound.play('flip');
    else if (e.type === 'bell') {
      sound.play('bell'); setTimeout(() => sound.play('take'), 500 / SPEED);
      hud.note(`+${e.cards}`, ...at(e.seat));
    } else if (e.type === 'wrong') {
      sound.play('wrong');
      hud.note(e.to.length ? `-${e.to.length}` : '앗!', ...at(e.seat), true);
    } else if (e.type === 'out') {
      sound.play('out');
      if (e.seat) hud.banner(`${nameOf(e.seat)} 탈락`);
      else if (net && m.phase === 'play') hud.banner('탈락! 판이 끝날 때까지 볼 수 있어요');
    }
    else if (e.type === 'final') { sound.play('final'); hud.banner('결승! 다음 종으로 승부'); }
    else if (e.type === 'over') finish();
  }
}

function finish() {
  mode = 'over';
  const won = m.winner === 0, seconds = m.t;   // 판이 실제로 돈 시간. 멈춘 동안은 세지 않는다
  hud.hint(null);
  if (!state.seen) { state.seen = true; save(state); }
  setTimeout(() => { sound.play(won ? 'win' : 'lose'); hud.big(won ? 'VAMOS!' : 'LOSE', !won); }, 700 / SPEED);
  setTimeout(() => {
    if (mode !== 'over') return;
    hud.hide();
    if (!net) return screens.result(m, seconds, { onAgain: begin, onMenu: menu, onShare: share });
    screens.result(m, seconds, { online: net.host ? 'host' : 'guest', onAgain: hostStart, onMenu: net.host ? backToRoom : leaveRoom, onShare: share });
  }, 3200 / SPEED);
}

// 방 만든 쪽: 결과에서 방으로. 나간 친구는 방에서도 빼고, 친구들도 방 화면으로 돌아간다
function backToRoom() {
  const r = net.room, L = r.lobby;
  r.playing = false; L.phase = 'lobby';
  L.people = L.people.filter((p, i) => i === 0 || r.guests.has(p.id));
  L.people.forEach(p => { p.ready = false; });   // 판마다 다시 준비한다
  r.setLobby();
  enterRoom();
}

// 점검용 자동 조종: 맞는 종이 0.7초 보이면 치고, 차례가 오면 0.3초 뒤에 낸다
function autopilot() {
  if (bellKind(m) >= 0 && m.t - m.validAt > 0.7) input.ring = true;
  if (m.turn === 0 && m.auto < AUTO_FLIP - 0.3) input.flip = true;
}

const loop = createLoop(dt => {
  if (!m) return;
  const step_dt = dt * SPEED;
  // 온라인 판은 메뉴를 열어도 계속 돈다
  if (net && (mode === 'play' || mode === 'pause') && m.phase === 'play') {
    if (AUTO && mode === 'play') autopilot();
    if (mode !== 'play') input = {};
    const events = onlineStep(step_dt);
    view.apply(events, m);
    announce(events);
  } else if (mode === 'play') {
    if (AUTO) autopilot();
    const events = step(m, step_dt, input);
    input = {};
    view.apply(events, m);
    announce(events);
    if (guide && mode === 'play') hud.hint(m.turn === 0 && m.lock <= 0 ? '내 더미를 눌러 카드를 내세요' : '같은 유니폼이 딱 5벌이면 종!');
  }
  if (mode !== 'pause' || net) view.update(step_dt, m);
  if (mode === 'play' || mode === 'over') hud.update(m, view.anchors(), view.shown);
  stage.render();
});

canvas.addEventListener('pointerdown', e => {
  if (mode !== 'play') return;
  sound.unlock();
  const where = view.hit(e.clientX, e.clientY);
  if (where === 'bell') { input.ring = true; view.tapBell(); }
  else if (where === 'deck') input.flip = true;
});
addEventListener('keydown', e => {
  if (e.code === 'Escape') return mode === 'pause' ? resume() : pause();
  if (mode !== 'play' || e.repeat) return;
  sound.unlock();
  if (e.code === 'Space') { input.ring = true; view.tapBell(); e.preventDefault(); }
  else if (e.code === 'Enter' || e.code === 'ArrowDown') { input.flip = true; e.preventDefault(); }
});
addEventListener('resize', () => stage.fit());
document.addEventListener('visibilitychange', () => { if (document.hidden && !net) pause(); });
canvas.addEventListener('webglcontextlost', e => e.preventDefault());
canvas.addEventListener('webglcontextrestored', () => location.reload());

// 초대 링크(?room=방 번호)로 왔으면 바로 그 방으로 들어간다
// 카톡 안 브라우저에서 폰 브라우저로 넘어갔으면 이 창은 방에 들어가지 않는다(index.html). 내가 연 방의 링크면 친구로 들어가지 않고 방을 이어받는다
const invited = (await window.__toBrowser) ? (dropRoomQuery(), null) : query.get('room');
if (invited && /^[a-z0-9]{4,12}$/.test(invited)) {
  await deal(1, innerWidth < innerHeight ? 0.09 : 0);
  if (hostMark().code === invited) { await roomKit(); await openRoom({ code: invited }, true); } else await joinOnline(invited);
}
else await menu();
loop.start();
if (DEBUG) window.__game = { get m() { return m; }, get mode() { return mode; }, get net() { return net; }, begin, view, stage };
window.__ready = true;
