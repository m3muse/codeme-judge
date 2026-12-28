// EGO Lite 전용. 로컬 서버가 가상 REST·Realtime을 제공하며 운영 설정과 외부 통신을 차단한다.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { WebSocketServer } from 'ws';
const profiles = {
  t: { id: 't', name: '교사', role: 'teacher', status: 'approved' },
  a: { id: 'a', name: '가', role: 'student', status: 'pending' },
  b: { id: 'b', name: '나', role: 'student', status: 'approved' }
};
const submissions = [
  { id: '1', user_id: 't', problem_key: '0:4', verdict: 'accepted' },
  { id: '2', user_id: 'a', problem_key: '0:3', verdict: 'wrong' },
  { id: 'old-append', user_id: 'b', problem_key: '0:36', verdict: 'accepted' }
];
const access = {};
const sockets = new Map();
const errors = [];
const live = () => [...sockets.values()].filter(msg => msg.table === 'classroom_updates').length;
const emit = table => {
  for (const [ws, sub] of sockets) if (sub.table === table) {
    ws.send(JSON.stringify({ topic: sub.topic, event: 'postgres_changes', payload: { ids: [1] } }));
  }
};
let delay, delayed = false;
let legacyData = false;
async function api(url, id, data, send) {
  const q = url.searchParams;
  const who = q.get('user_id')?.slice(3);
  switch (url.pathname.split('/').at(-1)) {
    case 'account_state': return send([profiles[id]]);
    case 'profiles': return send([profiles.a, profiles.b]);
    case 'reports': return send([]);
    case 'logout': return send({});
    case 'drafts':
      if (data) {
        assert.equal(data.user_id,id);
        return send({});
      }
      assert.equal(who,id);
      return send(id === 't' ? [{ problem_key: '0:1', code: '# teacher' }] : []);
    case 'submissions': {
      if (data) {
        assert.equal(data.user_id,id);
        const row = { ...data, id: String(submissions.length+1) };
        submissions.push(row);
        emit('classroom_updates');
        return send([row]);
      }
      if (q.has('id')) return send([]);
      if (!who) return send(submissions.filter(r => profiles[r.user_id].role === 'student'));
      const rows = submissions.filter(r => r.user_id === who);
      if (who !== id) {
        assert.equal(id,'t');
        assert.equal(q.get('profiles.status'),'eq.approved');
        assert.equal(q.get('profiles.role'),'eq.student');
        assert.match(q.get('select'),/profiles!inner\(class_access!inner\(allowed_until\)\)/);
        assert.deepEqual(q.getAll('profiles.class_access.allowed_until'),['eq.'+access[who].allowed_until,'gt.now']);
        assert.ok(!q.get('select').includes('code'));
        if (delay && who === 'a') { delayed = true; await delay; }
        // 다른 사용자 행이 섞여 들어와도 화면에 노출하지 않는다.
        return send([...rows,submissions[0]]);
      }
      return send(rows);
    }
    case 'class_access':
      if (id !== 't') return send(access[id] ? [access[id]] : []);
      assert.equal(q.get('profiles.status'),'eq.approved');
      return send(Object.values(access).filter(r=>profiles[r.user_id].status === 'approved')
        .map(r=>({ ...r, profiles: profiles[r.user_id] })));
    case 'request_class_access':
      access[id] = { user_id: id, requested_at: new Date().toISOString() };
      break;
    case 'set_class_access':
      access[data.target] = { user_id: data.target, allowed_until: new Date(Date.now() +
        (data.action === 'allow' ? 7200000 : -1)).toISOString() };
      break;
    case 'set_student_status':
      profiles[data.target].status = data.next_status;
      if (data.next_status === 'withdrawn') delete access[data.target];
      break;
    default: throw Error(url.pathname);
  }
  emit('class_access');
  return send({});
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url,origin);
    const file = url.pathname.slice(1) || 'index.html';
    if (/^(rest|auth)\//.test(file)) {
      const id = req.headers.authorization?.split(' ')[1];
      assert.ok(Object.hasOwn(profiles,id));
      let body = '';
      for await (const chunk of req) body += chunk;
      res.setHeader('Content-Type','application/json');
      return await api(url,id,body && JSON.parse(body),json => res.end(JSON.stringify(json)));
    }
    if (file === 'config.js') return res.writeHead(200,{'Content-Type':'text/javascript'})
      .end("export const supabaseUrl=location.origin, supabasePublishableKey='test';");
    if (!/^(index\.html|style\.css|cat\.png|(catalog|examples)\.json|(app|account|judge|judge-worker|mascot|realtime|problems)\.js|pyodide\/[\w.-]+)$/.test(file))
      return res.writeHead(404).end();
    const types = {html:'text/html; charset=utf-8', js:'text/javascript', mjs:'text/javascript',
      css:'text/css', wasm:'application/wasm', json:'application/json', png:'image/png'};
    res.setHeader('Content-Type',types[file.split('.').at(-1)] ?? 'application/octet-stream');
    res.setHeader('Content-Security-Policy', "default-src 'self' 'unsafe-inline' 'unsafe-eval' blob: data:; connect-src 'self' ws://127.0.0.1:*");
    const content = await readFile(new URL('../'+file,import.meta.url));
    if (file.endsWith('.json')) res.setHeader('Cache-Control', 'no-store');
    if (file === 'catalog.json') {
      // 기존 번호와 배열 순서가 다른 경우를 만든다.
      const catalog = JSON.parse(content);
      if (legacyData) {
        for (const rows of catalog) for (const row of rows) delete row.number;
        return res.end(JSON.stringify(catalog));
      }
      const rows = catalog[0];
      const before = rows.findIndex(row => row.source === 35);
      const append = rows.findIndex(row => row.source === 36);
      [rows[before], rows[append]] = [rows[append], rows[before]];
      return res.end(JSON.stringify(catalog));
    }
    if (legacyData && file === 'examples.json') {
      const examples = JSON.parse(content);
      examples['0:36'].pop();
      return res.end(JSON.stringify(examples));
    }
    if (file === 'problems.js') return res.end(content.toString() + '\ndelete samples[0][35];\n');
    if (file !== 'index.html') return res.end(content);
    // 이 서버의 가상 계정 탭에서만 확인 대화상자와 15초 대체 폴링을 제어한다.
    res.end(content.toString().replace('<head>',`<head><script>
      window.confirm = () => true;
      const interval = window.setInterval;
      window.setInterval = (fn,ms) => ms === 15000 ? 0 : interval(fn,ms);
      sessionStorage.setItem('codeme-auth',JSON.stringify({access_token:location.search.slice(1)}));
    </script>`));
  } catch (error) {
    errors.push(error);
    res.writeHead(500).end();
  }
});
const realtime = new WebSocketServer({server});
realtime.on('connection', ws => {
  ws.on('close',()=>sockets.delete(ws));
  ws.on('message',raw=>{
    const {event,topic,ref,payload} = JSON.parse(raw);
    if (event === 'phx_join') sockets.set(ws,{topic,...payload.config.postgres_changes[0]});
    ws.send(JSON.stringify({topic,ref,event:'phx_reply',payload:{status:'ok',response:{postgres_changes:[{id:1}]}}}));
  });
});
const task = await createTaskSpace('CodeMe local lesson QA');
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin = 'http://127.0.0.1:'+server.address().port;
async function session(id,hash) {
  const page = id === 't' ? task.page('p1') : await task.newPage();
  await page.goto(origin+'/?'+id+'#'+hash);
  return page;
}
async function clickWhenReady(page,selector) {
  await page.waitForSelector(selector,{state:'visible',timeout:10000});
  await page.click(selector);
}

