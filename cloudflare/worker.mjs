import {
  BackupArchiveError,
  createBackupZipStream,
  MAX_BACKUP_ARCHIVE_BYTES,
  readBackupZip,
} from './backup-archive.mjs';
import { createOrderReceiptPdf } from './order-receipt.mjs';

const SESSION_TTL_SECONDS = 12 * 60 * 60;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_BACKUP_JSON_BYTES = 20 * 1024 * 1024;
const BACKUP_CHUNK_BYTES = 25 * 1024 * 1024;
const MAX_BACKUP_CHUNKS = Math.ceil(MAX_BACKUP_ARCHIVE_BYTES / BACKUP_CHUNK_BYTES);
const BACKUP_UPLOAD_TTL_MS = 24 * 60 * 60 * 1000;
const ORDER_REQUEST_WINDOW_SECONDS = 15 * 60;
const ORDER_REQUEST_LIMIT = 30;
const MAX_ORDER_BODY_BYTES = 16 * 1024;
const MAX_ORDER_ITEMS = 50;
const MAX_PRODUCT_VARIANTS = 10;
const MAX_ORDER_ITEM_NAME = 170;
const UUID_PATTERN = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const ORDER_RECEIPT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RESERVED_UNIT_SLUGS = new Set([
  'api', 'assets', 'cardapio', 'css', 'favicon', 'index', 'linktree', 'media', 'pages', 'script', 'src',
]);

class GoogleAuthError extends Error {
  constructor(message, status = 503) {
    super(message);
    this.name = 'GoogleAuthError';
    this.status = status;
  }
}

let googleSigningKeys;
let googleSigningKeysExpiresAt = 0;

function responseJson(data, status, origin, extraHeaders = {}) {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
  addCorsHeaders(headers, origin);
  return new Response(JSON.stringify(data), { status, headers });
}

function addCorsHeaders(headers, origin) {
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Credentials', 'false');
    headers.set('Vary', 'Origin');
  }
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  headers.set('Access-Control-Max-Age', '86400');
}

function allowedOrigin(origin, env) {
  if (!origin) return true;
  const allowed = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  return allowed.includes(origin);
}

function base64UrlEncode(value) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function base64UrlDecode(value) {
  const base64 = value.replaceAll('-', '+').replaceAll('_', '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

async function signature(payload, secret) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload)));
}

function isLocalDevelopment(url) {
  return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
}

function sessionSecret(env, url) {
  return env.SESSION_SECRET || (isLocalDevelopment(url) ? 'local-development-session-secret-do-not-use-in-production' : '');
}

async function createSession(sub, secret) {
  const payload = base64UrlEncode(JSON.stringify({
    sub,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  }));
  return `${payload}.${base64UrlEncode(await signature(payload, secret))}`;
}

async function createOrderReceiptToken(orderId, secret, issuedAt = Date.now()) {
  const expiresAt = issuedAt + ORDER_RECEIPT_TTL_MS;
  const payload = base64UrlEncode(JSON.stringify({ scope: 'order-receipt', orderId, issuedAt, expiresAt }));
  return { token: `${payload}.${base64UrlEncode(await signature(payload, secret))}`, expiresAt };
}

/** Retorna 'valid', 'expired' ou 'invalid'. A assinatura é conferida com verify (tempo constante). */
async function verifyOrderReceiptToken(token, orderId, secret, now = Date.now()) {
  if (!secret || typeof token !== 'string' || token.length > 2048) return 'invalid';
  const [payload, encodedSignature, extra] = token.split('.');
  if (!payload || !encodedSignature || extra) return 'invalid';
  let claims;
  let signed;
  try {
    claims = JSON.parse(new TextDecoder().decode(base64UrlDecode(payload)));
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    signed = await crypto.subtle.verify('HMAC', key, base64UrlDecode(encodedSignature), new TextEncoder().encode(payload));
  } catch {
    return 'invalid';
  }
  if (!signed || claims.scope !== 'order-receipt' || claims.orderId !== orderId
    || !Number.isSafeInteger(claims.issuedAt) || claims.issuedAt > now + 60_000
    || !Number.isSafeInteger(claims.expiresAt) || claims.expiresAt <= claims.issuedAt
    || claims.expiresAt > claims.issuedAt + ORDER_RECEIPT_TTL_MS) {
    return 'invalid';
  }
  return claims.expiresAt <= now ? 'expired' : 'valid';
}

