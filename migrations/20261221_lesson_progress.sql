begin;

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

drop policy if exists submissions_read on public.submissions;
create policy submissions_read on public.submissions for select to authenticated
using ((public.is_approved() and user_id = auth.uid()) or
  (public.is_teacher() and exists (
    select 1 from public.profiles p where p.id = submissions.user_id and p.role = 'student' and p.status = 'approved'
  )));
drop policy if exists drafts_read on public.drafts;
create policy drafts_read on public.drafts for select to authenticated
using ((public.is_approved() and user_id = auth.uid()) or
  (public.is_teacher() and exists (
    select 1 from public.profiles p where p.id = drafts.user_id and p.role = 'student' and p.status = 'approved'
  )));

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
    and exists (select 1 from public.profiles where id = target and role = 'student' and status = 'approved');
end
$$;

commit;
