-- Pods for Snoods with Friends.
-- Paste this whole file into Supabase: SQL Editor -> New query -> Run.
-- FIRST change LAVENDER-PASSWORD-HERE (near the bottom) to the password for the Lavender Boys pod.
-- Safe to run again: it only adds or updates what's needed.
--
-- Every pod is private. Getting in takes the invite link AND the pod password, once per phone.
-- After that the phone holds a secret device key; the database stores only a hash of it.
-- Photos are never uploaded: only the cartoon recipe (shape, hair, colors...) and a first name or nickname.
-- Nothing here can be read directly: everything goes through the functions below.

create table if not exists public.pods (
  code text primary key,
  name text not null,
  preset text,                -- 'lavender' = the built-in Lavender Boys crew is part of the cast
  created_at timestamptz not null default now()
);
alter table public.pods add column if not exists pass_hash text;
alter table public.pods add column if not exists theme text;   -- stand-ins: animals, aliens or mix
create table if not exists public.pod_devices (
  pod text not null references public.pods(code) on delete cascade,
  dev text not null,          -- sha256 of the phone's secret key
  is_owner boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (pod, dev)
);
create table if not exists public.pod_members (
  id bigint generated always as identity primary key,
  pod text not null references public.pods(code) on delete cascade,
  name text not null,
  toon jsonb not null,        -- the cartoon recipe, never a photo
  created_at timestamptz not null default now()
);
alter table public.pod_members add column if not exists dev text;   -- device that made it
create index if not exists pod_members_pod on public.pod_members(pod);
create table if not exists public.pod_scores (
  id bigint generated always as identity primary key,
  pod text not null references public.pods(code) on delete cascade,
  name text not null,
  score int not null,
  level int,
  created_at timestamptz not null default now()
);
alter table public.pod_scores add column if not exists dev text;
create index if not exists pod_scores_pod on public.pod_scores(pod, score desc);
create table if not exists public.pod_fails (   -- wrong password tries, to stop guessing
  pod text not null,
  at timestamptz not null default now()
);
create index if not exists pod_fails_pod on public.pod_fails(pod, at);
-- leftovers from the first draft of this file, if it was ever run
alter table public.pods drop column if exists owner_sid;
alter table public.pod_members drop column if exists sid;
alter table public.pod_scores drop column if exists sid;

alter table public.pods enable row level security;
alter table public.pod_devices enable row level security;
alter table public.pod_members enable row level security;
alter table public.pod_scores enable row level security;
alter table public.pod_fails enable row level security;

drop function if exists public.create_pod(text,text);
drop function if exists public.create_pod(text,text,text);
drop function if exists public.create_pod(text,text,text,text);
drop function if exists public.get_pod(text,text);
drop function if exists public.join_pod(text,text,text);
drop function if exists public.leave_pod(text,text);
drop function if exists public.set_pod_pass(text,text,text,boolean);
drop function if exists public.delete_pod(text,text);
drop function if exists public.add_member(text,text,jsonb,text);
drop function if exists public.remove_member(text,bigint,text);
drop function if exists public.add_score(text,text,int,int,text);

-- helpers (not callable from the game)
create or replace function public.pod_code() returns text language plpgsql volatile as $$
declare a text := 'abcdefghjkmnpqrstuvwxyz23456789'; s text := ''; i int;
begin
  for i in 1..10 loop s := s || substr(a, 1 + get_byte(uuid_send(gen_random_uuid()), 0) % 31, 1); end loop;
  return s;
end $$;
create or replace function public.pod_hash(t text) returns text language sql immutable as $$
  select encode(sha256(convert_to(coalesce(t, ''), 'UTF8')), 'hex');
$$;
-- passwords are hashed with the pod's code so the same password in two pods looks different
create or replace function public.pod_pass_hash(p_code text, p_pass text) returns text language sql immutable as $$
  select public.pod_hash(p_code || ':' || lower(trim(coalesce(p_pass, ''))));
$$;
create or replace function public.pod_in(p_code text, p_key text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from pod_devices where pod = p_code and dev = pod_hash(p_key)) and length(coalesce(p_key, '')) >= 20;
$$;
create or replace function public.pod_is_owner(p_code text, p_key text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from pod_devices where pod = p_code and dev = pod_hash(p_key) and is_owner) and length(coalesce(p_key, '')) >= 20;
$$;

