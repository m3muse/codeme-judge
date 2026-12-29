import { accessToken, connected, schools, schoolName, cleanName, cleanEmail, validEmail, passwordMin, signup, login, logout, currentUser, request } from './account.js';
import { mascot, startMascots } from './mascot.js';
import { supabaseUrl, supabasePublishableKey } from './config.js';
import { samples } from './problems.js?v=python-decimal-tips';
import { grade, preload } from './judge.js';
import { watchClassroom, watchAccess } from './realtime.js';

// 파이썬 파일을 배포와 상관없이 브라우저에 보관하는 서비스 워커(sw.js). 안 되는 브라우저에서는 예전처럼 받는다
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(error => console.warn('서비스 워커 등록 실패:', error));

const screen = document.querySelector('#screen');
const navigation = document.querySelector('#navigation');
const courses = ['Python Basics', 'Algorithms I', 'Algorithms II'];
const statusLabels = { accepted: '정답', wrong: '오답', error: '실행 에러', timeout: '시간 초과', system: '시스템 오류' };
const preview = { name: '김서윤', status: 'approved', role: 'student', id: 'preview' };
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const coding = data => Object.entries(data).map(([name, value]) => name + ' = ' + JSON.stringify(value)).join('\n');
const path = (course, number) => '#course/' + (course + 1) + (number ? '/' + number : '');
let user;
let activeGrade = false;
let catalog;
let examples;
let submissions = [];
let disposeClassroom;
// 교사 제출·초안은 본인 소유. 수업 진도는 화면 표시용으로만 보관한다.
let lesson;
let checkingAccess = false;
const drafts = new Map();

async function loadFile(name) {
  const result = await fetch('./' + name + '?v=python-decimal-tips');
  if (!result.ok) throw new Error('문제 정보를 불러오지 못했어요.');
  return result.json();
}

function display(content) {
  disposeClassroom?.();
  disposeClassroom = undefined;
  screen.innerHTML = content;
}

function alertText(element, text) {
  element.textContent = text;
  element.hidden = !text;
}

const eyeIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>' +
  '<path class="eye-slash" d="M4 20 20 4"/></svg>';

function secretField(label, name, autocomplete, extra = '') {
  return '<label><span>' + label + '</span><span class="secret"><input name="' + name + '" type="password" autocomplete="' + autocomplete + '" ' + extra + 'required>' +
    '<button class="eye" type="button" tabindex="-1" aria-label="비밀번호 보기" aria-pressed="false">' + eyeIcon + '</button></span></label>';
}

function entry(mode) {
  const signupMode = mode === 'signup';
  if (mode === 'waiting') {
    display('<div class="entry solo">' + mascot('mascot entry-cat') + '<section class="desk"><h2>가입 신청 완료!</h2>' +
      '<p>선생님이 가입 승인을 해야 로그인이 가능해집니다.</p><a class="key primary" href="#login">로그인으로 돌아가기</a></section></div>');
    screen.querySelector('a').addEventListener('click', () => {
      if (user?.status !== 'approved') { user = null; void logout().catch(() => {}); }
    });
    return;
  }
  const tabs = '<nav class="tabs" aria-label="계정 메뉴"><a href="#login"' + (signupMode ? '' : ' aria-current="page"') + '>로그인</a><a href="#signup"' +
    (signupMode ? ' aria-current="page"' : '') + '>가입</a></nav>';
  const email = '<label>이메일<input name="email" type="email" maxlength="254" autocomplete="' + (signupMode ? 'email' : 'username') +
    '" autocapitalize="off" spellcheck="false" required></label>';
  const form = signupMode
    ? email + '<label>이름<input name="name" maxlength="120" autocomplete="name" required></label>' +
      '<div class="pair"><label>생일<input name="birthday" type="date" required></label>' +
      '<label>학교<select name="school" required><option value="">선택하세요</option>' +
      schools.map(school => '<option value="' + school + '">' + schoolName(school) + '</option>').join('') + '</select></label></div>' +
      '<div class="pair">' + secretField('비밀번호 <small>4자 이상</small>', 'password', 'new-password', 'minlength="' + passwordMin + '" ') +
      secretField('비밀번호 확인', 'confirmation', 'new-password') + '</div>'
    : email + secretField('비밀번호', 'password', 'current-password');
  const desk = '<section class="desk">' + tabs + '<form>' + form +
    '<p class="error" role="alert" hidden></p>' +
    '<button class="key primary">' + (signupMode ? '가입 신청' : '로그인') + '</button></form>' +
    (!connected ? '<a class="preview-link" href="#preview">학생 화면 미리보기</a>' : '') + '</section>';
  display(signupMode ? '<div class="entry solo">' + mascot('mascot entry-cat') + desk + '</div>'
    : '<div class="split entry">' + intro() + desk + '</div>');
  const formElement = screen.querySelector('form');
  if (signupMode) formElement.elements.birthday.max = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
  formElement.addEventListener('click', event => {
    const eye = event.target.closest('.eye');
    if (!eye) return;
    const input = eye.previousElementSibling;
    const shown = input.type === 'password';
    input.type = shown ? 'text' : 'password';
    eye.setAttribute('aria-pressed', String(shown));
    eye.setAttribute('aria-label', shown ? '비밀번호 가리기' : '비밀번호 보기');
  });
  formElement.addEventListener('submit', async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(formElement));
    const errorText = formElement.querySelector('[role="alert"]');
    values.email = cleanEmail(values.email);
    if (!validEmail(values.email)) return alertText(errorText, '이메일을 확인해 주세요.');
    if (signupMode) {
      values.name = cleanName(values.name);
      if (!values.name) return alertText(errorText, '이름을 입력해 주세요.');
      if (values.password.length < passwordMin) return alertText(errorText, '비밀번호는 4자 이상으로 만들어 주세요.');
      if (values.password !== values.confirmation) return alertText(errorText, '비밀번호가 서로 달라요.');
    }
    alertText(errorText, '');
    const button = formElement.querySelector('button.primary');
    button.disabled = true;
    try {
      if (signupMode) {
        const result = await signup(values);
        if (result.taken) return alertText(errorText, '이미 가입한 이메일이에요. 로그인해 주세요.');
        if (location.hash === '#waiting') entry('waiting'); else location.hash = 'waiting';
      } else {
        user = await login(values.email, values.password);
        autoRequest = true;
        if (!user) throw new Error('학생 계정을 확인할 수 없어요.');
        if (user.status === 'withdrawn') {
          user = null;
          await logout();
          throw new Error('이 계정은 현재 사용할 수 없어요.');
        }
        await loadStudentData();
        // 로그인 화면이 #home·#teacher·문제 주소에 떠 있었으면 그 화면으로, 아니면 홈(또는 대기)으로 간다.
        // 주소가 그대로면 hashchange가 안 일어나므로 직접 다시 그린다.
        const here = location.hash.slice(1).split('/')[0];
        const stay = user.status === 'approved' && here && !['login', 'signup', 'waiting', 'signout'].includes(here);
        const target = stay ? location.hash : '#' + (user.status === 'approved' ? 'home' : 'waiting');
        if (location.hash === target) await route(); else location.hash = target;
      }
    } catch (error) {
      alertText(errorText, error.code === 'invalid_credentials' ? '이메일 또는 비밀번호를 확인해 주세요.' : error.message);
    } finally {
      button.disabled = false;
    }
  });
}

function intro() {
  return '<div class="intro">' + mascot('mascot intro-cat') + '<h1>파이썬 좀 치냐?<span>드루와.</span></h1></div>';
}

function progressRows() {
  if (checkingAccess) return null;
  return lesson ? lesson.rows : submissions;
}

function progressName() {
  return checkingAccess ? '수업 확인 중…' : lesson ? lesson.name + ' 학생' : user.name;
}

function progressLabel() {
  return lesson || checkingAccess ? progressName() : '내 상태';
}

function paintProgress() {
  if (screen.querySelector('.track')) return home();
  for (const label of document.querySelectorAll('[data-progress-label]')) {
    label.textContent = label.closest('.editor') && !lesson && !checkingAccess ? '' : progressLabel();
  }
  for (const cell of document.querySelectorAll('[data-progress-key]')) {
    const badge = problemState(...cell.dataset.progressKey.split(':'));
    if (cell.innerHTML !== badge) cell.innerHTML = badge;
  }
}

