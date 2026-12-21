import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { PGlite } = createRequire(import.meta.url)('@electric-sql/pglite');
const db = new PGlite();
const teacher = '00000000-0000-0000-0000-000000000001';
const a = '00000000-0000-0000-0000-000000000002';
const b = '00000000-0000-0000-0000-000000000003';
const as = id => db.exec("set role authenticated; set test.uid = '" + id + "'");
const rows = async sql => (await db.query(sql)).rows;
await db.exec(`
  create role authenticated;
  create role anon;
  create schema auth;
  grant usage on schema auth to authenticated;
  create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid')::uuid$$;
`);
const upgrade = process.argv.includes('--upgrade');
await db.exec(upgrade ? execFileSync('git',['show','d5ed4f2:schema.sql'],{encoding:'utf8'}) : readFileSync('schema.sql','utf8'));
const migration = readFileSync('migrations/20261221_lesson_progress.sql', 'utf8');
for (const [index, id] of [teacher,a,b].entries()) {
  await db.query(`insert into auth.users values ($1,$2,'{"name":"test","school":"NONE","birthday":"2000-01-01"}')`, [id,index+'@example.test']);
  await db.query(`insert into submissions(user_id, problem_key, code, verdict) values ($1,$2,'test','accepted')`, [id,'0:'+(index+1)]);
  await db.query(`insert into drafts(user_id, problem_key, code) values ($1,'0:1','test')`, [id]);
}
await db.exec(`update profiles set status='approved',role='teacher' where id='${teacher}'`);
const records = () => rows(`
  select user_id,problem_key,code,verdict from submissions
  union all select user_id,problem_key,code,null from drafts order by 1,2,4
`);
const definitions = () => rows(`
  select policyname as name,qual as definition from pg_policies
    where schemaname='public' and policyname in ('submissions_read','drafts_read')
  union all select proname,replace(pg_get_functiondef(oid),chr(13),'') from pg_proc
    where pronamespace='public'::regnamespace and proname in ('set_class_access','close_withdrawn_class')
  union all select tgname,pg_get_triggerdef(oid) from pg_trigger
    where tgrelid='public.profiles'::regclass and tgname='codeme_close_withdrawn_class' order by 1
`);
const original = await records();
const before = await definitions();
if (upgrade) {
  await db.exec(migration);
  const after = await definitions();
  assert.equal(after.length,5);
  await db.exec(migration);
  assert.deepEqual(await definitions(),after);
  await db.exec(readFileSync('rollback/20261221_lesson_progress.sql','utf8'));
  assert.deepEqual(await definitions(),before);
  assert.deepEqual(await records(),original);
  await db.exec(migration);
  assert.deepEqual(await definitions(),after);
  console.log('d5ed4f2 → 반복 적용 → 원상복구 → 재적용 및 가상 데이터 보존 확인');
}
async function visible(ids) {
  for (const table of ['submissions','drafts']) {
    assert.deepEqual((await rows('select user_id from '+table+' order by user_id')).map(row=>row.user_id),ids);
  }
}
await as(teacher);
await visible([teacher]);
await db.exec(`select set_student_status('${a}','approved'), set_student_status('${b}','approved')`);
await visible([teacher,a,b]);
await as(a);
await visible([a]);
await assert.rejects(db.exec(`select set_class_access('${a}','allow')`));
await db.exec('select request_class_access()');
await as(teacher);
await db.exec(`select set_class_access('${a}','allow')`);
await as(a);
assert.equal((await rows('select has_class_access() as ok'))[0].ok,true);
await assert.rejects(db.exec(`insert into submissions(user_id,problem_key,code,verdict) values ('${b}','0:1','test','wrong')`));
await as(teacher);
await db.exec(`select set_student_status('${a}','withdrawn'); select set_class_access('${a}','allow')`);
await visible([teacher,b]);
await as(a);
await visible([]);
await as(teacher);
await db.exec(`select set_student_status('${a}','approved')`);
await visible([teacher,a,b]);
await as(a);
assert.equal((await rows('select has_class_access() as ok'))[0].ok,false);
await db.exec('reset role');
assert.deepEqual(await records(),original);
await db.close();
console.log('가상 DB 권한, 승인 취소, 복구, 수업 종료 및 기록 보존 확인');