async function waitFor(test) {
  for (let i=0; i<300; i++) {
    if (test()) return;
    await new Promise(resolve => setTimeout(resolve,50));
  }
  assert.fail('대기 시간 초과: '+test);
}
try {
  const t = await session('t','teacher');
  const go = hash => t.evaluate(hash=>{ location.hash=hash; }, hash);
  const check = (name, states) => t.waitForFunction(([name,states]) =>
    document.querySelector('th[data-progress-label]')?.textContent === name &&
    [...document.querySelectorAll('td.problem-status')].slice(0,3).map(td=>td.textContent).join(',') === states,[name,states]);
  const click = (action,id) => clickWhenReady(t,'[data-access="'+action+'"][data-target="'+id+'"]');
  const own = () => check('내 상태','새 문제,새 문제,✓ 해결');
  await clickWhenReady(t,'[data-student="a"]');
  await t.waitForSelector('[data-student="a"][data-next="withdrawn"]');
  await go('course/1');
  await own();
  assert.equal(live(),0);
  const a = await session('a','course/1/1');
  await t.waitForSelector('[data-target="a"]');
  await own();
  await click('allow','a');
  await check('가 학생','새 문제,도전 중,새 문제');
  await a.waitForSelector('textarea',{state:'visible'});
  await a.fill('textarea','print(input())');
  await a.click('[data-submit]');
  await waitFor(()=>submissions.at(-1).user_id === 'a' && submissions.length >= 4);
  await check('가 학생','✓ 해결,도전 중,새 문제');
  assert.equal(submissions.at(-1).user_id,'a');
  await go('home');
  await t.waitForFunction(()=>document.querySelector('h1')?.textContent === '가 학생' && document.querySelector('progress')?.value === 1);
  await go('course/1/1');
  await t.waitForSelector('.editor-state .is-accepted');
  assert.equal(await t.evaluate(()=>document.querySelector('textarea').value),'# teacher');
  assert.equal(await t.evaluate(()=>document.querySelectorAll('.problem-menu .is-accepted').length),1);
  const b = await session('b','course/1/1');
  await click('allow','b');
  await t.waitForFunction(()=>document.querySelector('.editor-state')?.textContent === '나 학생 새 문제');
  assert.equal(await t.evaluate(()=>document.querySelector('textarea').value),'# teacher');
  await go('course/1');
  await check('나 학생','새 문제,새 문제,새 문제');
  await b.waitForSelector('textarea',{state:'visible'});
  await b.fill('textarea','print(999)');
  await b.click('[data-submit]');
  await waitFor(()=>submissions.at(-1).user_id === 'b' && submissions.length >= 5);
  await check('나 학생','도전 중,새 문제,새 문제');
  await clickWhenReady(t,'[data-select="a"]');
  await check('가 학생','✓ 해결,도전 중,새 문제');
  await t.reload();
  await check('가 학생','✓ 해결,도전 중,새 문제');
  await waitFor(()=>live() === 1);
  let release;
  delay = new Promise(resolve=>{release=resolve;});
  emit('classroom_updates');
  await waitFor(()=>delayed);
  await clickWhenReady(t,'[data-select="b"]');
  await check('나 학생','도전 중,새 문제,새 문제');
  release();
  delay = null;
  await click('end','a');
  await check('나 학생','도전 중,새 문제,새 문제');
  await t.waitForTimeout(300); // 수업 종료 알림으로 시작된 갱신이 끝난 뒤 연결을 끊는다.
  for (const [ws,sub] of sockets) if (sub.table === 'classroom_updates') {
    ws.close();
  }
  await waitFor(()=>live() === 0);
  submissions.push({ id:'5', user_id:'b', problem_key:'0:3', verdict:'accepted' });
  await check('나 학생','도전 중,✓ 해결,새 문제');
  await waitFor(()=>live() === 1);
  await click('end','b');
  await own();
  await waitFor(()=>live() === 0);
  await clickWhenReady(b,'[data-request]');
  await click('allow','b');
  await check('나 학생','도전 중,✓ 해결,새 문제');
  access.b.allowed_until = new Date(Date.now()+1600).toISOString();
  emit('class_access');
  await own();
  await waitFor(()=>live() === 0);
  await clickWhenReady(b,'[data-request]');
  await click('allow','b');
  await check('나 학생','도전 중,✓ 해결,새 문제');
  const appendLink = 'a[href="#course/1/33"]';
  const appendTitle = '정수 목록 끝에 값 추가하기';
  await b.evaluate(() => { location.hash = 'course/1'; });
  for (const page of [t, b]) {
    await page.waitForFunction(link => document.querySelector('.problem-list ' + link)?.closest('tr')
      .querySelector('.number').textContent === '33', appendLink);
    assert.ok(await page.evaluate(link => Boolean(document.querySelector('.problem-list ' + link).closest('tr')
      .querySelector('.is-accepted')), appendLink));
    await page.evaluate(() => { location.hash = 'course/1/33'; });
    await page.waitForFunction(title => document.querySelector('.solve h1')?.textContent === title, appendTitle);
    assert.deepEqual(await page.evaluate(() => ({
      number: document.querySelector('.meta strong').textContent,
      current: document.querySelector('.problem-menu [aria-current] .number').textContent,
      closed: document.querySelector('.problem-menu .is-closed .number').textContent,
      next: document.querySelector('[title="다음 문제"]').hash,
      sample: [...[...document.querySelectorAll('.sample')].at(1).querySelectorAll('pre')].map(pre => pre.textContent)
    })), { number: 'Python Basics · 33번', current: '33', closed: '32', next: '#course/1/34', sample: ['7\n0', '[7, 0]'] });
  }
  assert.deepEqual(await b.evaluate(() => {
    const probe = document.createElement('div');
    probe.innerHTML = '<pre>\n  값</pre>';
    return [probe.firstChild.textContent, getComputedStyle(document.querySelector('.sample pre')).whiteSpace];
  }), ['  값', 'pre-wrap']);
  await b.fill('textarea', 'numbers = [int(value) for value in input().split()]\nprint(numbers + [int(input())])');
  await b.click('[data-submit]');
  await waitFor(() => submissions.at(-1).problem_key === '0:36');
  assert.equal(submissions.at(-1).verdict, 'accepted');
  assert.equal(await b.evaluate(() => document.querySelectorAll('.judge-dialog .case-detail > pre')[2].textContent), '\n0');
  await b.evaluate(() => { location.hash = 'course/1/1'; });
  await b.waitForFunction(() => document.querySelector('.meta strong')?.textContent === 'Python Basics · 1번');
  await b.fill('textarea', 'print(input())');
  await b.click('[data-submit]');
  await waitFor(() => submissions.at(-1).problem_key === '0:1');
  assert.equal(submissions.at(-1).verdict, 'accepted');
  assert.equal(await b.evaluate(() => document.querySelectorAll('.judge-dialog .case-detail > pre')[3].textContent), '  앞 공백');
  await go('teacher/compare');
  await t.waitForFunction(title => [...document.querySelectorAll('[data-comparison] tr')].some(row =>
    row.querySelector('.problem-title')?.textContent === title &&
    row.querySelector('.number').textContent === '33' && row.textContent.includes('✓ 해결')), appendTitle);
  legacyData = true;
  await b.goto(origin + '/?b#course/1/33');
  await b.reload();
  await b.waitForFunction(title => document.querySelector('.solve h1')?.textContent === title, appendTitle);
  assert.deepEqual(await b.evaluate(() => [...document.querySelectorAll('.sample pre')].map(pre => pre.textContent)),
    ['1 3\n5', '[1, 3, 5]']);
  legacyData = false;
  await b.reload();
  await b.waitForFunction(() => document.querySelectorAll('.sample').length === 2);
  await go('teacher');
  await clickWhenReady(t,'[data-student="b"]');
  await waitFor(()=>live() === 0);
  await go('course/1');
  await own();
  assert.equal(submissions.filter(r=>r.user_id==='t').length,1);
  await go('signout');
  await waitFor(()=>![...sockets.values()].some(s=>!s.filter));
  assert.deepEqual(errors,[]);
  console.log('EGO Lite 교사·학생 2명 승인, 입장, 실제 채점·모의 실시간 반영, 전환, 새로고침, 지연 응답, 종료, 승인 취소, 구독 해제 확인');
} finally {
  if (errors.length) console.error(errors[0]);
  for (const client of realtime.clients) client.terminate();
  realtime.close();
  server.closeAllConnections();
  server.close();
}
