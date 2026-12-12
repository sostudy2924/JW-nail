# Jw nail 예약 사이트 (GitHub Pages + Firebase)

손님은 로그인 없이 링크로 예약하고, 관리자는 비밀번호로 예약 관리에 들어가는 사이트예요.
모두 무료 요금제(Firebase Spark)로 돌아가요. 결제 카드 등록은 필요 없어요.

## 파일
| 파일 | 하는 일 |
|---|---|
| index.html | 화면 |
| app.js | 예약·취소·관리 기능 |
| config.js | **직접 채울 곳** (Firebase 설정값, 관리자 이메일) |
| firestore.rules | 데이터 보안 규칙 (Firebase 콘솔에 붙여넣기) |
| menu.jpg | 가격표 사진 |

## 1. Firebase 만들기 (약 10분)
1. https://console.firebase.google.com 에서 **프로젝트 추가** (Google 애널리틱스는 꺼도 돼요)
2. 왼쪽 **빌드 > Firestore Database > 데이터베이스 만들기**
   - 위치: `asia-northeast3 (서울)`
   - **프로덕션 모드**로 시작
3. Firestore의 **규칙** 탭에 `firestore.rules` 내용을 통째로 붙여넣기
   - 맨 위 `admin@example.com` 을 내 관리자 이메일로 바꾸고 **게시**
4. **빌드 > Authentication > 시작하기 > 이메일/비밀번호** 사용 설정
   - **사용자** 탭 > 사용자 추가: 관리자 이메일 + 관리 비밀번호(6자 이상)
5. **프로젝트 설정(톱니바퀴) > 내 앱 > 웹(</>)** 앱 추가
   - 나오는 `firebaseConfig` 값을 `config.js` 에 붙여넣기
   - `ADMIN_EMAIL` 도 4번에서 만든 이메일로 바꾸기

## 2. GitHub Pages에 올리기
1. GitHub에서 새 저장소 만들기 (예: `jw-nail`, Public)
2. **Add file > Upload files** 로 이 폴더의 파일 5개를 올리기
3. 저장소 **Settings > Pages** > Branch: `main` / `(root)` > Save
4. 1~2분 뒤 `https://내아이디.github.io/jw-nail/` 주소가 생겨요
5. Firebase **Authentication > 설정 > 승인된 도메인**에 `내아이디.github.io` 추가

## 사용법
- 손님: 링크로 들어와서 예약. 예약번호가 나오니 캡처해 두라고 안내해 주세요.
  같은 기기에서는 "내 예약"에 자동으로 보이고, 다른 기기에서는 예약번호로 찾아요.
- 관리자: 맨 아래 작은 **예약 관리** 글씨 > 비밀번호 입력.
  예약자 명단, 사진, 취소, 블랙리스트(전화번호 기준), 휴무일을 관리해요.
- 비밀번호 변경: 로그인 창의 "비밀번호를 잊었어요" > 관리자 이메일로 온 메일에서 변경.

## 예약금
- `config.js` 의 `DEPOSIT` 에 예약금 금액, 은행, 계좌번호, 예금주를 직접 적어주세요.
  (토스·카카오페이 송금 링크가 있으면 `tossLink`, `kakaoLink` 에 https:// 주소로)
- 손님이 예약하면 **입금 대기** 상태가 되고, 예약금 결제창(시술 금액 · 예약금 · 현장 결제 금액 · 입금 계좌)이 떠요.
- 관리자가 예약 관리에서 **입금 확인**을 누르면 **예약 확정**으로 바뀌어요.

## 알아둘 점
- `config.js` 의 값은 공개돼도 괜찮아요. 보안은 `firestore.rules` 가 지켜요.
- 블랙리스트에 오른 번호로는 예약이 저장되지 않아요(서버 규칙에서 막혀요).
- 예약 시간은 `app.js` 의 `TIMES` 줄에서, 가격은 `SVC` · `OPT` · `LOC` 줄에서 바꿀 수 있어요.
