// 온라인 방. PeerJS 무료 중개 서버(0.peerjs.com)로 서로를 찾고, 그 뒤는 기기끼리 직접 주고받는다(WebRTC).
// 방 만든 기기(host)가 가운데에서 친구 최대 3명과 하나씩 이어진다. 판은 host 만 돌리고, 친구는 카드 내기·종만 보낸다.
//
// 친구 → host: join { id, v, no } · pick { no } · ready { on } · in { ring | flip } · pong { ts } · bye
// 방이 아직 없거나 연 사람이 사라졌으면 링크로 들어온 사람이 그 방을 연다(방장이 자기가 보낸 링크를 눌러도 된다)
// host → 친구: welcome · no { why } · lobby { lobby } · start { seat, st } · s { st, ev } · ping { ts } · bye
import '../vendor/peerjs.min.js';   // window.Peer
import { PLAYERS } from '../data/players.js';
import { ICE } from './ice.js';

export const VERSION = 1;          // 주고받는 말이 바뀌면 올린다. 다르면 새로 고침을 안내한다
export const MAX = 4;              // 한 탁자에 앉는 수
const PREFIX = 'uhdfc-fb1-';
const QUIET_MS = 10000;            // 이만큼 말이 없으면 나간 것으로 본다
// 방장이 링크를 보내러 카톡에 가 있는 동안 방장 폰의 게임은 멈춰 있다: 돌아올 때까지 넉넉히 기다린다
const KNOCK_MS = 3000, JOIN_LIMIT_MS = 180000, OPEN_LIMIT_MS = 20000, CLAIM_MS = 8000;
const WHY = { 'unavailable-id': 'taken', 'browser-incompatible': 'unsupported' };
const whyOf = type => WHY[type] || (navigator.onLine === false ? 'network' : 'server');

const pack = m => JSON.stringify(m);
const unpack = s => { try { return JSON.parse(s); } catch { return null; } };

// 방 번호(헷갈리는 글자 뺌)와 이 브라우저의 표
export const randomCode = (n = 6) => { const abc = 'abcdefghjkmnpqrstuvwxyz23456789', a = new Uint32Array(n); crypto.getRandomValues(a); return [...a].map(v => abc[v % abc.length]).join(''); };