function home() {
  const rows = progressRows();
  const solved = new Set(rows?.filter(row => row.verdict === 'accepted').map(row => row.problem_key));
  const track = (index) => {
    const count = rows ? catalog[index].filter(problem => solved.has(index + ':' + problem.source)).length : '–';
    const total = catalog[index].length;
    return '<section class="track"><div><a href="' + path(index) + '">' + courses[index] +
      '</a><b>' + count + ' / ' + total + '</b></div><progress aria-label="' + courses[index] +
      ' 진도" max="' + total + '"' + (rows ? ' value="' + count + '"' : '') + '>' + count + ' / ' + total + '</progress></section>';
  };
  display('<div class="split"><section class="desk"><h1>' + escape(progressName()) + '</h1>' + track(0) + track(1) +
    '</section><section class="paper"><h2>이용 규칙</h2><ul class="rules">' +
    '<li><code>input()</code>의 괄호는 비워 주세요.</li><li><strong>예시 실행</strong>은 화면에 나온 예시로 코드를 확인해요. 기록은 남지 않아요.</li>' +
    '<li><strong>제출</strong>하면 여러 가지 입력으로 코드를 검사해요. 모든 테스트를 통과해야 정답이에요.</li></ul></section></div>');
}

function problemState(course, source) {
  const key = course + ':' + source;
  const rows = progressRows();
  if (!rows) return '<span class="problem-badge">–</span>';
  const attempts = rows.filter(row => row.problem_key === key);
  const state = attempts.some(row => row.verdict === 'accepted') ? '✓ 해결' : attempts.length ? '도전 중' : samples[course][source] ? '새 문제' : '준비 중';
  const badgeClass = state === '✓ 해결' ? ' is-accepted' : state === '도전 중' ? ' is-attempted' : '';
  return '<span class="problem-badge' + badgeClass + '">' + state + '</span>';
}

// 문제 풀이 화면의 '문제 목록 ▾': 화면을 떠나지 않고 버튼 아래로 과정의 문제 목록을 펼친다.
function problemMenu(course, number) {
  const rows = catalog[course].map(({ source, title, number: itemNumber }) => {
    const label = '<span data-progress-key="' + course + ':' + source + '">' + problemState(course, source) + '</span>' +
      '<span class="number">' + itemNumber + '</span><span class="problem-menu-title">' +
      escape(title) + '</span>';
    return '<li' + (itemNumber === number ? ' aria-current="true"' : '') + '>' + (samples[course][source]
      ? '<a href="' + path(course, itemNumber) + '">' + label + '</a>' : '<span class="is-closed">' + label + '</span>') + '</li>';
  }).join('');
  return '<details class="problem-menu"><summary class="pkey" title="문제 목록">Problems <span aria-hidden="true">▾</span></summary>' +
    '<div class="problem-menu-panel"><a class="problem-menu-all" href="' + path(course) + '">' + courses[course] +
    ' 전체 목록 보기</a><ol class="problem-menu-list">' + rows + '</ol></div></details>';
}

function closeProblemMenu(except) {
  document.querySelectorAll('.problem-menu[open]').forEach(menu => { if (!menu.contains(except)) menu.open = false; });
}
document.addEventListener('click', event => closeProblemMenu(event.target));
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeProblemMenu(); });
document.addEventListener('toggle', event => {
  const menu = event.target;
  if (!menu.matches?.('.problem-menu') || !menu.open) return;
  const list = menu.querySelector('.problem-menu-list');
  const current = list.querySelector('[aria-current]');
  if (current) list.scrollTop = current.offsetTop - (list.clientHeight - current.offsetHeight) / 2;
}, true);

// 난이도 배터리(B 템포 칸, ../Agent_Designer/handoff/codeme-difficulty.md). 값은 catalog.json의 level(1~5)
const difficulty = n => n ? '<span class="diff diff-b lv' + n + '" role="img" aria-label="난이도 ' + n + '/5" title="난이도 ' + n + '/5">' +
  [1, 2, 3, 4, 5].map(k => k <= n ? '<i class="on"></i>' : '<i></i>').join('') + '</span>' : '–';

function list(course) {
  if (course === 2) {
    display('<section class="paper"><h1>' + courses[course] + '</h1><p>준비 중이에요.</p></section>');
    return;
  }
  const rows = catalog[course].map(({ source, title, level, number }) => {
    const open = samples[course][source];
    return '<tr><td class="problem-status" data-progress-key="' + course + ':' + source + '">' + problemState(course, source) + '</td>' +
      '<td class="number">' + number + '</td><td class="problem-title">' +
      (open ? '<a href="' + path(course, number) + '">' + escape(title) + '</a>' : escape(title)) +
      '</td><td class="difficulty">' + difficulty(level) + '</td></tr>';
  }).join('');
  display('<section class="paper"><h1>' + courses[course] + '</h1><div class="table-wrap"><table class="problem-list"><thead><tr>' +
    '<th class="problem-status" scope="col" data-progress-label>' + escape(progressLabel()) + '</th><th class="number" scope="col">번호</th>' +
    '<th scope="col">문제 제목</th><th class="difficulty" scope="col">난이도</th>' +
    '</tr></thead><tbody>' + rows + '</tbody></table></div></section>');
}

// 틀렸을 때만 보여 주는 힌트
const solutionHint = hint => '<div class="solution-hint"><p><strong>힌트</strong> ' + escape(hint) + '</p></div>';

// HTML 파서가 pre 바로 뒤의 첫 개행을 버리므로 표시할 내용 앞에 하나를 붙인다.
const pre = value => '<pre>\n' + escape(value) + '</pre>';
const compare = (left, right, first, second) => '<div class="compare"><div><strong>' + left + '</strong>' +
  pre(first) + '</div><div><strong>' + right + '</strong>' + pre(second) + '</div></div>';

const caseLabels = { pending: '대기', running: '… 채점 중', accepted: '✓ 통과', wrong: '✗ 틀림', error: '✗ 실행 에러',
  timeout: '⏱ 시간 초과', skipped: '– 건너뜀' };

function caseRow(name, state, body = '', open = false, peek = '') {
  const head = '<span class="case-name">' + name + '</span><span class="case-peek">' + escape(peek) + '</span>' +
    '<span class="case-state">' + caseLabels[state] + '</span>';
  return '<li class="case" data-state="' + state + '">' + (body
    ? '<details' + (open ? ' open' : '') + '><summary>' + head + '</summary><div class="case-detail">' + body + '</div></details>'
    : '<div class="case-head">' + head + '</div>') + '</li>';
}

// 접힌 줄에 바로 보이는 '넣은 값 → 나의 답'. 길면 …로 줄이고 전체는 펼쳐서 본다.
const shorten = (text, limit) => {
  const line = String(text ?? '').trim().replace(/\s*\n\s*/g, ' / ');
  return line.length > limit ? line.slice(0, limit - 1) + '…' : line;
};

function inputPeek(problem, index, course) {
  const test = problem.cases[index] ?? problem.cases[0];
  if (!course) return shorten(test.stdin || '(입력 없음)', 26);
  const values = Object.entries(test.variables ?? {});
  return shorten(values.length === 1 ? JSON.stringify(values[0][1]) :
    values.map(([name, value]) => name + '=' + JSON.stringify(value)).join(', ') || '(입력 없음)', 26);
}

function casePeek(problem, result, course) {
  if (result.status === 'skipped') return inputPeek(problem, result.index, course);
  const answer = result.status === 'timeout' ? '(시간 초과)' : result.error ? '(에러)' : result.output || '(출력 없음)';
  return inputPeek(problem, result.index, course) + '  → ' + shorten(answer, 16);
}

function caseDetail(result, course) {
  if (result.status === 'skipped') return '<p class="hint">앞 케이스에서 시간 초과가 나서 채점하지 않았어요.</p>';
  const values = course ? coding(result.test.variables) : result.test.stdin;
  return '<p><strong>' + (course ? '주어진 값' : '입력') + '</strong></p>' + pre(values ?? '(입력 없음)') +
    compare('정답', '나의 답', result.expected, result.output) +
    (result.status === 'timeout' ? '<p class="error">3초 안에 끝나지 않았어요. 끝나지 않는 반복이 없는지 확인해 보세요.</p>' : '') +
    (result.error ? '<p class="error">' + escape((result.line ? result.line + '번째 줄 · ' : '') + result.error) + '</p>' : '');
}

// 무작위 문제는 50번 뽑기를 한 줄로 모아 보여 준다.
function randomRow(problem, results, done, course) {
  const { count, distinct } = problem.random;
  const failed = results.find(result => result.status !== 'accepted');
  const numbers = [...new Set(results.filter(result => result.status === 'accepted').map(result => Number(result.output)))]
    .sort((a, b) => a - b);
  const few = done && !failed && numbers.length < distinct;
  const state = failed ? failed.status : few ? 'wrong' : done ? 'accepted' : 'running';
  const body = '<p><strong>나온 숫자</strong></p><pre>' + escape(numbers.join(', ') || '(아직 없음)') + '</pre>' +
    (failed ? caseDetail(failed, course) : '') +
    (few ? '<p class="error">출력된 숫자의 종류가 너무 적어요. (' + numbers.length + '종류, ' + distinct + '종류 이상 필요)</p>' : '');
  return caseRow('무작위 ' + results.length + ' / ' + count + '번', state, body, Boolean(failed || few));
}

