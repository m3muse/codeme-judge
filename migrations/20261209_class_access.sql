-- 입장 허락: 학생이 로그인하면 입장 요청을 보내고, 선생님이 허락하면 2시간 동안 풀 수 있다.
-- 제출·초안 저장·신고는 DB 규칙에서도 허락된 시간 안에서만 받는다. 여러 번 적용해도 된다.
begin;

create table if not exists public.class_access (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  requested_at timestamptz,
  allowed_until timestamptz,
  changed_at timestamptz not null default now()
);
alter table public.class_access enable row level security;
revoke all on public.class_access from anon, authenticated;
grant select on public.class_access to authenticated;
drop policy if exists class_access_read on public.class_access;
create policy class_access_read on public.class_access for select to authenticated
using (public.is_teacher() or user_id = auth.uid());

create or replace function public.has_class_access() returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_teacher() or exists (
    select 1 from public.class_access a join public.profiles p on p.id = a.user_id
    where a.user_id = auth.uid() and p.status = 'approved' and a.allowed_until > now()
  )
$$;

create or replace function public.request_class_access() returns void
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

create or replace function public.set_class_access(target uuid, action text) returns void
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
    and exists (select 1 from public.profiles where id = target and role = 'student');
end
$$;

revoke execute on function public.has_class_access(), public.request_class_access(),
  public.set_class_access(uuid,text) from public, anon;
grant execute on function public.has_class_access(), public.request_class_access(),
  public.set_class_access(uuid,text) to authenticated;

drop policy if exists submissions_insert on public.submissions;
create policy submissions_insert on public.submissions for insert to authenticated
with check (public.is_approved() and public.has_class_access() and user_id = auth.uid());
drop policy if exists drafts_insert on public.drafts;
create policy drafts_insert on public.drafts for insert to authenticated
with check (public.is_approved() and public.has_class_access() and user_id = auth.uid());
drop policy if exists drafts_update on public.drafts;
create policy drafts_update on public.drafts for update to authenticated
using (public.is_approved() and public.has_class_access() and user_id = auth.uid())
with check (public.is_approved() and public.has_class_access() and user_id = auth.uid());
drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert to authenticated
with check (public.is_approved() and public.has_class_access() and user_id = auth.uid() and exists (
  select 1 from public.submissions s where s.id = submission_id and s.user_id = auth.uid()
));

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

commit;
