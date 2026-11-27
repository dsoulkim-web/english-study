# 웹앱 게시 · 로그인 · 주간 메일 설정

앱 코드는 모두 준비되어 있습니다. 아래 세 가지는 계정 소유자만 할 수 있는 설정이라 직접 해 주셔야 합니다.
모두 무료 플랜으로 충분합니다.

## 1. 웹앱으로 게시 (GitHub Pages, 약 2분)

1. GitHub 저장소 → **Settings → Pages**
2. Source: **Deploy from a branch**, Branch: **claude/project-thread-xa3dz8**, 폴더 **/(root)** → Save
3. 1~2분 뒤 `https://dsoulkim-web.github.io/english-study/` 에서 열립니다.

- 비공개 저장소는 GitHub 유료 플랜에서만 Pages를 켤 수 있습니다. 무료 계정이면 저장소를 공개(Settings → General → Change visibility)로 바꿔야 합니다. 코드에는 비밀 정보가 없습니다.
- 휴대폰에서 주소를 연 뒤 "홈 화면에 추가"를 누르면 앱처럼 설치됩니다. 한 번 열면 인터넷이 없어도 열립니다.

## 2. 로그인과 기록 저장 (Firebase, 약 10분)

1. https://console.firebase.google.com 에서 **프로젝트 추가** (Google 애널리틱스는 꺼도 됩니다)
2. **빌드 → Authentication → 시작하기 → 로그인 방법 → Google** 사용 설정
3. Authentication → **설정 → 승인된 도메인**에 `dsoulkim-web.github.io` 추가
4. **빌드 → Firestore Database → 데이터베이스 만들기** (위치: asia-northeast3 서울, 프로덕션 모드)
5. Firestore → **규칙** 탭에 저장소의 `firestore.rules` 내용을 붙여 넣고 게시
6. **프로젝트 설정(톱니바퀴) → 일반 → 내 앱 → 웹(</>)** 으로 앱 등록 → 나오는 `firebaseConfig` 의 `apiKey`, `authDomain`, `projectId`, `appId` 를 `js/firebase-config.js` 에 넣습니다.
   (이 값들은 공개되어도 되는 식별자입니다. 값을 알려 주시면 대신 넣어 드릴 수도 있습니다.)

이후 학생들은 앱의 **📊 기록** 탭에서 Google 계정으로 로그인합니다. 기록은 `users/{학생 ID}` 문서에 저장되고, 학생은 자기 기록만 읽고 쓸 수 있습니다.

## 3. 주간 결과 메일 (GitHub Actions, 약 5분)

매주 월요일 오전 9시(한국 시간)에 지난주(월~일) 학생별 학습량, 정답률, 주간 시험 점수, 틀린 단어를 메일로 보냅니다.

GitHub 저장소 → **Settings → Secrets and variables → Actions → New repository secret** 에 네 개를 추가합니다.

| 이름 | 값 |
| --- | --- |
| `FIREBASE_SERVICE_ACCOUNT` | Firebase 프로젝트 설정 → 서비스 계정 → **새 비공개 키 생성**으로 받은 JSON 파일 내용 전체 |
| `GMAIL_USER` | 메일을 보낼 Gmail 주소 |
| `GMAIL_APP_PASSWORD` | 그 Google 계정의 **앱 비밀번호** 16자리 (https://myaccount.google.com/apppasswords, 2단계 인증 필요) |
| `REPORT_TO` | 보고서를 받을 주소 (쉼표로 여러 개 가능) |

설정 후 **Actions → 주간 학습 보고 메일 → Run workflow** 를 누르면 바로 한 번 보내 볼 수 있습니다.
비밀 값은 저장소 코드에 들어가지 않습니다.
