create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  login_id text not null unique constraint profiles_login_id_check
    check (char_length(login_id) <= 254 and login_id ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  name text not null check (char_length(name) between 1 and 120),
  school text not null constraint profiles_school_check
    check (school in ('BIBA','BSB','BWYA','DULWICH','ISB','KISB','WAB','YCIS','LOCAL','NONE')),
  birthday date not null check (birthday <= current_date),
  status text not null default 'pending' check (status in ('pending','approved','withdrawn')),
  role text not null default 'student' check (role in ('student','teacher'))
);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  problem_key text not null check (problem_key ~ '^[01]:[1-9][0-9]{0,2}$'),
  code text not null check (char_length(code) <= 50000),
  verdict text not null check (verdict in ('accepted','wrong','error','timeout')),
  created_at timestamptz not null default now()
);
create index submissions_user_idx on public.submissions(user_id, created_at desc);
create index submissions_problem_idx on public.submissions(problem_key);

create table public.drafts (
  user_id uuid references public.profiles(id) on delete cascade,
  problem_key text check (problem_key ~ '^[01]:[1-9][0-9]{0,2}$'),
  code text not null check (char_length(code) <= 50000),
  updated_at timestamptz,
  primary key (user_id, problem_key)
);
create index drafts_problem_user_idx on public.drafts(problem_key, user_id);

create function public.touch_draft() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := statement_timestamp();
  return new;
end
$$;
create trigger codeme_touch_draft before insert or update on public.drafts
for each row execute function public.touch_draft();

create table public.reports (
  submission_id uuid primary key references public.submissions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create function public.create_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles(id, login_id, name, school, birthday)
  values (new.id, lower(btrim(new.email)), btrim(new.raw_user_meta_data->>'name'),
          new.raw_user_meta_data->>'school',
          (new.raw_user_meta_data->>'birthday')::date);
  return new;
end
$$;
create trigger codeme_create_profile after insert on auth.users
for each row execute function public.create_profile();

create function public.is_approved() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'approved')
$$;

create function public.is_teacher() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'approved' and role = 'teacher')
$$;

