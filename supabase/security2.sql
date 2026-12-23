-- 우리의기록: 보안 강화 (초대 코드 잠금 · 탈퇴)
-- Supabase → SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 괜찮아요.

-- 1) 초대 코드를 틀린 횟수를 적어 두는 표. 앱에서는 읽거나 쓸 수 없고 아래 기능만 다룬다.
create table if not exists public.join_guard (
  user_id uuid primary key references auth.users (id) on delete cascade,
  fails int not null default 0,
  locked_at timestamptz
);
alter table public.join_guard enable row level security;
revoke all on public.join_guard from anon, authenticated;

-- 2) 초대 코드로 들어가기: 5번 틀리면 잠근다. 1시간 뒤 풀리고, 이메일로 본인 확인을 하면 바로 풀린다.
--    들어오면 초대 코드를 새것으로 바꿔서, 쓴 코드는 다시 못 쓰게 한다.
--    실수로 공간을 따로 만든 사람도, 그 공간이 비어 있고 혼자라면 그 공간을 닫고 들어올 수 있다.
create or replace function public.join_space(p_code text, p_name text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_mine uuid;
  v_fails int;
  v_locked timestamptz;
begin
  if auth.uid() is null then raise exception 'URI_SIGNIN'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'URI_INPUT'; end if;

  -- 이미 공간이 있으면: 혼자이고 아무것도 안 남긴 빈 공간일 때만 옮길 수 있다.
  select space_id into v_mine from public.members where user_id = auth.uid();
  if v_mine is not null then
    perform 1 from public.spaces where id = v_mine for update;
    if (select count(*) from public.members where space_id = v_mine) > 1
       or exists (select 1 from public.items where space_id = v_mine) then
      raise exception 'URI_ALREADY';
    end if;
  end if;

  insert into public.join_guard (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  select fails, locked_at into v_fails, v_locked from public.join_guard where user_id = auth.uid() for update;
  if v_locked is not null then
    if v_locked > now() - interval '1 hour' then
      return jsonb_build_object('status', 'locked', 'until', v_locked + interval '1 hour');
    end if;
    update public.join_guard set fails = 0, locked_at = null where user_id = auth.uid();
    v_fails := 0;
  end if;

  select id into v_id from public.spaces where code = upper(trim(p_code)) for update;
  if v_id is not null and v_id = v_mine then raise exception 'URI_OWN_CODE'; end if;
  if v_id is null then
    v_fails := v_fails + 1;
    if v_fails >= 5 then
      update public.join_guard set fails = v_fails, locked_at = now() where user_id = auth.uid();
      return jsonb_build_object('status', 'locked', 'until', now() + interval '1 hour');
    end if;
    update public.join_guard set fails = v_fails where user_id = auth.uid();
    return jsonb_build_object('status', 'bad', 'left', 5 - v_fails);
  end if;

  if (select count(*) from public.members where space_id = v_id) >= 2 then raise exception 'URI_FULL'; end if;
  if v_mine is not null then
    delete from public.members where user_id = auth.uid();
    delete from public.spaces where id = v_mine;
  end if;
  insert into public.members (space_id, user_id, name) values (v_id, auth.uid(), left(trim(p_name), 10));
  update public.spaces set code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)) where id = v_id;
  delete from public.join_guard where user_id = auth.uid();
  return jsonb_build_object('status', 'ok');
end
$$;

-- 3) 잠금 풀기: 잠긴 뒤에 이메일 확인 코드로 다시 로그인한 사람만 풀 수 있다.
create or replace function public.unlock_join()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_locked timestamptz;
begin
  if auth.uid() is null then raise exception 'URI_SIGNIN'; end if;
  select locked_at into v_locked from public.join_guard where user_id = auth.uid() for update;
  if v_locked is null then return true; end if;
  if not exists (
    select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) a
    where a ->> 'method' in ('otp', 'magiclink') and (a ->> 'timestamp')::bigint >= floor(extract(epoch from v_locked))
  ) then return false; end if;
  update public.join_guard set fails = 0, locked_at = null where user_id = auth.uid();
  return true;
end
$$;

-- 4) 탈퇴: 내 계정을 지운다. 방에 나 혼자였다면 방과 그 안의 글도 함께 지운다.
--    애인이 남아 있으면 방과 기록은 애인에게 그대로 남는다. (사진 파일은 앱이 먼저 지운다)
create or replace function public.delete_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_space uuid;
begin
  if auth.uid() is null then raise exception 'URI_SIGNIN'; end if;
  select space_id into v_space from public.members where user_id = auth.uid();
  delete from public.members where user_id = auth.uid();
  if v_space is not null and not exists (select 1 from public.members where space_id = v_space) then
    delete from public.spaces where id = v_space;
  end if;
  delete from auth.users where id = auth.uid();
end
$$;

revoke execute on function public.join_space(text, text) from public, anon;
revoke execute on function public.unlock_join() from public, anon;
revoke execute on function public.delete_account() from public, anon;
grant execute on function public.join_space(text, text) to authenticated;
grant execute on function public.unlock_join() to authenticated;
grant execute on function public.delete_account() to authenticated;
