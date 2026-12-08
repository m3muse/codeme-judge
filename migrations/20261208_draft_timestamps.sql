begin;

alter table public.drafts add column if not exists updated_at timestamptz;
create index if not exists drafts_problem_user_idx on public.drafts(problem_key, user_id);

create or replace function public.touch_draft() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := statement_timestamp();
  return new;
end
$$;

drop trigger if exists codeme_touch_draft on public.drafts;
create trigger codeme_touch_draft before insert or update on public.drafts
for each row execute function public.touch_draft();
revoke execute on function public.touch_draft() from public, anon, authenticated;

commit;