create function public.account_state()
returns table(id uuid, name text, status text, role text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.name, p.status, p.role from public.profiles p where p.id = auth.uid();
$$;

create function public.taken_names(candidates text[]) returns setof text
language sql stable security definer set search_path = ''
as $$
  select users.email from auth.users
  where cardinality(candidates) between 1 and 10 and users.email = any(candidates)
    and users.email ~ '^[0-9a-f]{56}@login[.]codeme[.]invalid$';
$$;

create function public.problem_stats()
returns table(problem_key text, submissions integer, accepted integer, solvers integer)
language sql stable security definer set search_path = ''
as $$
  select s.problem_key, count(*)::integer, count(*) filter (where verdict = 'accepted')::integer,
         count(distinct user_id) filter (where verdict = 'accepted')::integer
  from public.submissions s where public.is_approved() group by s.problem_key;
$$;

create function public.set_student_status(target uuid, next_status text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_teacher() or next_status not in ('approved','withdrawn') then
    raise exception '학생 상태를 변경할 수 없어요.';
  end if;
  update public.profiles set status = next_status where id = target and role = 'student';
end
$$;

create function public.accept_report(target uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_teacher() or not exists (select 1 from public.reports where submission_id = target) then
    raise exception '신고된 제출을 변경할 수 없어요.';
  end if;
  update public.submissions set verdict = 'accepted' where id = target;
  delete from public.reports where submission_id = target;
end
$$;

-- 입장 허락: 선생님이 허락한 2시간 동안만 제출·초안 저장·신고를 받는다.
create table public.class_access (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  requested_at timestamptz,
  allowed_until timestamptz,
  changed_at timestamptz not null default now()
);

-- 승인 해제 시 기존 수업도 종료한다. 복구해도 입장 허락은 다시 받아야 한다.
create or replace function public.close_withdrawn_class() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.class_access set requested_at = null, allowed_until = now(), changed_at = now()
  where user_id = new.id and (requested_at is not null or allowed_until > now());
  return new;
end
$$;
revoke execute on function public.close_withdrawn_class() from public, anon, authenticated;
drop trigger if exists codeme_close_withdrawn_class on public.profiles;
create trigger codeme_close_withdrawn_class after update of status on public.profiles
for each row when (new.status <> 'approved') execute function public.close_withdrawn_class();

create function public.has_class_access() returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_teacher() or exists (
    select 1 from public.class_access a join public.profiles p on p.id = a.user_id
    where a.user_id = auth.uid() and p.status = 'approved' and a.allowed_until > now()
  )
$$;

create function public.request_class_access() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_approved() then
    raise exception '승인된 학생만 입장을 요청할 수 있어요.';
  end if;
  insert into public.class_access (user_id, requested_at, changed_at)
    values (auth.uid(), now(), now())
    on conflict (user_id) do update set
      requested_at = case when public.class_access.allowed_until > now()
        then public.class_access.requested_at else now() end,
      changed_at = now();
end
$$;

create function public.set_class_access(target uuid, action text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_teacher() or action not in ('allow','deny','end') then
    raise exception '입장 상태를 바꿀 수 없어요.';
  end if;
  update public.class_access set
    allowed_until = case action when 'allow' then now() + interval '2 hours'
      when 'end' then now() else allowed_until end,
    requested_at = null,
    changed_at = now()
  where user_id = target
    and exists (select 1 from public.profiles where id = target and role = 'student' and status = 'approved');
end
$$;

alter table public.class_access enable row level security;
revoke all on public.class_access from anon, authenticated;
grant select on public.class_access to authenticated;
create policy class_access_read on public.class_access for select to authenticated
using (public.is_teacher() or user_id = auth.uid());

alter table public.profiles enable row level security;
alter table public.submissions enable row level security;
alter table public.drafts enable row level security;
alter table public.reports enable row level security;

revoke all on public.profiles, public.submissions, public.drafts, public.reports from anon, authenticated;
grant select on public.profiles, public.submissions, public.drafts, public.reports to authenticated;
grant insert on public.submissions, public.reports to authenticated;
grant insert, update on public.drafts to authenticated;

create policy profiles_read on public.profiles for select to authenticated
using (public.is_teacher() or (public.is_approved() and id = auth.uid()));
create policy submissions_read on public.submissions for select to authenticated
using ((public.is_approved() and user_id = auth.uid()) or
  (public.is_teacher() and exists (
    select 1 from public.profiles p where p.id = submissions.user_id and p.role = 'student' and p.status = 'approved'
  )));
create policy submissions_insert on public.submissions for insert to authenticated
with check (public.is_approved() and public.has_class_access() and user_id = auth.uid());
create policy drafts_read on public.drafts for select to authenticated
using ((public.is_approved() and user_id = auth.uid()) or
  (public.is_teacher() and exists (
    select 1 from public.profiles p where p.id = drafts.user_id and p.role = 'student' and p.status = 'approved'
  )));
create policy drafts_insert on public.drafts for insert to authenticated
with check (public.is_approved() and public.has_class_access() and user_id = auth.uid());
create policy drafts_update on public.drafts for update to authenticated
using (public.is_approved() and public.has_class_access() and user_id = auth.uid())
with check (public.is_approved() and public.has_class_access() and user_id = auth.uid());
create policy reports_read on public.reports for select to authenticated
using (public.is_teacher() or (public.is_approved() and user_id = auth.uid()));
create policy reports_insert on public.reports for insert to authenticated
with check (public.is_approved() and public.has_class_access() and user_id = auth.uid() and exists (
  select 1 from public.submissions s where s.id = submission_id and s.user_id = auth.uid()
));

revoke execute on function public.create_profile() from public, anon, authenticated;
revoke execute on function public.touch_draft() from public, anon, authenticated;
revoke execute on function public.taken_names(text[]) from public;
grant execute on function public.taken_names(text[]) to anon, authenticated;
revoke execute on function public.is_approved(), public.is_teacher(), public.account_state(),
  public.problem_stats(), public.set_student_status(uuid,text), public.accept_report(uuid) from public, anon;
grant execute on function public.is_approved(), public.is_teacher(), public.account_state(),
  public.problem_stats(), public.set_student_status(uuid,text), public.accept_report(uuid) to authenticated;
revoke execute on function public.has_class_access(), public.request_class_access(),
  public.set_class_access(uuid,text) from public, anon;
grant execute on function public.has_class_access(), public.request_class_access(),
  public.set_class_access(uuid,text) to authenticated;

create table if not exists public.classroom_updates (
  problem_key text primary key check (problem_key ~ '^[01]:[1-9][0-9]{0,2}$'),
  changed_at timestamptz not null
);
alter table public.classroom_updates enable row level security;
revoke all on public.classroom_updates from anon, authenticated;
grant select on public.classroom_updates to authenticated;
drop policy if exists classroom_updates_teacher_read on public.classroom_updates;
create policy classroom_updates_teacher_read on public.classroom_updates for select to authenticated
using (public.is_teacher());

create or replace function public.notify_classroom_update() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.classroom_updates (problem_key, changed_at)
    values (new.problem_key, clock_timestamp())
    on conflict (problem_key) do update set changed_at = excluded.changed_at;
  return new;
end
$$;

drop trigger if exists codeme_classroom_submission on public.submissions;
create trigger codeme_classroom_submission after insert or update of verdict on public.submissions
for each row execute function public.notify_classroom_update();
drop trigger if exists codeme_classroom_draft on public.drafts;
create trigger codeme_classroom_draft after insert or update of code on public.drafts
for each row execute function public.notify_classroom_update();
revoke execute on function public.notify_classroom_update() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'classroom_updates'
     ) then
    alter publication supabase_realtime add table public.classroom_updates;
  end if;
end
$$;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'class_access'
     ) then
    alter publication supabase_realtime add table public.class_access;
  end if;
end
$$;
