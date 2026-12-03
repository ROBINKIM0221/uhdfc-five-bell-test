// 카드에 그리는 유니폼 다섯 종류. 순서가 카드의 종류 번호(0~4)다.
// jersey 바탕, panel 옆판, shoulder 어깨 줄, collar 깃, cuff 소매 끝, sleeve 소매 전체, stripe 세로 줄무늬. label 은 카드 아래 글자.
// 어웨이와 포스는 둘 다 밝아서, 포스는 소매 전체를 남색으로 칠해 가른다.
export const CARD_KITS = [
  { id: 'home',   name: '홈',     label: 'HOME',  jersey: '#004098', panel: '#004098', shoulder: '#FFD21F', collar: '#FFD21F', cuff: '#FFD21F' },
  { id: 'away',   name: '어웨이', label: 'AWAY',  jersey: '#FFFFFF', panel: '#7CC4F0', shoulder: '#15234A', collar: '#15234A', cuff: '#7CC4F0' },
  { id: 'third',  name: '서드',   label: '3RD',   jersey: '#16213A', panel: '#16213A', shoulder: '#CDB57C', collar: '#CDB57C', cuff: '#CDB57C' },
  { id: 'fourth', name: '포스',   label: '4TH',   jersey: '#C3C9D3', panel: '#15234A', shoulder: '#C3C9D3', collar: '#15234A', cuff: '#15234A', sleeve: '#15234A' },
  { id: 'retro',  name: '레트로', label: 'RETRO', jersey: '#3A39A8', panel: '#3A39A8', shoulder: '#3A39A8', collar: '#B9D4E8', cuff: '#B9D4E8', stripe: '#0B1D63' },
];

// 탁자에 앉은 선수가 입는 옷: 필드 선수는 홈, 골키퍼는 골키퍼 유니폼
export const HOME = { jersey: '#004098', trim: '#FFD21F', number: '#FFD21F' };
export const KEEPER = { jersey: '#D7297F', trim: '#C9DD35', number: '#FFFFFF' };
export const kitOf = player => (player.pos === 'GK' ? KEEPER : HOME);