function caseList(problem, result, course) {
  if (problem.random) return randomRow(problem, result.cases, true, course);
  const first = result.cases.find(item => item.status !== 'accepted');
  return result.cases.map(item => caseRow((item.index + 1) + '번', item.status, caseDetail(item, course), item === first,
    casePeek(problem, item, course))).join('');
}

function solve(course, number) {
  const item = catalog[course].find(item => item.number === number);
  const problem = item && samples[course][item.source];
  if (!problem) return list(course);
  const key = course + ':' + item.source;
  const accountId = user.id;
  const test = problem.cases[0];
  const given = course ? '<div class="given"><strong>주어진 변수</strong><pre>' + escape(coding({ ...problem.constants, ...test.variables })) + '</pre></div>' : '';
  const exercise = '<section class="spec">' + (course ? '<h3>규칙</h3><p>' + escape(problem.rule) : '<h3>입력</h3><p>' + escape(problem.input)) + '</p></section>';
  // 예시가 하나면 카드 제목 없이, 둘 이상이면 '예시 1', '예시 2'
  const outputs = examples[key] ?? [];
  const shown = problem.cases.slice(0, Math.min(problem.examples ?? 1, outputs.length));
  const illustrated = shown.map((example, index) =>
    '<section class="sample">' + (shown.length > 1 ? '<h3>예시 ' + (index + 1) + '</h3>' : '') +
    compare(course ? '주어진 값' : '입력 예시', '출력 예시', course ? coding({ ...problem.constants, ...example.variables }) : example.stdin,
      outputs[index]) + '</section>').join('');
  const open = catalog[course].filter(({ source }) => samples[course][source]).map(({ number }) => number);
  const current = open.indexOf(number);
  const next = open[current + 1] ? path(course, open[current + 1]) : '';
  const workspace = '<div class="workspace">' +
    '<section class="result" aria-label="실행 및 채점 결과" tabindex="-1" hidden><div class="result-head"><h2>실행 결과</h2><span class="verdict" role="status"></span></div>' +
    '<div class="result-detail"></div></section><section class="desk editor">' +
    '<header class="editor-head"><strong>내 코드</strong><span class="editor-state">' +
    '<span data-progress-label>' + (lesson || checkingAccess ? escape(progressName()) : '') + '</span> ' +
    '<span data-progress-key="' + key + '">' + problemState(course, item.source) + '</span></span></header>' + given +
    '<textarea class="code" aria-label="내 코드" maxlength="50000" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>' +
    '<div class="actions"><button class="key" type="button" data-run>예시 실행</button><button class="key primary" type="button" data-submit>제출</button></div></section>' +
    '<p class="draft-feedback error" role="alert" hidden></p></div>';
  // 문제는 왼쪽, 코드는 오른쪽 (좁은 화면에서는 문제가 위)
  // 문제 풀이 중에는 위쪽 메뉴가 과정 버튼 대신 이전·목록·다음 문제가 된다.
  navigation.innerHTML = '<div class="plate">' +
    (open[current - 1] ? '<a class="pkey" href="' + path(course, open[current - 1]) + '" title="이전 문제"><span aria-hidden="true">←</span> Prev</a>' : '') +
    problemMenu(course, number) +
    (next ? '<a class="pkey" href="' + next + '" title="다음 문제">Next <span aria-hidden="true">→</span></a>' : '') + '</div>' + navigationTail();
  display('<div class="split solve"><article class="paper">' +
    '<div class="meta"><strong>' + courses[course] + ' · ' + number +
    '번</strong><span class="meta-side">' +
    (item.level ? '<span class="meta-level">난이도 ' + difficulty(item.level) + '</span>' : '') + '</span></div><h1>' + escape(item.title) + '</h1>' +
    exercise + '<section class="spec"><h3>출력</h3><p>' + escape(problem.output) + '</p></section><hr><h2>예시</h2>' + illustrated + '</article>' + workspace + '</div>' +
    '<dialog class="judge-dialog" aria-labelledby="judge-dialog-title">' +
    '<header><span aria-hidden="true">&gt;_</span> <span id="judge-dialog-title">CODE ME 채점 터미널</span></header>' +
    '<div class="terminal-body"><p class="terminal-verdict" role="status"></p><progress aria-label="채점 진행률" max="1"></progress>' +
    '<p class="terminal-count"></p><pre class="terminal-log" aria-label="채점 로그"></pre>' +
    '<ol class="case-list" aria-label="케이스별 결과"></ol><div class="terminal-hint" hidden></div></div>' +
    '<footer class="actions"><p class="terminal-wait" hidden>채점이 끝날 때까지 기다려 주세요</p>' +
    '<button class="key terminal-close" type="button">닫기</button>' +
    (next ? '<a class="key primary terminal-next" href="' + next + '" hidden>다음 문제 <span aria-hidden="true">→</span></a>' : '') +
    '</footer></dialog>');
  const editor = screen.querySelector('textarea');
  preload();
  const resultPanel = screen.querySelector('.result');
  const status = resultPanel.querySelector('[role="status"]');
  const resultTitle = screen.querySelector('.result-head h2');
  const detail = screen.querySelector('.result-detail');
  const feedback = screen.querySelector('.draft-feedback');
  const dialog = screen.querySelector('.judge-dialog');
  const terminalVerdict = dialog.querySelector('.terminal-verdict');
  const terminalLog = dialog.querySelector('.terminal-log');
  const progress = dialog.querySelector('progress');
  const terminalCount = dialog.querySelector('.terminal-count');
  const nextLink = dialog.querySelector('.terminal-next');
  const caseListView = dialog.querySelector('.case-list');
  const terminalHint = dialog.querySelector('.terminal-hint');
  let logs = [];
  let drawn = [];
  let failShown = false;
  function log(message) {
    logs.push(message);
    terminalLog.textContent = logs.slice(-2).join('\n');
  }
  function setCase(index, html) {
    const row = caseListView.children[index];
    if (!row) return;
    row.outerHTML = html;
    caseListView.children[index].scrollIntoView({ block: 'nearest' });
  }
  function showResult() {
    if (resultPanel.isConnected && !dialog.open) resultPanel.scrollIntoView({ block: 'nearest' });
  }
  // 파이썬 준비가 2초를 넘기면 안내와 지난 시간을 보여 준다(저장해 둔 파일로 금방 끝나면 안 보임).
  const setupTitle = '파이썬 준비 중…';
  const setupLines = ['채점하려면 이 브라우저에 파이썬이 있어야 해요. 처음 받을 때는 인터넷 속도에 따라 1~3분 걸려요.',
    '한 번 받아 두면 다음부터는 몇 초면 준비돼요.'];
  let setupTimer;
  let setupDelay;
  function setupLater(show) {
    const started = Date.now();
    setupDelay = setTimeout(() => {
      const target = show();
      const tick = () => {
        const seconds = Math.floor((Date.now() - started) / 1000);
        target.textContent = '⏱ ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') + ' 지남';
      };
      tick();
      setupTimer = setInterval(tick, 1000);
    }, 2000);
  }
  function stopSetup() {
    const shown = Boolean(setupTimer);
    clearTimeout(setupDelay);
    clearInterval(setupTimer);
    setupDelay = setupTimer = undefined;
    return shown;
  }
  function sampleProgress({ phase, slow }) {
    if (phase === 'loading' && slow) setupLater(() => {
      alertText(status, setupTitle);
      detail.innerHTML = setupLines.map(line => '<p class="hint">' + line + '</p>').join('') + '<p class="hint" data-clock></p>';
      return detail.querySelector('[data-clock]');
    });
    if (phase === 'ready') {
      if (stopSetup()) detail.replaceChildren();
      alertText(status, 'Python 실행 중…');
    }
  }
  function terminalProgress({ phase, count, current, result, slow }) {
    progress.max = count;
    if (phase === 'loading') log('> python 실행 환경 요청');
    if (phase === 'loading' && slow) setupLater(() => {
      terminalVerdict.textContent = setupTitle;
      setupLines.forEach(line => log(line));
      return terminalCount;
    });
    if (phase === 'retry') log('> 불러오지 못해서 한 번 더 요청');
    if (phase === 'ready') {
      if (stopSetup()) terminalCount.textContent = '';
      terminalVerdict.textContent = '채점 중…';
      log('[준비] Python 실행 환경 연결');
      progress.value = 0;
      caseListView.innerHTML = problem.random ? randomRow(problem, [], false, course) :
        Array.from({ length: count }, (_, index) => caseRow((index + 1) + '번', 'pending', '', false,
          inputPeek(problem, index, course))).join('');
    }
    if (phase === 'testing') {
      terminalCount.textContent = '테스트 ' + current + ' / ' + count + ' 실행 중';
      if (!problem.random) setCase(current - 1, caseRow(current + '번', 'running', '', false, inputPeek(problem, current - 1, course)));
    }
    if (phase === 'case') {
      progress.value = current;
      if (problem.random) {
        drawn.push(result);
        caseListView.innerHTML = randomRow(problem, drawn, current === count, course);
      } else {
        const first = !failShown && result.status !== 'accepted';
        if (first) failShown = true;
        setCase(current - 1, caseRow(current + '번', result.status, caseDetail(result, course), first,
          casePeek(problem, result, course)));
      }
    }
  }
  // 채점 중에는 닫기 대신 안내만 보이고, Esc로도 닫히지 않는다. 끝나면 닫기·다음 문제가 나온다.
  const close = dialog.querySelector('.terminal-close');
  const wait = dialog.querySelector('.terminal-wait');
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => { if (activeGrade) event.preventDefault(); });
  dialog.addEventListener('close', () => { if (activeGrade && dialog.isConnected) dialog.showModal(); });
  function waiting(on) {
    wait.hidden = !on;
    close.hidden = on;
    if (on && nextLink) nextLink.hidden = true;
  }
  dialog.addEventListener('close', () => {
    if (!activeGrade && resultPanel.isConnected) {
      resultPanel.focus({ preventScroll: true });
      showResult();
    }
  });
  const save = async code => {
    if (user?.id !== accountId) return;
    drafts.set(key, code);
    if (user === preview) return localStorage.setItem('codeme-demo-draft:' + key, code);
    await request('/rest/v1/drafts?on_conflict=user_id,problem_key', {
      method: 'POST', body: { user_id: user.id, problem_key: key, code }, prefer: 'resolution=merge-duplicates'
    });
  };
  editor.value = drafts.get(key) ?? (user === preview ? localStorage.getItem('codeme-demo-draft:' + key) : '') ?? '';
  let saveTimer;
  editor.addEventListener('input', () => {
    drafts.set(key, editor.value);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void save(editor.value)
      .then(() => alertText(feedback, ''))
      .catch(() => alertText(feedback, '코드를 자동 저장하지 못했어요.')), 1200);
  });
  // 파이썬 들여쓰기 도우미. execCommand를 써야 Ctrl+Z로 되돌릴 수 있다.
  const typeText = (text, from = editor.selectionStart, to = editor.selectionEnd) => {
    editor.setSelectionRange(from, to);
    if (!document.execCommand('insertText', false, text)) {
      editor.setRangeText(text, from, to, 'end');
      editor.dispatchEvent(new Event('input'));
    }
  };
  editor.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey) return;
    const { value, selectionStart: start, selectionEnd: end } = editor;
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const before = value.slice(lineStart, start);
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      const indent = before.match(/^[ \t]*/)[0] + (/:\s*(#.*)?$/.test(before) ? '    ' : '');
      typeText('\n' + indent);
    } else if (event.key === 'Tab' && !event.shiftKey && start === end) {
      event.preventDefault();
      typeText('    ');
    } else if (event.key === 'Tab' && event.shiftKey) {
      event.preventDefault();
      const stop = value.indexOf('\n', end > start && value[end - 1] === '\n' ? end - 1 : end);
      const blockEnd = stop === -1 ? value.length : stop;
      const block = value.slice(lineStart, blockEnd);
      const outdented = block.replace(/^(?: {1,4}|\t)/gm, '');
      if (outdented !== block) typeText(outdented, lineStart, blockEnd);
    } else if (event.key === 'Backspace' && start === end && /^ +$/.test(before)) {
      event.preventDefault();
      typeText('', start - ((before.length - 1) % 4 + 1), start);
    }
  });
  const buttons = [...screen.querySelectorAll('[data-run], [data-submit]')];
  for (const button of buttons) button.addEventListener('click', async () => {
    if (activeGrade || !editor.value.trim()) {
      alertText(feedback, activeGrade ? '이전 채점이 끝날 때까지 기다려 주세요.' : '먼저 코드를 입력해 주세요.');
      return;
    }
    const submit = button.hasAttribute('data-submit');
    const code = editor.value;
    activeGrade = true;
    buttons.forEach(control => { control.disabled = true; });
    alertText(feedback, '');
    status.className = 'verdict';
    resultTitle.textContent = submit ? '채점 결과' : '실행 결과';
    alertText(status, 'Python 실행 중…');
    resultPanel.hidden = false;
    detail.replaceChildren();
    if (submit) {
      logs = [];
      terminalLog.textContent = '';
      caseListView.replaceChildren();
      terminalHint.hidden = true;
      terminalHint.replaceChildren();
      drawn = [];
      failShown = false;
      terminalVerdict.textContent = '채점 중…';
      dialog.dataset.verdict = 'pending';
      progress.hidden = false;
      progress.removeAttribute('value');
      terminalCount.textContent = '';
      waiting(true);
      dialog.showModal();
    }
    function announce(verdict, message, count) {
      status.className = 'verdict ' + (verdict === 'accepted' ? (submit ? 'accepted' : 'sample-pass') : 'error');
      alertText(status, message);
      if (!submit) return;
      terminalVerdict.textContent = message;
      dialog.dataset.verdict = verdict;
      progress.hidden = true;
      terminalCount.textContent = count;
      log('> ' + message);
    }
    try {
      const result = await grade({ ...problem, cases: problem.cases.map(testCase => course ?
        { variables: { ...problem.constants, ...testCase.variables } } : testCase) }, code, submit, submit ? terminalProgress : sampleProgress,
        submit && !problem.random ? 600 : 0);
      if (user?.id !== accountId) return;
      const verdict = result.status;
      let saved;
      if (submit && verdict !== 'system') {
        const row = { user_id: user.id, problem_key: key, code, verdict };
        if (user === preview) {
          saved = row;
          submissions.unshift(row);
          localStorage.setItem('codeme-demo-submissions', JSON.stringify(submissions));
        } else {
          [saved] = await request('/rest/v1/submissions', { method: 'POST', body: row, prefer: 'return=representation' });
          if (user?.id !== accountId) return;
          submissions.unshift(saved);
        }
        if (!lesson) paintProgress();
      }
      const countText = result.count && !(verdict !== 'accepted' && result.passed === result.count)
        ? result.passed + ' / ' + result.count + ' 통과' : '';
      announce(verdict, verdict === 'accepted' ? (submit ? '✓ 정답입니다!' : '✓ 예시 통과!!') :
        result.load ? '파이썬을 불러오지 못했어요' : statusLabels[verdict], countText);
      if (result.load) {
        const help = '인터넷 연결을 확인하고 다시 눌러 주세요.';
        detail.innerHTML = '<p class="hint">' + help + '</p>';
        if (submit) log('> ' + help);
        console.warn('Python 불러오기 실패:', result.error);
      }
      if (submit && result.cases) {
        detail.innerHTML = '<ol class="case-list" aria-label="케이스별 결과">' + caseList(problem, result, course) + '</ol>';
      } else if (result.test) {
        const values = course ? coding(result.test.variables) : result.test.stdin;
        detail.innerHTML = '<p><strong>' + (course ? '주어진 값' : '입력') + '</strong></p>' + pre(values) +
          compare('정답', '나의 답', result.expected, result.output);
      }
      if (result.error && !result.load && !(submit && result.cases)) detail.insertAdjacentHTML('beforeend', '<p class="error">' +
        escape((result.line ? result.line + '번째 줄 · ' : '') + result.error) + '</p>');
      if (countText) detail.insertAdjacentHTML('beforeend', '<p class="hint">' + countText + '</p>');
      if (submit && problem.hint && result.cases && verdict !== 'accepted') {
        detail.insertAdjacentHTML('beforeend', solutionHint(problem.hint));
        terminalHint.innerHTML = solutionHint(problem.hint);
        terminalHint.hidden = false;
      }
      if (saved?.id) {
        const report = document.createElement('button');
        report.type = 'button';
        report.className = 'key';
        report.textContent = '채점 이상 신고';
        report.addEventListener('click', async () => {
          report.disabled = true;
          try {
            await request('/rest/v1/reports', { method: 'POST', body: { submission_id: saved.id, user_id: user.id } });
            report.textContent = '신고 완료';
          } catch (error) {
            report.disabled = false;
            alertText(feedback, error.message);
          }
        });
        detail.append(report);
      }
    } catch (error) {
      announce('system', '채점 또는 기록 저장에 실패했어요.', '');
      detail.innerHTML = '<p class="error">' + escape(error.message) + '</p>';
    } finally {
      stopSetup();
      activeGrade = false;
      if (submit) {
        waiting(false);
        if (nextLink) nextLink.hidden = dialog.dataset.verdict !== 'accepted';
        if (dialog.open) (nextLink && !nextLink.hidden ? nextLink : close).focus();
      }
      buttons.forEach(control => { control.disabled = false; });
      showResult();
    }
  });
}

