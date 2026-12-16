-- Pods for Snoods with Friends.
-- Paste this whole file into Supabase: SQL Editor -> New query -> Run.
-- Safe to run again: it only adds what's missing.
--
-- A pod is a group (a family, a friend crew) with its own snoods and its own score board.
-- The pod's code is its key: anyone with the invite link can see and play that pod, nobody can list pods.
-- Photos are never uploaded. Only the cartoon recipe (shape, hair, colors...) is stored.

create table if not exists public.pods (
  code text primary key,
  name text not null,
  preset text,                -- 'lavender' = the built-in Lavender Boys crew is part of the cast
  owner_sid text,             -- device id of whoever started it; they can remove any snood
  created_at timestamptz not null default now()
);
create table if not exists public.pod_members (
  id bigint generated always as identity primary key,
  pod text not null references public.pods(code) on delete cascade,
  name text not null,
  toon jsonb not null,        -- the cartoon recipe
  sid text,                   -- device that made it; it can remove it again
  created_at timestamptz not null default now()
);
create index if not exists pod_members_pod on public.pod_members(pod);
create table if not exists public.pod_scores (
  id bigint generated always as identity primary key,
  pod text not null references public.pods(code) on delete cascade,
  name text not null,
  score int not null,
  level int,
  sid text,
  created_at timestamptz not null default now()
);
create index if not exists pod_scores_pod on public.pod_scores(pod, score desc);

alter table public.pods enable row level security;
alter table public.pod_members enable row level security;
alter table public.pod_scores enable row level security;
-- No policies on purpose: the tables can't be read or written directly.
-- Everything goes through the functions below, which need the pod's code.

-- 10 random letters/digits (no look-alikes like 0/o, 1/l/i): about 49 bits, not guessable.
create or replace function public.pod_code() returns text language plpgsql volatile as $$
declare a text := 'abcdefghjkmnpqrstuvwxyz23456789'; s text := ''; i int;
begin
  for i in 1..10 loop s := s || substr(a, 1 + get_byte(uuid_send(gen_random_uuid()), 0) % 31, 1); end loop;
  return s;
end $$;

create or replace function public.create_pod(p_name text, p_sid text)
returns text language plpgsql security definer set search_path = public as $$
declare c text; n int;
begin
  if coalesce(length(trim(p_name)), 0) = 0 then raise exception 'Give your pod a name'; end if;
  select count(*) into n from pods where owner_sid = p_sid and created_at > now() - interval '1 day';
  if n >= 20 then raise exception 'That''s a lot of pods for one day. Try again tomorrow.'; end if;
  loop c := pod_code(); exit when not exists (select 1 from pods where code = c); end loop;
  insert into pods(code, name, owner_sid) values (c, left(trim(p_name), 40), left(p_sid, 40));
  return c;
end $$;

create or replace function public.get_pod(p_code text, p_sid text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'code', p.code, 'name', p.name, 'preset', p.preset,
    'owner', coalesce(p.owner_sid = p_sid, false),
    'members', coalesce((select json_agg(json_build_object('id', m.id, 'name', m.name, 'toon', m.toon, 'mine', coalesce(m.sid = p_sid, false)) order by m.created_at)
                         from pod_members m where m.pod = p.code), '[]'::json),
    'all', coalesce((select json_agg(x) from (select name, score, level, created_at from pod_scores s
                     where s.pod = p.code order by score desc, created_at limit 10) x), '[]'::json),
    'week', coalesce((select json_agg(x) from (select name, score, level, created_at from pod_scores s
                      where s.pod = p.code and s.created_at > now() - interval '7 days' order by score desc, created_at limit 10) x), '[]'::json)
  ) from pods p where p.code = lower(p_code);
$$;

create or replace function public.add_member(p_code text, p_name text, p_toon jsonb, p_sid text)
returns bigint language plpgsql security definer set search_path = public as $$
declare i bigint;
begin
  if not exists (select 1 from pods where code = p_code) then raise exception 'Pod not found'; end if;
  if (select count(*) from pod_members where pod = p_code) >= 60 then raise exception 'This pod is full (60 snoods)'; end if;
  if length(p_toon::text) > 2000 then raise exception 'Snood too big'; end if;
  insert into pod_members(pod, name, toon, sid) values (p_code, left(coalesce(nullif(trim(p_name), ''), 'Friend'), 16), p_toon, left(p_sid, 40))
  returning id into i;
  return i;
end $$;

create or replace function public.remove_member(p_code text, p_id bigint, p_sid text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  delete from pod_members m where m.id = p_id and m.pod = p_code
    and (m.sid = p_sid or exists (select 1 from pods where code = p_code and owner_sid = p_sid));
  return found;
end $$;

create or replace function public.add_score(p_code text, p_name text, p_score int, p_level int, p_sid text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from pods where code = p_code) then raise exception 'Pod not found'; end if;
  if p_score < 1 or p_score > 5000000 then raise exception 'Bad score'; end if;
  if (select count(*) from pod_scores where sid = p_sid and created_at > now() - interval '1 hour') >= 40 then raise exception 'Slow down!'; end if;
  insert into pod_scores(pod, name, score, level, sid)
  values (p_code, left(coalesce(nullif(trim(p_name), ''), 'Mystery guest'), 16), p_score, p_level, left(p_sid, 40));
end $$;

revoke all on function public.pod_code() from public, anon, authenticated;
revoke all on function public.create_pod(text,text) from public;
revoke all on function public.get_pod(text,text) from public;
revoke all on function public.add_member(text,text,jsonb,text) from public;
revoke all on function public.remove_member(text,bigint,text) from public;
revoke all on function public.add_score(text,text,int,int,text) from public;
grant execute on function public.create_pod(text,text) to anon, authenticated;
grant execute on function public.get_pod(text,text) to anon, authenticated;
grant execute on function public.add_member(text,text,jsonb,text) to anon, authenticated;
grant execute on function public.remove_member(text,bigint,text) to anon, authenticated;
grant execute on function public.add_score(text,text,int,int,text) to anon, authenticated;

-- The Lavender Boys pod: the whole crew (and Gilles) is built in.
insert into public.pods(code, name, preset)
select public.pod_code(), 'Lavender Boys', 'lavender'
where not exists (select 1 from public.pods where preset = 'lavender');

-- Bring the old Lavender-Snood arcade scores into it (only the first time).
insert into public.pod_scores(pod, name, score, created_at)
select p.code, s.name, s.score, s.created_at from public.scores s, public.pods p
where p.preset = 'lavender' and not exists (select 1 from public.pod_scores x where x.pod = p.code);

-- This shows the Lavender Boys invite link. Send it to the crew.
select 'https://wills-htp.github.io/snoods-with-friends/#pod=' || code as lavender_invite_link
from public.pods where preset = 'lavender';
