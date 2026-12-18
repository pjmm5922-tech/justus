-- 알림 기능에 필요한 표 두 개. Supabase → SQL Editor 에 붙여넣고 Run 을 누르세요. 여러 번 실행해도 괜찮아요.
-- 두 표 모두 "잠금만 걸고 규칙은 안 만든" 상태라서, 앱에서는 직접 읽거나 쓸 수 없고 알림 기능(notify)만 다룹니다.

-- 알림을 보낼 때 쓰는 열쇠 한 쌍. notify 기능이 처음 실행될 때 스스로 만들어 넣습니다.
create table if not exists public.push_config (
  id int primary key check (id = 1),
  pub text not null,
  priv text not null
);
alter table public.push_config enable row level security;

-- 알림을 받겠다고 한 폰 목록.
create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  sub jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
create index if not exists push_subs_user on public.push_subs (user_id);

-- 알림 기능(notify)만 이 표들을 다룰 수 있게 권한을 준다. 앱(로그인한 사람)에게는 주지 않는다.
grant select, insert, update, delete on public.push_config to service_role;
grant select, insert, update, delete on public.push_subs to service_role;
grant select on public.members to service_role;
