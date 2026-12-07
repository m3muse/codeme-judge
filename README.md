# CODE ME Online Judge

## 로컬에서 실행

Windows에서는 `start-local.cmd`를 더블클릭하면 브라우저가 열립니다. 열린 서버 창을 유지해 주세요.

```sh
python -m http.server 8080 --bind 127.0.0.1
```

브라우저에서 http://127.0.0.1:8080/ 를 열고 **학생 화면 미리보기**를 누릅니다. 미리보기의 코드와 제출은 이 브라우저에 저장됩니다. Python 실행은 Pyodide CDN에 접속할 수 있어야 합니다.

문제 목록은 파이썬 기초 123문제와 파이썬 알고리즘 I 64문제를 담고 있습니다. 기초 42문제와 알고리즘 13문제를 풀고 채점할 수 있습니다. 나머지 문제는 준비 중으로 표시됩니다. 진행 상태는 [TASKS.md](TASKS.md)에 기록합니다.

## Supabase 연결

1. Supabase 프로젝트의 SQL 편집기에서 `schema.sql`을 실행합니다.
2. 학생 이메일을 수집하지 않으므로 이메일 인증을 끕니다. 앱은 학생 이름에서 내부 인증용 주소를 생성합니다.
3. `config.js`에 프로젝트 URL과 **공개 키**를 넣습니다.
4. 선생님이 사이트에서 먼저 가입한 뒤 아래 SQL의 이름을 해당 가입 이름과 일치하도록 수정해 실행합니다. 조회 결과가 한 행인지 확인한 뒤 승인합니다.

```sql
select id, name, school from public.profiles where name = '선생님 가입 이름';
update public.profiles
set role = 'teacher', status = 'approved'
where id = '조회한 선생님 UUID';
```

선생님 메뉴에서 가입 승인, 생일 및 학교 확인, 탈퇴·복구와 신고 제출의 정답 처리를 할 수 있습니다. 제출과 테스트가 브라우저에서 처리되는 수업용 판정이며, 판정 결과를 학생 기기에서 독립적으로 검증해야 하는 경우에는 서버 채점이 필요합니다.

## 샘플 검증

```sh
node verify.mjs
```

모범 풀이를 수정하면 `node verify.mjs --write`로 공개 예시 출력을 다시 생성합니다. 검증에는 Node.js와 Python이 필요합니다.
