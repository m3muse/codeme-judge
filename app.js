import { connected, schools, cleanName, signup, login, logout, currentUser, request } from './account.js';
import { samples } from './problems.js';
import { grade } from './judge.js';

const screen = document.querySelector('#screen');
const navigation = document.querySelector('#navigation');
const courses = ['파이썬 기초 123', '파이썬 알고리즘 I', '파이썬 알고리즘 II'];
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
let summary = {};
const drafts = new Map();

async function loadFile(name) {
  const result = await fetch('./' + name);
  if (!result.ok) throw new Error('문제 정보를 불러오지 못했어요.');
  return result.json();
}

function display(content) {
  screen.innerHTML = content;
}

function alertText(element, text) {
  element.textContent = text;
  element.hidden = !text;
}

function entry(mode) {
  const signupMode = mode === 'signup';
  if (mode === 'waiting') {
    display('<div class="split entry">' + intro() + '<section class="desk"><h2>가입 신청 완료!</h2>' +
      '<p>선생님이 가입 승인을 해야 로그인이 가능해집니다.</p><a class="key primary" href="#login">로그인으로 돌아가기</a></section></div>');
    screen.querySelector('a').addEventListener('click', () => {
      if (user?.status !== 'approved') { user = null; void logout().catch(() => {}); }
    });
    return;
  }
  const fields = signupMode ? '<label>생일<input name="birthday" type="date" required></label>' +
    '<label>학교<select name="school" required><option value="">학교를 선택하세요</option>' +
    schools.map(school => '<option>' + school + '</option>').join('') + '</select></label>' : '';
  display('<div class="split entry">' + intro() + '<section class="desk"><nav class="tabs" aria-label="계정 메뉴">' +
    '<a href="#login"' + (signupMode ? '' : ' aria-current="page"') + '>로그인</a><a href="#signup"' +
    (signupMode ? ' aria-current="page"' : '') + '>가입</a></nav>' +
    '<form><label>학생 이름<input name="name" maxlength="120" autocomplete="username" required></label>' + fields +
    '<label>비밀번호<input name="password" type="password" autocomplete="' + (signupMode ? 'new-password' : 'current-password') +
    '" ' + (signupMode ? 'minlength="6" ' : '') + 'required></label>' +
    (signupMode ? '<label>비밀번호 확인<input name="confirmation" type="password" autocomplete="new-password" required></label>' : '') +
    '<p class="error" role="alert" hidden></p><div class="actions suggestions" hidden></div>' +
    '<button class="key primary">' + (signupMode ? '가입 신청' : '로그인') + '</button></form>' +
    (!connected ? '<a class="preview-link" href="#preview">학생 화면 미리보기</a>' : '') + '</section></div>');
  const form = screen.querySelector('form');
  if (signupMode) form.elements.birthday.max = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    const errorText = form.querySelector('[role="alert"]');
    const choices = form.querySelector('.suggestions');
    choices.replaceChildren();
    choices.hidden = true;
    values.name = cleanName(values.name);
    if (!values.name) return alertText(errorText, '학생 이름을 입력해 주세요.');
    if (signupMode && values.password !== values.confirmation) return alertText(errorText, '비밀번호가 서로 달라요.');
    alertText(errorText, '');
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      if (signupMode) {
        const result = await signup(values);
        if (result.suggestions) {
          alertText(errorText, '이미 사용 중인 이름이에요. 추천 이름을 선택하거나 다른 이름을 입력해 주세요.');
          for (const name of result.suggestions) {
            const choice = document.createElement('button');
            choice.className = 'key';
            choice.type = 'button';
            choice.textContent = name;
            choice.addEventListener('click', () => {
              form.elements.name.value = name;
              form.elements.name.focus();
              choices.hidden = true;
              alertText(errorText, '');
            });
            choices.append(choice);
          }
          choices.hidden = !result.suggestions.length;
          return;
        }
        location.hash = 'waiting';
      } else {
        user = await login(values.name, values.password);
        if (!user) throw new Error('학생 계정을 확인할 수 없어요.');
        if (user.status === 'withdrawn') {
          user = null;
          await logout();
          throw new Error('이 계정은 현재 사용할 수 없어요.');
        }
        await loadStudentData();
        location.hash = user.status === 'approved' ? 'home' : 'waiting';
      }
    } catch (error) {
      alertText(errorText, error.code === 'invalid_credentials' ? '학생 이름 또는 비밀번호를 확인해 주세요.' : error.message);
    } finally {
      button.disabled = false;
    }
  });
}

