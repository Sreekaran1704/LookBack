-- Usernames and friend requests (December 17, 2026). Each person may pick a username (`@sree`) so a friend can add
-- them by typing it, and see their name and portrait before they do. What the server keeps:
--   * profiles: your username, the name and portrait code you show friends, and your phone key (so someone who adds you
--     by username can check your pages, like scanning your code). Only once you pick a username; deleted with your account.
--   * friend_requests: "A asked to be B's friend", until B answers (Add back or Not now) or 30 days pass. No words.
-- Still true: no memory ever reaches this server. Lookups are exact (no searching by prefix), so nobody can list names.

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9._]{3,20}$' and username !~ '(^\.|\.$|\.\.)' and username ~ '[a-z]'),
  name text not null default 'Someone' check (char_length(name) between 1 and 80),
  portrait text check (portrait is null or portrait ~ '^p[0-9a-z]{1,80}$'),
  public_key text check (public_key is null or public_key ~ '^[A-Za-z0-9_-]{43}$'),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;

create table public.friend_requests (
  from_id uuid not null references auth.users(id) on delete cascade,
  to_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (from_id, to_id),
  check (from_id <> to_id)
);
create index friend_requests_to on public.friend_requests (to_id);
alter table public.friend_requests enable row level security;
revoke all on public.friend_requests from anon, authenticated;

-- The same rule as the app's lib/username.ts (the table's check, plus names that would look official).
create function public.username_ok(p_username text) returns boolean language sql immutable set search_path = '' as $$
  select p_username ~ '^[a-z0-9._]{3,20}$' and p_username !~ '(^\.|\.$|\.\.)' and p_username ~ '[a-z]'
    and replace(replace(p_username, '.', ''), '_', '') <> all (array['admin', 'administrator', 'lookback', 'yearbook',
      'support', 'help', 'official', 'team', 'staff', 'system', 'root', 'moderator', 'mod', 'null', 'undefined', 'me',
      'you', 'everyone', 'anthropic', 'google', 'apple', 'settings'])
$$;