create or replace function public.create_pod(p_name text, p_pass text, p_key text, p_theme text)
returns text language plpgsql security definer set search_path = public as $$
declare c text; n int;
begin
  if coalesce(length(trim(p_name)), 0) = 0 then raise exception 'Give your pod a name'; end if;
  if coalesce(length(trim(p_pass)), 0) < 4 then raise exception 'The password needs at least 4 letters or numbers'; end if;
  if length(coalesce(p_key, '')) < 20 then raise exception 'Bad device key'; end if;
  select count(*) into n from pod_devices where dev = pod_hash(p_key) and is_owner and created_at > now() - interval '1 day';
  if n >= 10 then raise exception 'That''s a lot of pods for one day. Try again tomorrow.'; end if;
  loop c := pod_code(); exit when not exists (select 1 from pods where code = c); end loop;
  insert into pods(code, name, pass_hash, theme) values (c, left(trim(p_name), 40), pod_pass_hash(c, p_pass),
    case when p_theme in ('animals', 'aliens', 'mix') then p_theme else 'animals' end);
  insert into pod_devices(pod, dev, is_owner) values (c, pod_hash(p_key), true);
  return c;
end $$;

create or replace function public.join_pod(p_code text, p_pass text, p_key text)
returns boolean language plpgsql security definer set search_path = public as $$
declare h text;
begin
  p_code := lower(p_code);
  select pass_hash into h from pods where code = p_code;
  if not found then raise exception 'That pod link doesn''t work'; end if;
  if length(coalesce(p_key, '')) < 20 then raise exception 'Bad device key'; end if;
  if (select count(*) from pod_fails where pod = p_code and at > now() - interval '1 hour') >= 10 then
    raise exception 'Too many wrong passwords. Try again in an hour.';
  end if;
  if h is null or h <> pod_pass_hash(p_code, p_pass) then
    insert into pod_fails(pod) values (p_code);
    return false;
  end if;
  insert into pod_devices(pod, dev) values (p_code, pod_hash(p_key)) on conflict do nothing;
  return true;
end $$;

-- returns null if the pod doesn't exist, {"locked": true} if this phone hasn't joined
create or replace function public.get_pod(p_code text, p_key text)
returns json language plpgsql stable security definer set search_path = public as $$
declare d text := pod_hash(p_key); r json;
begin
  p_code := lower(p_code);
  if not exists (select 1 from pods where code = p_code) then return null; end if;
  if not pod_in(p_code, p_key) then return json_build_object('locked', true); end if;
  select json_build_object(
    'code', p.code, 'name', p.name, 'preset', p.preset, 'theme', p.theme,
    'owner', pod_is_owner(p.code, p_key),
    'devices', (select count(*) from pod_devices where pod = p.code),
    'members', coalesce((select json_agg(json_build_object('id', m.id, 'name', m.name, 'toon', m.toon, 'mine', coalesce(m.dev = d, false)) order by m.created_at)
                         from pod_members m where m.pod = p.code), '[]'::json),
    'all', coalesce((select json_agg(x) from (select name, score, level, created_at from pod_scores s
                     where s.pod = p.code order by score desc, created_at limit 10) x), '[]'::json),
    'week', coalesce((select json_agg(x) from (select name, score, level, created_at from pod_scores s
                      where s.pod = p.code and s.created_at > now() - interval '7 days' order by score desc, created_at limit 10) x), '[]'::json)
  ) into r from pods p where p.code = p_code;
  return r;
end $$;

create or replace function public.leave_pod(p_code text, p_key text)
returns void language sql security definer set search_path = public as $$
  delete from pod_devices where pod = lower(p_code) and dev = pod_hash(p_key) and not is_owner;
$$;