function isValidEmail(email) {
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

async function getLinkedGoogleAdmin(env) {
  return env.DB.prepare(
    'SELECT google_sub, email FROM admin_google_account WHERE id = 1',
  ).first();
}

async function authenticateGoogle(request, env, origin, url) {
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

async function readSession(request, secret) {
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

function parseTags(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((tag) => typeof tag === 'string')
    .map((tag) => tag.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 10);
}

function variantForClient(row) {
  return {
    id: row.id,
    nome: row.name,
    preco: row.price_cents / 100,
    disponivel: row.available === 1,
  };
}

function productForClient(row, apiOrigin, variants = []) {
  let tags = [];
  try { tags = JSON.parse(row.tags || '[]'); } catch { console.error('Invalid product tags JSON', row.id); }
  const imageName = typeof row.image_key === 'string' && row.image_key.startsWith('products/')
    ? row.image_key.slice('products/'.length)
    : '';
  return {
    id: row.id,
    nome: row.name,
    categoria: row.category_id,
    descricao: row.description,
    tags,
    preco: row.price_cents == null ? null : row.price_cents / 100,
    imagem: imageName ? `${apiOrigin}/media/${encodeURIComponent(imageName)}` : '',
    imageKey: row.image_key || '',
    disponivel: row.available === 1,
    tamanhos: variants.map(variantForClient),
  };
}

function groupVariants(rows) {
  const byProduct = new Map();
  for (const row of rows || []) {
    if (!byProduct.has(row.product_id)) byProduct.set(row.product_id, []);
    byProduct.get(row.product_id).push(row);
  }
  return byProduct;
}

async function getMenu(env, apiOrigin) {
  const [categoryResult, productResult, unitResult, variantResult] = await Promise.all([
    env.DB.prepare('SELECT id, name, icon, shape, color, description, position FROM categories ORDER BY position, name').all(),
    env.DB.prepare('SELECT * FROM products ORDER BY position, name').all(),
    env.DB.prepare('SELECT id, name, slug, whatsapp, location_url, instagram_url, delivery99_url, ifood_url, yooga_url, facebook_url, custom_links, delivery_origin_address FROM units ORDER BY position, name').all(),
    env.DB.prepare('SELECT id, product_id, name, price_cents, available, position FROM product_variants ORDER BY position, name').all(),
  ]);
  const variantsByProduct = groupVariants(variantResult.results);
  return {
    categories: (categoryResult.results || []).map((row) => ({
      id: row.id,
      nome: row.name,
      icone: row.icon,
      cor: row.color,
      descricao: row.description,
    })),
    products: (productResult.results || []).map((row) =>
      productForClient(row, apiOrigin, variantsByProduct.get(row.id))),
    units: (unitResult.results || []).map((row) => {
      let customLinks = [];
      try { customLinks = JSON.parse(row.custom_links || '[]'); } catch { console.error('Invalid custom store links JSON', row.id); }
      if (!Array.isArray(customLinks)) {
        console.error('Custom store links must be an array', row.id);
        customLinks = [];
      }
      return {
        id: row.id,
        nome: row.name,
        slug: row.slug,
        whatsapp: row.whatsapp,
        locationUrl: row.location_url,
        instagramUrl: row.instagram_url,
        delivery99Url: row.delivery99_url,
        ifoodUrl: row.ifood_url,
        yoogaUrl: row.yooga_url,
        facebookUrl: row.facebook_url,
        customLinks,
        deliveryEnabled: Boolean(row.delivery_origin_address?.trim()),
      };
    }),
  };
}

async function checkOrderRateLimit(request, env, url) {
  const secret = sessionSecret(env, url);
  if (!secret || (!isLocalDevelopment(url) && secret.length < 32)) {
    return { error: 'O cadastro de pedidos ainda não está configurado.', status: 503 };
  }
  const ipHash = base64UrlEncode(await signature(
    request.headers.get('CF-Connecting-IP') || 'unknown',
    secret,
  ));
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare('DELETE FROM order_rate_limits WHERE attempted_at < ?')
    .bind(now - 86400)
    .run();
  const recent = await env.DB.prepare(
    'SELECT COUNT(*) AS count FROM order_rate_limits WHERE ip_hash = ? AND attempted_at > ?',
  ).bind(ipHash, now - ORDER_REQUEST_WINDOW_SECONDS).first();
  if (recent?.count >= ORDER_REQUEST_LIMIT) {
    return { error: 'Muitas tentativas de pedido. Aguarde 15 minutos e tente novamente.', status: 429 };
  }
  await env.DB.prepare('INSERT INTO order_rate_limits (ip_hash, attempted_at) VALUES (?, ?)')
    .bind(ipHash, now)
    .run();
  return { ipHash };
}

async function readOrderBody(request) {
  const result = await readLimitedBody(request, MAX_ORDER_BODY_BYTES);
  if (result.error) return { error: result.error, status: 413 };
  try {
    return { body: JSON.parse(new TextDecoder().decode(result.bytes)) };
  } catch {
    return { error: 'O pedido contém JSON inválido.', status: 400 };
  }
}

function validateOrderItems(value) {
  if (!Array.isArray(value) || !value.length || value.length > MAX_ORDER_ITEMS) {
    return 'Adicione ao menos um produto ao pedido.';
  }
  const seen = new Set();
  for (const item of value) {
    const key = `${item?.productId}:${item?.variantId ?? ''}`;
    if (!item || typeof item.productId !== 'string' || !item.productId.trim()
      || item.productId.length > 100
      || (item.variantId !== undefined && (typeof item.variantId !== 'string' || !item.variantId || item.variantId.length > 100))
      || !Number.isSafeInteger(item.quantity)
      || item.quantity < 1 || item.quantity > 99 || seen.has(key)) {
      return 'Os produtos ou quantidades do pedido são inválidos.';
    }
    seen.add(key);
  }
  return null;
}

function normalizeCustomerPhone(value) {
  if (typeof value !== 'string' || value.length > 24) return '';
  const digits = value.replace(/\D/g, '');
  const normalized = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  return /^[1-9]\d{9,14}$/.test(normalized) ? normalized : '';
}

async function getOrderProducts(env, items) {
  const ids = [...new Set(items.map((item) => item.productId))];
  const placeholders = ids.map(() => '?').join(', ');
  const [result, variantResult] = await Promise.all([
    env.DB.prepare(
      `SELECT id, name, price_cents, available FROM products WHERE id IN (${placeholders})`,
    ).bind(...ids).all(),
    env.DB.prepare(
      `SELECT id, product_id, name, price_cents, available FROM product_variants WHERE product_id IN (${placeholders})`,
    ).bind(...ids).all(),
  ]);
  const products = new Map((result.results || []).map((product) => [product.id, product]));
  if (products.size !== ids.length) {
    return { error: 'Um ou mais produtos não estão mais disponíveis no cardápio.' };
  }
  const variantsByProduct = groupVariants(variantResult.results);
  const snapshots = [];
  let subtotalCents = 0;
  for (const item of items) {
    const product = products.get(item.productId);
    if (product.available !== 1) {
      return { error: `O produto "${product.name}" está indisponível para pedidos.` };
    }
    const variants = variantsByProduct.get(product.id) || [];
    let variant = null;
    if (variants.length) {
      variant = variants.find((candidate) => candidate.id === item.variantId);
      if (!variant) return { error: `Escolha um tamanho válido para "${product.name}".` };
      if (variant.available !== 1) {
        return { error: `O tamanho "${variant.name}" de "${product.name}" está indisponível.` };
      }
    } else if (item.variantId !== undefined) {
      return { error: `O produto "${product.name}" não tem opções de tamanho.` };
    }
    const unitPriceCents = variant ? variant.price_cents : product.price_cents;
    if (!Number.isSafeInteger(unitPriceCents) || unitPriceCents < 0) {
      return { error: `O produto "${product.name}" está indisponível para pedidos.` };
    }
    const lineTotalCents = unitPriceCents * item.quantity;
    if (!Number.isSafeInteger(lineTotalCents) || !Number.isSafeInteger(subtotalCents + lineTotalCents)) {
      return { error: 'O valor total do pedido excede o limite permitido.' };
    }
    subtotalCents += lineTotalCents;
    snapshots.push({
      productId: product.id,
      ...(variant ? { variantId: variant.id, variantName: variant.name } : {}),
      name: variant ? `${product.name} · ${variant.name}` : product.name,
      quantity: item.quantity,
      unitPriceCents,
      lineTotalCents,
    });
  }
  return { snapshots, subtotalCents };
}

function createDirectionsUrl(originAddress, destinationAddress) {
  const directions = new URL('https://www.google.com/maps/dir/');
  directions.searchParams.set('api', '1');
  directions.searchParams.set('origin', originAddress);
  directions.searchParams.set('destination', destinationAddress);
  directions.searchParams.set('travelmode', 'driving');
  return directions.toString();
}

async function handleCreateOrder(request, env, origin, url) {
  const throttle = await checkOrderRateLimit(request, env, url);
  if (throttle.error) return responseJson({ error: throttle.error }, throttle.status, origin);
  const parsed = await readOrderBody(request);
  if (parsed.error) return responseJson({ error: parsed.error }, parsed.status, origin);
  const body = parsed.body;
  const rawCustomerPhone = body?.customerPhone ?? '';
  const customerPhone = typeof rawCustomerPhone === 'string' && rawCustomerPhone.trim()
    ? normalizeCustomerPhone(rawCustomerPhone)
    : '';
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || typeof body.unitId !== 'string' || !body.unitId || body.unitId.length > 100
    || typeof body.customerName !== 'string' || !body.customerName.trim() || body.customerName.trim().length > 100
    || (body.customerPhone !== undefined && typeof body.customerPhone !== 'string')
    || (typeof body.customerPhone === 'string' && body.customerPhone.length > 24)
    || (rawCustomerPhone.trim() && !customerPhone)
    || !['pickup', 'delivery'].includes(body.fulfillment)
    || (body.notes !== undefined && (typeof body.notes !== 'string' || body.notes.length > 1000))) {
    return responseJson({ error: 'Confira o nome, telefone opcional e modalidade do pedido.' }, 400, origin);
  }
  const itemError = validateOrderItems(body.items);
  if (itemError) return responseJson({ error: itemError }, 400, origin);
  const unit = await env.DB.prepare(
    'SELECT id, name, whatsapp, delivery_origin_address FROM units WHERE id = ?',
  ).bind(body.unitId).first();
  if (!unit) return responseJson({ error: 'Loja não encontrada.' }, 404, origin);
  if (!unit.whatsapp) {
    return responseJson({ error: 'Esta loja ainda não cadastrou um WhatsApp para receber pedidos.' }, 409, origin);
  }

  const catalog = await getOrderProducts(env, body.items);
  if (catalog.error) return responseJson({ error: catalog.error }, 409, origin);
  let deliveryAddress = '';
  let routeUrl = '';
  if (body.fulfillment === 'delivery') {
    if (typeof body.address !== 'string' || !body.address.trim() || body.address.trim().length > 300
      || (body.addressDetails !== undefined
        && (typeof body.addressDetails !== 'string' || body.addressDetails.length > 200))) {
      return responseJson({ error: 'Informe o endereço de entrega e o complemento, se necessário.' }, 400, origin);
    }
    deliveryAddress = [body.address.trim(), body.addressDetails?.trim()].filter(Boolean).join(', ');
    if (deliveryAddress.length > 500) {
      return responseJson({ error: 'O endereço completo deve ter até 500 caracteres.' }, 400, origin);
    }
    if (typeof unit.delivery_origin_address !== 'string' || !unit.delivery_origin_address.trim()) {
      return responseJson({ error: 'Esta loja ainda não configurou o endereço de origem para entrega.' }, 409, origin);
    }
    routeUrl = createDirectionsUrl(unit.delivery_origin_address.trim(), deliveryAddress);
    if (routeUrl.length > 2048) {
      return responseJson({ error: 'O endereço é longo demais para gerar o link da rota.' }, 400, origin);
    }
  }

  const id = crypto.randomUUID();
  const order = {
    id,
    unitId: unit.id,
    customerName: body.customerName.trim(),
    customerPhone,
    items: catalog.snapshots,
    notes: body.notes?.trim() || '',
    fulfillment: body.fulfillment,
    deliveryAddress,
    routeUrl,
    subtotalCents: catalog.subtotalCents,
    status: 'pending',
    paymentStatus: 'pending',
    createdAt: Date.now(),
    unitName: unit.name,
    whatsapp: unit.whatsapp,
  };
  await env.DB.prepare(
    `INSERT INTO orders (
      id, unit_id, customer_name, customer_phone, items, notes, fulfillment,
      delivery_address, subtotal_cents, status, payment_status, created_at, status_updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'pending', ?, ?)`,
  ).bind(
    order.id,
    order.unitId,
    order.customerName,
    order.customerPhone,
    JSON.stringify(order.items),
    order.notes,
    order.fulfillment,
    order.deliveryAddress,
    order.subtotalCents,
    order.createdAt,
    order.createdAt,
  ).run();
  return responseJson(order, 201, origin);
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

function validateProduct(body) {
  if (!body || typeof body !== 'object') return 'Dados inválidos.';
  if (typeof body.nome !== 'string' || !body.nome.trim() || body.nome.length > 120) return 'Informe um nome com até 120 caracteres.';
  if (typeof body.categoria !== 'string' || !body.categoria) return 'Selecione uma categoria.';
  if (typeof body.descricao !== 'string' || body.descricao.length > 500) return 'A descrição deve ter até 500 caracteres.';
  if (body.tamanhos !== undefined) {
    if (!Array.isArray(body.tamanhos) || body.tamanhos.length > MAX_PRODUCT_VARIANTS) {
      return `Cadastre no máximo ${MAX_PRODUCT_VARIANTS} tamanhos.`;
    }
    const names = new Set();
    for (const variant of body.tamanhos) {
      const name = typeof variant?.nome === 'string' ? variant.nome.trim() : '';
      if (!name || name.length > 40 || names.has(name.toLowerCase())) {
        return 'Cada tamanho precisa de um nome único com até 40 caracteres.';
      }
      if (!validPrice(variant.preco)) return `Informe um preço válido para o tamanho "${name}".`;
      if (variant.disponivel !== undefined && typeof variant.disponivel !== 'boolean') return 'Disponibilidade do tamanho inválida.';
      if (variant.id !== undefined && (typeof variant.id !== 'string' || !UUID_PATTERN.test(variant.id))) return 'Tamanho inválido.';
      names.add(name.toLowerCase());
    }
  }
  if (!body.tamanhos?.length && !validPrice(body.preco)) {
    return 'Informe um preço válido. Use 0 se o produto for gratuito.';
  }
  if (body.imageKey && !/^products\/[a-f0-9-]+\.(jpg|png|webp)$/.test(body.imageKey)) return 'Imagem inválida.';
  return null;
}

function validPrice(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100000;
}

/** Linhas de tamanho prontas para gravar e o preço "a partir de" do produto. */
function productVariantRows(body, existingIds = new Set()) {
  const variants = (body.tamanhos || []).map((variant, position) => ({
    id: variant.id && existingIds.has(variant.id) ? variant.id : crypto.randomUUID(),
    name: variant.nome.trim(),
    priceCents: Math.round(variant.preco * 100),
    available: variant.disponivel === false ? 0 : 1,
    position,
  }));
  const priceCents = variants.length
    ? Math.min(...variants.map((variant) => variant.priceCents))
    : Math.round(body.preco * 100);
  return { variants, priceCents };
}

function insertVariantStatements(env, productId, variants) {
  return variants.map((variant) => env.DB.prepare(
    'INSERT INTO product_variants (id, product_id, name, price_cents, available, position) VALUES (?, ?, ?, ?, ?, ?)',
  ).bind(variant.id, productId, variant.name, variant.priceCents, variant.available, variant.position));
}

function isHttpsUrl(value) {
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
}

function validCategoryId(value) {
  return typeof value === 'string' && /^[a-z0-9-]{1,40}$/i.test(value);
}

function validUnitSlug(value) {
  return typeof value === 'string'
    && value.length <= 50
    && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
    && !RESERVED_UNIT_SLUGS.has(value);
}

function validateCustomLinks(value) {
  if (!Array.isArray(value) || value.length > 20) {
    return 'Cada loja pode ter até 20 botões personalizados.';
  }
  for (const link of value) {
    if (!link || typeof link.title !== 'string' || !link.title.trim() || link.title.trim().length > 60
      || typeof link.url !== 'string' || link.url.length > 500 || !isHttpsUrl(link.url.trim())
      || typeof link.icon !== 'string' || !/^[a-z0-9-]{1,40}$/i.test(link.icon)) {
      return 'Informe um nome, link HTTPS e ícone válido para cada botão personalizado.';
    }
  }
  return null;
}

function validBackupRows(backup) {
  if (!backup || backup.format !== 'la-bolaria-d1-backup' || backup.version !== 1
    || !backup.tables || typeof backup.tables !== 'object') {
    return 'Formato de backup inválido ou não compatível.';
  }

  const {
    units,
    categories,
    products,
    admin_settings: settings,
    orders = [],
    product_variants: variants = [],
  } = backup.tables;
  if (!Array.isArray(variants)) return 'Os tamanhos dos produtos do backup são inválidos.';
  if (!Array.isArray(units) || !Array.isArray(categories) || !Array.isArray(products) || !Array.isArray(settings)) {
    return 'O backup contém tabelas inválidas.';
  }
  if (!Array.isArray(orders)) return 'Os pedidos do backup são inválidos.';

  const unitIds = new Set();
  const unitSlugs = new Set();
  for (const unit of units) {
    if (!unit || typeof unit.id !== 'string' || !unit.id || unit.id.length > 100
      || unitIds.has(unit.id) || typeof unit.name !== 'string' || !unit.name.trim() || unit.name.length > 80
      || !validUnitSlug(unit.slug) || unitSlugs.has(unit.slug)
      || typeof unit.whatsapp !== 'string' || (unit.whatsapp && !/^[1-9]\d{9,14}$/.test(unit.whatsapp))
      || !Number.isSafeInteger(unit.position) || unit.position < 0) {
      return 'Uma ou mais lojas do backup são inválidas.';
    }
    if (unit.delivery_origin_address !== undefined
      && (typeof unit.delivery_origin_address !== 'string' || unit.delivery_origin_address.length > 300)) {
      return 'A configuração de entrega de uma loja do backup é inválida.';
    }
    if (unit.custom_links !== undefined && typeof unit.custom_links !== 'string') {
      return 'Os botões personalizados de uma loja do backup são inválidos.';
    }
    let customLinks;
    try { customLinks = JSON.parse(unit.custom_links ?? '[]'); } catch {
      return 'Os botões personalizados de uma loja do backup são inválidos.';
    }
    const customLinksError = validateCustomLinks(customLinks);
    if (customLinksError) return customLinksError;
    unitIds.add(unit.id);
    unitSlugs.add(unit.slug);
    for (const field of ['location_url', 'instagram_url', 'delivery99_url', 'ifood_url', 'yooga_url', 'facebook_url']) {
      if (typeof unit[field] !== 'string' || unit[field].length > 500
        || (unit[field] && !isHttpsUrl(unit[field]))) {
        return 'Um ou mais links das lojas do backup são inválidos.';
      }
    }
  }

  const categoryIds = new Set();
  for (const category of categories) {
    if (!category || !validCategoryId(category.id) || categoryIds.has(category.id)
      || typeof category.name !== 'string' || !category.name.trim() || category.name.length > 80
      || typeof category.icon !== 'string' || !/^[a-z0-9-]{1,40}$/i.test(category.icon)
      || (category.shape !== null && !['bolo', 'pote', 'piscininha', 'torta', 'broa', 'pudim'].includes(category.shape))
      || typeof category.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(category.color)
      || typeof category.description !== 'string' || category.description.length > 300
      || !Number.isSafeInteger(category.position) || category.position < 0) {
      return 'Uma ou mais categorias do backup são inválidas.';
    }
    categoryIds.add(category.id);
  }

  const productIds = new Set();
  for (const product of products) {
    if (!product || typeof product.tags !== 'string' || typeof product.art !== 'string') {
      return 'Os dados de um ou mais produtos do backup são inválidos.';
    }
    let tags;
    let art;
    try {
      tags = JSON.parse(product?.tags);
      art = JSON.parse(product?.art);
    } catch {
      return 'Os dados de um ou mais produtos do backup são inválidos.';
    }
    if (!product || typeof product.id !== 'string' || !product.id || product.id.length > 100
      || productIds.has(product.id) || !categoryIds.has(product.category_id)
      || typeof product.name !== 'string' || !product.name.trim() || product.name.length > 120
      || typeof product.description !== 'string' || product.description.length > 500
      || !Array.isArray(tags) || tags.length > 10 || tags.some((tag) => typeof tag !== 'string' || tag.length > 40)
      || !art || typeof art !== 'object' || Array.isArray(art)
      || (product.price_cents !== null && (!Number.isSafeInteger(product.price_cents)
        || product.price_cents < 0 || product.price_cents > 10000000))
      || (product.image_key !== null && product.image_key !== ''
        && !/^products\/[a-f0-9-]+\.(jpg|png|webp)$/.test(product.image_key))
      || typeof product.ifood_url !== 'string' || product.ifood_url.length > 500
      || ![0, 1].includes(product.available)
      || !Number.isSafeInteger(product.position) || product.position < 0) {
      return 'Um ou mais produtos do backup são inválidos.';
    }
    productIds.add(product.id);
  }

  const variantIds = new Set();
  const variantNames = new Set();
  for (const variant of variants) {
    const nameKey = `${variant?.product_id}:${variant?.name}`;
    if (!variant || typeof variant.id !== 'string' || !variant.id || variant.id.length > 100
      || variantIds.has(variant.id) || !productIds.has(variant.product_id)
      || typeof variant.name !== 'string' || !variant.name.trim() || variant.name.length > 40
      || variantNames.has(nameKey)
      || !Number.isSafeInteger(variant.price_cents) || variant.price_cents < 0 || variant.price_cents > 10000000
      || ![0, 1].includes(variant.available)
      || !Number.isSafeInteger(variant.position) || variant.position < 0) {
      return 'Um ou mais tamanhos de produtos do backup são inválidos.';
    }
    variantIds.add(variant.id);
    variantNames.add(nameKey);
  }

  const orderIds = new Set();
  for (const order of orders) {
    let items;
    try { items = JSON.parse(order?.items); } catch {
      return 'Um ou mais pedidos do backup contêm itens inválidos.';
    }
    if (!order || typeof order.id !== 'string' || !order.id || order.id.length > 100
      || orderIds.has(order.id) || !unitIds.has(order.unit_id)
      || typeof order.customer_name !== 'string' || !order.customer_name.trim() || order.customer_name.length > 100
      || typeof order.customer_phone !== 'string'
      || (order.customer_phone !== '' && !/^[1-9]\d{9,14}$/.test(order.customer_phone))
      || !Array.isArray(items) || items.length < 1 || items.length > MAX_ORDER_ITEMS
      || typeof order.notes !== 'string' || order.notes.length > 1000
      || !['pickup', 'delivery'].includes(order.fulfillment)
      || typeof order.delivery_address !== 'string' || order.delivery_address.length > 500
      || !Number.isSafeInteger(order.subtotal_cents) || order.subtotal_cents < 0
      || (order.delivery_fee_cents !== undefined && order.delivery_fee_cents !== null
        && (!Number.isSafeInteger(order.delivery_fee_cents) || order.delivery_fee_cents < 0
          || order.fulfillment !== 'delivery'
          || !Number.isSafeInteger(order.subtotal_cents + order.delivery_fee_cents)))
      || (order.status_updated_at !== undefined
        && (!Number.isSafeInteger(order.status_updated_at) || order.status_updated_at < 0))
      || !['pending', 'approved', 'rejected', 'cancelled'].includes(order.status)
      || !['pending', 'paid', 'failed', 'refunded'].includes(order.payment_status)
      || !Number.isSafeInteger(order.created_at) || order.created_at < 0) {
      return 'Um ou mais pedidos do backup são inválidos.';
    }
    if (items.some((item) => !item || typeof item.productId !== 'string'
      || typeof item.name !== 'string' || !item.name.trim() || item.name.length > MAX_ORDER_ITEM_NAME
      || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 99
      || !Number.isSafeInteger(item.unitPriceCents) || item.unitPriceCents < 0
      || !Number.isSafeInteger(item.lineTotalCents)
      || item.lineTotalCents !== item.quantity * item.unitPriceCents)) {
      return 'Os itens de um ou mais pedidos do backup são inválidos.';
    }
    const itemsSubtotal = items.reduce((sum, item) => sum + item.lineTotalCents, 0);
    if (!Number.isSafeInteger(itemsSubtotal) || itemsSubtotal !== order.subtotal_cents
      || (order.fulfillment === 'delivery'
        && !order.delivery_address.trim())
      || (order.fulfillment === 'pickup'
        && order.delivery_address)) {
      return 'O subtotal ou a modalidade de um pedido do backup é inconsistente.';
    }
    orderIds.add(order.id);
  }

  const settingKeys = new Set();
  for (const setting of settings) {
    if (!setting || typeof setting.key !== 'string' || !setting.key || setting.key.length > 100
      || settingKeys.has(setting.key) || typeof setting.value !== 'string' || setting.value.length > 2000) {
      return 'As configurações do backup são inválidas.';
    }
    settingKeys.add(setting.key);
  }
  return null;
}

async function readBackup(request) {
  const declaredSize = Number(request.headers.get('Content-Length') || 0);
  if (declaredSize > MAX_BACKUP_JSON_BYTES) return { error: 'O arquivo JSON excede 20 MB.' };
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BACKUP_JSON_BYTES) {
    return { error: 'O arquivo JSON excede 20 MB.' };
  }
  try {
    return { backup: JSON.parse(text) };
  } catch {
    return { error: 'O arquivo não contém JSON válido.' };
  }
}

async function replaceBackup(env, backup, stagedImages = new Map()) {
  const {
    units,
    categories,
    products,
    admin_settings: settings,
    orders = [],
    product_variants: variants = [],
  } = backup.tables;
  const imageKeyMap = new Map(stagedImages);
  const restoredProducts = products.map((product) => ({
    ...product,
    image_key: imageKeyMap.get(product.image_key) || product.image_key,
  }));
  const statements = [
    env.DB.prepare('DELETE FROM orders'),
    env.DB.prepare('DELETE FROM product_variants'),
    env.DB.prepare('DELETE FROM products'),
    env.DB.prepare('DELETE FROM categories'),
    env.DB.prepare('DELETE FROM units'),
    env.DB.prepare('DELETE FROM admin_settings'),
    env.DB.prepare('DELETE FROM login_attempts'),
    env.DB.prepare(
      'INSERT INTO units (id, name, whatsapp, position, location_url, instagram_url, delivery99_url, ifood_url, yooga_url, facebook_url, slug, custom_links, delivery_origin_address) SELECT json_extract(value, \'$.id\'), json_extract(value, \'$.name\'), json_extract(value, \'$.whatsapp\'), json_extract(value, \'$.position\'), json_extract(value, \'$.location_url\'), json_extract(value, \'$.instagram_url\'), json_extract(value, \'$.delivery99_url\'), json_extract(value, \'$.ifood_url\'), json_extract(value, \'$.yooga_url\'), json_extract(value, \'$.facebook_url\'), json_extract(value, \'$.slug\'), COALESCE(json_extract(value, \'$.custom_links\'), \'[]\'), COALESCE(json_extract(value, \'$.delivery_origin_address\'), \'\') FROM json_each(?)',
    ).bind(JSON.stringify(units)),
    env.DB.prepare(
      'INSERT INTO categories (id, name, icon, shape, color, description, position) SELECT json_extract(value, \'$.id\'), json_extract(value, \'$.name\'), json_extract(value, \'$.icon\'), json_extract(value, \'$.shape\'), json_extract(value, \'$.color\'), json_extract(value, \'$.description\'), json_extract(value, \'$.position\') FROM json_each(?)',
    ).bind(JSON.stringify(categories)),
    env.DB.prepare(
      'INSERT INTO products (id, category_id, name, description, tags, price_cents, image_key, ifood_url, available, position, art) SELECT json_extract(value, \'$.id\'), json_extract(value, \'$.category_id\'), json_extract(value, \'$.name\'), json_extract(value, \'$.description\'), json_extract(value, \'$.tags\'), json_extract(value, \'$.price_cents\'), json_extract(value, \'$.image_key\'), json_extract(value, \'$.ifood_url\'), json_extract(value, \'$.available\'), json_extract(value, \'$.position\'), json_extract(value, \'$.art\') FROM json_each(?)',
    ).bind(JSON.stringify(restoredProducts)),
    env.DB.prepare(
      'INSERT INTO product_variants (id, product_id, name, price_cents, available, position) SELECT json_extract(value, \'$.id\'), json_extract(value, \'$.product_id\'), json_extract(value, \'$.name\'), json_extract(value, \'$.price_cents\'), json_extract(value, \'$.available\'), json_extract(value, \'$.position\') FROM json_each(?)',
    ).bind(JSON.stringify(variants)),
    env.DB.prepare(
      'INSERT INTO admin_settings (key, value) SELECT json_extract(value, \'$.key\'), json_extract(value, \'$.value\') FROM json_each(?)',
    ).bind(JSON.stringify(settings)),
    env.DB.prepare(
      'INSERT INTO orders (id, unit_id, customer_name, customer_phone, items, notes, fulfillment, delivery_address, subtotal_cents, status, payment_status, created_at, delivery_fee_cents, status_updated_at) SELECT json_extract(value, \'$.id\'), json_extract(value, \'$.unit_id\'), json_extract(value, \'$.customer_name\'), COALESCE(json_extract(value, \'$.customer_phone\'), \'\'), json_extract(value, \'$.items\'), json_extract(value, \'$.notes\'), json_extract(value, \'$.fulfillment\'), json_extract(value, \'$.delivery_address\'), json_extract(value, \'$.subtotal_cents\'), json_extract(value, \'$.status\'), json_extract(value, \'$.payment_status\'), json_extract(value, \'$.created_at\'), json_extract(value, \'$.delivery_fee_cents\'), COALESCE(json_extract(value, \'$.status_updated_at\'), json_extract(value, \'$.created_at\')) FROM json_each(?)',
    ).bind(JSON.stringify(orders)),
  ];
  await env.DB.batch(statements);
  return {
    units: units.length,
    categories: categories.length,
    products: products.length,
    variants: variants.length,
    orders: orders.length,
    images: stagedImages.size,
  };
}

function backupChunkKey(uploadId, index) {
  return `backup-uploads/${uploadId}/${index}.part`;
}

async function readLimitedBody(request, limit) {
  const declaredBytes = Number(request.headers.get('Content-Length') || 0);
  if (declaredBytes > limit) return { error: 'O bloco enviado excede o limite permitido.' };
  if (!request.body) return { error: 'O bloco enviado está vazio.' };

  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return { error: 'O bloco enviado excede o limite permitido.' };
    }
    chunks.push(value);
  }
  if (!size) return { error: 'O bloco enviado está vazio.' };
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { bytes };
}

