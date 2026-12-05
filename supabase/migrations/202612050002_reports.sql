-- Reports (App Store rule 1.2: people must be able to report someone and the developer must act within 24 hours).
-- Pages and messages are sealed end to end, so the server never sees them: a report carries only what the reporter
-- chooses to send (the reason, and the words of the messages they picked). Only the developer reads them (dashboard /
-- service key); nobody can read or change them through the API.
create table public.reports (
  id bigint generated always as identity primary key,
  reporter uuid not null references auth.users(id) on delete cascade,
  reported uuid not null,
  reason text not null check (reason in ('hurtful', 'sexual', 'spam', 'other')),
  excerpt text check (char_length(excerpt) <= 4000),
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
create index reports_open on public.reports (created_at) where handled_at is null;
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;

create function public.report_person(p_person uuid, p_reason text, p_excerpt text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if p_person = auth.uid() then raise exception 'That''s you.'; end if;
  -- 20 a day per person is plenty; more is someone flooding the inbox.
  if (select count(*) from public.reports where reporter = auth.uid() and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Too many reports today. Write to us instead.';
  end if;
  insert into public.reports(reporter, reported, reason, excerpt)
    values (auth.uid(), p_person, p_reason, nullif(left(coalesce(p_excerpt, ''), 4000), ''));
end $$;

revoke all on function public.report_person(uuid, text, text) from public, anon;
grant execute on function public.report_person(uuid, text, text) to authenticated;