async function* submissionPages(select, filters) {
  let after = '';
  while (true) {
    const rows = await request('/rest/v1/submissions?select=id,' + select + filters + '&order=id.asc&limit=1000' +
      (after ? '&id=gt.' + encodeURIComponent(after) : ''));
    if (!rows.length) return;
    yield rows;
    after = rows.at(-1).id;
  }
}

async function ownSubmissions(accountId) {
  const rows = [];
  for await (const page of submissionPages('problem_key,verdict,created_at', '&user_id=eq.' + encodeURIComponent(accountId))) {
    rows.push(...page);
  }
  // id는 무작위 uuid라 시간 순서가 아니다. 새 제출을 앞에 넣는(unshift) 것과 맞춰 최신순으로 둔다.
  rows.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return rows;
}

async function loadStudentData() {
  if (!user || user.status !== 'approved' || user === preview) return;
  const accountId = user.id;
  const [rows, saved] = await Promise.all([
    ownSubmissions(accountId),
    request('/rest/v1/drafts?select=problem_key,code&user_id=eq.' + encodeURIComponent(accountId))
  ]);
  if (user?.id !== accountId) return;
  submissions = rows;
  for (const row of saved) drafts.set(row.problem_key, row.code);
}

async function teacherProgress(students) {
  const active = new Set(students.filter(student => student.status === 'approved').map(student => student.id));
  const known = new Set(catalog.flatMap((course, index) => course.map(({ source }) => index + ':' + source)));
  const solved = new Map();
  const attempted = new Map();
  const wrong = new Map();
  if (!active.size) return { solved, attempted, wrong };

  const filters = '&profiles.role=eq.student&profiles.status=eq.approved';
  for await (const rows of submissionPages('user_id,problem_key,verdict,profiles!inner(id)', filters)) {
    for (const { user_id, problem_key, verdict } of rows) {
      if (!active.has(user_id) || !known.has(problem_key)) continue;
      if (!attempted.has(user_id)) attempted.set(user_id, new Set());
      attempted.get(user_id).add(problem_key);
      if (verdict === 'accepted') {
        if (!solved.has(user_id)) solved.set(user_id, new Set());
        solved.get(user_id).add(problem_key);
      }
      if (verdict === 'wrong') wrong.set(problem_key, (wrong.get(problem_key) ?? 0) + 1);
    }
  }
  return { solved, attempted, wrong };
}

