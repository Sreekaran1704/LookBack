-- Only what changed (December 17, 2026): a phone asks for the names and portraits of its people changed since it last
-- asked (usually none), instead of all of them every few hours. Returns each row's `updated_at` so the phone knows
-- where it got to.
drop function public.profiles_of(uuid[]);
create function public.profiles_of(p_ids uuid[], p_since timestamptz default null)
  returns table(user_id uuid, username text, name text, portrait text, updated_at timestamptz)
  language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_user();
  if coalesce(array_length(p_ids, 1), 0) > 500 then raise exception 'Too many at once.'; end if;
  return query select p.user_id, p.username, p.name, p.portrait, p.updated_at from public.profiles p
    where p.user_id = any(p_ids) and (p_since is null or p.updated_at > p_since);
end $$;
revoke all on function public.profiles_of(uuid[], timestamptz) from public, anon;
grant execute on function public.profiles_of(uuid[], timestamptz) to authenticated;

-- Your requests, newest first, straight from one index (who it's for, then when): no sort, and the 30-day tidy-up
-- reads the same index. Replaces the plain `to_id` index.
drop index public.friend_requests_to;
create index friend_requests_inbox on public.friend_requests (to_id, created_at desc);