-- owner only: new password; optionally lock out every other phone (they'd need the new password)
create or replace function public.set_pod_pass(p_code text, p_key text, p_pass text, p_kick boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not pod_is_owner(p_code, p_key) then raise exception 'Only the person who started the pod can do that'; end if;
  if coalesce(length(trim(p_pass)), 0) < 4 then raise exception 'The password needs at least 4 letters or numbers'; end if;
  update pods set pass_hash = pod_pass_hash(p_code, p_pass) where code = p_code;
  if p_kick then delete from pod_devices where pod = p_code and not is_owner; end if;
end $$;

-- owner only: deletes the pod and every snood and score in it, for good
create or replace function public.delete_pod(p_code text, p_key text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not pod_is_owner(p_code, p_key) then raise exception 'Only the person who started the pod can do that'; end if;
  delete from pods where code = p_code;
  delete from pod_fails where pod = p_code;
end $$;

create or replace function public.add_member(p_code text, p_name text, p_toon jsonb, p_key text)
returns bigint language plpgsql security definer set search_path = public as $$
declare i bigint;
begin
  if not pod_in(p_code, p_key) then raise exception 'This phone isn''t in that pod'; end if;
  if (select count(*) from pod_members where pod = p_code) >= 60 then raise exception 'This pod is full (60 snoods)'; end if;
  if length(p_toon::text) > 2000 then raise exception 'Snood too big'; end if;
  insert into pod_members(pod, name, toon, dev) values (p_code, left(coalesce(nullif(trim(p_name), ''), 'Friend'), 16), p_toon, pod_hash(p_key))
  returning id into i;
  return i;
end $$;

create or replace function public.remove_member(p_code text, p_id bigint, p_key text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not pod_in(p_code, p_key) then raise exception 'This phone isn''t in that pod'; end if;
  delete from pod_members m where m.id = p_id and m.pod = p_code and (m.dev = pod_hash(p_key) or pod_is_owner(p_code, p_key));
  return found;
end $$;

create or replace function public.add_score(p_code text, p_name text, p_score int, p_level int, p_key text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not pod_in(p_code, p_key) then raise exception 'This phone isn''t in that pod'; end if;
  if p_score < 1 or p_score > 5000000 then raise exception 'Bad score'; end if;
  if (select count(*) from pod_scores where dev = pod_hash(p_key) and created_at > now() - interval '1 hour') >= 40 then raise exception 'Slow down!'; end if;
  insert into pod_scores(pod, name, score, level, dev)
  values (p_code, left(coalesce(nullif(trim(p_name), ''), 'Mystery guest'), 16), p_score, p_level, pod_hash(p_key));
end $$;

revoke all on function public.pod_code() from public, anon, authenticated;
revoke all on function public.pod_hash(text) from public, anon, authenticated;
revoke all on function public.pod_pass_hash(text,text) from public, anon, authenticated;
revoke all on function public.pod_in(text,text) from public, anon, authenticated;
revoke all on function public.pod_is_owner(text,text) from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['create_pod(text,text,text,text)','join_pod(text,text,text)','get_pod(text,text)','leave_pod(text,text)',
    'set_pod_pass(text,text,text,boolean)','delete_pod(text,text)','add_member(text,text,jsonb,text)','remove_member(text,bigint,text)','add_score(text,text,int,int,text)'] loop
    execute 'revoke all on function public.' || f || ' from public';
    execute 'grant execute on function public.' || f || ' to anon, authenticated';
  end loop;
end $$;

-- The Lavender Boys pod: the whole crew (and Gilles) is built in. Nobody "owns" it, so its password is set here.
insert into public.pods(code, name, preset)
select public.pod_code(), 'Lavender Boys', 'lavender'
where not exists (select 1 from public.pods where preset = 'lavender');
update public.pods set pass_hash = public.pod_pass_hash(code, 'LAVENDER-PASSWORD-HERE') where preset = 'lavender';

-- Bring the old Lavender-Snood arcade scores into it (only the first time).
insert into public.pod_scores(pod, name, score, created_at)
select p.code, s.name, s.score, s.created_at from public.scores s, public.pods p
where p.preset = 'lavender' and not exists (select 1 from public.pod_scores x where x.pod = p.code);

-- This shows the Lavender Boys invite link. Send it to the crew, and tell them the password separately.
select 'https://wills-htp.github.io/snoods-with-friends/#pod=' || code as lavender_invite_link
from public.pods where preset = 'lavender';
