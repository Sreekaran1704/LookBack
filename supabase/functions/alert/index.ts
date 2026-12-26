// Sends one alert, "Sree has a page for you", to a person whose Lettersplus is closed: Firebase Cloud Messaging v1 for
// Android, Apple's APNs directly for an iPhone (its push address is an APNs device token).
// Called by the giver's app with its own session; the alert carries no part of the memory.
// `kind: 'chat'`: a message of theirs waits sealed in the mailbox. Android gets a data-only push (no notification): it
// wakes Lettersplus's headless task, which collects the message and shows it with the sender's portrait; nothing of the
// message passes through here. An iPhone gets a plain "<name> sent you a message".
// `kind: 'friend'`: they asked to be friends (by your username): "👋 <name> wants to be friends", which opens Chat.
// Secrets: FCM_SERVICE_ACCOUNT (the Firebase service account JSON); for iPhones APNS_KEY_ID, APNS_TEAM_ID,
// APNS_PRIVATE_KEY (an APNs .p8 auth key, PEM text) and APNS_TOPIC (the bundle id, com.yearbook.app). SUPABASE_URL and SUPABASE_SECRET_KEYS are built in
// (this project uses the new API keys, so there is no SUPABASE_SERVICE_ROLE_KEY).
import { createClient } from 'npm:@supabase/supabase-js@2';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ServiceAccount = { client_email: string; private_key: string; project_id: string };

function b64url(data: ArrayBuffer | string): string {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

let cached: { token: string; until: number } | null = null;
async function googleToken(sa: ServiceAccount): Promise<string> {
  if (cached && cached.until > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${head}.${claims}`));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claims}.${b64url(sig)}` }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`google token: ${json.error ?? res.status}`);
  cached = { token: json.access_token, until: Date.now() + json.expires_in * 1000 };
  return cached.token;
}

let apnsCached: { token: string; until: number } | null = null;
/** APNs provider token: an ES256 JWT, reused for up to 50 minutes (Apple wants it renewed within the hour). */
async function apnsToken(teamId: string, keyId: string, pemKey: string): Promise<string> {
  if (apnsCached && apnsCached.until > Date.now()) return apnsCached.token;
  const head = b64url(JSON.stringify({ alg: 'ES256', kid: keyId }));
  const claims = b64url(JSON.stringify({ iss: teamId, iat: Math.floor(Date.now() / 1000) }));
  const pem = pemKey.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(`${head}.${claims}`));
  apnsCached = { token: `${head}.${claims}.${b64url(sig)}`, until: Date.now() + 50 * 60_000 };
  return apnsCached.token;
}

/**
 * One alert to an iPhone. App Store and TestFlight builds use Apple's production service, builds run from Xcode the
 * sandbox one: a token the production service calls bad is tried on the sandbox before it is given up on.
 * expo-notifications reads the app's data from the `body` key.
 */
async function sendApns(token: string, title: string, body: string, sender: string, kind = 'page-offer'): Promise<{ ok: boolean; status: number; gone: boolean }> {
  const teamId = Deno.env.get('APNS_TEAM_ID');
  const keyId = Deno.env.get('APNS_KEY_ID');
  const pemKey = Deno.env.get('APNS_PRIVATE_KEY');
  const topic = Deno.env.get('APNS_TOPIC');
  if (!teamId || !keyId || !pemKey || !topic) {
    console.error('apns secrets missing');
    return { ok: false, status: 500, gone: false };
  }
  const jwt = await apnsToken(teamId, keyId, pemKey);
  const payload = JSON.stringify({
    aps: { alert: { title, body }, sound: 'default', 'thread-id': `${kind === 'friend-request' ? 'friend' : 'page'}-${sender}` },
    body: kind === 'chat' ? { kind: 'chat', person: sender } : { kind, sender },
  });
  let last = { ok: false, status: 0, gone: false };
  for (const host of ['api.push.apple.com', 'api.sandbox.push.apple.com']) {
    const res = await fetch(`https://${host}/3/device/${token}`, {
      method: 'POST',
      headers: { authorization: `bearer ${jwt}`, 'apns-topic': topic, 'apns-push-type': 'alert', 'apns-priority': '10', 'apns-collapse-id': `page-${sender}` },
      body: payload,
    });
    const reason = res.ok ? '' : ((await res.json().catch(() => ({}))) as { reason?: string }).reason ?? '';
    if (res.ok) return { ok: true, status: res.status, gone: false };
    console.error('apns send failed', host, res.status, reason);
    last = { ok: false, status: res.status, gone: res.status === 410 || reason === 'Unregistered' };
    if (reason !== 'BadDeviceToken') break;
    last.gone = true; // Bad on both services: forget it.
  }
  return last;
}

