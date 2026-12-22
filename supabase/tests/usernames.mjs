// Usernames and friend requests (202612170001).
// Run: NODE_PATH=/tmp/lookback-sql-check/node_modules node supabase/tests/usernames.mjs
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
for (const f of ['202611220001_introductions.sql', '202611220002_alerts.sql', '202611220003_alert_grants.sql', '202611220004_hardening.sql', '202612170001_usernames.sql', '202612170002_profiles_since.sql', '202612170003_username_permanent.sql'])
  await db.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8'));
const a = '11111111-1111-4111-8111-111111111111',
  b = '22222222-2222-4222-8222-222222222222',
  c = '33333333-3333-4333-8333-333333333333';
await db.query('insert into auth.users values ($1),($2),($3)', [a, b, c]);
async function as(uid) {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [uid]);
  await db.exec('set role authenticated');
}
const one = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
const KEY = 'A'.repeat(43);

// Checking as you type.
await as(a);
assert.equal(await one("select public.username_status('sree')"), 'free');
assert.equal(await one("select public.username_status('ab')"), 'invalid');
assert.equal(await one("select public.username_status('admin')"), 'invalid');
assert.equal(await one("select public.username_status('look.back')"), 'invalid');
assert.equal(await one("select public.username_status('.sree')"), 'invalid');
assert.equal(await one("select public.username_status('12345')"), 'invalid');
assert.equal(await one("select public.my_username()"), null);

// Claiming: yours after; taken for anyone else, whatever the capitals.
assert.equal(await one("select public.claim_username('Sree', 'Sree', 'p0123', $1)", [KEY]), 'ok');
assert.equal(await one("select public.username_status('sree')"), 'mine');
assert.equal(await one("select public.my_username()"), 'sree');
await as(b);
assert.equal(await one("select public.username_status('SREE')"), 'taken');
assert.equal(await one("select public.claim_username('sree', 'Other', null, null)"), 'taken');
assert.equal(await one("select public.claim_username('anitha', 'Anitha', 'not a portrait', 'bad key')"), 'ok');
// A username is for good: another is refused, your own again is fine, and even the table won't change it.
await as(a);
assert.equal(await one("select public.claim_username('sree.k', 'Sree', null, null)"), 'set');
assert.equal(await one("select public.claim_username('SREE', 'Sree', null, null)"), 'ok');
assert.equal(await one("select public.username_status('sree')"), 'mine');
assert.equal(await one("select public.username_status('sree.k')"), 'free');
await db.query('reset role');
await assert.rejects(db.query("update public.profiles set username = 'sree.k' where user_id = $1", [a]), /can't be changed/);
await db.query("update public.profiles set name = 'Sree' where user_id = $1", [a]);
await as(a);

// Finding: exact only, with name, portrait (kept when a claim sends none) and key.
await as(c);
const found = (await db.query("select * from public.find_username('@sree'::text)")).rows;
assert.equal(found.length, 0, 'an @ is not part of a username');
const sree = (await db.query("select * from public.find_username(' SREE ')")).rows[0];
assert.deepEqual(sree, { user_id: a, username: 'sree', name: 'Sree', portrait: 'p0123', public_key: KEY });
assert.equal((await db.query("select * from public.find_username('sree.k')")).rows.length, 0);
assert.equal((await db.query("select * from public.find_username('ani')")).rows.length, 0, 'no prefix search');
const anitha = (await db.query("select * from public.find_username('anitha')")).rows[0];
assert.equal(anitha.portrait, null);
assert.equal(anitha.public_key, null);

// Profile updates follow your name and portrait.
await as(a);
await db.query("select public.update_my_profile(E'Sree\\nK', 'p9zz', null)");
await as(c);
const updated = (await db.query("select name, portrait, public_key from public.find_username('sree')")).rows[0];
assert.deepEqual(updated, { name: 'SreeK', portrait: 'p9zz', public_key: KEY });
assert.equal((await db.query('select * from public.profiles_of($1::uuid[])', [[a, b, c]])).rows.length, 2);
// Only what changed since a moment: nothing, until someone changes.
const latest = (await db.query('select max(updated_at) as t from public.profiles_of($1::uuid[])', [[a, b, c]])).rows[0].t;
assert.equal((await db.query('select * from public.profiles_of($1::uuid[], $2)', [[a, b, c], latest])).rows.length, 0);
await as(b);
await db.query("select public.update_my_profile('Anitha', 'p77', null)");
await as(c);
assert.deepEqual((await db.query('select user_id, portrait from public.profiles_of($1::uuid[], $2)', [[a, b, c], latest])).rows, [{ user_id: b, portrait: 'p77' }]);

// Tables are closed to direct reads and writes.
await assert.rejects(db.query('select * from public.profiles'));
await assert.rejects(db.query('select * from public.friend_requests'));
await assert.rejects(db.query("insert into public.friend_requests(from_id, to_id) values ($1, $2)", [c, a]));
await assert.rejects(db.query("select public.username_ok('sree')"));

// Friend requests: c asks a; a sees it with c's profile; asking again doesn't double it.
await as(c);
await db.query('select public.send_friend_request($1)', [a]);
await db.query('select public.send_friend_request($1)', [a]);
await assert.rejects(db.query('select public.send_friend_request($1)', [c]));
await assert.rejects(db.query("select public.send_friend_request('44444444-4444-4444-8444-444444444444')"));
await as(b);
await db.query('select public.send_friend_request($1)', [a]);
await as(a);
let waiting = (await db.query('select from_id, username, name from public.my_friend_requests()')).rows;
assert.deepEqual(waiting.map((r) => r.from_id).sort(), [b, c]);
assert.deepEqual(waiting.find((r) => r.from_id === b), { from_id: b, username: 'anitha', name: 'Anitha' });
assert.equal(waiting.find((r) => r.from_id === c).username, null, 'no profile: no username');
// Answered: gone for both of them.
await db.query('select public.clear_friend_request($1)', [c]);
waiting = (await db.query('select from_id from public.my_friend_requests()')).rows;
assert.deepEqual(waiting.map((r) => r.from_id), [b]);
await as(b);
await db.query('select public.clear_friend_request($1)', [a]);
await as(a);
assert.equal((await db.query('select * from public.my_friend_requests()')).rows.length, 0);

// 50 requests a day at most.
await db.exec('reset role');
for (let i = 0; i < 50; i++) await db.query('insert into auth.users values (gen_random_uuid())');
const others = (await db.query('select id from auth.users where id not in ($1, $2, $3)', [a, b, c])).rows.map((r) => r.id);
await as(c);
for (const id of others) await db.query('select public.send_friend_request($1)', [id]);
await assert.rejects(db.query('select public.send_friend_request($1)', [b]), /Too many/);

// Signed out: nothing.
await db.exec('reset role');
await db.exec("select set_config('request.jwt.claim.sub','',false)");
await db.exec('set role anon');
await assert.rejects(db.query("select public.username_status('sree')"));
await assert.rejects(db.query("select * from public.find_username('sree')"));
await db.exec('reset role');

// Deleting an account takes its username and requests with it.
await db.query('delete from auth.users where id = $1', [b]);
assert.equal((await db.query("select * from public.profiles where username = 'anitha'")).rows.length, 0);
console.log('usernames: ok');
