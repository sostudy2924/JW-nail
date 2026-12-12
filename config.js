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
export const ADMIN_EMAIL = "cjw2195@naver.com";
