const SESSION_TTL_SECONDS = 12 * 60 * 60;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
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
    ifoodUrl: row.ifood_url,
    disponivel: row.available === 1,
    arte: art,
  };
}

async function getMenu(env, apiOrigin) {
  const [categoryResult, productResult, unitResult] = await Promise.all([
    env.DB.prepare('SELECT id, name, icon, shape, color, description, position FROM categories ORDER BY position, name').all(),
    env.DB.prepare('SELECT * FROM products ORDER BY position, name').all(),
    env.DB.prepare('SELECT id, name, whatsapp FROM units ORDER BY position, name').all(),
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
      whatsapp: row.whatsapp,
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
  if (body.preco != null && (!Number.isFinite(body.preco) || body.preco < 0 || body.preco > 100000)) return 'Preço inválido.';
  if (body.ifoodUrl && !isHttpsUrl(body.ifoodUrl)) return 'O link do iFood precisa usar HTTPS.';
  if (body.imageKey && !/^products\/[a-f0-9-]+\.(jpg|png|webp)$/.test(body.imageKey)) return 'Imagem inválida.';
  return null;
}

function isHttpsUrl(value) {
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
}

function validCategoryId(value) {
  return typeof value === 'string' && /^[a-z0-9-]{1,40}$/i.test(value);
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
      || product.nome.length > 120 || !categoryIds.has(product.categoria))) {
      return responseJson({ error: 'Um ou mais produtos padrão são inválidos.' }, 400, origin);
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
        null,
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

  const unitMatch = url.pathname.match(/^\/api\/admin\/units\/(hauer|agua-verde)$/);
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
    const result = await env.DB.prepare('UPDATE units SET whatsapp = ? WHERE id = ?')
      .bind(whatsapp, unitMatch[1])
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
      body.preco == null ? null : Math.round(body.preco * 100),
      body.imageKey || null,
      String(body.ifoodUrl || '').trim(),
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
      body.preco == null ? null : Math.round(body.preco * 100),
      body.imageKey || null,
      String(body.ifoodUrl || '').trim(),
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
      return responseJson({ error: 'Rota não encontrada.' }, 404, origin);
    } catch (error) {
      console.error('Cloudflare Worker request failed', error);
      return responseJson({ error: 'Não foi possível concluir a operação. Tente novamente.' }, 500, origin);
    }
  },
};