function backupChunksStream(imageBucket, uploadId, chunkCount) {
  let index = 0;
  let reader;
  return new ReadableStream({
    async pull(controller) {
      try {
        while (true) {
          if (reader) {
            const { value, done } = await reader.read();
            if (!done) {
              controller.enqueue(value);
              return;
            }
            reader.releaseLock();
            reader = null;
            index += 1;
          }
          if (index >= chunkCount) {
            controller.close();
            return;
          }
          const object = await imageBucket.get(backupChunkKey(uploadId, index));
          if (!object?.body) throw new Error('Uma parte do backup temporário não foi encontrada.');
          reader = object.body.getReader();
        }
      } catch (error) {
        controller.error(error);
      }
    },
    async cancel() {
      if (reader) await reader.cancel();
    },
  });
}

async function deleteBackupChunks(imageBucket, uploadId) {
  const results = await Promise.allSettled(
    Array.from({ length: MAX_BACKUP_CHUNKS }, (_, index) => imageBucket.delete(backupChunkKey(uploadId, index))),
  );
  const failed = results.filter((result) => result.status === 'rejected').length;
  if (failed) console.error('Unable to remove temporary backup chunks from R2', failed);
}

async function removeExpiredBackupChunks(imageBucket) {
  const cutoff = Date.now() - BACKUP_UPLOAD_TTL_MS;
  let cursor;
  do {
    const page = await imageBucket.list({ prefix: 'backup-uploads/', cursor, limit: 1000 });
    const expiredKeys = (page.objects || [])
      .filter((object) => object.uploaded && new Date(object.uploaded).getTime() < cutoff)
      .map((object) => object.key);
    const results = await Promise.allSettled(expiredKeys.map((key) => imageBucket.delete(key)));
    if (results.some((result) => result.status === 'rejected')) {
      throw new Error('Não foi possível limpar backups temporários expirados do R2.');
    }
    if (!page.truncated || !page.cursor) break;
    cursor = page.cursor;
  } while (true);
}