function studentBadge(solved, attempted) {
  const label = solved ? '✓ 해결' : attempted ? '도전 중' : '새 문제';
  const style = solved ? ' is-accepted' : attempted ? ' is-attempted' : '';
  return '<span class="problem-badge' + style + '">' + label + '</span>';
}

// 선생님 화면: 같은 이름을 구별하도록 이름 옆에 이메일을 함께 보여 준다.
function who(profile) {
  return escape(profile?.name) + (profile?.login_id ? ' <small class="login-id">(' + escape(profile.login_id) + ')</small>' : '');
}

function studentOptions(students) {
  return students.map(student => '<option value="' + escape(student.id) + '">' + escape(student.name) +
    (student.login_id ? ' (' + escape(student.login_id) + ')' : '') + ' · ' + escape(schoolName(student.school)) + '</option>').join('');
}

function compareStudents(section, students, progress) {
  if (students.length < 2 || !progress) {
    section.innerHTML = '<p>비교하려면 승인된 학생 두 명과 진도 기록이 필요해요.</p>';
    return;
  }
  const options = studentOptions(students);
  section.innerHTML = '<div class="teacher-filters"><label>첫 번째 학생<select data-left>' + options +
    '</select></label><label>두 번째 학생<select data-right>' + options +
    '</select></label><label>과정<select data-course><option value="0">Python Basics</option>' +
    '<option value="1">Algorithms I</option></select></label></div><div data-comparison></div>';
  const left = section.querySelector('[data-left]');
  const right = section.querySelector('[data-right]');
  const course = section.querySelector('[data-course]');
  const comparison = section.querySelector('[data-comparison]');
  right.selectedIndex = 1;

  function render() {
    const index = Number(course.value);
    const selected = [left.value, right.value].map(id => students.find(student => student.id === id));
    if (selected[0] === selected[1]) {
      comparison.innerHTML = '<p role="status">서로 다른 학생을 선택해 주세요.</p>';
      return;
    }
    const problems = catalog[index];
    const totals = selected.map(student => problems.filter(({ source }) => progress.solved.get(student.id)?.has(index + ':' + source)).length);
    comparison.innerHTML = '<div class="table-wrap"><table class="problem-list"><thead><tr>' +
      '<th scope="col" class="number">번호</th><th scope="col">문제 제목</th>' +
      selected.map((student, slot) => '<th scope="col">' + who(student) + '<br><small>' +
        totals[slot] + ' / ' + problems.length + ' 정답</small></th>').join('') +
      '</tr></thead><tbody>' + problems.map(({ source, title, number }) => {
        const key = index + ':' + source;
        return '<tr><td class="number">' + number + '</td><td class="problem-title">' + escape(title) +
          '</td>' + selected.map(({ id }) => '<td>' + studentBadge(progress.solved.get(id)?.has(key),
            progress.attempted.get(id)?.has(key)) + '</td>').join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }
  section.addEventListener('change', render);
  render();
}

async function classroomActivity(problemKey) {
  const filters = '&problem_key=eq.' + encodeURIComponent(problemKey) +
    '&profiles.role=eq.student&profiles.status=eq.approved';
  const submissions = new Map();
  for await (const rows of submissionPages('user_id,verdict,created_at,profiles!inner(id)', filters)) {
    for (const { user_id, verdict, created_at } of rows) {
      const record = submissions.get(user_id) ?? { solved: false, recent: '' };
      record.solved ||= verdict === 'accepted';
      if (Date.parse(created_at) > Date.parse(record.recent) || !record.recent) record.recent = created_at;
      submissions.set(user_id, record);
    }
  }
  let saved;
  try {
    saved = await request('/rest/v1/drafts?select=user_id,updated_at,profiles!inner(id)' + filters);
  } catch (error) {
    if (error.code !== '42703') throw error;
    saved = await request('/rest/v1/drafts?select=user_id,profiles!inner(id)' + filters);
  }
  return { submissions, drafts: new Map(saved.map(row => [row.user_id, row.updated_at])) };
}

function classroom(section, students) {
  const details = section.closest('details');
  if (!students.length) {
    section.innerHTML = '<p>수업 현황을 보려면 승인된 학생이 필요해요.</p>';
    return;
  }
  const options = catalog.map((problems, index) => '<optgroup label="' + escape(courses[index]) + '">' +
    problems.map(({ source, title }, position) => '<option value="' + index + ':' + source + '">' +
      (position + 1) + '. ' + escape(title) + '</option>').join('') + '</optgroup>').join('');
  section.innerHTML = '<div class="teacher-filters"><label>수업 문제<select>' + options + '</select></label></div>' +
    '<p class="hint">열어 둔 동안 제출과 초안 저장 현황이 자동으로 갱신돼요.</p>' +
    '<p class="hint" data-class-feedback></p><div data-class-activity></div>';
  const select = section.querySelector('select');
  const activity = section.querySelector('[data-class-activity]');
  const feedback = section.querySelector('[data-class-feedback]');
  const clock = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'short', timeStyle: 'medium' });
  const timestamp = value => Number.isFinite(Date.parse(value)) ? escape(clock.format(new Date(value))) : '–';
  let timer;
  let stopWatching;
  let reconnect;
  let queued = false;
  let refreshing = false;
  let revision = 0;

  function schedule(delay = 15000) {
    clearTimeout(timer);
    if (section.isConnected && details.open) timer = setTimeout(refresh, delay);
  }
  async function refresh() {
    if (!section.isConnected || !details.open || refreshing) return;
    if (document.hidden) return schedule();
    const current = revision;
    refreshing = true;
    try {
      const { submissions, drafts } = await classroomActivity(select.value);
      if (!section.isConnected || !details.open || current !== revision) return;
      activity.innerHTML = '<div class="table-wrap"><table><thead><tr><th scope="col">학생 이름</th>' +
        '<th scope="col">풀이 상태</th><th scope="col">마지막 제출</th><th scope="col">마지막 초안 저장</th>' +
        '</tr></thead><tbody>' + students.map(student => {
          const { id } = student;
          const record = submissions.get(id);
          const draftTime = drafts.get(id);
          const draft = drafts.has(id) && !draftTime ? '저장됨' : timestamp(draftTime);
          return '<tr><th scope="row">' + who(student) + '</th><td>' + studentBadge(record?.solved, !!record) +
            '</td><td>' + timestamp(record?.recent) + '</td><td>' + draft + '</td></tr>';
        }).join('') + '</tbody></table></div>';
      feedback.textContent = '최근 확인 ' + clock.format(new Date());
    } catch {
      if (section.isConnected && details.open && current === revision) {
        feedback.textContent = '수업 현황을 불러오지 못했어요. 잠시 후 다시 확인해요.';
      }
    } finally {
      refreshing = false;
      schedule(current !== revision || queued ? 250 : 15000);
      queued = false;
    }
  }
  function connect(current) {
    if (!supabaseUrl || current !== revision || !section.isConnected || !details.open) return;
    function retry() {
      clearTimeout(reconnect);
      if (current === revision && section.isConnected && details.open) {
        reconnect = setTimeout(() => connect(current), 60000);
      }
    }
    try {
      stopWatching = watchClassroom(select.value, () => {
        if (current !== revision || !section.isConnected || !details.open) return;
        if (refreshing) queued = true;
        else schedule(250);
      }, { url: supabaseUrl, publishableKey: supabasePublishableKey, accessToken, onDisconnect: retry });
    } catch {
      retry();
    }
  }
  function stopLiveUpdates() {
    clearTimeout(reconnect);
    stopWatching?.();
    stopWatching = undefined;
  }
  function reset() {
    revision += 1;
    clearTimeout(timer);
    stopLiveUpdates();
    queued = false;
    activity.replaceChildren();
    feedback.textContent = details.open ? '불러오는 중…' : '';
    connect(revision);
    if (!refreshing && details.open) void refresh();
  }
  select.addEventListener('change', reset);
  details.addEventListener('toggle', reset);
  disposeClassroom = () => {
    clearTimeout(timer);
    stopLiveUpdates();
  };
}

