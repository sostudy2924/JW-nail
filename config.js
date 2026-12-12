// Firebase 웹 앱 설정값 (공개돼도 괜찮은 값이에요. 보안은 firestore.rules 가 지켜요)
export const firebaseConfig = {
  apiKey: "AIzaSyCDq66jV7Tmyw9wGa6UVi0FMw9nDZzVKLM",
  authDomain: "jw-nail.firebaseapp.com",
  projectId: "jw-nail",
  storageBucket: "jw-nail.firebasestorage.app",
  messagingSenderId: "898820450066",
  appId: "1:898820450066:web:9df2925979e6f47f2eb5cb"
};

// 예약 관리에 로그인할 이메일. firestore.rules 안의 이메일과 똑같이 적어주세요.
export const ADMIN_EMAIL = "choijiwoo4225@gmail.com";

// 예약금(계좌 입금). 계좌는 직접 채워주세요. 비워두면 "가게에서 따로 안내"로 표시돼요.
// tossLink / kakaoLink: 토스·카카오페이 송금 링크(https://로 시작). 없으면 비워두세요.
export const DEPOSIT = {
  amount: 10000,
  bank: "토스뱅크",
  account: "1002-5079-1870",
  holder: "ㅊㅈㅇ",
  cardLink: "",  // 카드 결제 링크(페이앱라이트 등, 예약금 금액으로 만든 링크)
  tossLink: "",
  kakaoLink: ""
};

// 맨 위 로고 모양: "frame"(가격표 액자) 또는 "minimal"(미니멀)
export const HERO = "minimal";
