# CODE ME Online Judge 인수인계

2026-12-09 기준. 이 파일이 있는 저장소 루트에서 작업한다. [README.md](README.md)는 실행 방법, [TASKS.md](TASKS.md)는 작업 이력이다. 인수 후 먼저 `git -c core.fsmonitor=false status --short --branch`와 `git diff --stat`으로 작업 트리를 확인한다. 인수 시점의 변경에는 커밋되지 않은 작업과 새 파일 `realtime.js`, `migrations/`가 포함돼 있다.

## 결정 사항 (선생님이 정함)

- **쓰임새.** 선생님이 파이썬 진도를 나간 뒤 1:1 수업에서 보너스로, 선생님 앞에서 학생이 스스로 푸는 연습용이다. 시험이 아니다.
- **브라우저 채점 그대로 둔다.** 모범 풀이·채점 입력이 브라우저로 내려가 정답을 엿보거나 결과를 조작할 수 있어도 상관없다. 서버 채점이나 모범 풀이 비공개는 하지 않으며 다시 문제로 꺼내지 않는다. 공개 GitHub 저장소와 Pages로 배포해도 된다.
- **레벨·계급·뱃지는 넣지 않는다.**
- **Codex와 Claude가 번갈아 작업한다.** 작업을 마치면 이 파일과 [TASKS.md](TASKS.md)를 최신으로 고친다.

## 현재 상태

