// Revokes someone's Sign in with Apple when they delete their sharing account (App Store rule 5.1.1(v): an app that
// offers Sign in with Apple must revoke its tokens on account deletion). The phone asks Apple for a fresh authorization
// code just before deleting and sends it here; we trade it for a refresh token and revoke that. Nothing is stored.
// Secrets: APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY (the .p8 "Sign in with Apple" key, PEM text) and
// APPLE_CLIENT_ID (the app's bundle id, com.yearbook.app). SUPABASE_URL and SUPABASE_SECRET_KEYS are built in.
import { createClient } from 'npm:@supabase/supabase-js@2';

const reply = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function b64url(data: ArrayBuffer | string): string {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Apple's client secret: a short-lived ES256 JWT signed with the .p8 key (WebCrypto's ECDSA gives the raw r||s JWS wants). */
async function clientSecret(teamId: string, keyId: string, clientId: string, pemKey: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'ES256', kid: keyId }));
  const claims = b64url(JSON.stringify({ iss: teamId, iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: clientId }));
  const pem = pemKey.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(`${head}.${claims}`));
  return `${head}.${claims}.${b64url(sig)}`;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });
  const secrets = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>;
  const serverKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? secrets.default ?? Object.values(secrets)[0];
  if (!serverKey) return reply(500, { error: 'No server key.' });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, serverKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  const { data: who } = await admin.auth.getUser(jwt);
  if (!who.user || who.user.is_anonymous) return reply(401, { error: 'Sign in first.' });
  if (who.user.app_metadata?.provider !== 'apple') return reply(200, { revoked: false, reason: 'not-apple' });

  const { code } = await req.json().catch(() => ({}));
  if (typeof code !== 'string' || code.length < 10 || code.length > 2048) return reply(400, { error: 'No code.' });

  const teamId = Deno.env.get('APPLE_TEAM_ID');
  const keyId = Deno.env.get('APPLE_KEY_ID');
  const pemKey = Deno.env.get('APPLE_PRIVATE_KEY');
  const clientId = Deno.env.get('APPLE_CLIENT_ID');
  if (!teamId || !keyId || !pemKey || !clientId) return reply(500, { error: 'Apple sign-in revocation is not set up.' });
  const secret = await clientSecret(teamId, keyId, clientId, pemKey);

  const form = (fields: Record<string, string>) => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields) });
  const tokenRes = await fetch('https://appleid.apple.com/auth/token', form({ client_id: clientId, client_secret: secret, code, grant_type: 'authorization_code' }));
  const tokens = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || typeof tokens.refresh_token !== 'string') {
    console.error('apple token failed', tokenRes.status, tokens.error);
    return reply(502, { error: "Apple didn't accept the sign-in. Try again." });
  }
  const revokeRes = await fetch('https://appleid.apple.com/auth/revoke', form({ client_id: clientId, client_secret: secret, token: tokens.refresh_token, token_type_hint: 'refresh_token' }));
  if (!revokeRes.ok) {
    console.error('apple revoke failed', revokeRes.status);
    return reply(502, { error: "Apple didn't let go of the sign-in. Try again." });
  }
  return reply(200, { revoked: true });
});
