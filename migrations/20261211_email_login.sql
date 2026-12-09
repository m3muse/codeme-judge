-- 이메일 로그인: 로그인은 이메일로 하고 이메일 인증은 하지 않는다(선생님 결정).
-- profiles.login_id에 소문자 이메일을 넣는다. 학교에 '학생 아님'(NONE)을 더한다. 여러 번 적용해도 된다.
-- 비밀번호는 브라우저에서 해시해 보내므로 DB 쪽 변경은 없다.
begin;

alter table public.profiles drop constraint if exists profiles_login_id_check;
alter table public.profiles add constraint profiles_login_id_check
  check (char_length(login_id) <= 254 and login_id ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$');

alter table public.profiles drop constraint if exists profiles_school_check;
alter table public.profiles add constraint profiles_school_check
  check (school in ('BIBA','BSB','BWYA','DULWICH','ISB','KISB','WAB','YCIS','LOCAL','NONE'));

create or replace function public.create_profile() returns trigger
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
revoke execute on function public.create_profile() from public, anon, authenticated;

commit;