function categoryIcon(value) {
  return typeof value === 'string' && /^[a-z0-9-]{1,40}$/i.test(value) ? value : 'cake';
}

function categoryShape(value) {
  return ['bolo', 'pote', 'piscininha', 'torta', 'broa', 'pudim'].includes(value) ? value : null;
}

async function imageResponse(request, env, key, origin, ctx) {
  if (!/^[a-f0-9-]+\.(jpg|png|webp)$/.test(key)) {
    return responseJson({ error: 'Imagem não encontrada.' }, 404, origin);
  }
  const objectKey = `products/${key}`;
  const cache = typeof caches === 'undefined' ? null : caches.default;
  if (cache) {
    try {
      const cached = await cache.match(request);
      if (cached) return cached;
    } catch (error) {
      console.warn('Cloudflare cache read failed; serving image from R2.', error);
    }
  }

  const object = await env.IMAGES.get(objectKey);
  if (!object) return responseJson({ error: 'Imagem não encontrada.' }, 404, origin);

  const headers = new Headers({
    'Content-Type': object.httpMetadata?.contentType || 'application/octet-stream',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  });
  addCorsHeaders(headers, origin);
  const response = new Response(object.body, { headers });
  if (cache) {
    try {
      ctx.waitUntil(cache.put(request, response.clone()).catch((error) => {
        console.warn('Cloudflare cache write failed; image was served from R2.', error);
      }));
    } catch (error) {
      console.warn('Cloudflare cache write failed; image was served from R2.', error);
    }
  }
  return response;
}

