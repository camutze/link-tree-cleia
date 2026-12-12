// Login Google (Identity Services), vínculo da conta administradora e sessão assinada.
import { base64UrlDecode, base64UrlEncode, readLimitedBody, responseJson } from './http.mjs';

const SESSION_TTL_SECONDS = 12 * 60 * 60;

export class GoogleAuthError extends Error {
  constructor(message, status = 503) {
    super(message);
    this.name = 'GoogleAuthError';
    this.status = status;
  }
}

let googleSigningKeys;

let googleSigningKeysExpiresAt = 0;

export async function signature(payload, secret) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload)));
}

export function isLocalDevelopment(url) {
  return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
}

export function sessionSecret(env, url) {
  return env.SESSION_SECRET || (isLocalDevelopment(url) ? 'local-development-session-secret-do-not-use-in-production' : '');
}

async function createSession(sub, secret) {
  const payload = base64UrlEncode(JSON.stringify({
    sub,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  }));
  return `${payload}.${base64UrlEncode(await signature(payload, secret))}`;
}

export function isValidEmail(email) {
  return typeof email === 'string'
    && email.length <= 254
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function fetchGoogleSigningKeys(forceRefresh = false) {
  if (!forceRefresh && googleSigningKeys && Date.now() < googleSigningKeysExpiresAt) {
    return googleSigningKeys;
  }
  let response;
  try {
    response = await fetch('https://www.googleapis.com/oauth2/v3/certs');
  } catch {
    throw new GoogleAuthError('Não foi possível validar o login com o Google. Tente novamente.');
  }
  if (!response.ok) throw new GoogleAuthError('Não foi possível validar o login com o Google. Tente novamente.');

  let data;
  try {
    data = await response.json();
  } catch {
    throw new GoogleAuthError('Não foi possível validar o login com o Google. Tente novamente.');
  }
  if (!Array.isArray(data.keys)) {
    throw new GoogleAuthError('Não foi possível validar o login com o Google. Tente novamente.');
  }
  const maxAge = Number(response.headers.get('Cache-Control')?.match(/max-age=(\d+)/i)?.[1] || 300);
  googleSigningKeys = data.keys;
  googleSigningKeysExpiresAt = Date.now() + Math.min(Math.max(maxAge, 60), 3600) * 1000;
  return googleSigningKeys;
}

async function verifyGoogleIdentityToken(token, clientId) {
  if (typeof token !== 'string' || token.length > 8192) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  let header;
  let claims;
  let signedBytes;
  let tokenSignature;
  try {
    header = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[0])));
    claims = JSON.parse(new TextDecoder().decode(base64UrlDecode(parts[1])));
    signedBytes = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    tokenSignature = base64UrlDecode(parts[2]);
  } catch {
    return null;
  }
  const now = Math.floor(Date.now() / 1000);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string'
    || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss)
    || claims.aud !== clientId || (claims.azp && claims.azp !== clientId)
    || typeof claims.sub !== 'string' || !claims.sub
    || typeof claims.email !== 'string' || claims.email_verified !== true
    || !Number.isInteger(claims.exp) || claims.exp <= now
    || !Number.isInteger(claims.iat) || claims.iat > now + 60) {
    return null;
  }

  let key = (await fetchGoogleSigningKeys()).find((candidate) => candidate.kid === header.kid);
  if (!key) key = (await fetchGoogleSigningKeys(true)).find((candidate) => candidate.kid === header.kid);
  if (!key) return null;

  try {
    const publicKey = await crypto.subtle.importKey(
      'jwk',
      key,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', publicKey, tokenSignature, signedBytes)) return null;
  } catch {
    return null;
  }
  return { sub: claims.sub, email: claims.email.toLowerCase() };
}

export async function getLinkedGoogleAdmin(env) {
  return env.DB.prepare(
    'SELECT google_sub, email FROM admin_google_account WHERE id = 1',
  ).first();
}

export async function authenticateGoogle(request, env, origin, url) {
  const secret = sessionSecret(env, url);
  const expectedEmail = typeof env.ADMIN_GOOGLE_EMAIL === 'string'
    ? env.ADMIN_GOOGLE_EMAIL.trim().toLowerCase()
    : '';
  if (!secret || (!isLocalDevelopment(url) && secret.length < 32)
    || !env.GOOGLE_CLIENT_ID || !isValidEmail(expectedEmail)) {
    return responseJson({
      error: 'Configure GOOGLE_CLIENT_ID, ADMIN_GOOGLE_EMAIL e um SESSION_SECRET forte antes de habilitar o login.',
    }, 503, origin);
  }

  const now = Math.floor(Date.now() / 1000);
  const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
  const ipHash = base64UrlEncode(await signature(clientIp, secret));
  await env.DB.prepare('DELETE FROM login_attempts WHERE attempted_at < ?').bind(now - 86400).run();
  const recentAttempts = await env.DB.prepare(
    'SELECT COUNT(*) AS count FROM login_attempts WHERE ip_hash = ? AND attempted_at > ?',
  ).bind(ipHash, now - 900).first();
  if (recentAttempts?.count >= 10) {
    return responseJson({ error: 'Muitas tentativas de acesso. Aguarde 15 minutos e tente novamente.' }, 429, origin);
  }

  const bodyResult = await readLimitedBody(request, 12 * 1024);
  if (bodyResult.error) return responseJson({ error: bodyResult.error }, 413, origin);
  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(bodyResult.bytes));
  } catch {
    return responseJson({ error: 'O token do Google está ausente ou é inválido.' }, 400, origin);
  }
  if (typeof body?.credential !== 'string' || body.credential.length > 8192) {
    return responseJson({ error: 'O token do Google está ausente ou é inválido.' }, 400, origin);
  }
  const identity = await verifyGoogleIdentityToken(body.credential, env.GOOGLE_CLIENT_ID);
  if (!identity || identity.email !== expectedEmail) {
    await env.DB.prepare('INSERT INTO login_attempts (ip_hash, attempted_at) VALUES (?, ?)')
      .bind(ipHash, now)
      .run();
    return responseJson({ error: 'A conta Google não está autorizada para este painel.' }, 401, origin);
  }

  await env.DB.prepare(
    `INSERT INTO admin_google_account (id, google_sub, email, linked_at)
     VALUES (1, ?, ?, ?) ON CONFLICT(id) DO NOTHING`,
  ).bind(identity.sub, identity.email, Date.now()).run();
  const linkedAccount = await getLinkedGoogleAdmin(env);
  if (linkedAccount?.google_sub !== identity.sub || linkedAccount.email !== expectedEmail) {
    return responseJson({ error: 'Este painel já está vinculado a outra conta Google.' }, 403, origin);
  }

  await env.DB.prepare('DELETE FROM login_attempts WHERE ip_hash = ?').bind(ipHash).run();
  return responseJson({
    token: await createSession(identity.sub, secret),
    email: linkedAccount.email,
  }, 200, origin);
}

export async function readSession(request, secret) {
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token || !secret) return null;
  const [payload, encodedSignature, extra] = token.split('.');
  if (!payload || !encodedSignature || extra) return null;

  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      base64UrlDecode(encodedSignature),
      new TextEncoder().encode(payload),
    );
    if (!valid) return null;
    const session = JSON.parse(new TextDecoder().decode(base64UrlDecode(payload)));
    if (typeof session.sub !== 'string' || session.exp <= Date.now() / 1000) return null;
    return session;
  } catch {
    return null;
  }
}