// 방 만들기. lobby = { people: [{ id, no }], ais: [no], level }: people[0] 이 나(host)
// peer: 이미 방 번호를 쥔 연결(링크로 들어왔다가 방을 연 경우)
// patient: 같은 브라우저의 다른 창이 쥔 방 번호를 넘겨받는 중. 그 창이 뒤에서 멈춰 있으면 중개 서버가 번호를 풀 때까지(1분 남짓) 기다린다
export function hostRoom({ code, id, lobby, peer: given = null, patient = false, onChange, onInput, onLeave }) {
  const maxTries = patient ? 50 : 6;
  const guests = new Map();   // id → { conn, rtt, heard }
  let peer = null, closed = false, tries = 0, openT = null;
  const room = { host: true, code, state: 'opening', why: '', lobby, guests,
    get count() { return lobby.people.length; },
    setLobby, broadcast, sendTo, close, rtt: id => guests.get(id)?.rtt ?? 0 };

  const set = (state, why = '') => { room.state = state; room.why = why; onChange?.(); };
  function sendTo(gid, m) { const g = guests.get(gid); if (g && g.conn.open) g.conn.send(pack(m)); }
  function broadcast(m) { const s = pack(m); for (const g of guests.values()) if (g.conn.open) g.conn.send(s); }
  function setLobby(next) { if (next) room.lobby = lobby = next; broadcast({ t: 'lobby', lobby }); onChange?.(); }

  // 들어오려는 사람을 받을지
  function admit(m) {
    if (!m || m.t !== 'join') return 'bad';
    if (m.v !== VERSION) return 'old';
    if (room.playing && !lobby.people.some(p => p.id === m.id)) return 'playing';
    if (!lobby.people.some(p => p.id === m.id) && lobby.people.length >= MAX) return 'full';
    return 'ok';
  }
  function joined(conn, m) {
    const old = guests.get(m.id);
    if (old && old.conn !== conn) old.conn.close();   // 같은 사람이 새로 고침해 다시 들어왔다
    guests.set(m.id, { conn, rtt: 0, heard: performance.now() });
    if (!lobby.people.some(p => p.id === m.id)) {
      const taken = new Set([...lobby.people.map(p => p.no), ...lobby.ais]), size = lobby.people.length + lobby.ais.length;
      // 고른 선수가 이미 앉아 있으면 남은 선수 가운데 하나를 앉히고, 친구가 바꿀 수 있게 둔다
      lobby.people.push({ id: m.id, no: taken.has(m.no) ? PLAYERS.find(x => !taken.has(x.no)).no : m.no, ready: false });
      // 방 인원은 그대로: 들어온 사람이 AI 자리 하나를 넘겨받는다. 넘길 AI 가 없으면 한 자리 늘어난다(최대 MAX)
      if (lobby.ais.length && lobby.people.length + lobby.ais.length > Math.max(size, 2)) lobby.ais.pop();
      while (lobby.people.length + lobby.ais.length > MAX) lobby.ais.pop();
    }
    conn.send(pack({ t: 'welcome' }));
    setLobby();
  }
  function left(gid) {
    const g = guests.get(gid);
    if (!g) return;
    guests.delete(gid); g.conn.close();
    if (!room.playing) lobby.people = lobby.people.filter(p => p.id !== gid);
    onLeave?.(gid);
    setLobby();
  }
  function wire(conn) {
    let gid = null;
    conn.on('data', s => {
      if (closed) return;
      const m = unpack(s);
      if (!m) return;
      if (!gid) {
        const v = admit(m);
        if (v !== 'ok') { if (m.t === 'join') { conn.send(pack({ t: 'no', why: v })); setTimeout(() => conn.close(), 600); } return; }
        gid = m.id; joined(conn, m); return;
      }
      const g = guests.get(gid);
      if (!g || g.conn !== conn) return;
      g.heard = performance.now();
      if (m.t === 'pong') g.rtt = performance.now() - m.ts;
      else if (m.t === 'bye') left(gid);
      else if (m.t === 'pick') pick(gid, m.no);
      else if (m.t === 'ready') { const p = lobby.people.find(x => x.id === gid); if (p && !room.playing) { p.ready = !!m.on; setLobby(); } }
      else if (m.t === 'in') onInput?.(gid, m);
    });
    conn.on('close', () => { if (gid && guests.get(gid)?.conn === conn) left(gid); });
    conn.on('error', () => {});
  }
  // 친구가 고른 선수: 다른 사람이 이미 앉은 선수면 받지 않는다
  function pick(gid, no) {
    const p = lobby.people.find(x => x.id === gid);
    if (!p || room.playing) return;
    if (lobby.people.some(x => x !== p && x.no === no)) return setLobby();
    p.no = no; p.ready = false;   // 선수를 바꾸면 준비를 다시 누른다
    lobby.ais = lobby.ais.filter(a => a !== no);
    setLobby();
  }

  const ticker = setInterval(() => {
    const now = performance.now();
    broadcast({ t: 'ping', ts: now });
    for (const [gid, g] of guests) if (now - g.heard > QUIET_MS) left(gid);
  }, 1000);

  function start() {
    const reuse = given && !peer, p = peer = reuse ? given : new window.Peer(PREFIX + code, { config: ICE });
    p.on('open', () => { clearTimeout(openT); tries = 0; set('open'); });
    if (reuse && p.open) queueMicrotask(() => { clearTimeout(openT); set('open'); });
    p.on('connection', wire);
    p.on('disconnected', () => setTimeout(() => { if (p === peer && !closed && !p.destroyed && p.disconnected) p.reconnect(); }, 800));
    p.on('error', e => {
      if (closed || p !== peer) return;
      if (e.type === 'unavailable-id' && tries++ < maxTries) { p.destroy(); setTimeout(() => { if (!closed) start(); }, 1500); }   // 새로 고침 직후엔 전 연결이 아직 방 번호를 쥐고 있다
      else if (room.state !== 'open' || e.type === 'unavailable-id') set('failed', whyOf(e.type));   // 자리를 비운 사이 다른 화면이 방을 열었다: 'taken'
    });
  }
  function close() {
    if (closed) return;
    closed = true; clearInterval(ticker); clearTimeout(openT); removeEventListener('pagehide', close); document.removeEventListener('visibilitychange', back);
    broadcast({ t: 'bye' });
    const p = peer; setTimeout(() => p && !p.destroyed && p.destroy(), 300);
  }
  // 폰에서 카톡 등에 갔다 오면 중개 서버와의 연결이 끊겼다는 신호도 없이 끊겨 있을 수 있다(새로 오는 친구에겐 "그런 방 없음").
  // 친구가 아무도 안 붙어 있을 때 화면이 다시 보이면 중개 서버에 새로 붙는다. 붙어 있는 친구와는 기기끼리 이어져 있어 그대로 둔다
  let hiddenAt = 0;
  function back() {
    if (document.hidden) { hiddenAt = performance.now(); return; }
    if (closed || !hiddenAt || performance.now() - hiddenAt < 2000 || [...guests.values()].some(g => g.conn.open)) return;
    hiddenAt = 0; tries = 0; given = null;
    const old = peer; peer = null; if (old && !old.destroyed) old.destroy();
    set('opening');
    clearTimeout(openT); openT = setTimeout(() => { if (room.state !== 'open') set('failed', whyOf()); }, OPEN_LIMIT_MS);
    setTimeout(() => { if (!closed && !peer) start(); }, 500);
  }
  document.addEventListener('visibilitychange', back);
  addEventListener('pagehide', close);
  openT = setTimeout(() => { if (room.state !== 'open') set('failed', whyOf()); }, patient ? 90000 : OPEN_LIMIT_MS);
  start();
  return room;
}