async function handleAdmin(request, env, url, origin) {
  const secret = sessionSecret(env, url);
  const session = await readSession(request, secret);
  if (!session) return responseJson({ error: 'Sessão inválida ou expirada. Entre novamente.' }, 401, origin);
  const linkedAccount = await getLinkedGoogleAdmin(env);
  if (!linkedAccount || session.sub !== linkedAccount.google_sub) {
    return responseJson({ error: 'A conta Google vinculada mudou. Entre novamente.' }, 401, origin);
  }

  if (url.pathname === '/api/admin/session' && request.method === 'GET') {
    return responseJson({ username: 'admin', email: linkedAccount.email }, 200, origin);
  }

  if (url.pathname === '/api/admin/units' && request.method === 'GET') {
    const result = await env.DB.prepare(
      'SELECT id, delivery_origin_address FROM units ORDER BY position, name',
    ).all();
    return responseJson({ units: result.results || [] }, 200, origin);
  }

  if (url.pathname === '/api/admin/orders' && request.method === 'GET') {
    const view = url.searchParams.get('view') || 'pending';
    if (!['pending', 'history'].includes(view)) {
      return responseJson({ error: 'Selecione a lista de pedidos pendentes ou do histórico.' }, 400, origin);
    }
    const result = await env.DB.prepare(
      view === 'pending'
        ? `SELECT orders.*, units.name AS unit_name
           FROM orders JOIN units ON units.id = orders.unit_id
           WHERE orders.status = 'pending'
           ORDER BY orders.created_at, orders.id LIMIT 100`
        : `SELECT orders.*, units.name AS unit_name
           FROM orders JOIN units ON units.id = orders.unit_id
           WHERE orders.status IN ('approved', 'rejected', 'cancelled')
           ORDER BY orders.created_at DESC, orders.id DESC LIMIT 100`,
    ).all();
    return responseJson({
      orders: (result.results || []).map((order) => {
        let items;
        try {
          items = JSON.parse(order.items);
        } catch (error) {
          console.error('Invalid order items JSON', order.id, error);
          throw new Error('Não foi possível ler os itens de um pedido.');
        }
        if (!Array.isArray(items)) throw new Error('Os itens de um pedido estão inválidos.');
        return {
          id: order.id,
          unitId: order.unit_id,
          unitName: order.unit_name,
          customerName: order.customer_name,
          customerPhone: order.customer_phone,
          items,
          notes: order.notes,
          fulfillment: order.fulfillment,
          deliveryAddress: order.delivery_address,
          subtotalCents: order.subtotal_cents,
          deliveryFeeCents: order.delivery_fee_cents ?? null,
          status: order.status,
          paymentStatus: order.payment_status,
          createdAt: order.created_at,
          statusUpdatedAt: order.status_updated_at,
        };
      }),
    }, 200, origin);
  }

  const orderReceiptLinkMatch = url.pathname.match(/^\/api\/admin\/orders\/([a-f0-9-]{36})\/receipt-link$/i);
  if (orderReceiptLinkMatch && request.method === 'POST') {
    const orderId = orderReceiptLinkMatch[1];
    const order = await env.DB.prepare('SELECT status FROM orders WHERE id = ?').bind(orderId).first();
    if (!order) return responseJson({ error: 'Pedido não encontrado.' }, 404, origin);
    if (order.status !== 'approved') {
      return responseJson({ error: 'O PDF só pode ser gerado para pedidos aprovados.' }, 409, origin);
    }
    const { token, expiresAt } = await createOrderReceiptToken(orderId, secret);
    const receiptUrl = new URL(`/api/order-receipts/${orderId}.pdf`, url.origin);
    receiptUrl.searchParams.set('token', token);
    return responseJson({ url: receiptUrl.toString(), expiresAt }, 201, origin, {
      'Cache-Control': 'private, no-store, max-age=0',
      'Referrer-Policy': 'no-referrer',
    });
  }

  const orderActionMatch = url.pathname.match(/^\/api\/admin\/orders\/([a-f0-9-]{36})\/(approve|reject|cancel)$/i);
  if (orderActionMatch && request.method === 'POST') {
    const [, orderId, rawAction] = orderActionMatch;
    const action = rawAction.toLowerCase();
    const current = await env.DB.prepare('SELECT id, fulfillment, status, subtotal_cents FROM orders WHERE id = ?')
      .bind(orderId).first();
    if (!current) return responseJson({ error: 'Pedido não encontrado.' }, 404, origin);

    const updatedAt = Date.now();
    let result;
    if (action === 'approve') {
      if (current.status !== 'pending') {
        return responseJson({ error: 'Somente pedidos pendentes podem ser aprovados.' }, 409, origin);
      }
      const body = await readJson(request);
      let deliveryFeeCents = null;
      if (current.fulfillment === 'delivery') {
        if (!body || !Number.isSafeInteger(body.deliveryFeeCents) || body.deliveryFeeCents < 0
          || !Number.isSafeInteger(current.subtotal_cents + body.deliveryFeeCents)) {
          return responseJson({ error: 'Informe o frete combinado em centavos; use 0 se não houver cobrança.' }, 400, origin);
        }
        deliveryFeeCents = body.deliveryFeeCents;
      } else if (!body || body.deliveryFeeCents !== undefined) {
        return responseJson({ error: 'Pedidos para retirada não aceitam valor de frete.' }, 400, origin);
      }
      result = await env.DB.prepare(
        `UPDATE orders SET status = 'approved', delivery_fee_cents = ?, status_updated_at = ?
         WHERE id = ? AND status = 'pending'`,
      ).bind(deliveryFeeCents, updatedAt, orderId).run();
    } else if (action === 'reject') {
      if (current.status !== 'pending') {
        return responseJson({ error: 'Somente pedidos pendentes podem ser rejeitados.' }, 409, origin);
      }
      result = await env.DB.prepare(
        `UPDATE orders SET status = 'rejected', status_updated_at = ?
         WHERE id = ? AND status = 'pending'`,
      ).bind(updatedAt, orderId).run();
    } else {
      if (!['pending', 'approved'].includes(current.status)) {
        return responseJson({ error: 'Somente pedidos pendentes ou aprovados podem ser cancelados.' }, 409, origin);
      }
      result = await env.DB.prepare(
        `UPDATE orders SET status = 'cancelled', status_updated_at = ?
         WHERE id = ? AND status IN ('pending', 'approved')`,
      ).bind(updatedAt, orderId).run();
    }
    if (!result.meta?.changes) {
      return responseJson({ error: 'O pedido foi alterado por outra ação. Atualize a lista antes de continuar.' }, 409, origin);
    }
    return responseJson({
      ok: true,
      status: action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'cancelled',
      statusUpdatedAt: updatedAt,
    }, 200, origin);
  }

  if (url.pathname === '/api/admin/backup/import/start' && request.method === 'POST') {
    await removeExpiredBackupChunks(env.IMAGES);
    return responseJson({
      uploadId: crypto.randomUUID(),
      chunkBytes: BACKUP_CHUNK_BYTES,
    }, 201, origin);
  }

  const uploadChunkMatch = url.pathname.match(/^\/api\/admin\/backup\/import\/chunk\/([a-f0-9-]{36})\/(\d+)$/i);
  if (uploadChunkMatch && request.method === 'PUT') {
    const index = Number(uploadChunkMatch[2]);
    if (!Number.isSafeInteger(index) || index < 0 || index >= MAX_BACKUP_CHUNKS) {
      return responseJson({ error: 'Número de parte do backup inválido.' }, 400, origin);
    }
    const result = await readLimitedBody(request, BACKUP_CHUNK_BYTES);
    if (result.error) return responseJson({ error: result.error }, 413, origin);
    await env.IMAGES.put(backupChunkKey(uploadChunkMatch[1], index), result.bytes, {
      httpMetadata: { contentType: 'application/octet-stream' },
    });
    return responseJson({ ok: true }, 201, origin);
  }

  const cancelUploadMatch = url.pathname.match(/^\/api\/admin\/backup\/import\/cancel\/([a-f0-9-]{36})$/i);
  if (cancelUploadMatch && request.method === 'DELETE') {
    await deleteBackupChunks(env.IMAGES, cancelUploadMatch[1]);
    return responseJson({ ok: true }, 200, origin);
  }

  if (url.pathname === '/api/admin/backup/import/complete' && request.method === 'POST') {
    const body = await readJson(request);
    if (!body || typeof body.uploadId !== 'string' || !/^[a-f0-9-]{36}$/i.test(body.uploadId)
      || !Number.isSafeInteger(body.size) || body.size <= 0 || body.size > MAX_BACKUP_ARCHIVE_BYTES
      || !Number.isSafeInteger(body.chunks)) {
      return responseJson({ error: 'Dados de envio do backup inválidos.' }, 400, origin);
    }
    const expectedChunks = Math.ceil(body.size / BACKUP_CHUNK_BYTES);
    if (body.chunks !== expectedChunks || expectedChunks > MAX_BACKUP_CHUNKS) {
      await deleteBackupChunks(env.IMAGES, body.uploadId);
      return responseJson({ error: 'O número de partes do backup não corresponde ao tamanho do arquivo.' }, 400, origin);
    }

    let archive;
    let keepImages = false;
    try {
      for (let index = 0; index < expectedChunks; index += 1) {
        const chunk = await env.IMAGES.head(backupChunkKey(body.uploadId, index));
        const expectedSize = Math.min(BACKUP_CHUNK_BYTES, body.size - index * BACKUP_CHUNK_BYTES);
        if (!chunk || chunk.size !== expectedSize) {
          return responseJson({ error: 'O envio do backup está incompleto. Tente novamente.' }, 400, origin);
        }
      }

      archive = await readBackupZip(
        backupChunksStream(env.IMAGES, body.uploadId, expectedChunks),
        body.size,
        env.IMAGES,
        validBackupRows,
      );
      const validationError = validBackupRows(archive.backup);
      if (validationError) return responseJson({ error: validationError }, 400, origin);
      const imported = await replaceBackup(env, archive.backup, archive.stagedImages);
      keepImages = true;
      return responseJson({ ok: true, imported }, 200, origin);
    } catch (error) {
      if (error instanceof BackupArchiveError) return responseJson({ error: error.message }, error.status, origin);
      throw error;
    } finally {
      if (archive) await archive.cleanup(keepImages);
      await deleteBackupChunks(env.IMAGES, body.uploadId);
    }
  }

  if (url.pathname === '/api/admin/backup/export' && request.method === 'GET') {
    const [units, categories, products, settings, orders, variants] = await Promise.all([
      env.DB.prepare('SELECT * FROM units ORDER BY position, name').all(),
      env.DB.prepare('SELECT * FROM categories ORDER BY position, name').all(),
      env.DB.prepare('SELECT * FROM products ORDER BY position, name').all(),
      env.DB.prepare('SELECT * FROM admin_settings ORDER BY key').all(),
      env.DB.prepare('SELECT * FROM orders ORDER BY created_at').all(),
      env.DB.prepare('SELECT * FROM product_variants ORDER BY product_id, position').all(),
    ]);
    const backup = {
      format: 'la-bolaria-d1-backup',
      version: 1,
      exportedAt: new Date().toISOString(),
      tables: {
        units: units.results || [],
        categories: categories.results || [],
        products: products.results || [],
        admin_settings: settings.results || [],
        orders: orders.results || [],
        product_variants: variants.results || [],
      },
    };
    const backupJson = JSON.stringify(backup);
    const backupBytes = new TextEncoder().encode(backupJson).byteLength;
    if (backupBytes > MAX_BACKUP_JSON_BYTES) {
      return responseJson({ error: 'Os dados JSON do backup excedem o limite de 20 MB.' }, 413, origin);
    }
    const validationError = validBackupRows(backup);
    if (validationError) return responseJson({ error: `Não foi possível exportar: ${validationError}` }, 500, origin);

    const imageKeys = [...new Set((products.results || [])
      .map((product) => product.image_key)
      .filter((key) => typeof key === 'string' && key))];
    let estimatedBytes = backupBytes + 120;
    for (const imageKey of imageKeys) {
      const image = await env.IMAGES.head(imageKey);
      if (!image) return responseJson({ error: `A foto ${imageKey} não foi encontrada no armazenamento.` }, 409, origin);
      estimatedBytes += image.size + 120 + 2 * `images/${imageKey}`.length;
      if (estimatedBytes > MAX_BACKUP_ARCHIVE_BYTES) {
        return responseJson({ error: 'O backup ZIP excederia o limite de 150 MB.' }, 413, origin);
      }
    }
    const headers = new Headers({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="la-bolaria-backup-${new Date().toISOString().slice(0, 10)}.zip"`,
      'Cache-Control': 'no-store',
    });
    addCorsHeaders(headers, origin);
    return new Response(createBackupZipStream(backupJson, imageKeys, env.IMAGES), { status: 200, headers });
  }

  if (url.pathname === '/api/admin/backup/import' && request.method === 'POST') {
    const contentType = request.headers.get('Content-Type') || '';
    let backup;
    let archive;
    if (/^application\/(x-)?zip(?:;|$)/i.test(contentType)) {
      try {
        archive = await readBackupZip(
          request.body,
          Number(request.headers.get('Content-Length') || 0),
          env.IMAGES,
          validBackupRows,
        );
        backup = archive.backup;
      } catch (error) {
        if (error instanceof BackupArchiveError) return responseJson({ error: error.message }, error.status, origin);
        throw error;
      }
    } else {
      const result = await readBackup(request);
      if (result.error) return responseJson({ error: result.error }, 400, origin);
      backup = result.backup;
    }

    const validationError = validBackupRows(backup);
    if (validationError) {
      if (archive) await archive.cleanup();
      return responseJson({ error: validationError }, 400, origin);
    }
    let keepImages = false;
    try {
      const imported = await replaceBackup(env, backup, archive?.stagedImages);
      keepImages = true;
      return responseJson({ ok: true, imported }, 200, origin);
    } finally {
      if (archive) await archive.cleanup(keepImages);
    }
  }

  if (url.pathname === '/api/admin/units' && request.method === 'POST') {
    const body = await readJson(request);
    if (!body || typeof body.nome !== 'string' || !body.nome.trim() || body.nome.length > 80) {
      return responseJson({ error: 'Informe o nome da loja com até 80 caracteres.' }, 400, origin);
    }
    if (!validUnitSlug(body.slug)) {
      return responseJson({ error: 'O link da loja deve usar letras minúsculas, números e hífens, sem espaços.' }, 400, origin);
    }
    const id = crypto.randomUUID();
    const created = await env.DB.prepare(
      'INSERT INTO units (id, name, position, slug) VALUES (?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM units), ?) ON CONFLICT(slug) DO NOTHING RETURNING id, slug',
    ).bind(id, body.nome.trim(), body.slug).first();
    if (!created) return responseJson({ error: 'Esse endereço já está sendo usado por outra loja.' }, 409, origin);
    return responseJson({ id: created.id, slug: created.slug }, 201, origin);
  }

  const unitMatch = url.pathname.match(/^\/api\/admin\/units\/([a-z0-9-]+)$/i);
  if (unitMatch && request.method === 'PUT') {
    const body = await readJson(request);
    if (!body || typeof body.whatsapp !== 'string') {
      return responseJson({ error: 'Informe um número de WhatsApp válido.' }, 400, origin);
    }
    const submittedNumber = body.whatsapp.trim();
    let whatsapp = submittedNumber.replace(/\D/g, '');
    if (submittedNumber && !whatsapp) {
      return responseJson({ error: 'Informe um número de WhatsApp válido.' }, 400, origin);
    }
    if (whatsapp.length === 10 || whatsapp.length === 11) whatsapp = `55${whatsapp}`;
    if (whatsapp && !/^[1-9]\d{9,14}$/.test(whatsapp)) {
      return responseJson({ error: 'O número deve ter de 10 a 15 dígitos, incluindo o código do país.' }, 400, origin);
    }
    const urlFields = ['locationUrl', 'instagramUrl', 'delivery99Url', 'ifoodUrl', 'yoogaUrl', 'facebookUrl'];
    const urlValues = [];
    for (const field of urlFields) {
      const value = body[field];
      if (value === undefined) {
        urlValues.push(null);
        continue;
      }
      if (typeof value !== 'string' || value.length > 500 || (value.trim() && !isHttpsUrl(value.trim()))) {
        return responseJson({ error: 'Os links da unidade devem ser URLs HTTPS válidas.' }, 400, origin);
      }
      urlValues.push(value.trim());
    }
    let customLinksJson = null;
    if (body.customLinks !== undefined) {
      const customLinksError = validateCustomLinks(body.customLinks);
      if (customLinksError) return responseJson({ error: customLinksError }, 400, origin);
      customLinksJson = JSON.stringify(body.customLinks.map((link) => ({
        title: link.title.trim(),
        url: link.url.trim(),
        icon: link.icon.trim(),
      })));
    }
    let deliveryOriginAddress = null;
    if (body.deliveryOriginAddress !== undefined) {
      if (typeof body.deliveryOriginAddress !== 'string' || body.deliveryOriginAddress.length > 300) {
        return responseJson({ error: 'O endereço de origem deve ter até 300 caracteres.' }, 400, origin);
      }
      deliveryOriginAddress = body.deliveryOriginAddress.trim();
    }
    const result = await env.DB.prepare(
      'UPDATE units SET whatsapp = ?, location_url = COALESCE(?, location_url), instagram_url = COALESCE(?, instagram_url), delivery99_url = COALESCE(?, delivery99_url), ifood_url = COALESCE(?, ifood_url), yooga_url = COALESCE(?, yooga_url), facebook_url = COALESCE(?, facebook_url), custom_links = COALESCE(?, custom_links), delivery_origin_address = COALESCE(?, delivery_origin_address) WHERE id = ?',
    )
      .bind(
        whatsapp,
        ...urlValues,
        customLinksJson,
        deliveryOriginAddress,
        unitMatch[1],
      )
      .run();
    if (!result.meta?.changes) return responseJson({ error: 'Unidade não encontrada.' }, 404, origin);
    return responseJson({ ok: true }, 200, origin);
  }

  if (url.pathname === '/api/admin/categories' && request.method === 'POST') {
    const body = await readJson(request);
    if (!body || typeof body.nome !== 'string' || !body.nome.trim() || body.nome.length > 80) {
      return responseJson({ error: 'Informe o nome da categoria (até 80 caracteres).' }, 400, origin);
    }
    const id = crypto.randomUUID();
    await env.DB.prepare(
      'INSERT INTO categories (id, name, icon, shape, color, description, position) VALUES (?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM categories))',
    ).bind(
      id,
      body.nome.trim(),
      categoryIcon(body.icone),
      categoryShape(body.forma),
      /^#[0-9a-f]{6}$/i.test(body.cor) ? body.cor : '#688048',
      String(body.descricao || '').slice(0, 300),
    ).run();
    return responseJson({ id }, 201, origin);
  }

  if (url.pathname === '/api/admin/products' && request.method === 'POST') {
    const body = await readJson(request);
    const error = validateProduct(body);
    if (error) return responseJson({ error }, 400, origin);
    const id = crypto.randomUUID();
    const { variants, priceCents } = productVariantRows(body);
    await env.DB.batch([
      env.DB.prepare(
        'INSERT INTO products (id, category_id, name, description, tags, price_cents, image_key, ifood_url, available, position, art) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM products WHERE category_id = ?), ?)',
      ).bind(
        id,
        body.categoria,
        body.nome.trim(),
        body.descricao.trim(),
        JSON.stringify(parseTags(body.tags)),
        priceCents,
        body.imageKey || null,
        '',
        body.disponivel === false ? 0 : 1,
        body.categoria,
        '{}', // coluna legada `art`: ilustrações removidas; mantida para backups
      ),
      ...insertVariantStatements(env, id, variants),
    ]);
    return responseJson({ id }, 201, origin);
  }

  const productAvailabilityMatch = url.pathname.match(/^\/api\/admin\/products\/([a-f0-9-]+)\/availability$/i);
  if (productAvailabilityMatch && request.method === 'PATCH') {
    const body = await readJson(request);
    if (!body || typeof body.available !== 'boolean') {
      return responseJson({ error: 'Informe se o produto está disponível usando true ou false.' }, 400, origin);
    }
    const result = await env.DB.prepare(
      'UPDATE products SET available = ? WHERE id = ?',
    ).bind(body.available ? 1 : 0, productAvailabilityMatch[1]).run();
    if (!result.meta?.changes) return responseJson({ error: 'Produto não encontrado.' }, 404, origin);
    return responseJson({ ok: true, available: body.available }, 200, origin);
  }

  const productMatch = url.pathname.match(/^\/api\/admin\/products\/([a-f0-9-]+)$/i);
  if (productMatch && request.method === 'PUT') {
    const body = await readJson(request);
    const error = validateProduct(body);
    if (error) return responseJson({ error }, 400, origin);
    const current = await env.DB.prepare('SELECT image_key FROM products WHERE id = ?').bind(productMatch[1]).first();
    if (!current) return responseJson({ error: 'Produto não encontrado.' }, 404, origin);
    const existing = await env.DB.prepare('SELECT id FROM product_variants WHERE product_id = ?')
      .bind(productMatch[1]).all();
    const { variants, priceCents } = productVariantRows(
      body,
      new Set((existing.results || []).map((variant) => variant.id)),
    );
    // Manter os ids dos tamanhos preserva sacolas já abertas no cardápio.
    await env.DB.batch([
      env.DB.prepare(
        'UPDATE products SET category_id = ?, name = ?, description = ?, tags = ?, price_cents = ?, image_key = ?, ifood_url = ?, available = ?, art = ? WHERE id = ?',
      ).bind(
        body.categoria,
        body.nome.trim(),
        body.descricao.trim(),
        JSON.stringify(parseTags(body.tags)),
        priceCents,
        body.imageKey || null,
        '',
        body.disponivel === false ? 0 : 1,
        '{}', // coluna legada `art`: ilustrações removidas; mantida para backups
        productMatch[1],
      ),
      env.DB.prepare('DELETE FROM product_variants WHERE product_id = ?').bind(productMatch[1]),
      ...insertVariantStatements(env, productMatch[1], variants),
    ]);
    if (current.image_key && current.image_key !== body.imageKey) await env.IMAGES.delete(current.image_key);
    return responseJson({ ok: true }, 200, origin);
  }

  if (productMatch && request.method === 'DELETE') {
    const current = await env.DB.prepare('SELECT image_key FROM products WHERE id = ?').bind(productMatch[1]).first();
    if (!current) return responseJson({ error: 'Produto não encontrado.' }, 404, origin);
    await env.DB.prepare('DELETE FROM products WHERE id = ?').bind(productMatch[1]).run();
    if (current.image_key) await env.IMAGES.delete(current.image_key);
    return responseJson({ ok: true }, 200, origin);
  }

  if (url.pathname === '/api/admin/upload' && request.method === 'POST') {
    const form = await request.formData();
    const file = form.get('image');
    if (!(file instanceof File) || file.type !== 'image/webp' || file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
      return responseJson({ error: 'Envie uma imagem convertida para WebP de até 5 MB.' }, 400, origin);
    }
    const key = `products/${crypto.randomUUID()}.webp`;
    await env.IMAGES.put(key, file.stream(), {
      httpMetadata: {
        contentType: file.type,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });
    return responseJson({ imageKey: key, imageUrl: `${url.origin}/media/${key.slice('products/'.length)}` }, 201, origin);
  }

  const categoryMatch = url.pathname.match(/^\/api\/admin\/categories\/([a-z0-9-]+)$/i);
  if (categoryMatch && request.method === 'PUT') {
    const body = await readJson(request);
    if (!body || typeof body.nome !== 'string' || !body.nome.trim() || body.nome.length > 80) {
      return responseJson({ error: 'Informe o nome da categoria (até 80 caracteres).' }, 400, origin);
    }
    const result = await env.DB.prepare(
      'UPDATE categories SET name = ?, icon = ?, shape = ?, color = ?, description = ? WHERE id = ?',
    ).bind(
      body.nome.trim(),
      categoryIcon(body.icone),
      categoryShape(body.forma),
      /^#[0-9a-f]{6}$/i.test(body.cor) ? body.cor : '#688048',
      String(body.descricao || '').slice(0, 300),
      categoryMatch[1],
    ).run();
    if (!result.meta?.changes) return responseJson({ error: 'Categoria não encontrada.' }, 404, origin);
    return responseJson({ ok: true }, 200, origin);
  }

  if (categoryMatch && request.method === 'DELETE') {
    const used = await env.DB.prepare('SELECT COUNT(*) AS count FROM products WHERE category_id = ?').bind(categoryMatch[1]).first();
    if (used?.count) return responseJson({ error: 'Mova ou remova os produtos desta categoria antes de excluí-la.' }, 409, origin);
    const result = await env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(categoryMatch[1]).run();
    if (!result.meta?.changes) return responseJson({ error: 'Categoria não encontrada.' }, 404, origin);
    return responseJson({ ok: true }, 200, origin);
  }

  return responseJson({ error: 'Rota administrativa não encontrada.' }, 404, origin);
}

const NO_STORE = { 'Cache-Control': 'private, no-store, max-age=0' };

async function handleOrderReceipt(env, url, origin, orderId) {
  const tokenResult = await verifyOrderReceiptToken(url.searchParams.get('token'), orderId, sessionSecret(env, url));
  if (tokenResult === 'expired') return responseJson({ error: 'Este link do PDF expirou.' }, 410, origin, NO_STORE);
  if (tokenResult !== 'valid') return responseJson({ error: 'O link do PDF é inválido.' }, 404, origin, NO_STORE);

  const order = await env.DB.prepare(
    `SELECT orders.*, units.name AS unit_name
     FROM orders JOIN units ON units.id = orders.unit_id
     WHERE orders.id = ?`,
  ).bind(orderId).first();
  if (!order || order.status !== 'approved') {
    return responseJson({ error: 'O PDF não está mais disponível para este pedido.' }, 410, origin, NO_STORE);
  }
  let items;
  try {
    items = JSON.parse(order.items);
  } catch (error) {
    console.error('Invalid order items JSON while generating receipt', order.id, error);
    throw new Error('Não foi possível ler os itens do pedido aprovado.');
  }
  if (!Array.isArray(items)) throw new Error('Os itens do pedido aprovado estão inválidos.');

  const headers = new Headers({
    ...NO_STORE,
    'Content-Type': 'application/pdf',
    'Content-Disposition': `inline; filename="pedido-${order.id.slice(0, 8)}.pdf"`,
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow',
  });
  addCorsHeaders(headers, origin);
  return new Response(createOrderReceiptPdf({ ...order, items }), { status: 200, headers });
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin');
    if (!allowedOrigin(origin, env)) return responseJson({ error: 'Origem não autorizada.' }, 403, null);
    if (request.method === 'OPTIONS') {
      const headers = new Headers();
      addCorsHeaders(headers, origin);
      return new Response(null, { status: 204, headers });
    }

    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/media/') && request.method === 'GET') {
        return await imageResponse(request, env, decodeURIComponent(url.pathname.slice('/media/'.length)), origin, ctx);
      }

      if (url.pathname === '/api/menu' && request.method === 'GET') {
        return responseJson(await getMenu(env, url.origin), 200, origin);
      }

      if (url.pathname === '/api/orders' && request.method === 'POST') {
        return await handleCreateOrder(request, env, origin, url);
      }
      const orderReceiptMatch = url.pathname.match(/^\/api\/order-receipts\/([a-f0-9-]{36})\.pdf$/i);
      if (orderReceiptMatch && request.method === 'GET') {
        return await handleOrderReceipt(env, url, origin, orderReceiptMatch[1]);
      }

      if (url.pathname === '/api/auth/google/config' && request.method === 'GET') {
        if (!env.GOOGLE_CLIENT_ID || !isValidEmail(env.ADMIN_GOOGLE_EMAIL)) {
          return responseJson({ error: 'O login Google ainda não foi configurado.' }, 503, origin);
        }
        return responseJson({ clientId: env.GOOGLE_CLIENT_ID }, 200, origin);
      }

      if (url.pathname === '/api/auth/google' && request.method === 'POST') {
        return await authenticateGoogle(request, env, origin, url);
      }

      if (url.pathname.startsWith('/api/admin/')) return await handleAdmin(request, env, url, origin);
      if (url.pathname.startsWith('/api/')) {
        return responseJson({ error: 'Rota da API não encontrada.' }, 404, origin);
      }

      if (request.method === 'GET') {
        if (url.pathname === '/') {
          if (!env.ASSETS) return responseJson({ error: 'O serviço de páginas está indisponível.' }, 503, origin);
          return env.ASSETS.fetch(new Request(new URL('/pages/stores.html', url), request));
        }

        const storeMatch = url.pathname.match(/^\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/);
        if (storeMatch) {
          const [, slug] = storeMatch;
          if (RESERVED_UNIT_SLUGS.has(slug)) {
            if (env.ASSETS) return await env.ASSETS.fetch(request);
            return responseJson({ error: 'Rota não encontrada.' }, 404, origin);
          }
          if (url.pathname.endsWith('/')) {
            return Response.redirect(new URL(`/${slug}${url.search}`, url.origin), 301);
          }
          const unit = await env.DB.prepare('SELECT id FROM units WHERE slug = ?').bind(slug).first();
          if (!unit) return new Response('Loja não encontrada.', { status: 404 });
          if (!env.ASSETS) return responseJson({ error: 'O serviço de páginas está indisponível.' }, 503, origin);
          return env.ASSETS.fetch(new Request(new URL('/linktree', url), request));
        }
      }

      if (env.ASSETS) return await env.ASSETS.fetch(request);
      return responseJson({ error: 'Rota não encontrada.' }, 404, origin);
    } catch (error) {
      console.error('Cloudflare Worker request failed', error);
      if (error instanceof GoogleAuthError) {
        return responseJson({ error: error.message }, error.status, origin);
      }
      return responseJson({ error: 'Não foi possível concluir a operação. Tente novamente.' }, 500, origin);
    }
  },
};