-- A name and portrait fit to show: one line, no control characters; a portrait code or nothing.
create function public.clean_profile_name(p_name text) returns text language sql immutable set search_path = '' as $$
  select coalesce(nullif(left(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g')), 80), ''), 'Someone')
$$;

-- As you type: 'free', 'taken', 'mine' (already yours) or 'invalid'.
create function public.username_status(p_username text) returns text language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := public.require_user();
  owner uuid;
  wanted text := lower(btrim(coalesce(p_username, '')));
begin
  if not public.username_ok(wanted) then return 'invalid'; end if;
  select user_id into owner from public.profiles where username = wanted;
  if owner is null then return 'free'; end if;
  return case when owner = me then 'mine' else 'taken' end;
end $$;

-- Takes a username (or changes yours), with the name, portrait and key friends will see. 'ok', 'taken' or 'invalid'.
-- Two people claiming the same name at the same moment: the unique index lets one in, the other hears 'taken'.
create function public.claim_username(p_username text, p_name text, p_portrait text, p_key text) returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_user();
  wanted text := lower(btrim(coalesce(p_username, '')));
begin
  if not public.username_ok(wanted) then return 'invalid'; end if;
  begin
    insert into public.profiles as p (user_id, username, name, portrait, public_key)
      values (me, wanted, public.clean_profile_name(p_name),
        case when p_portrait ~ '^p[0-9a-z]{1,80}$' then p_portrait end,
        case when p_key ~ '^[A-Za-z0-9_-]{43}$' then p_key end)
      on conflict (user_id) do update set username = excluded.username, name = excluded.name,
        portrait = coalesce(excluded.portrait, p.portrait), public_key = coalesce(excluded.public_key, p.public_key), updated_at = now();
  exception when unique_violation then
    return 'taken';
  end;
  return 'ok';
end $$;

-- Your name or portrait changed: friends who look you up see the new ones. Nothing happens without a username.
create function public.update_my_profile(p_name text, p_portrait text, p_key text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := public.require_user();
begin
  update public.profiles set name = public.clean_profile_name(p_name),
    portrait = case when p_portrait ~ '^p[0-9a-z]{1,80}$' then p_portrait else portrait end,
    public_key = case when p_key ~ '^[A-Za-z0-9_-]{43}$' then p_key else public_key end,
    updated_at = now()
    where user_id = me;
end $$;

-- Your own username, or nothing (a reinstall finds it again).
create function public.my_username() returns text language sql stable security definer set search_path = '' as $$
  select username from public.profiles where user_id = public.require_user()
$$;

-- Exactly one username (no prefixes): who it is, their name, portrait and phone key.
create function public.find_username(p_username text) returns table(user_id uuid, username text, name text, portrait text, public_key text)
  language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_user();
  return query select p.user_id, p.username, p.name, p.portrait, p.public_key from public.profiles p
    where p.username = lower(btrim(coalesce(p_username, '')));
end $$;

-- Names and portraits of people you have (by account id, at most 500), so every friend shows as they drew themselves.
create function public.profiles_of(p_ids uuid[]) returns table(user_id uuid, username text, name text, portrait text)
  language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_user();
  if coalesce(array_length(p_ids, 1), 0) > 500 then raise exception 'Too many at once.'; end if;
  return query select p.user_id, p.username, p.name, p.portrait from public.profiles p where p.user_id = any(p_ids);
end $$;

-- Ask to be someone's friend. Asking again (after a Not now) brings it back to the top. 50 a day per person.
create function public.send_friend_request(p_to uuid) returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_user();
  sent int;
begin
  if p_to is null or p_to = me then raise exception 'Who to?'; end if;
  if not exists (select 1 from auth.users where id = p_to) then raise exception 'No such person.' using errcode = 'P0002'; end if;
  select count(*) into sent from public.friend_requests where from_id = me and created_at > now() - interval '1 day';
  if sent >= 50 then raise exception 'Too many friend requests today; try tomorrow.'; end if;
  insert into public.friend_requests (from_id, to_id) values (me, p_to)
    on conflict (from_id, to_id) do update set created_at = now();
end $$;

-- Requests waiting for you, newest first, with who sent them (their profile, when they have one).
create function public.my_friend_requests() returns table(from_id uuid, created_at timestamptz, username text, name text, portrait text, public_key text)
  language plpgsql security definer set search_path = '' as $$
declare me uuid := public.require_user();
begin
  delete from public.friend_requests r where r.to_id = me and r.created_at < now() - interval '30 days';
  return query select r.from_id, r.created_at, p.username, p.name, p.portrait, p.public_key
    from public.friend_requests r left join public.profiles p on p.user_id = r.from_id
    where r.to_id = me order by r.created_at desc limit 200;
end $$;

-- Answered (Add back or Not now), or you're friends now: the request between you and them goes, either way round.
create function public.clear_friend_request(p_other uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := public.require_user();
begin
  delete from public.friend_requests where (to_id = me and from_id = p_other) or (from_id = me and to_id = p_other);
end $$;

revoke all on function public.username_ok(text), public.clean_profile_name(text), public.username_status(text),
  public.claim_username(text, text, text, text), public.update_my_profile(text, text, text), public.my_username(),
  public.find_username(text), public.profiles_of(uuid[]), public.send_friend_request(uuid), public.my_friend_requests(),
  public.clear_friend_request(uuid) from public, anon;
grant execute on function public.username_status(text), public.claim_username(text, text, text, text),
  public.update_my_profile(text, text, text), public.my_username(), public.find_username(text), public.profiles_of(uuid[]),
  public.send_friend_request(uuid), public.my_friend_requests(), public.clear_friend_request(uuid) to authenticated;

-- Supabase grants new functions to signed-in users by default: the two helpers are only for the functions above.
revoke all on function public.username_ok(text), public.clean_profile_name(text) from authenticated;
