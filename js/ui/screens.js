// 탁자 위를 덮는 화면: 첫 화면, 선수 고르기, 설명, 일시정지, 결과, 온라인 방.
import { PLAYERS, playerOf } from '../data/players.js';
import { LEVELS } from '../sim/ai.js';
import { drawFace, FACE_W, FACE_H } from '../render/card-art.js';

const photo = no => `img/card/${no}.jpg`;

// 걸린 시간. 초를 먼저 반올림해야 '2분 60초'가 나오지 않는다
export function playTime(seconds) {
  const total = Math.round(seconds), min = Math.floor(total / 60), sec = total % 60;
  return min ? `${min}분 ${sec}초` : `${sec}초`;
}
const GROUPS = [['FW', '공격수'], ['MF', '미드필더'], ['DF', '수비수'], ['GK', '골키퍼']];

export function createScreens(overlay) {
  const show = html => { overlay.innerHTML = html; return overlay.firstElementChild; };
  const on = (root, selector, fn) => root.querySelectorAll(selector).forEach(el => el.addEventListener('click', e => { e.stopPropagation(); fn(el); }));

  // 첫 화면. state.opps(같이 할 선수)와 state.level 을 고친 뒤 onChange 를 부른다
  function menu(state, { onChange, onStart, onOnline }) {
    const seats = [0, 1, 2].map(i => {
      const p = playerOf(state.opps[i]);
      if (!p) return `<button class="seat empty" data-slot="${i}"><i>+</i>선수 추가</button>`;
      const drop = state.opps.length > 1 ? `<span class="drop" role="button" aria-label="${p.name} 빼기" data-drop="${i}">×</span>` : '';
      return `<button class="seat" data-slot="${i}"><img src="${photo(p.no)}" alt="">${drop}<span><small>${p.no}</small>${p.name}</span></button>`;
    }).join('');
    const levels = LEVELS.map((l, i) => `<button data-level="${i}" aria-pressed="${i === state.level}">${l.name}</button>`).join('');
    const root = show(`<div class="menu">
      <div class="head"><p class="logo"><span>UHDFC</span>FIVE BELL</p><p class="say">같은 유니폼이 딱 5벌이면 종!</p></div>
      <div class="panel">
        <h2>같이 할 선수</h2><div class="seats">${seats}</div>
        <h2>난이도</h2><div class="levels">${levels}</div>
        <button class="go">게임 시작</button>
        <button class="plain online">친구와 온라인</button>
        <p class="keys">스페이스바로 종, 엔터로 카드 내기</p>
      </div></div>`);
    on(root, '[data-drop]', el => { state.opps.splice(Number(el.dataset.drop), 1); onChange(); });
    on(root, '[data-slot]', el => {
      const slot = Math.min(Number(el.dataset.slot), state.opps.length);
      picker({ title: '같이 할 선수 고르기', taken: state.opps.filter((_, i) => i !== slot), onPick: no => { state.opps[slot] = no; onChange(); }, onClose: onChange });
    });
    on(root, '[data-level]', el => { state.level = Number(el.dataset.level); onChange(); });
    on(root, '.go', onStart);
    on(root, '.online', onOnline);
  }

  // 선수 하나를 고른다. taken 에 든 선수(이미 앉은 선수)는 고를 수 없다
  function picker({ title, taken: list, onPick, onClose }) {
    const taken = new Set(list);
    const groups = GROUPS.map(([pos, title]) => `<p class="group">${title}</p><div class="grid">${PLAYERS.filter(p => p.pos === pos).map(p =>
      `<button class="pick" data-no="${p.no}" ${taken.has(p.no) ? 'disabled' : ''}><img src="${photo(p.no)}" alt="" loading="lazy"><small>${p.no}</small>${p.name}</button>`).join('')}</div>`).join('');
    const root = show(`<div class="dim"><div class="sheet">
      <header><h1>${title}</h1><button class="close" aria-label="닫기">×</button></header>
      <div class="body">${groups}</div></div></div>`);
    on(root, '.close', onClose);
    // 누른 선수는 바로 표시한다. 사진을 받는 동안 탭이 안 먹은 것처럼 보이지 않게
    on(root, '.pick', el => { root.querySelectorAll('.pick.picked').forEach(p => p.classList.remove('picked')); el.classList.add('picked'); onPick(Number(el.dataset.no)); });
  }

  // 처음 한 번 보여 주는 규칙
  function how(onDone) {
    const root = show(`<div class="dim"><div class="sheet">
      <header><h1>이렇게 해요</h1></header>
      <div class="body how">
        <div class="sum"><canvas data-card="0,2"></canvas>+<canvas data-card="0,3"></canvas>=<strong>5</strong></div>
        <ol>
          <li>차례가 오면 내 더미를 눌러 카드를 한 장 내요.</li>
          <li>펼쳐진 카드에서 같은 유니폼이 딱 5벌이면 종을 눌러요. 먼저 친 사람이 펼쳐진 카드를 모두 가져가요.</li>
          <li>잘못 치면 다른 사람에게 카드를 한 장씩 줘요.</li>
          <li>카드가 떨어지면 탈락이에요.</li>
        </ol>
        <button class="go">시작</button>
      </div></div></div>`);
    root.querySelectorAll('canvas').forEach(c => {
      const [k, n] = c.dataset.card.split(',').map(Number);
      c.width = FACE_W; c.height = FACE_H;
      drawFace(c.getContext('2d'), k, n);
    });
    on(root, '.go', onDone);
  }

  // online: 온라인 판은 멈추지 않는다(다른 사람은 계속한다). 나가기만 고른다
  function pause({ onResume, onQuit, online = false }) {
    const root = show(`<div class="dim"><div class="sheet">
      <header><h1>${online ? '메뉴' : '잠깐 멈춤'}</h1></header>
      <div class="body">${online ? '<p class="msg">온라인 판은 멈추지 않아요. 나가면 내 자리는 AI가 이어서 해요.</p>' : ''}<button class="go">계속하기</button><div class="row" style="grid-template-columns:1fr"><button class="plain">${online ? '방에서 나가기' : '처음으로'}</button></div></div>
      </div></div>`);
    on(root, '.go', onResume);
    on(root, '.plain', onQuit);
  }

  // 결과. m 은 끝난 판, seconds 는 걸린 시간. online 은 'host'(방 만든 사람) 또는 'guest'(친구)
  function result(m, seconds, { onAgain, onMenu, onShare, online = '' }) {
    const place = m.ranks.indexOf(0) + 1, won = place === 1;
    const rows = m.ranks.map((seat, i) => {
      const s = m.seats[seat], p = playerOf(s.no);
      const face = seat === 0 ? '<i>나</i>' : `<img src="${photo(p.no)}" alt="">`;
      const who = online && seat && s.kind === 'ai' ? '<small class="ai">AI</small>' : '';
      return `<li class="${seat === 0 ? 'me' : ''}"><em>${i + 1}</em>${face}${seat === 0 ? '나' : p.name}${who}<span>${s.out ? '탈락' : s.deck.length + '장'}</span></li>`;
    }).join('');
    const buttons = online === 'guest'
      ? `<p class="msg">방장이 다시 시작하면 바로 이어져요.</p><div class="row"><button class="plain" data-act="menu">방에서 나가기</button><button class="plain" data-act="share">공유</button></div>`
      : `<button class="go">다시 하기</button>
      <div class="row"><button class="plain" data-act="menu">${online ? '방으로' : '선수 바꾸기'}</button><button class="plain" data-act="share">공유</button></div>`;
    const react = m.stats.react.length ? (m.stats.react.reduce((a, b) => a + b, 0) / m.stats.react.length).toFixed(2) + '초' : '-';
    const root = show(`<div class="dim"><div class="sheet"><div class="body result" style="padding-top:20px">
      <p class="place ${won ? 'win ko' : ''}">${won ? '승리' : place + '등'}</p>
      <p class="sub">${LEVELS[m.level].name}, ${playTime(seconds)}</p>
      <ol class="ranks">${rows}</ol>
      <div class="stats"><div><b>${m.stats.bells}번</b>먼저 친 종</div><div><b>${react}</b>평균 반응</div><div><b>${m.stats.wrong}번</b>잘못 친 종</div></div>
      ${buttons}
      <p class="copied" aria-live="polite"></p>
    </div></div></div>`);
    on(root, '.go', onAgain);
    on(root, '[data-act="menu"]', onMenu);
    on(root, '[data-act="share"]', () => onShare(text => { root.querySelector('.copied').textContent = text; }));
  }

  // 알림 한 장(방에 못 들어갔거나 방이 닫혔을 때)
  function notice(title, text, onOk) {
    const root = show(`<div class="dim"><div class="sheet"><header><h1>${title}</h1></header>
      <div class="body"><p class="msg">${text}</p><button class="go">확인</button></div></div></div>`);
    on(root, '.go', onOk);
  }

  // 온라인 방. v = { host, me, lobby, status, invite, canStart, max, levels } 와 손길(on*)
  function lobby(v, { onMine, onAi, onDropAi, onLevel, onStart, onReady, onCopy, onShare, onLeave }) {
    const L = v.lobby;
    const card = (no, label, attrs, cls = '', drop = '') => {
      const p = playerOf(no);
      return `<button class="seat ${cls}" ${attrs}><img src="${photo(no)}" alt="">${drop}<span><small>${no}</small>${p.name}</span><b class="who">${label}</b></button>`;
    };
    const slots = [], me = L?.people.find(p => p.id === v.me);
    if (L) {
      // 사람은 고른 선수 이름과 준비 상태만. 방장은 시작 버튼이 준비 대신이다
      L.people.forEach((p, i) => {
        const state = i === 0 ? '방장' : p.ready ? '준비 완료' : '준비 중', mine = p.id === v.me;
        slots.push(card(p.no, mine ? `나 · ${state}` : state, mine ? 'data-mine' : 'disabled', `${mine ? 'mine' : ''} ${i === 0 || p.ready ? 'ready' : ''}`));
      });
      L.ais.forEach((no, i) => slots.push(card(no, 'AI', v.host ? `data-ai="${i}"` : 'disabled', 'ai', v.host && L.people.length + L.ais.length > 2 ? `<span class="drop" role="button" aria-label="AI 빼기" data-drop="${i}">×</span>` : '')));
      while (slots.length < v.max) slots.push(v.host ? '<button class="seat empty" data-add><i>+</i>AI 추가</button>' : '<div class="seat empty"><i>·</i>빈자리</div>');
    }
    const level = L ? (v.host ? `<div class="levels">${v.levels.map((name, i) => `<button data-level="${i}" aria-pressed="${i === L.level}">${name}</button>`).join('')}</div>` : `<p class="msg">AI 난이도: ${v.levels[L.level]}</p>`) : '';
    const invite = v.invite ? `<div class="invite"><p class="msg">보낸 링크를 이 폰에서 다시 눌러도 이 방으로 돌아와요. 최대 ${v.max}명, 빈자리는 AI가 채워요.</p>
      <div class="row"><button class="plain" data-act="copy">초대 링크 복사</button>${navigator.share ? '<button class="plain" data-act="share">공유하기</button>' : ''}</div>
      <input class="invite-link" readonly hidden value="${v.invite}" aria-label="초대 링크"></div>` : '';
    const action = !L ? '' : v.host ? `<button class="go" data-act="start" ${v.canStart ? '' : 'disabled'}>게임 시작</button>`
      : `<button class="${me?.ready ? 'plain' : 'go'}" data-act="ready">${me?.ready ? '준비 취소' : '준비'}</button>`;
    const root = show(`<div class="dim"><div class="sheet lobby">
      <header><h1>${v.host ? '온라인 방' : '친구의 방'}</h1><button class="close" aria-label="방에서 나가기">×</button></header>
      <div class="body">
        <p class="status" aria-live="polite">${v.status}</p>
        ${L ? `<h2>참가 <small>${L.people.length}/${L.people.length + L.ais.length}명</small></h2><div class="seats four">${slots.join('')}</div>` : ''}
        ${level}${invite}${action}
        ${L ? '<p class="keys">내 선수를 눌러 바꿀 수 있어요.</p>' : ''}
      </div></div></div>`);
    on(root, '[data-mine]', onMine);
    on(root, '[data-drop]', el => onDropAi(Number(el.dataset.drop)));
    on(root, '[data-ai]', el => onAi(Number(el.dataset.ai)));
    on(root, '[data-add]', () => onAi(-1));
    on(root, '[data-level]', el => onLevel(Number(el.dataset.level)));
    on(root, '[data-act="start"]', onStart);
    on(root, '[data-act="ready"]', onReady);
    on(root, '.close', onLeave);
    on(root, '[data-act="copy"]', async el => {
      const field = root.querySelector('.invite-link');
      try { await navigator.clipboard.writeText(v.invite); el.textContent = '복사했어요'; }
      catch { field.hidden = false; field.focus(); field.select(); el.textContent = '아래 주소를 복사해 주세요'; }   // 카톡 안 브라우저처럼 복사가 막힌 곳
      onCopy?.();
    });
    on(root, '[data-act="share"]', onShare);
  }

  return { menu, how, pause, result, picker, notice, lobby, clear: () => { overlay.innerHTML = ''; } };
}
