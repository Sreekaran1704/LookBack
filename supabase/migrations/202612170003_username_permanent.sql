-- A username is for good (December 17, 2026, the user's call): once an account has one, it never changes. It goes
-- only with the account (deleting the account frees it). Guarded on the table itself, so no function can change it.
create function public.keep_username() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.username is distinct from old.username then
    raise exception 'A username can''t be changed.' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.keep_username() from public, anon, authenticated;
create trigger profiles_keep_username before update of username on public.profiles
  for each row execute function public.keep_username();

-- Takes a username, with the name, portrait and key friends will see: 'ok', 'taken', 'invalid', or 'set' when this
-- account already has a different one (asking for your own again is 'ok' and refreshes the rest).
create or replace function public.claim_username(p_username text, p_name text, p_portrait text, p_key text) returns text
  language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_user();
  wanted text := lower(btrim(coalesce(p_username, '')));
  had text;
begin
  select username into had from public.profiles where user_id = me;
  if had is not null and had <> wanted then return 'set'; end if;
  if not public.username_ok(wanted) then return 'invalid'; end if;
  begin
    insert into public.profiles as p (user_id, username, name, portrait, public_key)
      values (me, wanted, public.clean_profile_name(p_name),
        case when p_portrait ~ '^p[0-9a-z]{1,80}$' then p_portrait end,
        case when p_key ~ '^[A-Za-z0-9_-]{43}$' then p_key end)
      on conflict (user_id) do update set name = excluded.name,
        portrait = coalesce(excluded.portrait, p.portrait), public_key = coalesce(excluded.public_key, p.public_key), updated_at = now();
  exception when unique_violation then
    return 'taken';
  end;
  return 'ok';
end $$;
