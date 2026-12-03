// 효과음. 소리 파일 없이 Web Audio 로 합성한다.

// 이름 → 음 목록. 음 하나: [시작(초), 파형, 주파수, 길이, 크기, 끝 주파수(없으면 그대로)]
const RECIPES = {
  tap: [[0, 'triangle', 620, 0.05, 0.12]],
  flip: [[0, 'noise', 2400, 0.07, 0.16], [0.02, 'triangle', 300, 0.05, 0.08, 180]],
  // 종: 기음과 어긋난 배음 몇 개가 길게 남는다
  bell: [[0, 'sine', 1568, 1.1, 0.34], [0, 'sine', 3140, 0.7, 0.16], [0, 'sine', 4712, 0.45, 0.09], [0, 'triangle', 784, 0.25, 0.12], [0, 'noise', 5200, 0.03, 0.2]],
  wrong: [[0, 'square', 196, 0.16, 0.13, 150], [0.17, 'square', 147, 0.28, 0.13, 98], [0, 'noise', 700, 0.05, 0.2]],
  take: [[0, 'noise', 1500, 0.22, 0.12], [0.05, 'triangle', 520, 0.08, 0.1, 880], [0.14, 'triangle', 700, 0.08, 0.1, 1175]],
  out: [[0, 'triangle', 392, 0.18, 0.16, 330], [0.2, 'triangle', 294, 0.36, 0.16, 196]],
  final: [[0, 'square', 523, 0.1, 0.1], [0.12, 'square', 659, 0.1, 0.1], [0.24, 'square', 784, 0.26, 0.1]],
  win: [[0, 'triangle', 523, 0.14, 0.2], [0.15, 'triangle', 659, 0.14, 0.2], [0.3, 'triangle', 784, 0.14, 0.2], [0.45, 'triangle', 1047, 0.5, 0.22], [0.45, 'sine', 1568, 0.5, 0.1]],
  lose: [[0, 'sawtooth', 311, 0.22, 0.1], [0.24, 'sawtooth', 294, 0.22, 0.1], [0.48, 'sawtooth', 277, 0.22, 0.1], [0.72, 'sawtooth', 262, 0.6, 0.1, 196]],
};

export function createSound() {
  let ctx = null, on = true, noise = null;

  function context() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const len = ctx.sampleRate * 0.4, data = (noise = ctx.createBuffer(1, len, ctx.sampleRate)).getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      // 아이폰 무음 스위치가 켜져 있어도 게임 소리는 낸다
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    }
    return ctx;
  }

  function note(c, [at, wave, freq, dur, vol, end]) {
    const t0 = c.currentTime + at, gain = c.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    gain.connect(c.destination);
    let src;
    if (wave === 'noise') {
      src = c.createBufferSource(); src.buffer = noise;
      const band = c.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = freq; band.Q.value = 0.9;
      src.connect(band); band.connect(gain);
    } else {
      src = c.createOscillator(); src.type = wave;
      src.frequency.setValueAtTime(freq, t0);
      if (end) src.frequency.exponentialRampToValueAtTime(end, t0 + dur);
      src.connect(gain);
    }
    src.start(t0); src.stop(t0 + dur + 0.02);
  }

  return {
    // 브라우저는 첫 입력 뒤에만 소리를 허락한다. 입력 처리 안에서 불러 준다
    unlock() { const c = context(); if (c && c.state !== 'running') c.resume(); },
    setOn(value) { on = value; },
    play(name) {
      const c = on && context();
      if (!c || c.state !== 'running') return;
      for (const n of RECIPES[name]) note(c, n);
    },
  };
}
