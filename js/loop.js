// 화면 주사율에 맞춰 도는 루프.

// 탭을 숨겼다 돌아오면 한 프레임이 몇 초가 된다. 그 시간을 그대로 흘리면 판이 건너뛰므로 막는다
export function clampDt(ms) {
  return Math.min(0.1, Math.max(0, ms / 1000));
}

export function createLoop(tick) {
  let last = 0, id = 0;
  const frame = now => {
    id = requestAnimationFrame(frame);
    tick(clampDt(now - last));
    last = now;
  };
  return {
    start() { if (!id) { last = performance.now(); id = requestAnimationFrame(frame); } },
    stop() { cancelAnimationFrame(id); id = 0; },
  };
}