function wrongRanking(wrong) {
  const top = [...wrong].sort(([keyA, a], [keyB, b]) => b - a || keyA.localeCompare(keyB, 'en', { numeric: true })).slice(0, 10);
  if (!top.length) return '<p>오답 제출이 없어요.</p>';
  return '<div class="table-wrap"><table><thead><tr><th class="number" scope="col">순위</th>' +
    '<th scope="col">과정</th><th scope="col">문제 제목</th><th class="number" scope="col">오답 제출</th></tr></thead><tbody>' +
    top.map(([key, count], index) => '<tr><td class="number">' + (index + 1) + '</td><td>' +
      escape(courses[Number(key.split(':')[0])]) + '</td><td>' + escape(problemTitle(key)) +
      '</td><td class="number">' + count + '</td></tr>').join('') + '</tbody></table></div>';
}

async function teacher(section) {
  display('<section class="paper"><h1>학생 관리</h1><p role="status">불러오는 중…</p></section>');
  const panel = screen.firstElementChild;
  const [students, reports] = await Promise.all([
    request('/rest/v1/profiles?select=id,login_id,name,school,birthday,status&role=eq.student&order=name.asc'),
    request('/rest/v1/reports?select=submission_id,created_at,submissions(problem_key,verdict,profiles(name,login_id))&order=created_at.desc')
  ]);
  if (!panel.isConnected) return;
  const progress = await teacherProgress(students).catch(() => null);
  if (!panel.isConnected) return;
  const progressCell = (student, index) => {
    if (!progress || student.status !== 'approved') return '–';
    const keys = progress.solved.get(student.id) ?? new Set();
    const solved = catalog[index].filter(({ source }) => keys.has(index + ':' + source)).length;
    return solved + ' / ' + catalog[index].length;
  };
  panel.innerHTML = '<h1>학생 관리</h1><p role="status"></p><div class="table-wrap"><table class="student-table"><thead><tr>' +
    '<th scope="col">학생 이름</th><th scope="col">이메일</th><th scope="col">학교</th><th scope="col">생일</th><th scope="col">상태</th>' +
    '<th class="number" scope="col">기초 진도</th><th class="number" scope="col">알고리즘 I 진도</th><th scope="col">관리</th></tr></thead><tbody>' +
    students.map(student => '<tr><td>' + escape(student.name) + '</td><td>' + escape(student.login_id ?? '') + '</td><td>' + escape(schoolName(student.school)) + '</td><td>' +
      escape(student.birthday) + '</td><td>' + ({ pending: '승인 대기', approved: '승인', withdrawn: '탈퇴' })[student.status] +
      '</td><td class="number">' + progressCell(student, 0) + '</td><td class="number">' + progressCell(student, 1) +
      '</td><td><button class="key" data-name="' + escape(student.name) + '" data-student="' + student.id + '" data-next="' + (student.status === 'approved' ? 'withdrawn' : 'approved') +
      '">' + ({ pending: '승인하기', approved: '탈퇴 시키기', withdrawn: '복구 시키기' })[student.status] + '</button></td></tr>').join('') +
    '</tbody></table></div><hr><h2>오답 순위</h2><p>승인된 학생의 오답 제출이 많은 문제를 최대 10개 표시해요.</p>' +
    (progress ? wrongRanking(progress.wrong) : '<p>진도와 오답 기록을 불러오지 못했어요. 페이지를 새로고침해 주세요.</p>') +
    '<hr><details><summary>두 학생 비교</summary><div data-student-comparison></div></details>' +
    '<hr><details><summary>수업 현황</summary><div data-classroom></div></details>' +
    '<hr><h2>채점 이상 신고</h2>' +
    (reports.length ? '<ul>' + reports.map(report => '<li>' + who(report.submissions?.profiles) + ' · ' +
      escape(problemTitle(report.submissions?.problem_key)) + ' <button class="key" data-accept="' +
      report.submission_id + '">정답 처리</button></li>').join('') + '</ul>' : '<p>신고된 제출이 없어요.</p>');
  const approved = students.filter(student => student.status === 'approved');
  const comparisonPanel = panel.querySelector('[data-student-comparison]');
  const classroomPanel = panel.querySelector('[data-classroom]');
  compareStudents(comparisonPanel, approved, progress);
  classroom(classroomPanel, approved);
  const target = section === 'compare' ? comparisonPanel : section === 'class' ? classroomPanel : null;
  if (target) {
    const details = target.closest('details');
    details.open = true;
    requestAnimationFrame(() => details.scrollIntoView({ block: 'start' }));
  }
  for (const button of panel.querySelectorAll('[data-student], [data-accept]')) button.addEventListener('click', async () => {
    if (button.dataset.next === 'withdrawn' && !confirm(button.dataset.name + ' 학생을 탈퇴시킬까요?\n\n' +
      '탈퇴하면 이 학생은 로그인할 수 없어요.\n기록은 남아 있어서 나중에 [복구 시키기]로 되돌릴 수 있어요.')) return;
    button.disabled = true;
    try {
      if (button.dataset.student) {
        await request('/rest/v1/rpc/set_student_status', { method: 'POST', body: { target: button.dataset.student, next_status: button.dataset.next } });
      } else {
        await request('/rest/v1/rpc/accept_report', { method: 'POST', body: { target: button.dataset.accept } });
      }
      if (button.dataset.student && panel.isConnected) {
        if (button.dataset.next === 'withdrawn') {
          teacherAccess = teacherAccess.filter(row => row.user_id !== button.dataset.student);
          renderRequests();
        }
        void refreshRequests();
      }
      if (panel.isConnected) await teacher(section);
    } catch (error) {
      button.disabled = false;
      alertText(panel.querySelector('[role="status"]'), error.message);
    }
  });
}

// ---- 입장 허락 ----
// 학생은 로그인하면 입장 요청을 보내고, 선생님이 허락한 2시간 동안만 문제를 푼다.
// 선생님 화면 위쪽 막대에 요청·수업 중 학생이 뜬다. 실시간 알림 + 15초 주기 확인.
let access = { allowedUntil: 0, requestedAt: 0 };
// 로그인하거나 페이지를 새로 열면 지난 수업이 끝났어도 입장 요청을 자동으로 보낸다.
// 공부하는 도중 수업이 끝나 잠긴 화면에서는 저절로 다시 요청하지 않는다.
let autoRequest = true;
let accessLoadedFor;
let accessWatch;
let accessTimer;
let teacherAccess = [];
const accessBar = Object.assign(document.createElement('section'), { className: 'access-bar', hidden: true });
accessBar.setAttribute('aria-label', '입장 요청');
// 입장 요청·수업 중 줄은 머리줄 안, 로고와 메뉴 사이 빈 곳에 둔다.
document.querySelector('.mast .brand').after(accessBar);

const needsAccess = () => connected && user && user !== preview && user.status === 'approved' && user.role === 'student';
const accessOpen = () => !needsAccess() || access.allowedUntil > Date.now();
const clockTime = value => new Date(value).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });

