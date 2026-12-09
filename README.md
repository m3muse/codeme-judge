# CODE ME Online Judge

## 로컬에서 실행

Windows에서는 `start-local.cmd`를 더블클릭하면 브라우저가 열립니다. 열린 서버 창을 유지해 주세요.

```sh
python -m http.server 8080 --bind 127.0.0.1
```

브라우저에서 http://127.0.0.1:8080/ 를 열고 **학생 화면 미리보기**를 누릅니다. 미리보기의 코드와 제출은 이 브라우저에 저장됩니다. Python 실행은 Pyodide CDN에 접속할 수 있어야 합니다.

파이썬 기초 123문제와 파이썬 알고리즘 I 64문제를 모두 풀고 채점할 수 있습니다. 파이썬 알고리즘 II는 준비 중입니다. 진행 상태는 [TASKS.md](TASKS.md)에 기록합니다.

## Supabase 연결

1. Supabase 프로젝트의 SQL 편집기에서 `schema.sql`을 실행합니다.
2. Authentication에서 **Confirm email(이메일 인증)을 끕니다.** 이메일은 로그인 아이디로만 쓰고 확인 메일을 보내지 않습니다. 비밀번호 문자 조건(대문자·특수문자 등)도 두지 않습니다.
3. `config.js`에 프로젝트 URL과 **공개 키**를 넣습니다.
4. 선생님이 사이트에서 먼저 가입한 뒤 아래 SQL의 이메일을 가입한 이메일(소문자)로 바꿔 실행합니다. 결과가 한 행인지 확인합니다.

```sql
update public.profiles
set role = 'teacher', status = 'approved'
where login_id = '선생님 이메일'
returning login_id, name, role, status;
```

로그인은 이메일(대문자는 소문자로 받음)과 4자 이상의 비밀번호로 하고, 화면에는 이름을 보여 줍니다. 비밀번호는 Supabase 최소 길이(6자)를 맞추려고 브라우저에서 SHA-256으로 바꿔 보냅니다. 같은 이름은 여러 명 가입할 수 있고 선생님 화면에는 `이름 (이메일)`로 구분합니다. 기존 Supabase 프로젝트에서는 `migrations/`의 파일을 날짜 순서대로 적용합니다(마지막은 `20261211_email_login.sql`).

선생님 메뉴에서 가입 승인, 생일 및 학교 확인, 탈퇴·복구와 신고 제출의 정답 처리를 할 수 있습니다. 제출과 테스트가 브라우저에서 처리되는 수업용 판정이며, 판정 결과를 학생 기기에서 독립적으로 검증해야 하는 경우에는 서버 채점이 필요합니다.

학생 관리에서 두 학생을 비교하거나 수업 문제를 골라 제출 및 초안 저장 현황을 확인할 수 있습니다. 기존 Supabase 프로젝트에서 초안 저장 시각을 표시하려면 SQL 편집기에서 `migrations/20261208_draft_timestamps.sql`을, 실시간 갱신을 켜려면 `migrations/20261208_classroom_realtime.sql`을 적용합니다. 실시간 연결이 없어도 화면을 열어 둔 동안 15초마다 다시 확인합니다. 기존 초안의 시각은 다음 저장부터 표시됩니다.

학생은 로그인하면 선생님에게 입장 요청을 보내고, 선생님이 허락한 뒤 2시간 동안 문제를 풀 수 있습니다. 기존 Supabase 프로젝트에서는 `migrations/20261209_class_access.sql`을 적용해야 켜집니다.

## 샘플 검증

```sh
node verify.mjs
```

모범 풀이를 수정하면 `node verify.mjs --write`로 공개 예시 출력을 다시 생성합니다. 검증에는 Node.js와 Python이 필요합니다.
