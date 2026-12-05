-- iPhone alerts (for the App Store release). An iPhone's push address is an APNs device token, which the `alert`
-- function sends to Apple directly; an Android one is an FCM token as before. Each address now says which it is.
-- Old Android apps keep calling save_push_token(text), which still saves an 'android' address.
alter table public.push_tokens
  add column platform text not null default 'android' check (platform in ('android', 'ios'));

create function public.save_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if p_platform not in ('android', 'ios') then raise exception 'Unknown platform.'; end if;
  insert into public.push_tokens(user_id, token, platform) values (auth.uid(), p_token, p_platform)
    on conflict (user_id) do update set token = excluded.token, platform = excluded.platform, updated_at = now();
end $$;

-- The one-argument version is an Android phone on an older LookBack.
create or replace function public.save_push_token(p_token text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  insert into public.push_tokens(user_id, token, platform) values (auth.uid(), p_token, 'android')
    on conflict (user_id) do update set token = excluded.token, platform = 'android', updated_at = now();
end $$;

revoke all on function public.save_push_token(text, text) from public, anon;
grant execute on function public.save_push_token(text, text) to authenticated;
