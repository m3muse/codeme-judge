-- 로그인 아이디: 로그인은 아이디(영문 소문자·숫자·_ 4~20자)로, 화면에는 학생 이름을 보여 준다.
-- 같은 이름은 여러 명 가입할 수 있고 아이디는 겹치지 않는다. 여러 번 적용해도 된다.
-- 이 마이그레이션 전에 가입한 계정은 login_id가 비어 있다(이름으로 로그인하던 계정).
begin;

alter table public.profiles add column if not exists login_id text;
alter table public.profiles drop constraint if exists profiles_login_id_check;
alter table public.profiles add constraint profiles_login_id_check check (login_id ~ '^[a-z0-9_]{4,20}$');
create unique index if not exists profiles_login_id_key on public.profiles(login_id);

create or replace function public.create_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles(id, login_id, name, school, birthday)
  values (new.id, lower(btrim(new.raw_user_meta_data->>'login_id')), btrim(new.raw_user_meta_data->>'name'),
          new.raw_user_meta_data->>'school',
          (new.raw_user_meta_data->>'birthday')::date);
  return new;
end
$$;
revoke execute on function public.create_profile() from public, anon, authenticated;

commit;
