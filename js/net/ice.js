// 서로를 찾는 데 쓰는 서버(STUN)와, 기기끼리 바로 이어지지 않을 때(통신사 데이터 등) 사이에서 전달해 주는 중계 서버(TURN, Metered).
// 중계 접속 정보는 브라우저에 그대로 보이는 값이다: 중계 용도로만 쓰이고, 무료 한도를 넘으면 그달 중계만 멈춘다(요금 없음).
const USER = '80e8fdfd68b0fee504af72bd', PASS = 'ZuwrhyN9t3ItoKVZ';
const relay = urls => ({ urls, username: USER, credential: PASS });
export const ICE = {
  iceServers: [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun.relay.metered.ca:80'] },
    relay('turn:standard.relay.metered.ca:80'),
    relay('turn:standard.relay.metered.ca:80?transport=tcp'),
    relay('turn:standard.relay.metered.ca:443'),
    relay('turns:standard.relay.metered.ca:443?transport=tcp'),
  ],
};
