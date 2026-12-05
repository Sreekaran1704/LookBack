// The App Store migrations: iPhone push addresses (202612050001) and reports (202612050002).
// Run: NODE_PATH=/tmp/lookback-sql-check/node_modules node supabase/tests/ios.mjs
import { createRequire } from 'node:module';
const { PGlite } = createRequire(import.meta.url)('@electric-sql/pglite');
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const db = new PGlite();
await db.exec(
  `create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('is_anonymous', false) $$; grant usage on schema auth to authenticated; grant execute on function auth.uid(), auth.jwt() to authenticated;
   create schema realtime; create table realtime.messages(topic text, extension text, payload jsonb, event text, private boolean, inserted_at timestamptz default now());
   create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$ insert into realtime.messages(topic, extension, payload, event, private) values (topic, 'broadcast', payload, event, private) $$; alter table realtime.messages enable row level security; grant usage on schema realtime to authenticated;
   create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic', true) $$; grant execute on function realtime.topic() to authenticated;`,
);
for (const f of ['202611220001_introductions.sql', '202611220002_alerts.sql', '202611220003_alert_grants.sql', '202611220004_hardening.sql', '202612050001_ios_alerts.sql', '202612050002_reports.sql'])
  await db.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8'));
const a = '11111111-1111-4111-8111-111111111111',
  b = '22222222-2222-4222-8222-222222222222';
await db.query('insert into auth.users values ($1),($2)', [a, b]);
async function as(uid) {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [uid]);
  await db.exec('set role authenticated');
}
const tokens = async () => {
  await db.exec('reset role');
  return (await db.query('select user_id, platform from public.push_tokens order by user_id')).rows;
};

// An older Android app (one argument) saves an android address; an iPhone says so; switching phones switches it.
await as(a);
await db.query("select public.save_push_token('android-token-aaaaaaaaaaaaaaaa')");
await as(b);
await db.query("select public.save_push_token('ios-token-bbbbbbbbbbbbbbbbbbbbbb', 'ios')");
assert.deepEqual(await tokens(), [{ user_id: a, platform: 'android' }, { user_id: b, platform: 'ios' }]);
await as(a);
await db.query("select public.save_push_token('ios-token-aaaaaaaaaaaaaaaaaaaaaa', 'ios')");
assert.equal((await tokens())[0].platform, 'ios');
await db.query("select public.save_push_token('android-token-aaaaaaaaaaaaaaaa')");
assert.equal((await tokens())[0].platform, 'android');
await assert.rejects(db.query("select public.save_push_token('x-token-aaaaaaaaaaaaaaaaaaaaaa', 'windows')"));
await db.exec('reset role');
await db.exec("select set_config('request.jwt.claim.sub','',false)");
await db.exec('set role anon');
await assert.rejects(db.query("select public.save_push_token('ios-token-aaaaaaaaaaaaaaaaaaaaaa', 'ios')"));

// Reports: anyone signed in can file one (not about themselves, known reasons only), nobody can read them back.
await as(a);
await db.query("select public.report_person($1, 'hurtful', 'text: you are awful')", [b]);
await db.query("select public.report_person($1, 'spam', '')", [b]);
await assert.rejects(db.query("select public.report_person($1, 'hurtful', '')", [a]));
await assert.rejects(db.query("select public.report_person($1, 'boring', '')", [b]));
await assert.rejects(db.query('select * from public.reports'));
await assert.rejects(db.query("insert into public.reports(reporter, reported, reason) values ($1, $2, 'spam')", [a, b]));
await db.exec('reset role');
const filed = (await db.query('select reporter, reported, reason, excerpt from public.reports order by id')).rows;
assert.deepEqual(filed, [
  { reporter: a, reported: b, reason: 'hurtful', excerpt: 'text: you are awful' },
  { reporter: a, reported: b, reason: 'spam', excerpt: null },
]);
// 20 a day at most.
await as(a);
for (let i = 0; i < 18; i++) await db.query("select public.report_person($1, 'other', '')", [b]);
await assert.rejects(db.query("select public.report_person($1, 'other', '')", [b]), /Too many reports/);
console.log('ios migrations: ok');
