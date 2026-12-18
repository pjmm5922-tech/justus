-- 우리의기록: 보관소 처음 설정
-- Supabase 화면 왼쪽 "SQL Editor"에 이 파일 내용을 통째로 붙여넣고 Run을 누른다.
-- 여러 번 실행해도 괜찮다.

-- 1) 표 만들기 ---------------------------------------------------------------
create table if not exists public.spaces (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  space_id uuid not null references public.spaces (id) on delete cascade,
  user_id uuid not null unique references auth.users (id) on delete cascade,
  name text not null,
  joined_at timestamptz not null default now(),
  primary key (space_id, user_id)
);

create table if not exists public.items (
  id text primary key,
  space_id uuid not null references public.spaces (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists items_space_idx on public.items (space_id);

-- 2) 잠금 켜기: 규칙에 맞는 사람만 볼 수 있다 ---------------------------------
alter table public.spaces enable row level security;
alter table public.members enable row level security;
alter table public.items enable row level security;

revoke all on public.spaces, public.members, public.items from anon;
grant select, update on public.spaces to authenticated;
grant select, update on public.members to authenticated;
grant select, insert, update, delete on public.items to authenticated;

-- 로그인한 사람이 속한 공간 번호
create or replace function public.my_space()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select space_id from public.members where user_id = auth.uid()
$$;
revoke execute on function public.my_space() from public, anon;
grant execute on function public.my_space() to authenticated;

drop policy if exists "uri spaces read" on public.spaces;
create policy "uri spaces read" on public.spaces
  for select to authenticated using (id = public.my_space());
drop policy if exists "uri spaces update" on public.spaces;
create policy "uri spaces update" on public.spaces
  for update to authenticated using (id = public.my_space()) with check (id = public.my_space());

drop policy if exists "uri members read" on public.members;
create policy "uri members read" on public.members
  for select to authenticated using (space_id = public.my_space());
drop policy if exists "uri members rename" on public.members;
create policy "uri members rename" on public.members
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and space_id = public.my_space());

drop policy if exists "uri items all" on public.items;
create policy "uri items all" on public.items
  for all to authenticated
  using (space_id = public.my_space())
  with check (space_id = public.my_space());

-- 3) 공간 만들기 / 초대 코드로 들어가기 ---------------------------------------
create or replace function public.create_space(p_name text, p_start date)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_code text;
begin
  if auth.uid() is null then raise exception 'URI_SIGNIN'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then raise exception 'URI_ALREADY'; end if;
  if coalesce(trim(p_name), '') = '' or p_start is null then raise exception 'URI_INPUT'; end if;
  v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  insert into public.spaces (code, data)
    values (v_code, jsonb_build_object('start', to_char(p_start, 'YYYY-MM-DD'), 'tastes', '[]'::jsonb))
    returning id into v_id;
  insert into public.members (space_id, user_id, name) values (v_id, auth.uid(), left(trim(p_name), 10));
  return v_code;
end
$$;

create or replace function public.join_space(p_code text, p_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'URI_SIGNIN'; end if;
  if exists (select 1 from public.members where user_id = auth.uid()) then raise exception 'URI_ALREADY'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'URI_INPUT'; end if;
  select id into v_id from public.spaces where code = upper(trim(p_code)) for update;
  if v_id is null then raise exception 'URI_BAD_CODE'; end if;
  if (select count(*) from public.members where space_id = v_id) >= 2 then raise exception 'URI_FULL'; end if;
  insert into public.members (space_id, user_id, name) values (v_id, auth.uid(), left(trim(p_name), 10));
end
$$;

revoke execute on function public.create_space(text, date) from public, anon;
revoke execute on function public.join_space(text, text) from public, anon;
grant execute on function public.create_space(text, date) to authenticated;
grant execute on function public.join_space(text, text) to authenticated;

-- 4) 사진 보관함: 비공개, 우리 공간 폴더만 열 수 있다 --------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "uri photos read" on storage.objects;
create policy "uri photos read" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = public.my_space()::text);
drop policy if exists "uri photos add" on storage.objects;
create policy "uri photos add" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = public.my_space()::text);
drop policy if exists "uri photos remove" on storage.objects;
create policy "uri photos remove" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = public.my_space()::text);