async function loadAccess() {
  const account = user;
  let row;
  try {
    [row] = await request('/rest/v1/class_access?select=requested_at,allowed_until&user_id=eq.' + user.id);
  } catch (error) {
    if (user !== account || !accessWatch) return;
    // 마이그레이션 전 DB(테이블 없음)에서는 예전처럼 잠그지 않는다. DB 규칙도 아직 없어서 같은 동작이다.
    if (error.code === 'PGRST205' || error.code === '42P01') {
      access = { allowedUntil: Infinity, requestedAt: 0 };
      accessLoadedFor = user.id;
      return;
    }
    throw error;
  }
  if (user !== account || !accessWatch) return;
  access = { allowedUntil: Date.parse(row?.allowed_until ?? '') || 0, requestedAt: Date.parse(row?.requested_at ?? '') || 0 };
  accessLoadedFor = user.id;
  clearTimeout(accessTimer);
  const left = access.allowedUntil - Date.now();
  if (left > 0) accessTimer = setTimeout(() => void studentAccessChanged(), Math.min(left + 500, 2 ** 31 - 1));
}

async function studentAccessChanged() {
  if (!needsAccess()) return;
  const account = user;
  try { await loadAccess(); } catch { /* 연결이 끊겨도 로컬 만료 시각에 잠근다. */ }
  if (account !== user || !accessWatch) return;
  // 만료 타이머가 실행될 때는 accessOpen()이 이미 false다. 표시 중인 화면과 비교한다.
  const gated = Boolean(screen.querySelector('.access-gate'));
  if (gated !== !accessOpen()) void route().catch(showError);
}

function startAccessWatch() {
  if (accessWatch || !connected || user?.status !== 'approved' || user === preview) return;
  const teacherMode = user.role === 'teacher';
  const refresh = teacherMode ? refreshRequests : studentAccessChanged;
  let stop;
  let reconnect;
  const connect = () => {
    try {
      stop = watchAccess(teacherMode ? undefined : user.id, () => void refresh(), {
        url: supabaseUrl, publishableKey: supabasePublishableKey, accessToken,
        onDisconnect: () => { reconnect = setTimeout(connect, 60000); }
      });
    } catch {
      reconnect = setTimeout(connect, 60000);
    }
  };
  connect();
  const poll = setInterval(() => void refresh(), 15000);
  accessWatch = () => {
    clearTimeout(reconnect);
    clearInterval(poll);
    clearTimeout(accessTimer);
    stop?.();
  };
  if (teacherMode) {
    checkingAccess = true;
    void refresh();
  }
}

function stopAccessWatch() {
  accessWatch?.();
  accessWatch = undefined;
  accessLoadedFor = undefined;
  access = { allowedUntil: 0, requestedAt: 0 };
  ++accessRevision;
  preferredStudent = undefined;
  clearInterval(classClock);
  classClock = undefined;
  lesson?.stop();
  lesson = undefined;
  checkingAccess = false;
  teacherAccess = [];
  accessBar.hidden = true;
  accessBar.replaceChildren();
}

function gate() {
  // 새로 로그인한 학생은 지난 수업이 끝났어도 '허락을 기다리는' 화면을 보고 요청이 바로 간다.
  const ended = access.allowedUntil > 0 && !autoRequest;
  display('<div class="split entry">' + intro() + '<section class="desk access-gate"><h2>' +
    (ended ? '수업 시간이 끝났어요' : '선생님 허락을 기다리고 있어요') + '</h2><p>' +
    (ended ? '다음 수업에서 선생님이 허락하면 이어서 풀 수 있어요. 지금까지 쓴 코드는 저장돼 있어요.'
      : '선생님이 허락하면 이 화면이 바로 열려요.') +
    '</p><p class="hint" role="status"></p><div class="actions"><button class="key primary" type="button" data-request>' +
    (ended ? '다시 입장 요청' : '입장 요청 다시 보내기') + '</button><a class="key" href="#signout">로그아웃</a></div></section></div>');
  const status = screen.querySelector('.access-gate [role="status"]');
  const button = screen.querySelector('[data-request]');
  async function send() {
    button.disabled = true;
    try {
      await request('/rest/v1/rpc/request_class_access', { method: 'POST', body: {} });
      alertText(status, '입장 요청을 보냈어요 · ' + clockTime(Date.now()));
    } catch (error) {
      alertText(status, error.message);
    } finally {
      button.disabled = false;
    }
  }
  button.addEventListener('click', () => void send());
  if (!ended) void send();
  autoRequest = false;
}

// 수업 시작부터 지난 시간(시:분:초). 허락하면 끝나는 시각을 '지금 + 2시간'으로 저장하므로 거기서 2시간을 뺀 때가 시작이다.
const classLength = 2 * 3600000;
let classClock;

function elapsed(start) {
  const seconds = Math.max(0, Math.floor((Date.now() - start) / 1000));
  const two = number => String(number).padStart(2, '0');
  return Math.floor(seconds / 3600) + ':' + two(Math.floor(seconds / 60) % 60) + ':' + two(seconds % 60);
}

function tickClassClock() {
  const timers = accessBar.querySelectorAll('.class-timer');
  if (!timers.length) { clearInterval(classClock); classClock = undefined; return; }
  for (const timer of timers) {
    if (Date.now() >= Number(timer.dataset.end)) { renderRequests(); return; }
    timer.textContent = elapsed(Number(timer.dataset.start));
  }
}

// 한 브라우저 탭에서 고른 수업만 기억한다. 새 수업에서 같은 학생의 이전 선택을 재사용하지 않는다.
let accessRevision = 0;
let preferredStudent;
const lessonKey = () => 'codeme-lesson:' + user.id;
const sessionId = row => row.user_id + ':' + row.allowed_until;

function startLesson(row) {
  const current = { id: row.user_id, name: row.profiles.name, session: sessionId(row), rows: null };
  const end = Date.parse(row.allowed_until);
  let stop;
  let reconnect;
  let refreshing = false;
  let queued = false;
  async function refresh() {
    if (lesson !== current) return;
    // 초안 저장까지 같은 알림을 쓰므로 연속 알림은 조회 완료 후 한 번 더 처리한다.
    if (refreshing) { queued = true; return; }
    refreshing = true;
    const filters = '&user_id=eq.' + encodeURIComponent(current.id) +
      '&profiles.role=eq.student&profiles.status=eq.approved&profiles.class_access.allowed_until=eq.' +
      encodeURIComponent(row.allowed_until) + '&profiles.class_access.allowed_until=gt.now';
    const rows = [];
    try {
      // 전체 문제 변경 알림에는 학생 ID가 없다. 알림 자체를 기록으로 쓰지 않고 해당 수업만 다시 읽는다.
      for await (const page of submissionPages('user_id,problem_key,verdict,profiles!inner(class_access!inner(allowed_until))', filters)) {
        if (lesson !== current) return;
        for (const { user_id, problem_key, verdict } of page) {
          if (user_id === current.id) rows.push({ problem_key, verdict });
        }
      }
      if (lesson !== current || Date.now() >= end) return;
      current.rows = rows;
    } catch {
      if (lesson !== current) return;
      current.rows = null;
    } finally {
      refreshing = false;
      if (queued) {
        queued = false;
        void refresh();
      }
    }
    paintProgress();
  }
  function connect() {
    if (lesson !== current) return;
    const retry = () => { reconnect = setTimeout(connect, 5000); };
    try {
      stop = watchClassroom(undefined, refresh, {
        url: supabaseUrl, publishableKey: supabasePublishableKey, accessToken, onDisconnect: retry
      });
    } catch { retry(); }
  }
  current.stop = () => {
    clearTimeout(reconnect);
    stop?.();
  };
  current.refresh = refresh;
  lesson = current;
  connect();
}

function selectLesson(row) {
  const changed = checkingAccess || lesson?.session !== (row && sessionId(row));
  checkingAccess = false;
  if (changed) {
    lesson?.stop();
    lesson = undefined;
    if (row) {
      sessionStorage.setItem(lessonKey(), sessionId(row));
      startLesson(row);
    } else {
      sessionStorage.removeItem(lessonKey());
    }
    paintProgress();
  }
  void lesson?.refresh();
}

async function refreshRequests() {
  if (user?.role !== 'teacher' || !accessWatch) return;
  const version = ++accessRevision;
  const since = new Date(Date.now() - 2 * 3600000).toISOString();
  const filter = '(requested_at.gte."' + since + '",allowed_until.gt."' + new Date().toISOString() + '")';
  try {
    const rows = await request('/rest/v1/class_access?select=user_id,requested_at,allowed_until,profiles!inner(name,login_id)' +
      '&profiles.role=eq.student&profiles.status=eq.approved&or=' + encodeURIComponent(filter) + '&order=requested_at.desc.nullslast');
    if (version !== accessRevision) return;
    teacherAccess = rows;
  } catch {
    if (version !== accessRevision) return;
    lesson?.stop();
    lesson = undefined;
    checkingAccess = true;
    teacherAccess = [];
    accessBar.hidden = true;
    accessBar.replaceChildren();
    paintProgress();
    return;
  }
  renderRequests(preferredStudent);
  preferredStudent = undefined;
}

