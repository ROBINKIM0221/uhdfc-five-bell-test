// 경기 중 화면 위에 얹는 글자: 선수 이름표(등번호·이름·남은 카드), 위쪽 버튼, 잠깐 뜨는 알림.
import { AUTO_FLIP } from '../sim/match.js';

const EDGE = 6;   // 이름표가 화면 가장자리에서 떨어지는 최소 거리

export function createHud(root, { onPause, onSound }) {
  let tags = [], hintEl = null, soundBtn = null, banners = null;

  // people[자리] = { name, no, friend } 로 이름표를 새로 만든다. 0번은 나, friend 는 온라인으로 들어온 사람
  function build(people, soundOn) {
    root.innerHTML = `<div class="top"><button class="round" aria-label="일시정지">Ⅱ</button><button class="round sound" aria-label="소리">♪</button></div><div class="banners"></div>`;
    root.querySelector('.round').addEventListener('click', onPause);
    soundBtn = root.querySelector('.sound');
    soundBtn.addEventListener('click', onSound);
    banners = root.querySelector('.banners');
    setSound(soundOn);
    tags = people.map(({ name, no, friend }, i) => {
      const el = document.createElement('div');
      el.className = i ? 'tag' : 'tag me';
      el.innerHTML = `<i class="badge"></i><span class="name"></span><span class="count"><i class="pack"></i><b></b></span>${i ? '' : '<div class="timer" hidden><i></i></div>'}`;
      el.querySelector('.badge').textContent = i ? no : '나';
      el.querySelector('.name').textContent = i ? name : '내 카드';
      if (friend) el.querySelector('.name').insertAdjacentHTML('afterend', '<em class="friend">친구</em>');
      root.append(el);
      return { el, count: el.querySelector('b'), timer: el.querySelector('.timer'), shown: -1, state: '', w: 0, h: 0 };
    });
    hintEl = null;
    root.hidden = false;
  }

  function setSound(value) { soundBtn?.classList.toggle('off', !value); }

  // 매 프레임: 이름표를 머리 위로 옮기고 카드 수·차례·탈락을 맞춘다
  function update(m, anchors, shown) {
    const playing = m.phase === 'play', width = root.clientWidth;
    tags.forEach((t, i) => {
      const n = shown(i);
      if (n !== t.shown) {
        if (t.shown >= 0) { t.el.classList.remove('bump'); void t.el.offsetWidth; t.el.classList.add('bump'); }
        t.shown = n; t.count.textContent = n; t.w = 0;
      }
      const state = m.seats[i].out ? 'out' : playing && m.turn === i && m.lock <= 0 ? 'turn' : '';
      if (state !== t.state) {
        t.state = state;
        t.el.classList.toggle('out', state === 'out'); t.el.classList.toggle('turn', state === 'turn');
        if (state === 'out') t.count.textContent = '탈락';
        t.w = 0;
      }
      if (!t.w) { t.w = t.el.offsetWidth; t.h = t.el.offsetHeight; }
      // 상대는 머리 위, 나는 내 펼친 카드 바로 아래. 가로는 가운데에 두되 화면 밖으로 나가지 않게 안쪽으로 붙인다
      const [ax, ay] = anchors[i];
      const x = Math.min(Math.max(ax - t.w / 2, EDGE), width - t.w - EDGE);
      const y = i ? ay - t.h - 4 : ay;
      t.el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      if (t.timer) {
        t.timer.hidden = state !== 'turn';
        if (state === 'turn') t.timer.firstChild.style.transform = `scaleX(${Math.max(0, m.auto / AUTO_FLIP)})`;
      }
    });
  }

  function pop(parent, className, text, life, x, y) {
    const el = document.createElement('div');
    el.className = className; el.textContent = text;
    if (x !== undefined) { el.style.left = x + 'px'; el.style.top = y + 'px'; }
    parent.append(el);
    if (life) setTimeout(() => el.remove(), life);
    return el;
  }

  return {
    build, update, setSound,
    note: (text, x, y, bad) => pop(root, 'note' + (bad ? ' bad' : ''), text, 1150, x, y),
    // 알림 띠는 겹치지 않게 차례로 아래에 쌓인다
    banner: text => pop(banners ?? root, 'banner', text, 2300),
    big: (text, lose) => pop(root, 'big' + (lose ? ' lose' : ''), text, 0),
    hint(text) {
      if (!text) { hintEl?.remove(); hintEl = null; return; }
      if (!hintEl) hintEl = pop(root, 'hint', text, 0);
      else if (hintEl.textContent !== text) hintEl.textContent = text;
    },
    hide() { root.hidden = true; root.innerHTML = ''; tags = []; hintEl = null; banners = null; },
  };
}
