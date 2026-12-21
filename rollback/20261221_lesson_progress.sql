-- d5ed4f2와 기존 정의가 일치할 때만 사용하는 복구본. 운영 원본과 다르면 실제 백업으로 복구한다.
-- 승인 해제로 종료된 수업은 다시 열지 않는다.
begin;
drop trigger if exists codeme_close_withdrawn_class on public.profiles;
drop function if exists public.close_withdrawn_class();
drop policy if exists submissions_read on public.submissions;
create policy submissions_read on public.submissions for select to authenticated
using (public.is_teacher() or (public.is_approved() and user_id = auth.uid()));
drop policy if exists drafts_read on public.drafts;
create policy drafts_read on public.drafts for select to authenticated
using (public.is_teacher() or (public.is_approved() and user_id = auth.uid()));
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
commit;