function renderRequests(preferredId) {
  const now = Date.now();
  const open = row => Date.parse(row.allowed_until ?? '') > now;
  const waiting = teacherAccess.filter(row => row.requested_at && !open(row));
  const active = teacherAccess.filter(open).sort((a, b) => Date.parse(b.allowed_until) - Date.parse(a.allowed_until));
  const selected = sessionStorage.getItem(lessonKey());
  selectLesson(active.find(row => row.user_id === preferredId) ??
    active.find(row => sessionId(row) === selected) ?? active[0]);
  accessBar.hidden = !waiting.length && !active.length;
  accessBar.innerHTML = waiting.map(row => '<div class="access-row is-request"><span><strong>' + who(row.profiles) +
    '</strong> 입장 요청 · ' + clockTime(row.requested_at) + '</span><span class="actions">' +
    '<button class="key primary" type="button" data-access="allow" data-target="' + row.user_id + '">허락</button>' +
    '<button class="key" type="button" data-access="deny" data-target="' + row.user_id + '">거절</button></span></div>').join('') +
    active.map(row => {
      const end = Date.parse(row.allowed_until);
      return '<div class="access-row is-class"><span><strong>' + escape(row.profiles?.name) + '</strong> 학생 수업 중 · ' +
        '<span class="class-timer" data-start="' + (end - classLength) + '" data-end="' + end + '">' + elapsed(end - classLength) + '</span>' +
        '</span><span class="actions">' +
        (active.length > 1 ? '<button class="key small" type="button" data-select="' + row.user_id + '"' +
          (lesson?.id === row.user_id ? ' disabled>진도 보는 중' : '>진도 보기') + '</button>' : '') +
        '<button class="key small" type="button" data-access="end" data-name="' + escape(row.profiles.name) + '" data-target="' +
        row.user_id + '">수업 끝</button></span></div>';
    }).join('');
  if (active.length && !classClock) classClock = setInterval(tickClassClock, 1000);
  for (const button of accessBar.querySelectorAll('[data-select]')) {
    button.addEventListener('click', () => {
      preferredStudent = undefined;
      renderRequests(button.dataset.select);
    });
  }
  for (const button of accessBar.querySelectorAll('[data-access]')) button.addEventListener('click', async () => {
    if (button.dataset.access === 'end' && !confirm(button.dataset.name + ' 학생의 수업을 끝낼까요?\n\n' +
      '학생 화면이 바로 잠겨서 더 풀 수 없어요.\n지금까지 쓴 코드는 저장돼 있고, 학생이 다시 로그인하면 입장 요청을 보낼 수 있어요.')) return;
    button.disabled = true;
    const account = user;
    try {
      await request('/rest/v1/rpc/set_class_access', { method: 'POST', body: { target: button.dataset.target, action: button.dataset.access } });
      if (account !== user || !accessWatch) return;
      if (button.dataset.access === 'end') {
        teacherAccess = teacherAccess.filter(row => row.user_id !== button.dataset.target);
        renderRequests();
      }
      if (button.dataset.access === 'allow') preferredStudent = button.dataset.target;
      await refreshRequests();
    } catch (error) {
      button.disabled = false;
      alert(error.message);
    }
  });
}

// 머리줄 메뉴는 영어로 (2026-12-09 선생님 결정). 과정 화면 제목은 courses 그대로 한국어.
const menuNames = ['Python Basics', 'Algorithms I', 'Algorithms II'];
const navigationTail = () => '<span class="nav-links">' +
  (user.role === 'teacher' ? '<a href="#teacher" title="학생 관리">Students</a>' : '') +
  '<a href="#settings" title="설정">Settings</a><a href="#signout" title="로그아웃">Log out</a></span>';
// 머리줄 테마 4종 (2026-12-09 선생님 결정): 학생마다 이 브라우저에 저장, 기본은 b 청사진
const themes = [
  ['b', 'B 청사진', '라르고 블루 · 기본', ['#2349B4', '#F4F2EC', '#C9D6FA']],
  ['a', 'A 리소 인쇄', '코랄', ['#F8DCD4', '#2349B4', '#F1C4B8']],
  ['c', 'C 항공 우편', '스카이', ['#DCEBF8', '#D7301F', '#2349B4']],
  ['d', 'D 신시사이저 키', '차콜', ['#2B2D31', '#FF4F1A', '#D9D7D0']],
];
const currentTheme = () => document.documentElement.dataset.theme || 'b';
function setTheme(id) {
  document.documentElement.dataset.theme = id;
  try { localStorage.setItem('codeme-theme', id); } catch { /* 저장이 막힌 브라우저면 이번 화면에만 */ }
}
function settings() {
  display('<section class="paper"><h1>설정</h1><h2>테마</h2><p>머리줄 색을 골라요. 이 컴퓨터에만 저장돼요.</p><div class="theme-grid">' +
    themes.map(([id, name, note, colors]) => '<button type="button" class="theme-card" data-theme-pick="' + id + '" aria-pressed="' +
      (currentTheme() === id) + '"><span class="theme-swatch" style="background:' + colors[0] + '"><i style="background:' + colors[1] +
      '"></i><i style="background:' + colors[2] + '"></i></span><span class="theme-name">' + name + '</span><span class="theme-desc">' +
      note + '</span></button>').join('') + '</div></section>');
  for (const card of screen.querySelectorAll('[data-theme-pick]')) card.addEventListener('click', () => {
    setTheme(card.dataset.themePick);
    for (const other of screen.querySelectorAll('[data-theme-pick]')) other.setAttribute('aria-pressed', String(other === card));
  });
}

function problemTitle(key = '') {
  const [course, source] = key.split(':').map(Number);
  return catalog[course]?.find(item => item.source === source)?.title ?? key;
}

async function route() {
  const [view, section, number] = (location.hash.slice(1) || 'login').split('/');
  if (view === 'preview' && !connected) {
    user = preview;
    sessionStorage.setItem('codeme-demo-active', 'yes');
    loadDemo();
    location.replace('#home');
    return;
  }
  if (view === 'signout') {
    if (user?.role === 'teacher') sessionStorage.removeItem(lessonKey());
    stopAccessWatch();
    display('');
    navigation.replaceChildren();
    await logout().catch(() => {});
    user = null;
    drafts.clear();
    submissions = [];
    sessionStorage.removeItem('codeme-demo-active');
    navigation.hidden = true;
    location.replace('#login');
    return;
  }
  navigation.hidden = user?.status !== 'approved';
  const course = Number(section) - 1;
  if (navigation.hidden) {
    entry(user?.status === 'pending' && view !== 'login' || view === 'waiting' ? 'waiting' :
      view === 'signup' ? 'signup' : 'login');
    return;
  }
  startAccessWatch();
  if (needsAccess()) {
    if (accessLoadedFor !== user.id) await loadAccess().catch(() => {});
    if (!accessOpen()) {
      navigation.innerHTML = '<span class="nav-links"><a href="#signout" title="로그아웃">Log out</a></span>';
      return gate();
    }
    autoRequest = false;
  }
  navigation.innerHTML = '<div class="plate">' + menuNames.map((title, index) => '<a class="pkey' +
    (catalog[index]?.some(item => samples[index]?.[item.source]) ? '' : ' is-off') + '" href="' + path(index) + '" title="' + courses[index] + '"' +
    (view === 'course' && course === index ? ' aria-current="page"' : '') + '><i aria-hidden="true"></i>' + title + '</a>').join('') +
    '</div>' + navigationTail();
  if (view === 'settings') return settings();
  if (view === 'teacher' && user.role === 'teacher') return teacher(section);
  if (view === 'course' && course >= 0 && course < courses.length) {
    if (course !== 2 && number) return solve(course, Number(number));
    return list(course);
  }
  home();
}

function showError(error) {
  display('<p role="alert" class="error">' + escape(error.message) + '</p><a href="#login">로그인 화면</a>');
}

function loadDemo() {
  submissions = JSON.parse(localStorage.getItem('codeme-demo-submissions') ?? '[]');
}

async function init() {
  [catalog, examples, user] = await Promise.all([loadFile('catalog.json'), loadFile('examples.json'), currentUser()]);
  // 배포 전 카탈로그가 남아 있으면 당시 링크 번호를 복원한다.
  for (const rows of catalog) rows.forEach((item, index) => { item.number ??= index + 1; });
  if (!connected && sessionStorage.getItem('codeme-demo-active') === 'yes') {
    user = preview;
    loadDemo();
  }
  await loadStudentData();
  startMascots();
  window.addEventListener('hashchange', () => void route().catch(showError));
  await route();
}
void init().catch(showError);
