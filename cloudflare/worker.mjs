const SESSION_TTL_SECONDS = 12 * 60 * 60;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_BACKUP_BYTES = 20 * 1024 * 1024;
const IMAGE_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);
const RESERVED_UNIT_SLUGS = new Set([
  'api', 'assets', 'cardapio', 'css', 'favicon', 'index', 'linktree', 'media', 'pages', 'script', 'src',
]);
function responseJson(data, status, origin) {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
  addCorsHeaders(headers, origin);
  return new Response(JSON.stringify(data), { status, headers });
}

function addCorsHeaders(headers, origin) {
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Credentials', 'false');
    headers.set('Vary', 'Origin');
  }
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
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

async function createSession(username, secret) {
  const payload = base64UrlEncode(JSON.stringify({
    sub: username,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  }));
  return `${payload}.${base64UrlEncode(await signature(payload, secret))}`;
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

function productForClient(row, apiOrigin) {
  let tags = [];
  let art = {};
  try { tags = JSON.parse(row.tags || '[]'); } catch { console.error('Invalid product tags JSON', row.id); }
  try { art = JSON.parse(row.art || '{}'); } catch { console.error('Invalid product art JSON', row.id); }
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
    arte: art,
  };
}

async function getMenu(env, apiOrigin) {
  const [categoryResult, productResult, unitResult] = await Promise.all([
    env.DB.prepare('SELECT id, name, icon, shape, color, description, position FROM categories ORDER BY position, name').all(),
    env.DB.prepare('SELECT * FROM products ORDER BY position, name').all(),
    env.DB.prepare('SELECT id, name, slug, whatsapp, location_url, instagram_url, delivery99_url, ifood_url, yooga_url, facebook_url FROM units ORDER BY position, name').all(),
  ]);
  return {
    categories: (categoryResult.results || []).map((row) => ({
      id: row.id,
      nome: row.name,
      icone: row.icon,
      forma: row.shape,
      cor: row.color,
      descricao: row.description,
    })),
    products: (productResult.results || []).map((row) => productForClient(row, apiOrigin)),
    units: (unitResult.results || []).map((row) => ({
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
    })),
  };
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
  if (typeof body.preco !== 'number' || !Number.isFinite(body.preco) || body.preco < 0 || body.preco > 100000) {
    return 'Informe um preço válido. Use 0 se o produto for gratuito.';
  }
  if (body.imageKey && !/^products\/[a-f0-9-]+\.(jpg|png|webp)$/.test(body.imageKey)) return 'Imagem inválida.';
  return null;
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

function validBackupRows(backup) {
  if (!backup || backup.format !== 'la-bolaria-d1-backup' || backup.version !== 1
    || !backup.tables || typeof backup.tables !== 'object') {
    return 'Formato de backup inválido ou não compatível.';
  }

  const { units, categories, products, admin_settings: settings } = backup.tables;
  if (!Array.isArray(units) || !Array.isArray(categories) || !Array.isArray(products) || !Array.isArray(settings)) {
    return 'O backup contém tabelas inválidas.';
  }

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
  if (declaredSize > MAX_BACKUP_BYTES) return { error: 'O arquivo de backup excede 20 MB.' };
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BACKUP_BYTES) {
    return { error: 'O arquivo de backup excede 20 MB.' };
  }
  try {
    return { backup: JSON.parse(text) };
  } catch {
    return { error: 'O arquivo não contém JSON válido.' };
  }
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
  const session = await readSession(request, env.SESSION_SECRET);
  if (!session) return responseJson({ error: 'Sessão inválida ou expirada. Entre novamente.' }, 401, origin);

  if (url.pathname === '/api/admin/session' && request.method === 'GET') {
    return responseJson({ username: session.sub }, 200, origin);
  }

  if (url.pathname === '/api/admin/backup/export' && request.method === 'GET') {
    const [units, categories, products, settings] = await Promise.all([
      env.DB.prepare('SELECT * FROM units ORDER BY position, name').all(),
      env.DB.prepare('SELECT * FROM categories ORDER BY position, name').all(),
      env.DB.prepare('SELECT * FROM products ORDER BY position, name').all(),
      env.DB.prepare('SELECT * FROM admin_settings ORDER BY key').all(),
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
      },
    };
    const body = JSON.stringify(backup);
    if (new TextEncoder().encode(body).byteLength > MAX_BACKUP_BYTES) {
      return responseJson({ error: 'O backup excede o limite de 20 MB para importação.' }, 413, origin);
    }
    const headers = new Headers({
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="la-bolaria-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      'Cache-Control': 'no-store',
    });
    addCorsHeaders(headers, origin);
    return new Response(body, { status: 200, headers });
  }

  if (url.pathname === '/api/admin/backup/import' && request.method === 'POST') {
    const result = await readBackup(request);
    if (result.error) return responseJson({ error: result.error }, 400, origin);
    const validationError = validBackupRows(result.backup);
    if (validationError) return responseJson({ error: validationError }, 400, origin);

    const { units, categories, products, admin_settings: settings } = result.backup.tables;
    const statements = [
      env.DB.prepare('DELETE FROM products'),
      env.DB.prepare('DELETE FROM categories'),
      env.DB.prepare('DELETE FROM units'),
      env.DB.prepare('DELETE FROM admin_settings'),
      env.DB.prepare('DELETE FROM login_attempts'),
    ];
    statements.push(env.DB.prepare(
      'INSERT INTO units (id, name, whatsapp, position, location_url, instagram_url, delivery99_url, ifood_url, yooga_url, facebook_url, slug) SELECT json_extract(value, \'$.id\'), json_extract(value, \'$.name\'), json_extract(value, \'$.whatsapp\'), json_extract(value, \'$.position\'), json_extract(value, \'$.location_url\'), json_extract(value, \'$.instagram_url\'), json_extract(value, \'$.delivery99_url\'), json_extract(value, \'$.ifood_url\'), json_extract(value, \'$.yooga_url\'), json_extract(value, \'$.facebook_url\'), json_extract(value, \'$.slug\') FROM json_each(?)',
    ).bind(JSON.stringify(units)));
    statements.push(env.DB.prepare(
      'INSERT INTO categories (id, name, icon, shape, color, description, position) SELECT json_extract(value, \'$.id\'), json_extract(value, \'$.name\'), json_extract(value, \'$.icon\'), json_extract(value, \'$.shape\'), json_extract(value, \'$.color\'), json_extract(value, \'$.description\'), json_extract(value, \'$.position\') FROM json_each(?)',
    ).bind(JSON.stringify(categories)));
    statements.push(env.DB.prepare(
      'INSERT INTO products (id, category_id, name, description, tags, price_cents, image_key, ifood_url, available, position, art) SELECT json_extract(value, \'$.id\'), json_extract(value, \'$.category_id\'), json_extract(value, \'$.name\'), json_extract(value, \'$.description\'), json_extract(value, \'$.tags\'), json_extract(value, \'$.price_cents\'), json_extract(value, \'$.image_key\'), json_extract(value, \'$.ifood_url\'), json_extract(value, \'$.available\'), json_extract(value, \'$.position\'), json_extract(value, \'$.art\') FROM json_each(?)',
    ).bind(JSON.stringify(products)));
    statements.push(env.DB.prepare(
      'INSERT INTO admin_settings (key, value) SELECT json_extract(value, \'$.key\'), json_extract(value, \'$.value\') FROM json_each(?)',
    ).bind(JSON.stringify(settings)));
    await env.DB.batch(statements);
    return responseJson({
      ok: true,
      imported: { units: units.length, categories: categories.length, products: products.length },
    }, 200, origin);
  }

  if (url.pathname === '/api/admin/seed' && request.method === 'POST') {
    const body = await readJson(request);
    if (!body || !Array.isArray(body.categories) || !Array.isArray(body.products)
      || !body.categories.length || !body.products.length
      || body.categories.length > 30 || body.products.length > 500) {
      return responseJson({ error: 'Catálogo inicial inválido.' }, 400, origin);
    }
    const alreadySeeded = await env.DB.prepare(
      'SELECT value FROM admin_settings WHERE key = ?',
    ).bind('default_catalog_imported').first();
    if (alreadySeeded) {
      return responseJson({ ok: true, imported: 0, alreadyImported: true }, 200, origin);
    }

    const categories = body.categories.filter((category) => category?.id !== 'todos');
    if (categories.some((category) => !category || !validCategoryId(category.id)
      || typeof category.nome !== 'string' || !category.nome.trim() || category.nome.length > 80)) {
      return responseJson({ error: 'Uma ou mais categorias padrão são inválidas.' }, 400, origin);
    }
    const categoryIds = new Set(categories.map((category) => category.id));
    if (categoryIds.size !== categories.length || body.products.some((product) =>
      !product || typeof product.nome !== 'string' || !product.nome.trim()
      || product.nome.length > 120 || !categoryIds.has(product.categoria)
      || typeof product.preco !== 'number' || !Number.isFinite(product.preco)
      || product.preco < 0 || product.preco > 100000)) {
      return responseJson({ error: 'Os produtos precisam ter nome, categoria e preço válido.' }, 400, origin);
    }

    const statements = categories.map((category, index) => env.DB.prepare(
      'INSERT INTO categories (id, name, icon, shape, color, description, position) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING',
    ).bind(
      category.id,
      String(category.nome || '').trim().slice(0, 80),
      categoryIcon(category.icone),
      categoryShape(category.forma),
      /^#[0-9a-f]{6}$/i.test(category.cor) ? category.cor : '#688048',
      String(category.descricao || '').slice(0, 300),
      index,
    ));
    for (const [index, product] of body.products.entries()) {
      statements.push(env.DB.prepare(
        'INSERT INTO products (id, category_id, name, description, tags, price_cents, image_key, ifood_url, available, position, art) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM categories WHERE id = ?) AND NOT EXISTS (SELECT 1 FROM products WHERE category_id = ? AND lower(name) = lower(?))',
      ).bind(
        crypto.randomUUID(),
        product.categoria,
        product.nome.trim().slice(0, 120),
        String(product.descricao || '').slice(0, 500),
        JSON.stringify(parseTags(product.tags)),
        Math.round(product.preco * 100),
        null,
        '',
        product.disponivel === false ? 0 : 1,
        index,
        JSON.stringify(product.arte || {}),
        product.categoria,
        product.categoria,
        product.nome.trim(),
      ));
    }
    statements.push(env.DB.prepare(
      'INSERT INTO admin_settings (key, value) VALUES (?, ?)',
    ).bind('default_catalog_imported', '1'));
    const results = await env.DB.batch(statements);
    const imported = (results || [])
      .slice(categories.length, categories.length + body.products.length)
      .reduce((count, result) => count + (result.meta?.changes || 0), 0);
    return responseJson({ ok: true, imported, alreadyImported: false }, 201, origin);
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
    const result = await env.DB.prepare(
      'UPDATE units SET whatsapp = ?, location_url = COALESCE(?, location_url), instagram_url = COALESCE(?, instagram_url), delivery99_url = COALESCE(?, delivery99_url), ifood_url = COALESCE(?, ifood_url), yooga_url = COALESCE(?, yooga_url), facebook_url = COALESCE(?, facebook_url) WHERE id = ?',
    )
      .bind(whatsapp, ...urlValues, unitMatch[1])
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
    await env.DB.prepare(
      'INSERT INTO products (id, category_id, name, description, tags, price_cents, image_key, ifood_url, available, position, art) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM products WHERE category_id = ?), ?)',
    ).bind(
      id,
      body.categoria,
      body.nome.trim(),
      body.descricao.trim(),
      JSON.stringify(parseTags(body.tags)),
      Math.round(body.preco * 100),
      body.imageKey || null,
      '',
      body.disponivel === false ? 0 : 1,
      body.categoria,
      JSON.stringify(body.arte || {}),
    ).run();
    return responseJson({ id }, 201, origin);
  }

  const productMatch = url.pathname.match(/^\/api\/admin\/products\/([a-f0-9-]+)$/i);
  if (productMatch && request.method === 'PUT') {
    const body = await readJson(request);
    const error = validateProduct(body);
    if (error) return responseJson({ error }, 400, origin);
    const current = await env.DB.prepare('SELECT image_key FROM products WHERE id = ?').bind(productMatch[1]).first();
    if (!current) return responseJson({ error: 'Produto não encontrado.' }, 404, origin);
    await env.DB.prepare(
      'UPDATE products SET category_id = ?, name = ?, description = ?, tags = ?, price_cents = ?, image_key = ?, ifood_url = ?, available = ?, art = ? WHERE id = ?',
    ).bind(
      body.categoria,
      body.nome.trim(),
      body.descricao.trim(),
      JSON.stringify(parseTags(body.tags)),
      Math.round(body.preco * 100),
      body.imageKey || null,
      '',
      body.disponivel === false ? 0 : 1,
      JSON.stringify(body.arte || {}),
      productMatch[1],
    ).run();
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
    if (!(file instanceof File) || !IMAGE_TYPES.has(file.type) || file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
      return responseJson({ error: 'Envie uma imagem JPG, PNG ou WebP de até 5 MB.' }, 400, origin);
    }
    const key = `products/${crypto.randomUUID()}.${IMAGE_TYPES.get(file.type)}`;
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

      if (url.pathname === '/api/auth/login' && request.method === 'POST') {
        if (!env.ADMIN_USERNAME || !env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 12
          || !env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
          return responseJson({ error: 'Configure usuário, senha com pelo menos 12 caracteres e SESSION_SECRET com pelo menos 32 caracteres.' }, 503, origin);
        }
        const body = await readJson(request);
        if (!body || typeof body.username !== 'string' || typeof body.password !== 'string') {
          return responseJson({ error: 'Informe usuário e senha.' }, 400, origin);
        }
        const now = Math.floor(Date.now() / 1000);
        const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
        const ipHash = base64UrlEncode(await signature(clientIp, env.SESSION_SECRET));
        await env.DB.prepare('DELETE FROM login_attempts WHERE attempted_at < ?').bind(now - 86400).run();
        const recentAttempts = await env.DB.prepare(
          'SELECT COUNT(*) AS count FROM login_attempts WHERE ip_hash = ? AND attempted_at > ?',
        ).bind(ipHash, now - 900).first();
        if (recentAttempts?.count >= 10) {
          return responseJson({ error: 'Muitas tentativas de acesso. Aguarde 15 minutos e tente novamente.' }, 429, origin);
        }
        const [provided, expected] = await Promise.all([
          crypto.subtle.digest('SHA-256', new TextEncoder().encode(body.password)),
          crypto.subtle.digest('SHA-256', new TextEncoder().encode(env.ADMIN_PASSWORD)),
        ]);
        const given = new Uint8Array(provided);
        const actual = new Uint8Array(expected);
        let difference = given.length ^ actual.length;
        for (let index = 0; index < given.length; index += 1) difference |= given[index] ^ actual[index];
        if (body.username !== env.ADMIN_USERNAME || difference !== 0) {
          await env.DB.prepare('INSERT INTO login_attempts (ip_hash, attempted_at) VALUES (?, ?)')
            .bind(ipHash, now)
            .run();
          return responseJson({ error: 'Usuário ou senha incorretos.' }, 401, origin);
        }
        await env.DB.prepare('DELETE FROM login_attempts WHERE ip_hash = ?').bind(ipHash).run();
        return responseJson({ token: await createSession(body.username, env.SESSION_SECRET) }, 200, origin);
      }

      if (url.pathname.startsWith('/api/admin/')) return await handleAdmin(request, env, url, origin);

      if (request.method === 'GET') {
        if (url.pathname === '/') {
          if (!env.ASSETS) return responseJson({ error: 'O serviço de páginas está indisponível.' }, 503, origin);
          return env.ASSETS.fetch(new Request(new URL('/linktree', url), request));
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
      return responseJson({ error: 'Não foi possível concluir a operação. Tente novamente.' }, 500, origin);
    }
  },
};