/** A name fit for a notification title: no control or direction-flipping characters, one line, 40 letters at most. */
function cleanName(name: unknown): string {
  if (typeof name !== 'string') return 'Someone';
  const plain = name.replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, '').trim();
  return [...plain].slice(0, 40).join('') || 'Someone';
}

const reply = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });
  const secrets = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>;
  const serverKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? secrets.default ?? Object.values(secrets)[0];
  if (!serverKey) return reply(500, { error: 'No server key.' });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, serverKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  const { data: who } = await admin.auth.getUser(jwt);
  const sender = who.user?.id;
  if (!sender || who.user?.is_anonymous) return reply(401, { error: 'Sign in first.' });

  const { to, name, kind } = await req.json().catch(() => ({}));
  const chat = kind === 'chat';
  const friend = kind === 'friend';
  if (typeof to !== 'string' || !ID.test(to) || to === sender) return reply(400, { error: 'Who to?' });
  const from = cleanName(name);
  const recipient = to.toLowerCase();

  // Counted in the database in one step (per sender, per recipient, per pair), before anything is sent.
  const { data: allowed, error: claim } = await admin.rpc('claim_alert', { p_sender: sender, p_recipient: recipient });
  if (claim) {
    console.error('claim_alert failed', claim.message);
    return reply(500, { error: 'Try again later.' });
  }
  if (!allowed) return reply(429, { error: 'Too many alerts; wait a while.' });

  const { data: row, error: lookup } = await admin.from('push_tokens').select('token, platform').eq('user_id', recipient).maybeSingle();
  if (lookup) console.error('push token lookup failed', lookup.message);
  if (!row?.token) return reply(200, { sent: false, reason: lookup ? 'lookup-failed' : 'no-device' });

  const title = chat ? `💬 ${from} sent you a message` : friend ? `👋 ${from} wants to be friends` : `💌 ${from} has a page for you`;
  const text = chat ? 'Open Lettersplus to read it.' : friend ? 'Open Lettersplus to add them back.' : 'Open Lettersplus to receive it, straight from their phone.';
  if (row.platform === 'ios') {
    const sent = await sendApns(row.token, title, text, sender, chat ? 'chat' : friend ? 'friend-request' : 'page-offer');
    // Old address (the app was deleted or reinstalled): forget it.
    if (sent.gone) await admin.from('push_tokens').delete().eq('user_id', recipient).eq('token', row.token);
    return reply(200, { sent: sent.ok, status: sent.status });
  }

  const sa = JSON.parse(Deno.env.get('FCM_SERVICE_ACCOUNT') ?? '{}') as ServiceAccount;
  const access = await googleToken(sa);
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: chat
        // Data only, high priority (so it may start the app while it's closed); `name` for the plain fallback line.
        ? { token: row.token, data: { kind: 'chat-mail', sender, name: from }, android: { priority: 'HIGH', ttl: '86400s' } }
        : {
          token: row.token,
          notification: { title, body: text },
          data: { kind: friend ? 'friend-request' : 'page-offer', sender },
          android: { priority: 'HIGH', notification: { channel_id: friend ? 'messages' : 'pages', tag: `${friend ? 'friend' : 'page'}-${sender}` } },
        },
    }),
  });
  if (!res.ok) console.error('fcm send failed', res.status, (await res.clone().text()).slice(0, 300));
  // Old address (the app was reinstalled): forget it.
  if (res.status === 404) await admin.from('push_tokens').delete().eq('user_id', recipient);
  return reply(200, { sent: res.ok, status: res.status });
});