- **문제 187개 구현 완료.** 파이썬 기초 123개와 알고리즘 I 64개를 모두 풀고 채점할 수 있다. 추가한 132개의 지문·예시·채점 입력은 카탈로그 제목을 바탕으로 작성했다. 알고리즘 II는 화면에 준비 중으로 표시된다. 표시 번호와 내부 `source`는 다를 수 있다. 기존 제출과 초안 연결을 위해 `과정 인덱스:source` 키를 유지한다.
- **제출 채점 팝업.** 제출하면 틀려도 모든 케이스를 돌리고, 팝업(채점 터미널)에 케이스마다 `1번 ✓ 통과 / 2번 ✗ 틀림`처럼 한 줄씩 채운다. 학생이 채점 과정을 볼 수 있게 케이스마다 0.6초씩 일부러 멈춘다. 줄을 누르면 입력·정답·나의 답·에러 줄이 펼쳐지고, 처음 틀린 케이스는 자동으로 펼친다. 팝업을 닫아도 결과 칸에 같은 표가 남는다. 시간 초과가 나면 남은 케이스는 건너뜀으로 표시한다(무한 반복이 케이스마다 3초씩 잡지 않게). 무작위 문제 2개는 50번 뽑기를 한 줄로 모으고 멈춤 없이 돌린다. 예시 실행은 예전처럼 팝업과 표 없이 결과만 보여 준다. [preview-local.html](preview-local.html)은 원래 팝업이 없어서 결과 칸에 같은 표를 실시간으로 채운다. 접힌 줄에도 `1번  [1,8,4]  → 8 2  ✗ 틀림`처럼 넣은 값과 나의 답이 보인다(길면 …로 줄임).
- **상단 메뉴.** 홈과 문제 목록에서는 과정 버튼(기초 123 / 알고리즘 I / II)을, 문제 풀이 화면에서는 같은 자리에 `← 이전 문제 / 문제 목록 ▾ / 다음 문제 →`를 보여 준다(문제 칸 안의 같은 버튼은 없앴다). `문제 목록 ▾`은 화면을 떠나지 않고 버튼 아래로 과정의 문제 목록(상태 배지·번호·제목)을 펼치며, 지금 문제를 강조해 가운데로 스크롤한다. 바깥 클릭·Esc로 닫히고, 맨 위 `전체 목록 보기`로 목록 화면에 간다(`problemMenu()`). 학생 관리·로그아웃은 항상 있다.
- **문제 화면.** 문제는 왼쪽, 코드와 결과는 오른쪽이다(좁은 화면에서는 문제가 위). 규칙(기초는 입력)과 출력은 왼쪽 초록 줄을 단 덩어리(`.spec`)로 나눈다. 샘플은 "1번 샘플"처럼 제목을 단 파란 카드(아다지오 블루 #4C74D2 계열)로 보여 준다. 코드 칸은 Enter 때 윗줄 들여쓰기를 잇고 `:` 뒤에서 4칸 더 들여쓰며, 줄 앞 공백의 Backspace는 4칸, Shift+Tab은 한 단계 내어쓰기다. `execCommand('insertText')`를 써서 Ctrl+Z가 된다.
- **로그인.** 2026-12-09부터 로그인·가입은 **이메일**(소문자로 받음)과 **4자 이상 비밀번호**로 한다(선생님 결정: 이메일 인증 없음, 비밀번호 문자 조건 없음). Supabase 최소 길이 6자를 맞추려고 [account.js](account.js)의 `secret()`이 `'codeme-judge:' + 비밀번호`의 SHA-256 hex를 보낸다. 이 방식을 바꾸면 모든 계정이 로그인하지 못하니 바꾸지 않는다. `profiles.login_id`에 이메일이 들어가고 선생님 화면에는 `이름 (이메일)`로 보인다(`who()`). 같은 이메일로 다시 가입하면 '이미 가입한 이메일이에요'가 뜬다. 학교에는 '학생 아님'(`NONE`, `schoolName()`)이 있다. Supabase는 Confirm email 꺼짐, Password requirements 없음으로 확인했다. 익명 RPC `taken_names`는 예전 아이디 방식 것이지만 keepalive가 쓰므로 남겨 둔다.
- **첫 화면과 마스코트.** 로그인 화면은 고양이 + '파이썬 좀 치냐? 드루와.'와 로그인 카드, 가입·대기 화면은 카드 하나를 가운데에 두고 고양이는 카드 왼쪽 바깥 위쪽에 앉힌다(좁은 화면에서는 카드 위). 둘 다 머리줄 아래 남은 높이의 가운데에 오고 1366×640에서도 스크롤이 없다. 고양이는 [mascot.js](mascot.js)가 브랜드 프레임(`branding/mascot/cat-frames.json`)으로 그린다. 꼬리는 6초에 한 바퀴, 18초마다 고개 돌리기와 머리 긁기, 누르면 바로 긁는다. 움직임 줄이기 설정이면 멈춘다. 비밀번호 칸에는 눈 버튼이 있고, Tab이 눈 버튼을 건너뛰어 다음 칸으로 가도록 `tabindex="-1"`을 준다.
- **입장 허락.** 승인된 학생이 로그인하면 대기 화면이 뜨고 자동으로 입장 요청을 보낸다. 선생님 화면 위쪽 막대에 `이름 입장 요청 [허락] [거절]`이 뜨고, 허락하면 2시간 동안 풀 수 있다. 수업 중인 학생은 `남은 시간 [수업 끝]`으로 보인다. 시간이 지나거나 수업 끝을 누르면 학생 화면이 "수업 시간이 끝났어요"로 잠긴다. 제출·초안 저장·신고는 DB 규칙(`has_class_access()`)에서도 막는다. 알림은 Realtime(`class_access`)과 15초 주기 확인을 함께 쓴다. `class_access` 테이블이 없는 DB(마이그레이션 전)에서는 예전처럼 잠그지 않는다. 로그인 없는 미리보기는 잠그지 않는다.
- **문제 목록.** 열 순서는 내 상태, 번호, 문제 제목, 성공률이다. 상태는 정답·시도함·미풀이 배지로 구분한다. 맞힌 사람과 전체 제출 열은 제거했다.
- **교사 화면.** 승인된 학생의 과정별 진도와 오답 제출 상위 10문제를 표시한다. 정답 문제는 학생별로 중복 없이 센다. 두 학생 비교는 과정별 합계와 문제별 상태를 보여 준다. 수업 화면은 선택 문제의 최근 제출 및 초안 저장 현황을 갱신한다. 실시간 연결이 끊겨도 화면이 열려 있으면 15초 주기 조회가 이어진다. 교사도 문제 목록의 개인 기록에는 본인 제출과 초안만 사용한다.

## 코드와 로컬 확인

- [app.js](app.js)와 [style.css](style.css)가 학생·교사 UI다. [account.js](account.js)는 Supabase 인증 및 REST 호출을, [realtime.js](realtime.js)는 수업 화면의 WebSocket을 맡는다. 실시간 알림에는 문제 키와 시각만 들어가며 실제 현황은 기존 권한으로 다시 조회한다.
- [catalog.json](catalog.json)은 문제 키와 제목, [problems.js](problems.js)는 지문·모범 풀이·채점 입력, [examples.json](examples.json)은 공개 예시 출력이다. 채점 런타임은 [judge.js](judge.js)와 [judge-worker.js](judge-worker.js)의 Pyodide 워커다. Pyodide 0.27.7 핵심 파일 5개(약 14MB)를 [pyodide/](pyodide/README.md)에 넣어 두었고, 워커는 이 폴더를 먼저 쓰고 실패하면 jsdelivr CDN으로 받는다. 그래도 실패하면 새 워커로 한 번 더 시도하고, 끝내 실패하면 팝업에 "파이썬을 불러오지 못했어요 / 인터넷 연결을 확인하고 다시 눌러 주세요"를 보여 준다(자세한 이유는 브라우저 콘솔). preview-local.html은 단일 파일이라 계속 CDN만 쓴다. 문제나 풀이를 바꾸면 `node verify.mjs --write`로 예시를 재생성하고 `npm run verify`를 실행한다. 검증에는 Node.js와 Python이 필요하다. 같은 검증을 CI에서 돌리는 설정은 [.github/workflows/verify.yml](.github/workflows/verify.yml)에 있다.
- 서버가 살아 있으면 [실제 계정 로그인](http://127.0.0.1:8765/#login)과 [학생 미리보기](http://127.0.0.1:8765/preview-local.html#preview)를 바로 연다. 종료됐다면 저장소 루트에서 `python -m http.server 8765 --bind 127.0.0.1`로 다시 실행한다. README·`npm start`·`start-local.cmd`는 포트 8080을 쓰는데, 같은 저장소를 띄우는 것이라 포트만 다르고 내용은 같다. [preview-local.html](preview-local.html)은 로그인 없이 실행하는 별도 학생용 단일 파일이다. 문제 데이터나 학생 공통 UI를 바꿀 때 이 파일의 내장 데이터와 관련 코드도 확인한다.
- [두 학생 비교 미리보기](http://127.0.0.1:8767/#teacher/compare)와 [수업 현황 미리보기](http://127.0.0.1:8767/#teacher/class)는 예시 학생을 사용하는 별도 로컬 서버다. 테스트에 사용한 교사 미리보기 서버와 자료는 저장소 외부에 있다. 실제 계정의 학생 관리 메뉴 주소는 `/#teacher`다.

## 검증과 재현 범위

- `npm run verify`로 187문제의 모범·대체 풀이와 고정 예시 출력 오답을 검증했다. 브라우저에서는 기초 ‘0 채우기’와 알고리즘 I ‘안전지대’의 정답 제출을 확인했다.
- 예시 데이터를 사용한 브라우저 검증에서 학생 선택, 과정 전환, 수업 문제 선택, 모의 실시간 갱신과 연결 종료 후 15초 주기 갱신을 확인했다. 별도 테스트 PostgreSQL에서 마이그레이션 반복 적용, 기존 초안 보존, 학생과 교사의 접근 권한 분리, 탈퇴·복구 및 신고 정답 처리를 확인했다.
- 실제 Supabase 인증 서버의 응답과 로컬 로그인 화면은 확인했다. 실제 교사 계정 로그인, 새 교사 기능의 실제 학생 데이터 검수, 운영 Realtime 수신은 아직 확인해야 한다.

## 다음 작업 순서

선생님이 쓰면서 느낀 불편 사항은 [TASKS.md](TASKS.md)의 '선생님 불편 사항'에 모은다. 선생님이 고치라고 할 때 한 번에 고친다.

1. **배포 (2026-12-09 완료).** 공개 저장소 [m3muse/codeme-judge](https://github.com/m3muse/codeme-judge)의 `main` 브랜치 루트를 GitHub Pages로 배포한다: https://m3muse.github.io/codeme-judge/ . `main`에 push하면 Pages와 CI(`verify.yml`)가 함께 돈다. 배포 뒤 CI 통과, 주요 파일·pyodide 파일 200 응답과 content-type(`.mjs` JavaScript, `.wasm` application/wasm)을 확인했다. 배포 주소에서 실제 로그인·채점은 아직 확인하지 않았다. 선생님이 Supabase Authentication → URL Configuration에 이 주소를 넣어야 한다. 2026-12-09 선생님이 사이트에서 가입한 계정(이름 정유현, 학교 '학생 아님')을 선생님 요청으로 teacher·approved로 지정했다. 운영에 계정은 이 1개다. 대시보드 SQL Editor에 넣을 때는 `monaco.editor.getEditors()`의 편집기에 `setValue`해야 한다(모델에 넣으면 빈 쿼리가 실행될 때가 있다).
2. **운영 DB 마이그레이션 (2026-12-09 적용 완료).** 운영 Supabase(무료 요금제, 프로젝트 `bxujxzworaaluuopbhjq`)에 아래 4개를 대시보드 SQL Editor로 적용했다. 대시보드는 `drop ... if exists` 때문에 'Potential issue detected' 확인 창을 띄우므로 'Run query'를 눌러야 실행된다. 적용 뒤 테이블 class_access·classroom_updates, drafts.updated_at, profiles.login_id, 트리거·함수, `supabase_realtime`에 classroom_updates·class_access 등록, submissions_insert 정책의 has_class_access() 포함을 조회로 확인했다. 운영의 기존 계정 2개는 login_id가 비어 있어 아이디로 로그인할 수 없다. 인증 Site URL·Redirect URL은 배포 주소로 선생님이 바꿨다(앱은 비밀번호 로그인이라 리디렉트를 쓰지 않는다). 무료 프로젝트는 1주일 사용이 없으면 일시 정지되므로 [keepalive.yml](.github/workflows/keepalive.yml)이 이틀마다 익명 RPC `taken_names`로 DB를 조회한다. 실패하면 실행이 빨간색이 되고 GitHub가 메일로 알린다. 공개 저장소의 예약 실행이 60일 뒤 꺼지지 않도록 매번 자기 워크플로를 다시 켠다. 2026-12-09 수동 실행으로 HTTP 200을 확인했다. 아래는 원래 기록이다. 새 DB 초기화에는 [schema.sql](schema.sql)을 사용한다. 기존 DB에는 [초안 시각](migrations/20261208_draft_timestamps.sql)과 [수업 Realtime](migrations/20261208_classroom_realtime.sql), [입장 허락](migrations/20261209_class_access.sql), [로그인 아이디](migrations/20261210_login_id.sql) 마이그레이션을 이 순서로 적용한다. 선생님 계정은 사이트에서 가입한 뒤 README의 SQL(`where login_id = …`)로 지정한다. 작성 당시 운영에는 적용하지 않았다. 입장 허락 SQL은 PGlite(Postgres 17 WASM)에 auth.uid()·anon/authenticated 역할을 흉내 내어 새 DB(schema.sql)와 기존 DB(이전 스키마 + 마이그레이션 두 번 적용) 모두에서 29개 권한 시나리오를 확인했다(허락 전 제출·초안 거부, 허락 뒤 허용, 수업 끝·2시간 경과·탈퇴 뒤 거부, 학생의 자가 허락·직접 수정 불가, 선생님만 모든 요청 조회). PGlite에는 `supabase_realtime` publication이 없어 Realtime 등록 부분과 실제 Supabase 동작은 확인하지 못했다. 화면은 가짜 Supabase 서버로 확인했다. 적용 뒤 학생 계정으로 허락 전 제출·초안 저장이 거부되는지, `public.class_access`가 publication에 등록됐는지 확인한다. 기존 초안의 시각은 다음 저장부터 표시된다. `supabase_realtime` publication의 `public.classroom_updates` 등록을 확인한다.
3. **실제 계정으로 검수.** 승인된 교사와 테스트 학생으로 가입 승인, 진도 확인, 초안 저장, 제출, 실시간 수신, 신고 정답 처리, 탈퇴·복구를 확인한다. 학생 계정에서는 타인 기록과 교사 화면에 접근할 수 없는지 점검한다. 운영 배포 뒤 같은 경로를 다시 확인한다.
4. **후속 기능.** 계정 완전 삭제와 비밀번호 초기화는 미구현이다. 실행 권한과 계정 처리 절차를 정한 뒤 진행한다. 알고리즘 II는 문제 목록과 범위를 정해야 한다. 채점 구조는 지금의 브라우저 채점으로 결정됐다(위 결정 사항).

작업 보고에는 확인 링크와 실제 검증 범위를 적는다. 계정 권한 변경, 실제 계정 삭제·초기화, 운영 배포 범위는 사용자가 지정한 대상과 권한을 기준으로 판단한다.