function intro() {
  return '<div class="intro"><img src="./cat.png" alt="CODE ME 고양이" width="76" height="76">' +
    '<h1>파이썬 좀 치냐?<span>드루와.</span></h1></div>';
}

function attempts(key) {
  return submissions.filter(row => row.problem_key === key);
}
const hasAccepted = key => attempts(key).some(row => row.verdict === 'accepted');

function home() {
  const track = (index) => {
    const count = catalog[index].filter(problem => hasAccepted(index + ':' + problem.source)).length;
    const total = catalog[index].length;
    return '<section class="track"><div><a href="' + path(index) + '">' + courses[index] +
      '</a><b>' + count + ' / ' + total + '</b></div><progress aria-label="' + courses[index] +
      ' 진도" max="' + total + '" value="' + count + '">' + count + ' / ' + total + '</progress></section>';
  };
  display('<div class="split"><section class="desk"><h1>' + escape(user.name) + '</h1>' + track(0) + track(1) +
    '</section><section class="paper"><h2>이용 규칙</h2><ul class="rules">' +
    '<li><code>input()</code>의 괄호는 비워 주세요.</li><li><strong>예시 실행</strong>은 화면에 나온 예시로 코드를 확인해요. 기록은 남지 않아요.</li>' +
    '<li><strong>제출</strong>하면 여러 가지 입력으로 코드를 검사해요. 모든 테스트를 통과해야 정답이에요.</li></ul></section></div>');
}

function list(course) {
  if (course === 2) {
    display('<section class="paper"><h1>' + courses[course] + '</h1><p>준비 중이에요.</p></section>');
    return;
  }
  const rows = catalog[course].map(({ source, title }, index) => {
    const key = course + ':' + source;
    const open = samples[course][source];
    const stats = summary[key];
    const tries = attempts(key);
    const state = hasAccepted(key) ? '정답' : tries.length ? '시도함' : open ? '미풀이' : '준비 중';
    const badgeClass = state === '정답' ? ' is-accepted' : state === '시도함' ? ' is-attempted' : '';
    const rate = stats?.submissions ? Math.round(1000 * stats.accepted / stats.submissions) / 10 + '%' : '–';
    return '<tr><td class="problem-status"><span class="problem-badge' + badgeClass + '">' + state + '</span></td>' +
      '<td class="number">' + (index + 1) + '</td><td class="problem-title">' +
      (open ? '<a href="' + path(course, index + 1) + '">' + escape(title) + '</a>' : escape(title)) +
      '</td><td class="number">' + rate + '</td></tr>';
  }).join('');
  display('<section class="paper"><h1>' + courses[course] + '</h1><div class="table-wrap"><table class="problem-list"><thead><tr>' +
    '<th class="problem-status" scope="col">내 상태</th><th class="number" scope="col">번호</th>' +
    '<th scope="col">문제 제목</th><th class="number" scope="col">성공률</th>' +
    '</tr></thead><tbody>' + rows + '</tbody></table></div></section>');
}

const compare = (left, right, first, second) => '<div class="compare"><div><strong>' + left + '</strong><pre>' +
  escape(first) + '</pre></div><div><strong>' + right + '</strong><pre>' + escape(second) + '</pre></div></div>';

