// 난이도. flip 은 카드를 내기까지의 시간 범위(초), react 는 맞는 종을 알아채는 시간의 평균과 편차,
// miss 는 알아채지 못할 확률, fake 는 4벌·6벌에 속아 잘못 칠 확률.
// 상대가 여럿이어도 탁자 전체에서 한 번만 뽑으므로, 상대 수가 늘어도 종 다툼의 빠르기는 같다.
export const LEVELS = [
  { name: '유스',   flip: [1.7, 2.1], react: [1.60, 0.30], miss: 0.30, fake: 0.05 },
  { name: '2군',    flip: [1.4, 1.8], react: [1.25, 0.25], miss: 0.20, fake: 0.04 },
  { name: '1군',    flip: [1.1, 1.5], react: [0.88, 0.22], miss: 0.10, fake: 0.03 },
  { name: '에이스', flip: [0.8, 1.1], react: [0.56, 0.10], miss: 0.03, fake: 0.02 },
  { name: '레전드', flip: [0.65, 0.9], react: [0.43, 0.06], miss: 0.01, fake: 0.015 },
];

const MIN_REACT = 0.3;

export function flipDelay(tune, rand) {
  const [lo, hi] = tune.flip;
  return lo + (hi - lo) * rand();
}

// 정규분포에서 뽑은 반응 시간. 사람이 따라갈 수 없을 만큼 빠른 값은 막는다
export function reactTime(tune, rand) {
  const [mean, sd] = tune.react;
  const gauss = Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  return Math.max(MIN_REACT, mean + sd * gauss);
}