// 방에 들어가기
// onClaim(peer): 방이 없어 내가 방 번호를 쥐었다 → 방을 연다
export function joinRoom({ code, id, no, onChange, onMessage, onClaim }) {
  let peer = null, conn = null, closed = false, knockT = null, joinStart = 0, noRoom = false, heard = 0, openT = null, claiming = false, lastClaim = 0;
  const room = { host: false, code, state: 'opening', why: '', lobby: null, send, close };
  const set = (state, why = '') => { if (room.state === 'closed' || room.state === 'failed') return; room.state = state; room.why = why; onChange?.(); };
  function send(m) { if (conn && conn.open && room.state === 'open') conn.send(pack(m)); }

  function onData(c, s) {
    if (closed || c !== conn) return;
    const m = unpack(s);
    if (!m) return;
    heard = performance.now();
    if (m.t === 'welcome') { clearTimeout(knockT); set('open'); }
    else if (m.t === 'no') fail(m.why);
    else if (m.t === 'ping') send({ t: 'pong', ts: m.ts });
    else if (m.t === 'bye') end();
    else { if (m.t === 'lobby') room.lobby = m.lobby; onMessage?.(m); }
  }
  // 방 만든 사람이 링크를 보내느라 카톡에 가 있으면 그 폰의 게임은 멈춰 있어 답이 없다 → 돌아올 때까지 3초마다 다시 두드린다
  function knock() {
    if (closed || room.state === 'open') return;
    const pc = conn && conn.peerConnection, answered = !!(pc && pc.remoteDescription);
    if (performance.now() - joinStart > JOIN_LIMIT_MS) return fail(!answered && noRoom ? 'no-room' : 'unreachable');
    if (!answered && onClaim && performance.now() - lastClaim > CLAIM_MS) claim();   // 연 사람이 사라졌으면 중개 서버가 방 번호를 풀어 준다
    if (!answered && !peer.disconnected) {
      const old = conn, c = conn = peer.connect(PREFIX + code, { serialization: 'raw' });
      if (old) old.close();
      c.on('open', () => c.send(pack({ t: 'join', id, v: VERSION, no })));
      c.on('data', s => onData(c, s));
      c.on('close', () => { if (c === conn && room.state === 'open') end(); });
      c.on('error', () => {});
    }
    knockT = setTimeout(knock, KNOCK_MS);
  }
  // 방 번호를 쥐어 본다. 누가 쥐고 있으면(방이 살아 있으면) 실패하고 계속 두드린다
  function claim() {
    if (claiming || closed) return;
    claiming = true; lastClaim = performance.now();
    const c = new window.Peer(PREFIX + code, { config: ICE });
    c.on('open', () => {
      claiming = false;
      if (closed || room.state === 'open') return c.destroy();
      closed = true; clearTimeout(knockT); clearTimeout(openT); clearInterval(watch); removeEventListener('pagehide', close);
      const p = peer; setTimeout(() => p && !p.destroyed && p.destroy(), 300);
      onClaim(c);
    });
    c.on('error', () => { claiming = false; if (!c.destroyed) c.destroy(); });
  }
  const watch = setInterval(() => { if (room.state === 'open' && performance.now() - heard > QUIET_MS) end(); }, 1000);
  function fail(why) { if (closed) return; set('failed', why); shut(); }
  function end() { if (closed) return; set('closed'); shut(); }
  function shut() { closed = true; clearTimeout(knockT); clearTimeout(openT); clearInterval(watch); removeEventListener('pagehide', close); const p = peer; setTimeout(() => p && !p.destroyed && p.destroy(), 300); }
  function close() { if (closed) return; if (conn && conn.open) conn.send(pack({ t: 'bye' })); room.state = 'closed'; shut(); }

  const p = peer = new window.Peer({ config: ICE });
  p.on('open', () => { clearTimeout(openT); if (!joinStart) { joinStart = performance.now(); set('joining'); knock(); } });
  p.on('disconnected', () => setTimeout(() => { if (p === peer && !closed && !p.destroyed && p.disconnected) p.reconnect(); }, 800));
  p.on('error', e => {
    if (closed) return;
    if (e.type === 'peer-unavailable') { noRoom = true; if (room.state !== 'open') { set('joining', 'no-room'); if (onClaim) claim(); } }
    else if (room.state !== 'open') fail(whyOf(e.type));
  });
  addEventListener('pagehide', close);
  openT = setTimeout(() => { if (!(peer && peer.open)) fail(whyOf()); }, OPEN_LIMIT_MS);
  return room;
}