function solve(course, number) {
  const item = catalog[course][number - 1];
  const problem = item && samples[course][item.source];
  if (!problem) return list(course);
  const key = course + ':' + item.source;
  const accountId = user.id;
  const test = problem.cases[0];
  const given = course ? '<div class="given"><strong>주어진 변수</strong><pre>' + escape(coding({ ...problem.constants, ...test.variables })) + '</pre></div>' : '';
  const exercise = course ? '<h3>규칙</h3><p>' + escape(problem.rule) + '</p>' : '<h3>입력</h3><p>' + escape(problem.input) + '</p>';
  const illustrated = problem.cases.slice(0, problem.examples ?? 1).map((example, index) =>
    compare(course ? '주어진 값' : '예시 입력', '예시 출력', course ? coding({ ...problem.constants, ...example.variables }) : example.stdin,
      examples[key][index])).join('');
  const open = catalog[course].map(({ source }, index) => samples[course][source] ? index + 1 : 0).filter(Boolean);
  const current = open.indexOf(number);
  const next = open[current + 1] ? path(course, open[current + 1]) : '';
  display('<div class="split solve"><div class="workspace">' +
    '<section class="result" aria-label="실행 및 채점 결과" tabindex="-1" hidden><div class="result-head"><h2>실행 결과</h2><span class="verdict" role="status"></span></div>' +
    '<div class="result-detail"></div></section><section class="desk editor">' +
    '<header class="editor-head"><strong>내 코드</strong><span>Python 3</span></header>' + given +
    '<textarea class="code" aria-label="내 코드" maxlength="50000" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea>' +
    '<div class="actions"><button class="key" type="button" data-run>예시 실행</button><button class="key primary" type="button" data-submit>제출</button></div></section>' +
    '<p class="draft-feedback error" role="alert" hidden></p></div><article class="paper">' +
    '<nav class="neighbors" aria-label="문제 이동">' +
    (open[current - 1] ? '<a class="key" href="' + path(course, open[current - 1]) + '"><span aria-hidden="true">←</span> 이전 문제</a>' : '') +
    '<a class="key" href="' + path(course) + '">문제 목록</a>' +
    (next ? '<a class="key next-problem" href="' + next + '">다음 문제 <span aria-hidden="true">→</span></a>' : '') +
    '</nav><div class="meta"><strong>' + courses[course] + ' · ' + number +
    '번</strong><span data-attempts>내 제출 ' + attempts(key).length + '회</span></div><h1>' + escape(item.title) + '</h1>' +
    exercise + '<h3>출력</h3><p>' + escape(problem.output) + '</p><hr><h2>예시</h2>' + illustrated + '</article></div>' +
    '<dialog class="judge-dialog" aria-labelledby="judge-dialog-title">' +
    '<header><span aria-hidden="true">&gt;_</span> <span id="judge-dialog-title">CODE ME 채점 터미널</span></header>' +
    '<div class="terminal-body"><p class="terminal-verdict" role="status"></p><progress aria-label="채점 진행률" max="1"></progress>' +
    '<p class="terminal-count"></p><pre class="terminal-log" aria-label="채점 로그"></pre></div>' +
    '<footer class="actions"><button class="key terminal-close" type="button">닫기</button>' +
    (next ? '<a class="key primary terminal-next" href="' + next + '" hidden>다음 문제 <span aria-hidden="true">→</span></a>' : '') +
    '</footer></dialog>');
  const editor = screen.querySelector('textarea');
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
  let logs = [];
  function log(message) {
    logs.push(message);
    terminalLog.textContent = logs.slice(-6).join('\n');
  }
  function showResult() {
    if (resultPanel.isConnected && !dialog.open) resultPanel.scrollIntoView({ block: 'nearest' });
  }
  function terminalProgress({ phase, count, current }) {
    progress.max = count;
    if (phase === 'loading') log('> python 실행 환경 요청');
    if (phase === 'ready') {
      log('[준비] Python 실행 환경 연결');
      progress.value = 0;
    }
    if (phase === 'testing') terminalCount.textContent = '테스트 ' + current + ' / ' + count + ' 실행 중';
    if (phase === 'passed') {
      progress.value = current;
      log('[통과] 테스트 ' + current + ' / ' + count);
    }
  }
  const close = dialog.querySelector('.terminal-close');
  close.addEventListener('click', () => dialog.close());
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
  editor.addEventListener('keydown', event => {
    if (event.key === 'Tab' && !event.shiftKey && editor.selectionStart === editor.selectionEnd) {
      event.preventDefault();
      editor.setRangeText('    ', editor.selectionStart, editor.selectionEnd, 'end');
      editor.dispatchEvent(new Event('input'));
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
      terminalVerdict.textContent = '채점 중…';
      dialog.dataset.verdict = 'pending';
      progress.hidden = false;
      progress.removeAttribute('value');
      terminalCount.textContent = '';
      if (nextLink) nextLink.hidden = true;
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
      if (nextLink) nextLink.hidden = verdict !== 'accepted';
    }
    try {
      const result = await grade({ ...problem, cases: problem.cases.map(testCase => course ?
        { variables: { ...problem.constants, ...testCase.variables } } : testCase) }, code, submit, submit ? terminalProgress : undefined);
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
          submissions.unshift(saved);
        }
        const tries = screen.querySelector('[data-attempts]');
        if (status.isConnected && tries) tries.textContent = '내 제출 ' + attempts(key).length + '회';
      }
      const countText = result.count ? result.passed + ' / ' + result.count + ' 통과' : '';
      announce(verdict, verdict === 'accepted' ? (submit ? '✓ 정답입니다!' : '✓ 예시 통과!!') : statusLabels[verdict], countText);
      if (result.test) {
        const values = course ? coding(result.test.variables) : result.test.stdin;
        detail.innerHTML = '<p><strong>' + (course ? '주어진 값' : '입력') + '</strong></p><pre>' + escape(values) + '</pre>' +
          compare('정답', '나의 답', result.expected, result.output);
      }
      if (result.error) detail.insertAdjacentHTML('beforeend', '<p class="error">' +
        escape((result.line ? result.line + '번째 줄 · ' : '') + result.error) + '</p>');
      if (countText) detail.insertAdjacentHTML('beforeend', '<p class="hint">' + countText + '</p>');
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
      activeGrade = false;
      buttons.forEach(control => { control.disabled = false; });
      showResult();
    }
  });
}

