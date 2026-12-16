-- Snoods with Friends: accounts, players, pods, invites, snoods and scores.
-- Paste this whole file into Supabase: SQL Editor -> New query -> Run. Safe to run again.
-- FIRST change YOUR-EMAIL-HERE (near the bottom) to the email you'll sign in with.
-- That makes you the game's admin, which lets you start the Lavender Boys pod.
--
-- How it fits together:
-- * Grown-ups sign in with their email (Supabase Auth, one-time code). Kids are nickname-only players
--   on a grown-up's account: no kid emails, ever.
-- * A pod is private. You get in by an invite sent to your grown-up's email, accepted while signed in.
-- * Snoods of animals and aliens go straight in. A snood of a person must be of a player in the pod,
--   who has said OK to snoods of them, and it waits for that player's account to approve it.
--   Snoods you make of yourself, or of your own kids, go straight in.
-- * Any player can report a snood: it's hidden at once and the pod's host keeps or removes it.
-- * Photos are never uploaded. Only cartoon recipes.
-- Tables can't be read directly (no policies): everything goes through the functions below,
-- which check auth.uid(). Signed-out visitors can't call any of them.

create table if not exists public.swf_admins (email text primary key);

create table if not exists public.swf_players (
  id uuid primary key default gen_random_uuid(),
  account uuid not null references auth.users(id) on delete cascade,
  nick text not null,
  is_kid boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists swf_players_account on public.swf_players(account);

create table if not exists public.swf_pods (
  code text primary key,
  name text not null,
  theme text not null default 'animals',      -- animals, aliens, mix, lavender
  host uuid references public.swf_players(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.swf_pod_players (
  pod text not null references public.swf_pods(code) on delete cascade,
  player uuid not null references public.swf_players(id) on delete cascade,
  consent boolean not null default false,     -- OK for others in this pod to make snoods of them (each still needs approval)
  joined_at timestamptz not null default now(),
  primary key (pod, player)
);
create index if not exists swf_pod_players_player on public.swf_pod_players(player);

create table if not exists public.swf_invites (
  token text primary key,
  pod text not null references public.swf_pods(code) on delete cascade,
  email text not null,
  invited_by uuid references public.swf_players(id) on delete set null,
  status text not null default 'pending',     -- pending, accepted, declined
  created_at timestamptz not null default now()
);
create index if not exists swf_invites_email on public.swf_invites(lower(email));
-- set when a kid under 13 passed the invite to their grown-up
alter table public.swf_invites add column if not exists for_kid boolean not null default false;
-- an invite a kid passed to a grown-up needs the host's OK; until then accepting it records a request
alter table public.swf_invites add column if not exists host_ok boolean not null default true;
alter table public.swf_invites add column if not exists req_players uuid[];
alter table public.swf_invites add column if not exists req_consent boolean[];

create table if not exists public.swf_snoods (
  id bigint generated always as identity primary key,
  pod text not null references public.swf_pods(code) on delete cascade,
  kind text not null check (kind in ('person', 'animal', 'alien')),
  of_player uuid references public.swf_players(id) on delete cascade,   -- who a person snood is of
  made_by uuid references public.swf_players(id) on delete set null,
  name text not null,
  toon jsonb not null,                        -- the cartoon recipe, never a photo
  status text not null default 'live' check (status in ('live', 'pending')),
  created_at timestamptz not null default now()
);
create index if not exists swf_snoods_pod on public.swf_snoods(pod);
-- reports: a reported snood is hidden from the game until the pod's host puts it back or removes it
alter table public.swf_snoods add column if not exists reported_by uuid references public.swf_players(id) on delete set null;
alter table public.swf_snoods add column if not exists report_reason text;
alter table public.swf_snoods add column if not exists reported_at timestamptz;
alter table public.swf_snoods drop constraint if exists swf_snoods_status_check;
alter table public.swf_snoods add constraint swf_snoods_status_check check (status in ('live', 'pending', 'reported'));

create table if not exists public.swf_scores (
  id bigint generated always as identity primary key,
  pod text not null references public.swf_pods(code) on delete cascade,
  player uuid references public.swf_players(id) on delete cascade,
  name text not null,
  score int not null,
  level int,
  created_at timestamptz not null default now()
);
create index if not exists swf_scores_pod on public.swf_scores(pod, score desc);

alter table public.swf_admins enable row level security;
alter table public.swf_players enable row level security;
alter table public.swf_pods enable row level security;
alter table public.swf_pod_players enable row level security;
alter table public.swf_invites enable row level security;
alter table public.swf_snoods enable row level security;
alter table public.swf_scores enable row level security;

-- ---------- helpers (not callable from the game) ----------
create or replace function public.swf_code(n int) returns text language plpgsql volatile as $$
declare a text := 'abcdefghjkmnpqrstuvwxyz23456789'; s text := ''; i int;
begin
  for i in 1..n loop s := s || substr(a, 1 + get_byte(uuid_send(gen_random_uuid()), 0) % 31, 1); end loop;
  return s;
end $$;
-- is this player on my account?
create or replace function public.swf_mine(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (select 1 from swf_players where id = p and account = auth.uid());
$$;
-- is this player mine and in the pod?
create or replace function public.swf_in(c text, p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select swf_mine(p) and exists (select 1 from swf_pod_players where pod = c and player = p);
$$;
-- is the pod's host on my account?
create or replace function public.swf_host_mine(c text) returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (select 1 from swf_pods d join swf_players pl on pl.id = d.host where d.code = c and pl.account = auth.uid());
$$;
create or replace function public.swf_is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from swf_admins where lower(email) = lower(coalesce(auth.email(), '')));
$$;
-- one live person snood per player per pod: a newer one replaces the old
create or replace function public.swf_keep_newest(c text, p uuid, keep bigint) returns void language sql security definer set search_path = public as $$
  delete from swf_snoods where pod = c and of_player = p and kind = 'person' and status = 'live' and id <> keep;
$$;
-- when a player leaves: their snoods go, and the pod gets a new host if needed (or goes, if empty)
create or replace function public.swf_drop_from_pod(c text, p uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  delete from swf_pod_players where pod = c and player = p;
  delete from swf_snoods where pod = c and of_player = p;
  if exists (select 1 from swf_pods where code = c and host = p) then
    update swf_pods set host = (select player from swf_pod_players where pod = c order by joined_at limit 1) where code = c;
  end if;
  if not exists (select 1 from swf_pod_players where pod = c) then delete from swf_pods where code = c; end if;
end $$;

-- ---------- me: my players, their pods, invites to my email, snoods waiting for my OK ----------
create or replace function public.swf_me() returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'email', auth.email(),
    'admin', swf_is_admin(),
    'players', coalesce((select json_agg(json_build_object('id', p.id, 'nick', p.nick, 'kid', p.is_kid,
        'pods', coalesce((select json_agg(json_build_object('code', d.code, 'name', d.name) order by pp.joined_at)
                          from swf_pod_players pp join swf_pods d on d.code = pp.pod where pp.player = p.id), '[]'::json))
        order by p.is_kid, p.created_at) from swf_players p where p.account = auth.uid()), '[]'::json),
    'invites', coalesce((select json_agg(json_build_object('token', i.token, 'pod', d.name, 'code', d.code, 'from', coalesce(f.nick, 'Someone'), 'for_kid', i.for_kid) order by i.created_at)
        from swf_invites i join swf_pods d on d.code = i.pod left join swf_players f on f.id = i.invited_by
        where i.status = 'pending' and lower(i.email) = lower(auth.email())), '[]'::json),
    'approvals', coalesce((select json_agg(json_build_object('id', s.id, 'pod', d.name, 'of', o.nick, 'by', coalesce(m.nick, 'Someone'), 'toon', s.toon) order by s.created_at)
        from swf_snoods s join swf_players o on o.id = s.of_player join swf_pods d on d.code = s.pod left join swf_players m on m.id = s.made_by
        where s.status = 'pending' and o.account = auth.uid()), '[]'::json),
    'reports', coalesce((select json_agg(json_build_object('id', s.id, 'pod', d.name, 'name', s.name, 'kind', s.kind, 'by', coalesce(m.nick, 'someone who left'),
          'reporter', coalesce(r.nick, 'Someone'), 'reason', s.report_reason, 'toon', s.toon) order by s.reported_at)
        from swf_snoods s join swf_pods d on d.code = s.pod join swf_players h on h.id = d.host
        left join swf_players m on m.id = s.made_by left join swf_players r on r.id = s.reported_by
        where s.status = 'reported' and h.account = auth.uid()), '[]'::json),
    'requests', coalesce((select json_agg(json_build_object('token', i.token, 'pod', d.name, 'from', coalesce(f.nick, 'Someone'),
          'email', left(i.email, 1) || '•••@' || split_part(i.email, '@', 2),
          'players', (select string_agg(x.nick, ' and ') from swf_players x where x.id = any(i.req_players))) order by i.created_at)
        from swf_invites i join swf_pods d on d.code = i.pod join swf_players h on h.id = d.host left join swf_players f on f.id = i.invited_by
        where i.status = 'requested' and h.account = auth.uid()), '[]'::json)
  ) where auth.uid() is not null;
$$;

-- ---------- players ----------
create or replace function public.swf_add_player(p_nick text, p_kid boolean) returns uuid language plpgsql security definer set search_path = public as $$
declare i uuid; n int;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  if coalesce(length(trim(p_nick)), 0) = 0 then raise exception 'Pick a nickname'; end if;
  select count(*) into n from swf_players where account = auth.uid();
  if n >= 8 then raise exception 'That''s the most players for one account'; end if;
  insert into swf_players(account, nick, is_kid) values (auth.uid(), left(trim(p_nick), 16), case when n = 0 then false else coalesce(p_kid, true) end)
  returning id into i;
  return i;
end $$;

create or replace function public.swf_rename_player(p_id uuid, p_nick text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not swf_mine(p_id) then raise exception 'Not your player'; end if;
  if coalesce(length(trim(p_nick)), 0) = 0 then raise exception 'Pick a nickname'; end if;
  update swf_players set nick = left(trim(p_nick), 16) where id = p_id;
  update swf_snoods set name = left(trim(p_nick), 16) where of_player = p_id and kind = 'person';
end $$;

-- removes a kid player and everything about them
create or replace function public.swf_remove_player(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not swf_mine(p_id) then raise exception 'Not your player'; end if;
  if not (select is_kid from swf_players where id = p_id) then raise exception 'To remove yourself, delete your account'; end if;
  for c in select pod from swf_pod_players where player = p_id loop perform swf_drop_from_pod(c, p_id); end loop;
  delete from swf_players where id = p_id;
end $$;

-- deletes the account: every player on it, their snoods and scores, and the sign-in itself
create or replace function public.swf_delete_me() returns void language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if auth.uid() is null then raise exception 'Please sign in'; end if;
  for r in select pp.pod, pp.player from swf_pod_players pp join swf_players p on p.id = pp.player where p.account = auth.uid() loop
    perform swf_drop_from_pod(r.pod, r.player);
  end loop;
  delete from swf_invites where lower(email) = lower(auth.email());
  delete from swf_players where account = auth.uid();
  delete from auth.users where id = auth.uid();
end $$;

-- ---------- pods ----------
create or replace function public.swf_create_pod(p_name text, p_theme text, p_player uuid) returns text language plpgsql security definer set search_path = public as $$
declare c text; n int;
begin
  if not swf_mine(p_player) then raise exception 'Not your player'; end if;
  if coalesce(length(trim(p_name)), 0) = 0 then raise exception 'Give your pod a name'; end if;
  if p_theme = 'lavender' and not swf_is_admin() then raise exception 'Only the game''s admin can start the Lavender pod'; end if;
  if p_theme not in ('animals', 'aliens', 'mix', 'lavender') then p_theme := 'animals'; end if;
  select count(*) into n from swf_pods d join swf_players pl on pl.id = d.host where pl.account = auth.uid() and d.created_at > now() - interval '1 day';
  if n >= 10 then raise exception 'That''s a lot of pods for one day. Try again tomorrow.'; end if;
  loop c := swf_code(10); exit when not exists (select 1 from swf_pods where code = c); end loop;
  insert into swf_pods(code, name, theme, host) values (c, left(trim(p_name), 40), p_theme, p_player);
  insert into swf_pod_players(pod, player) values (c, p_player);
  -- the Lavender pod inherits the old Lavender-Snood arcade scores
  if p_theme = 'lavender' and to_regclass('public.scores') is not null then
    execute format('insert into public.swf_scores(pod, name, score, created_at) select %L, left(name, 16), score, created_at from public.scores', c);
  end if;
  return c;
end $$;

create or replace function public.swf_get_pod(p_code text, p_player uuid) returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'code', d.code, 'name', d.name, 'theme', d.theme,
    'host_mine', swf_host_mine(d.code),
    'players', coalesce((select json_agg(json_build_object('id', p.id, 'nick', p.nick, 'consent', pp.consent, 'mine', p.account = auth.uid(), 'host', p.id = d.host) order by pp.joined_at)
        from swf_pod_players pp join swf_players p on p.id = pp.player where pp.pod = d.code), '[]'::json),
    'snoods', coalesce((select json_agg(json_build_object('id', s.id, 'kind', s.kind, 'name', s.name, 'of', s.of_player, 'by', coalesce(m.nick, 'someone who left'), 'toon', s.toon,
          'can_remove', coalesce(m.account = auth.uid(), false) or coalesce(o.account = auth.uid(), false) or swf_host_mine(d.code)) order by s.created_at)
        from swf_snoods s left join swf_players m on m.id = s.made_by left join swf_players o on o.id = s.of_player
        where s.pod = d.code and s.status = 'live'), '[]'::json),
    'waiting', coalesce((select json_agg(json_build_object('id', s.id, 'name', s.name) order by s.created_at)
        from swf_snoods s join swf_players m on m.id = s.made_by where s.pod = d.code and s.status = 'pending' and m.account = auth.uid()), '[]'::json),
    'all', coalesce((select json_agg(x) from (select name, score, level, created_at from swf_scores s where s.pod = d.code order by score desc, created_at limit 10) x), '[]'::json),
    'week', coalesce((select json_agg(x) from (select name, score, level, created_at from swf_scores s where s.pod = d.code and s.created_at > now() - interval '7 days' order by score desc, created_at limit 10) x), '[]'::json)
  ) from swf_pods d where d.code = lower(p_code) and swf_in(d.code, p_player);
$$;

create or replace function public.swf_leave_pod(p_code text, p_player uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not swf_in(p_code, p_player) then raise exception 'Not in that pod'; end if;
  perform swf_drop_from_pod(p_code, p_player);
end $$;

create or replace function public.swf_delete_pod(p_code text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not swf_host_mine(p_code) then raise exception 'Only the pod''s host can delete it'; end if;
  delete from swf_pods where code = p_code;
end $$;

create or replace function public.swf_rename_pod(p_code text, p_name text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not swf_host_mine(p_code) then raise exception 'Only the pod''s host can rename it'; end if;
  if length(trim(coalesce(p_name, ''))) = 0 then raise exception 'Give it a name'; end if;
  update swf_pods set name = left(trim(p_name), 40) where code = p_code;
end $$;

-- the host lets in (or not) the players from a passed-on invite
create or replace function public.swf_review_request(p_token text, p_ok boolean) returns void language plpgsql security definer set search_path = public as $$
declare inv record; i int;
begin
  select * into inv from swf_invites where token = p_token and status = 'requested';
  if not found then raise exception 'That request was already handled'; end if;
  if not swf_host_mine(inv.pod) then raise exception 'Only the pod''s host can decide'; end if;
  if p_ok then
    for i in 1..coalesce(array_length(inv.req_players, 1), 0) loop
      insert into swf_pod_players(pod, player, consent) values (inv.pod, inv.req_players[i], coalesce(inv.req_consent[i], false))
        on conflict (pod, player) do nothing;
    end loop;
    update swf_invites set status = 'accepted', host_ok = true where token = p_token;
  else
    update swf_invites set status = 'declined' where token = p_token;
  end if;
end $$;

-- the host takes someone out of the pod (snoods of them go too; snoods they made stay)
create or replace function public.swf_remove_from_pod(p_code text, p_player uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not swf_host_mine(p_code) then raise exception 'Only the pod''s host can remove people'; end if;
  if exists (select 1 from swf_pods where code = p_code and host = p_player) then raise exception 'The host can''t remove themselves. Leave the pod instead.'; end if;
  if not exists (select 1 from swf_pod_players where pod = p_code and player = p_player) then raise exception 'They''re not in this pod'; end if;
  perform swf_drop_from_pod(p_code, p_player);
end $$;

-- add another player on my own account (e.g. my kid) to a pod I'm in
create or replace function public.swf_add_my_player(p_code text, p_player uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not swf_mine(p_player) then raise exception 'Not your player'; end if;
  if not exists (select 1 from swf_pod_players pp join swf_players pl on pl.id = pp.player where pp.pod = p_code and pl.account = auth.uid()) then
    raise exception 'You''re not in that pod'; end if;
  insert into swf_pod_players(pod, player, consent) values (p_code, p_player, false) on conflict (pod, player) do nothing;
end $$;

-- OK (or not) for others in this pod to make snoods of this player. Turning it off removes snoods of them made by others.
create or replace function public.swf_set_consent(p_code text, p_player uuid, p_on boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not swf_in(p_code, p_player) then raise exception 'Not in that pod'; end if;
  update swf_pod_players set consent = p_on where pod = p_code and player = p_player;
  if not p_on then
    delete from swf_snoods s where s.pod = p_code and s.of_player = p_player
      and not exists (select 1 from swf_players m where m.id = s.made_by and m.account = auth.uid());
  end if;
end $$;

-- ---------- invites ----------
create or replace function public.swf_invite(p_code text, p_player uuid, p_email text) returns text language plpgsql security definer set search_path = public as $$
declare t text; n int;
begin
  if not swf_in(p_code, p_player) then raise exception 'Not in that pod'; end if;
  p_email := lower(trim(p_email));
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_email) > 200 then raise exception 'That doesn''t look like an email address'; end if;
  select count(*) into n from swf_invites i join swf_players pl on pl.id = i.invited_by where pl.account = auth.uid() and i.created_at > now() - interval '1 day';
  if n >= 30 then raise exception 'That''s a lot of invites for one day. Try again tomorrow.'; end if;
  select token into t from swf_invites where pod = p_code and lower(email) = p_email and status = 'pending';
  if t is not null then return t; end if;
  t := swf_code(16);
  insert into swf_invites(token, pod, email, invited_by) values (t, p_code, p_email, p_player);
  return t;
end $$;

-- what an invite link is, for the signed-in person opening it. Only says the pod's name if it's for their email.
create or replace function public.swf_invite_info(p_token text) returns json language sql stable security definer set search_path = public as $$
  select case when lower(i.email) = lower(auth.email())
    then json_build_object('mine', true, 'pod', d.name, 'from', coalesce(f.nick, 'Someone'), 'status', i.status, 'code', case when i.status = 'accepted' then d.code end)
    else json_build_object('mine', false) end
  from swf_invites i join swf_pods d on d.code = i.pod left join swf_players f on f.id = i.invited_by
  where i.token = p_token and auth.uid() is not null;
$$;

-- accept for some of my players. p_consent[i] is the OK-for-snoods answer for p_players[i].
create or replace function public.swf_accept_invite(p_token text, p_players uuid[], p_consent boolean[]) returns text language plpgsql security definer set search_path = public as $$
declare inv record; i int;
begin
  select * into inv from swf_invites where token = p_token and status = 'pending' and lower(email) = lower(auth.email());
  if not found then raise exception 'That invite isn''t for this account, or it''s already been used'; end if;
  if coalesce(array_length(p_players, 1), 0) = 0 then raise exception 'Pick who''s joining'; end if;
  for i in 1..array_length(p_players, 1) loop
    if not swf_mine(p_players[i]) then raise exception 'Not your player'; end if;
  end loop;
  if not inv.host_ok then
    update swf_invites set status = 'requested', req_players = p_players, req_consent = p_consent where token = p_token;
    return '';  -- waiting for the host
  end if;
  for i in 1..array_length(p_players, 1) loop
    insert into swf_pod_players(pod, player, consent) values (inv.pod, p_players[i], coalesce(p_consent[i], false))
      on conflict (pod, player) do nothing;  -- already in: leave their settings alone
  end loop;
  update swf_invites set status = 'accepted' where token = p_token;
  return inv.pod;
end $$;

create or replace function public.swf_decline_invite(p_token text) returns void language sql security definer set search_path = public as $$
  update swf_invites set status = 'declined' where token = p_token and lower(email) = lower(auth.email());
$$;

-- ---------- snoods ----------
create or replace function public.swf_add_snood(p_code text, p_player uuid, p_kind text, p_of uuid, p_name text, p_toon jsonb)
returns json language plpgsql security definer set search_path = public as $$
declare nm text; st text := 'live'; i bigint; who record;
begin
  if not swf_in(p_code, p_player) then raise exception 'Not in that pod'; end if;
  if p_kind not in ('person', 'animal', 'alien') then raise exception 'Bad kind'; end if;
  if length(p_toon::text) > 2000 then raise exception 'Snood too big'; end if;
  if (select count(*) from swf_snoods where pod = p_code) >= 80 then raise exception 'This pod is full of snoods'; end if;
  if p_kind = 'person' then
    select p.id, p.nick, p.account, pp.consent into who from swf_pod_players pp join swf_players p on p.id = pp.player where pp.pod = p_code and pp.player = p_of;
    if not found then raise exception 'Snoods of people have to be of someone in the pod'; end if;
    nm := who.nick;
    if who.account <> auth.uid() then
      if not who.consent then raise exception '% hasn''t said OK to snoods of them yet', who.nick; end if;
      st := 'pending';
    end if;
  else
    p_of := null;
    nm := coalesce(nullif(left(trim(p_name), 16), ''), 'Buddy');
  end if;
  insert into swf_snoods(pod, kind, of_player, made_by, name, toon, status)
  values (p_code, p_kind, p_of, p_player, nm, p_toon || jsonb_build_object('kind', case when p_kind = 'person' then '' else p_kind end), st)
  returning id into i;
  if st = 'live' and p_kind = 'person' then perform swf_keep_newest(p_code, p_of, i); end if;
  return json_build_object('id', i, 'status', st, 'name', nm);
end $$;

-- the person a snood is of (their account) says yes or no
create or replace function public.swf_review_snood(p_id bigint, p_ok boolean) returns void language plpgsql security definer set search_path = public as $$
declare s record;
begin
  select sn.* into s from swf_snoods sn join swf_players o on o.id = sn.of_player where sn.id = p_id and sn.status = 'pending' and o.account = auth.uid();
  if not found then raise exception 'Nothing to approve'; end if;
  if p_ok then
    update swf_snoods set status = 'live' where id = p_id;
    perform swf_keep_newest(s.pod, s.of_player, p_id);
  else
    delete from swf_snoods where id = p_id;
  end if;
end $$;

-- whoever made it, whoever it's of, or the pod's host can remove a snood
create or replace function public.swf_remove_snood(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
declare s record;
begin
  select sn.pod, m.account as maker, o.account as subject into s
    from swf_snoods sn left join swf_players m on m.id = sn.made_by left join swf_players o on o.id = sn.of_player where sn.id = p_id;
  if not found then return; end if;
  if not (coalesce(s.maker = auth.uid(), false) or coalesce(s.subject = auth.uid(), false) or swf_host_mine(s.pod)) then
    raise exception 'You can''t remove that one';
  end if;
  delete from swf_snoods where id = p_id;
end $$;

-- any player can report a live snood: it's hidden right away and goes to the host
create or replace function public.swf_report_snood(p_id bigint, p_player uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare c text;
begin
  select pod into c from swf_snoods where id = p_id and status = 'live';
  if not found then raise exception 'That snood is already gone'; end if;
  if not swf_in(c, p_player) then raise exception 'Not in that pod'; end if;
  if (select count(*) from swf_snoods s join swf_players r on r.id = s.reported_by where r.account = auth.uid() and s.reported_at > now() - interval '1 day') >= 20 then
    raise exception 'That''s a lot of reports for one day. Talk to the pod''s host.';
  end if;
  update swf_snoods set status = 'reported', reported_by = p_player, report_reason = left(coalesce(p_reason, 'other'), 20), reported_at = now() where id = p_id;
end $$;

-- the host keeps (puts back) or removes a reported snood
create or replace function public.swf_resolve_report(p_id bigint, p_keep boolean) returns void language plpgsql security definer set search_path = public as $$
declare c text;
begin
  select pod into c from swf_snoods where id = p_id and status = 'reported';
  if not found then raise exception 'Nothing to check'; end if;
  if not swf_host_mine(c) then raise exception 'Only the pod''s host can decide'; end if;
  if p_keep then update swf_snoods set status = 'live', reported_by = null, report_reason = null, reported_at = null where id = p_id;
  else delete from swf_snoods where id = p_id; end if;
end $$;

-- the grown-up's view of their family: for each player, their pods (with the OK-for-snoods setting),
-- every snood they made and every snood of them, in any status
create or replace function public.swf_family() returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', p.id, 'nick', p.nick, 'kid', p.is_kid,
    'pods', coalesce((select json_agg(json_build_object('code', d.code, 'name', d.name, 'consent', pp.consent) order by pp.joined_at)
        from swf_pod_players pp join swf_pods d on d.code = pp.pod where pp.player = p.id), '[]'::json),
    'made', coalesce((select json_agg(json_build_object('id', s.id, 'pod', d.name, 'name', s.name, 'kind', s.kind, 'status', s.status, 'toon', s.toon) order by s.created_at desc)
        from swf_snoods s join swf_pods d on d.code = s.pod where s.made_by = p.id), '[]'::json),
    'of', coalesce((select json_agg(json_build_object('id', s.id, 'pod', d.name, 'by', coalesce(m.nick, 'someone who left'), 'status', s.status, 'toon', s.toon) order by s.created_at desc)
        from swf_snoods s join swf_pods d on d.code = s.pod left join swf_players m on m.id = s.made_by where s.of_player = p.id), '[]'::json)
  ) order by p.is_kid, p.created_at), '[]'::json)
  from swf_players p where p.account = auth.uid();
$$;

-- ---------- scores ----------
create or replace function public.swf_add_score(p_code text, p_player uuid, p_score int, p_level int) returns void language plpgsql security definer set search_path = public as $$
begin
  if not swf_in(p_code, p_player) then raise exception 'Not in that pod'; end if;
  if p_score < 1 or p_score > 5000000 then raise exception 'Bad score'; end if;
  if (select count(*) from swf_scores where player = p_player and created_at > now() - interval '1 hour') >= 40 then raise exception 'Slow down!'; end if;
  insert into swf_scores(pod, player, name, score, level) select p_code, p_player, nick, p_score, p_level from swf_players where id = p_player;
end $$;

-- A kid under 13 who opens an invite hands it to their grown-up's email. Anyone holding the
-- invite link can do this once; after that only the grown-up can accept it.
create or replace function public.swf_invite_to_grownup(p_token text, p_email text) returns void language plpgsql security definer set search_path = public as $$
begin
  p_email := lower(trim(p_email));
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(p_email) > 200 then raise exception 'That doesn''t look like an email address'; end if;
  update swf_invites set email = p_email, for_kid = true, host_ok = false where token = p_token and status = 'pending' and not for_kid;
  if not found then raise exception 'That invite can''t be passed on (it was used, or already passed on)'; end if;
end $$;
revoke all on function public.swf_invite_to_grownup(text,text) from public;
grant execute on function public.swf_invite_to_grownup(text,text) to anon, authenticated;

-- ---------- who can call what ----------
do $$ declare f text; begin
  foreach f in array array['swf_code(int)', 'swf_mine(uuid)', 'swf_in(text,uuid)', 'swf_host_mine(text)', 'swf_is_admin()',
                           'swf_keep_newest(text,uuid,bigint)', 'swf_drop_from_pod(text,uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
  end loop;
  foreach f in array array['swf_me()', 'swf_add_player(text,boolean)', 'swf_rename_player(uuid,text)', 'swf_remove_player(uuid)', 'swf_delete_me()',
                           'swf_create_pod(text,text,uuid)', 'swf_get_pod(text,uuid)', 'swf_leave_pod(text,uuid)', 'swf_delete_pod(text)', 'swf_rename_pod(text,text)', 'swf_review_request(text,boolean)', 'swf_remove_from_pod(text,uuid)', 'swf_add_my_player(text,uuid)',
                           'swf_set_consent(text,uuid,boolean)', 'swf_invite(text,uuid,text)', 'swf_invite_info(text)',
                           'swf_accept_invite(text,uuid[],boolean[])', 'swf_decline_invite(text)', 'swf_add_snood(text,uuid,text,uuid,text,jsonb)',
                           'swf_review_snood(bigint,boolean)', 'swf_remove_snood(bigint)', 'swf_add_score(text,uuid,int,int)',
                           'swf_report_snood(bigint,uuid,text)', 'swf_resolve_report(bigint,boolean)', 'swf_family()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

-- The game's admin (you). Change this before running.
insert into public.swf_admins(email) values (lower('YOUR-EMAIL-HERE')) on conflict do nothing;

-- Older drafts of this file made tables named pods, pod_members, pod_devices, pod_scores and pod_fails.
-- The game doesn't use them any more. If they exist and you want them gone, run this line on its own:
-- drop table if exists public.pod_fails, public.pod_scores, public.pod_members, public.pod_devices, public.pods cascade;
