# 웹앱 게시 · 주간 메일 설정

로그인 없이 한 기기에서 공부하고, 기록은 그 기기(브라우저)에 저장됩니다.
아래 두 가지만 설정하면 됩니다. 모두 무료입니다.

## 1. 웹앱으로 게시 (GitHub Pages, 약 2분)

1. GitHub 저장소 → **Settings → Pages**
2. Source: **Deploy from a branch**, Branch: **claude/project-thread-xa3dz8**, 폴더 **/(root)** → Save
3. 1~2분 뒤 `https://dsoulkim-web.github.io/english-study/` 에서 열립니다.

- 비공개 저장소는 GitHub 유료 플랜에서만 Pages를 켤 수 있습니다. 무료 계정이면 저장소를 공개(Settings → General → Change visibility)로 바꿔야 합니다. 코드에는 비밀 정보가 없습니다.
- 공부할 휴대폰에서 주소를 열고 "홈 화면에 추가"를 누르면 앱처럼 쓸 수 있습니다. 기록은 그 기기의 브라우저에 저장되므로 같은 기기, 같은 브라우저로 계속 공부하세요.

## 2. 주간 결과 메일 (EmailJS, 약 5분)

한 주(월~일)가 끝난 뒤 앱을 처음 열면, 지난주 공부한 날, 새로 배운 단어, 푼 문제, 정답률, 주간 시험 점수, 틀린 단어를 메일로 보냅니다.
앱을 며칠 안 열었다면 다음에 열 때 밀린 주(최대 4주)를 보냅니다. 같은 주는 두 번 보내지 않습니다.

1. https://www.emailjs.com 에 가입합니다 (무료 플랜: 한 달 200통).
2. **Email Services → Add New Service → Gmail** → 메일을 보낼 Google 계정을 연결 → 저장.
   나오는 **Service ID** (예: `service_abc123`)를 적어 둡니다.
3. **Email Templates → Create New Template**
   - **To Email**: 보고서를 받을 주소
   - **Subject**: `{{subject}}`
   - **Content**: 편집기 오른쪽 위 **Edit Content → Code Editor**로 바꾼 뒤 내용을 모두 지우고 `{{{report_html}}}` 한 줄만 넣습니다 (중괄호 세 개).
   - 저장한 뒤 **Template ID** (예: `template_xyz789`)를 적어 둡니다.
4. **Account → General** 의 **Public Key** 를 적어 둡니다.
5. 세 값을 `js/email-config.js` 에 넣습니다. (값을 알려 주시면 대신 넣어 드립니다. 세 값은 브라우저에서 쓰도록 만들어진 공개용 값입니다.)
6. (선택) EmailJS **Account → Security → Allowed origins** 에 `https://dsoulkim-web.github.io` 를 넣으면 다른 사이트에서 이 키를 쓰지 못합니다.

설정 후 앱의 **📊 기록** 탭에서 학생 이름을 넣고 **이번 주 결과 지금 보내 보기**를 누르면 바로 시험 메일이 갑니다.

참고: claude.ai 아티팩트 화면에서는 보안 정책 때문에 메일이 나가지 않습니다. GitHub Pages 주소에서 쓰세요.