async function loadStudentData() {
  if (!user || user.status !== 'approved' || user === preview) return;
  const [rows, saved, stats] = await Promise.all([
    request('/rest/v1/submissions?select=id,problem_key,verdict&order=created_at.desc&limit=1000'),
    request('/rest/v1/drafts?select=problem_key,code&limit=1000'),
    request('/rest/v1/rpc/problem_stats', { method: 'POST', body: {} })
  ]);
  submissions = rows;
  for (const row of saved) drafts.set(row.problem_key, row.code);
  summary = Object.fromEntries(stats.map(row => [row.problem_key, row]));
}

async function teacher() {
  display('<section class="paper"><h1>학생 관리</h1><p role="status">불러오는 중…</p></section>');
  const panel = screen.firstElementChild;
  const [students, reports] = await Promise.all([
    request('/rest/v1/profiles?select=id,name,school,birthday,status&role=eq.student&order=name.asc'),
    request('/rest/v1/reports?select=submission_id,created_at,submissions(problem_key,verdict,profiles(name))&order=created_at.desc')
  ]);
  if (!panel.isConnected) return;
  panel.innerHTML = '<h1>학생 관리</h1><p role="status"></p><div class="table-wrap"><table><thead><tr>' +
    '<th>학생 이름</th><th>학교</th><th>생일</th><th>상태</th><th>관리</th></tr></thead><tbody>' +
    students.map(student => '<tr><td>' + escape(student.name) + '</td><td>' + escape(student.school) + '</td><td>' +
      escape(student.birthday) + '</td><td>' + ({ pending: '승인 대기', approved: '승인', withdrawn: '탈퇴' })[student.status] +
      '</td><td><button class="key" data-student="' + student.id + '" data-next="' + (student.status === 'approved' ? 'withdrawn' : 'approved') +
      '">' + ({ pending: '승인', approved: '탈퇴', withdrawn: '복구' })[student.status] + '</button></td></tr>').join('') +
    '</tbody></table></div><hr><h2>채점 이상 신고</h2>' +
    (reports.length ? '<ul>' + reports.map(report => '<li>' + escape(report.submissions?.profiles?.name) + ' · ' +
      escape(problemTitle(report.submissions?.problem_key)) + ' <button class="key" data-accept="' +
      report.submission_id + '">정답 처리</button></li>').join('') + '</ul>' : '<p>신고된 제출이 없어요.</p>');
  for (const button of panel.querySelectorAll('button')) button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      if (button.dataset.student) {
        await request('/rest/v1/rpc/set_student_status', { method: 'POST', body: { target: button.dataset.student, next_status: button.dataset.next } });
      } else {
        await request('/rest/v1/rpc/accept_report', { method: 'POST', body: { target: button.dataset.accept } });
      }
      await teacher();
    } catch (error) {
      button.disabled = false;
      alertText(panel.querySelector('[role="status"]'), error.message);
    }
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
    await logout().catch(() => {});
    user = null;
    drafts.clear();
    submissions = [];
    summary = {};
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
  navigation.innerHTML = courses.map((title, index) => '<a class="key" href="' + path(index) + '"' +
    (view === 'course' && course === index ? ' aria-current="page"' : '') + '>' + title + '</a>').join('') +
    (user.role === 'teacher' ? '<a class="key" href="#teacher">학생 관리</a>' : '') +
    '<a href="#signout">로그아웃</a>';
  if (view === 'teacher' && user.role === 'teacher') return teacher();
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
  if (!connected && sessionStorage.getItem('codeme-demo-active') === 'yes') {
    user = preview;
    loadDemo();
  }
  await loadStudentData();
  window.addEventListener('hashchange', () => void route().catch(showError));
  await route();
}
void init().catch(showError);
