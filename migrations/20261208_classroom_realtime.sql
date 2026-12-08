begin;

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

commit;
