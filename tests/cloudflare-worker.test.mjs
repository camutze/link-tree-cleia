import test from 'node:test';
import assert from 'node:assert/strict';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import worker from '../cloudflare/worker.mjs';

class MockDatabase {
  constructor(recentLoginAttempts = 0, catalogCounts = { products: 0, categories: 0 }, defaultSeeded = false) {
    this.recentLoginAttempts = recentLoginAttempts;
    this.catalogCounts = catalogCounts;
    this.defaultSeeded = defaultSeeded;
    this.batchLength = 0;
    this.units = [];
    this.categories = [];
    this.products = [];
    this.settings = [];
    this.batchQueries = [];
    this.batchStatements = [];
    this.lastBindings = [];
    this.linkedGoogleAdmin = null;
  }

  prepare(query) {
    const database = this;
    let values = [];
    return {
      query,
      bind(...bindings) {
        values = bindings;
        return this;
      },
      get boundValues() {
        return values;
      },
      async all() {
        if (query.includes('FROM units')) return { results: database.units };
        if (query.includes('FROM categories')) return { results: database.categories };
        if (query.includes('FROM products')) return { results: database.products };
        if (query.includes('FROM admin_settings')) return { results: database.settings };
        return { results: [] };
      },
      async first() {
        if (query.includes('FROM units WHERE slug = ?')) {
          return database.units.find((unit) => unit.slug === values[0]) || null;
        }
        if (query.includes('INSERT INTO units')) {
          if (database.units.some((unit) => unit.slug === values[2])) return null;
          const unit = {
            id: values[0],
            name: values[1],
            slug: values[2],
            whatsapp: '',
            location_url: '',
            instagram_url: '',
            delivery99_url: '',
            ifood_url: '',
            yooga_url: '',
            facebook_url: '',
          };
          database.units.push(unit);
          return { id: unit.id, slug: unit.slug };
        }
        if (query.includes('login_attempts')) return { count: database.recentLoginAttempts };
        if (query.includes('FROM admin_google_account')) return database.linkedGoogleAdmin;
        if (query.includes('admin_settings')) return database.defaultSeeded ? { value: '1' } : null;
        if (query.includes('AS products')) return database.catalogCounts;
        return null;
      },
      async run() {
        database.lastBindings = values;
        if (query.includes('INSERT INTO admin_google_account')) {
          if (!database.linkedGoogleAdmin) {
            database.linkedGoogleAdmin = {
              google_sub: values[0],
              email: values[1],
              linked_at: values[2],
            };
          }
        }
        return { meta: { changes: 1 } };
      },
    };
  }

  async batch(statements) {
    this.batchLength = statements.length;
    this.batchStatements = statements;
    this.batchQueries = statements.map((statement) => statement.query);
    this.defaultSeeded = true;
    return statements.map((statement) => {
      const { query } = statement;
      const values = statement.boundValues;
      return { meta: { changes: 1 } };
    });
  }
}

function createEnv(overrides = {}) {
  return {
    DB: new MockDatabase(),
    IMAGES: { async get() { return null; }, async put() {}, async delete() {} },
    ASSETS: { async fetch(request) { return new Response(`asset:${new URL(request.url).pathname}`); } },
    GOOGLE_CLIENT_ID: 'test-google-client',
    ADMIN_GOOGLE_EMAIL: 'admin@example.test',
    SESSION_SECRET: 'test-secret-with-enough-entropy-123456',
    ALLOWED_ORIGINS: 'https://camutze.github.io',
    ...overrides,
  };
}

function createImageBucket() {
  const objects = new Map();
  return {
    objects,
    async head(key) {
      const object = objects.get(key);
      return object ? { size: object.bytes.byteLength } : null;
    },
    async get(key) {
      const object = objects.get(key);
      return object ? {
        httpMetadata: { contentType: object.contentType },
        body: new Blob([object.bytes]).stream(),
      } : null;
    },
    async list({ prefix }) {
      return {
        objects: [...objects.entries()]
          .filter(([key]) => key.startsWith(prefix))
          .map(([key, object]) => ({ key, uploaded: object.uploaded || new Date() })),
        truncated: false,
      };
    },
    async put(key, value, options = {}) {
      const bytes = new Uint8Array(await new Response(value).arrayBuffer());
      objects.set(key, {
        bytes,
        contentType: options.httpMetadata?.contentType || 'application/octet-stream',
        uploaded: new Date(),
      });
    },
    async delete(key) {
      objects.delete(key);
    },
  };
}

const origin = 'https://camutze.github.io';

const googleKeyPair = await crypto.subtle.generateKey({
  name: 'RSASSA-PKCS1-v1_5',
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: 'SHA-256',
}, true, ['sign', 'verify']);
const googlePublicKey = { ...await crypto.subtle.exportKey('jwk', googleKeyPair.publicKey), kid: 'test-google-key' };

async function googleIdentityToken({ email = 'admin@example.test', sub = 'google-admin-sub', aud = 'test-google-client' } = {}) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const header = encode({ alg: 'RS256', kid: 'test-google-key', typ: 'JWT' });
  const now = Math.floor(Date.now() / 1000);
  const payload = encode({
    iss: 'https://accounts.google.com',
    aud,
    sub,
    email,
    email_verified: true,
    iat: now,
    exp: now + 3600,
  });
  const signed = `${header}.${payload}`;
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    googleKeyPair.privateKey,
    new TextEncoder().encode(signed),
  );
  return `${signed}.${Buffer.from(signature).toString('base64url')}`;
}

async function googleLoginRequest(env, credential) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, ...args) => {
    if (url === 'https://www.googleapis.com/oauth2/v3/certs') {
      return new Response(JSON.stringify({ keys: [googlePublicKey] }), {
        headers: { 'Cache-Control': 'public, max-age=3600' },
      });
    }
    return originalFetch(url, ...args);
  };
  try {
    return await worker.fetch(new Request('https://api.example.workers.dev/api/auth/google', {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential }),
    }), env);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function login(env, options = {}) {
  const credential = await googleIdentityToken(options);
  const response = await googleLoginRequest(env, credential);
  assert.equal(response.status, 200);
  return (await response.json()).token;
}

async function loginWithCredential(env, options = {}) {
  const credential = await googleIdentityToken(options);
  return googleLoginRequest(env, credential);
}

test('public menu responds with categories and products from D1', async () => {
  const response = await worker.fetch(new Request('https://api.example.workers.dev/api/menu', {
    headers: { Origin: origin },
  }), createEnv());

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
  assert.deepEqual(await response.json(), {
    categories: [],
    products: [],
    units: [],
  });
});

test('root serves the generic template and only created slugs resolve as stores', async () => {
  const assetPaths = [];
  const env = createEnv({
    ASSETS: {
      async fetch(request) {
        assetPaths.push(new URL(request.url).pathname);
        return new Response('shared Linktree template');
      },
    },
  });
  const root = await worker.fetch(new Request('https://api.example.workers.dev/'), env);
  assert.equal(root.status, 200);
  assert.deepEqual(assetPaths, ['/pages/stores.html']);

  env.DB.units.push({
    id: 'store-1',
    name: 'Minha loja',
    slug: 'minha-loja',
    whatsapp: '',
    location_url: '',
    instagram_url: '',
    delivery99_url: '',
    ifood_url: '',
    yooga_url: '',
    facebook_url: '',
  });
  const page = await worker.fetch(new Request('https://api.example.workers.dev/minha-loja'), env);
  assert.equal(page.status, 200);
  assert.equal(await page.text(), 'shared Linktree template');
  assert.deepEqual(assetPaths, ['/pages/stores.html', '/linktree']);

  const noPresetStore = await worker.fetch(new Request('https://api.example.workers.dev/hauer'), env);
  assert.equal(noPresetStore.status, 404);

  const missing = await worker.fetch(new Request('https://api.example.workers.dev/not-a-store'), env);
  assert.equal(missing.status, 404);
});

test('menu image links use the public R2 media route', async () => {
  const product = {
    id: '00000000-0000-4000-8000-000000000000',
    category_id: 'bolos',
    name: 'Bolo de Cenoura',
    description: '',
    tags: '[]',
    price_cents: 3000,
    image_key: 'products/00000000-0000-4000-8000-000000000001.webp',
    ifood_url: '',
    available: 1,
    art: '{}',
  };
  const env = createEnv({
    DB: {
      prepare(query) {
        return {
          async all() {
            return { results: query.includes('FROM products') ? [product] : [] };
          },
        };
      },
    },
  });
  const response = await worker.fetch(new Request('https://api.example.workers.dev/api/menu'), env);
  const menu = await response.json();

  assert.equal(menu.products[0].imagem, 'https://api.example.workers.dev/media/00000000-0000-4000-8000-000000000001.webp');
  assert.equal(menu.products[0].imageKey, product.image_key);
});

test('requests from an unconfigured origin are rejected', async () => {
  const response = await worker.fetch(new Request('https://api.example.workers.dev/api/menu', {
    headers: { Origin: 'https://attacker.example' },
  }), createEnv());

  assert.equal(response.status, 403);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
});

test('Google login permanently binds the first authorized account and protects admin routes', async () => {
  const env = createEnv();
  const firstLogin = await loginWithCredential(env, { sub: 'first-google-account' });
  assert.equal(firstLogin.status, 200);
  const firstLoginResult = await firstLogin.json();
  assert.equal(firstLoginResult.email, 'admin@example.test');
  assert.equal(env.DB.linkedGoogleAdmin.google_sub, 'first-google-account');
  assert.equal(env.DB.linkedGoogleAdmin.email, 'admin@example.test');

  const session = await worker.fetch(new Request('https://api.example.workers.dev/api/admin/session', {
    headers: { Origin: origin, Authorization: `Bearer ${firstLoginResult.token}` },
  }), env);
  assert.equal(session.status, 200);
  assert.deepEqual(await session.json(), { username: 'admin', email: 'admin@example.test' });

  const secondLogin = await loginWithCredential(env, { sub: 'second-google-account' });
  assert.equal(secondLogin.status, 403);
  assert.equal((await secondLogin.json()).error, 'Este painel já está vinculado a outra conta Google.');

  const wrongEmail = await loginWithCredential(env, { email: 'someone-else@example.test', sub: 'other-sub' });
  assert.equal(wrongEmail.status, 401);
  assert.equal(env.DB.linkedGoogleAdmin.google_sub, 'first-google-account');
});

test('Google sign-in config is public while login is disabled until configured', async () => {
  const configured = await worker.fetch(new Request('https://api.example.workers.dev/api/auth/google/config'), createEnv());
  assert.equal(configured.status, 200);
  assert.deepEqual(await configured.json(), { clientId: 'test-google-client' });

  const missing = await worker.fetch(new Request('https://api.example.workers.dev/api/auth/google/config'), createEnv({
    GOOGLE_CLIENT_ID: '',
    ADMIN_GOOGLE_EMAIL: '',
  }));
  assert.equal(missing.status, 503);
});

test('Google login rejects invalid credentials and the old password route', async () => {
  const response = await googleLoginRequest(createEnv(), 'not-a-google-token');
  assert.equal(response.status, 401);

  const validCredential = await googleIdentityToken();
  const [header, payload, signature] = validCredential.split('.');
  const tamperedSignature = `${signature[0] === 'A' ? 'B' : 'A'}${signature.slice(1)}`;
  const tampered = await googleLoginRequest(createEnv(), `${header}.${payload}.${tamperedSignature}`);
  assert.equal(tampered.status, 401);

  const passwordLogin = await worker.fetch(new Request('https://api.example.workers.dev/api/auth/login', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin' }),
  }), createEnv());
  assert.equal(passwordLogin.status, 404);
});

test('login is throttled after repeated failed attempts', async () => {
  const response = await worker.fetch(new Request('https://api.example.workers.dev/api/auth/google', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential: 'invalid' }),
  }), createEnv({ DB: new MockDatabase(10) }));

  assert.equal(response.status, 429);
});

test('admin endpoints reject requests without a valid session', async () => {
  const response = await worker.fetch(new Request('https://api.example.workers.dev/api/admin/products', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  }), createEnv());

  assert.equal(response.status, 401);
});

test('admin can create stores with unique public slugs', async () => {
  const env = createEnv();
  const token = await login(env);
  const createStore = (body) => worker.fetch(new Request('https://api.example.workers.dev/api/admin/units', {
    method: 'POST',
    headers: {
      Origin: origin,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  }), env);

  const invalid = await createStore({ nome: 'Loja Reservada', slug: 'api' });
  assert.equal(invalid.status, 400);

  const created = await createStore({ nome: 'São José', slug: 'sao-jose' });
  assert.equal(created.status, 201);
  const result = await created.json();
  assert.equal(result.slug, 'sao-jose');
  assert.match(result.id, /^[a-f0-9-]{36}$/i);
  assert.equal(env.DB.units.at(-1).name, 'São José');

  const duplicate = await createStore({ nome: 'Outra São José', slug: 'sao-jose' });
  assert.equal(duplicate.status, 409);
});

test('admin can export and replace validated database backups', async () => {
  const images = createImageBucket();
  const imageKey = 'products/00000000-0000-4000-8000-000000000002.webp';
  const imageBytes = strToU8('existing-product-photo');
  images.objects.set(imageKey, { bytes: imageBytes, contentType: 'image/webp' });
  const env = createEnv({ IMAGES: images });
  env.DB.units.push({
    id: 'existing', name: 'Existing', slug: 'existing', whatsapp: '', position: 0,
    location_url: '', instagram_url: '', delivery99_url: '', ifood_url: '', yooga_url: '', facebook_url: '', custom_links: '[]',
  });
  env.DB.categories.push({
    id: 'old-category', name: 'Old', icon: 'cake', shape: null, color: '#688048', description: '', position: 0,
  });
  env.DB.products.push({
    id: 'existing-product',
    category_id: 'old-category',
    name: 'Old product',
    description: '',
    tags: '[]',
    price_cents: 5000,
    image_key: imageKey,
    ifood_url: '',
    available: 1,
    position: 0,
    art: '{}',
  });
  const token = await login(env);
  const headers = { Origin: origin, Authorization: `Bearer ${token}` };

  const exported = await worker.fetch(new Request('https://api.example.workers.dev/api/admin/backup/export', {
    headers,
  }), env);
  assert.equal(exported.status, 200);
  assert.equal(exported.headers.get('Content-Type'), 'application/zip');
  assert.match(exported.headers.get('Content-Disposition'), /attachment; filename="la-bolaria-backup-.*\.zip"/);
  const exportedFiles = unzipSync(new Uint8Array(await exported.arrayBuffer()));
  const exportedBackup = JSON.parse(strFromU8(exportedFiles['backup.json']));
  assert.equal(exportedBackup.format, 'la-bolaria-d1-backup');
  assert.equal(exportedBackup.tables.units[0].slug, 'existing');
  assert.deepEqual([...exportedFiles[`images/${imageKey}`]], [...imageBytes]);

  const backup = {
    format: 'la-bolaria-d1-backup',
    version: 1,
    tables: {
      units: [{
        id: 'new-store-id',
        name: 'Nova loja',
        slug: 'nova-loja',
        whatsapp: '',
        position: 0,
        location_url: '',
        instagram_url: '',
        delivery99_url: '',
        ifood_url: '',
        yooga_url: '',
        facebook_url: '',
        custom_links: '[]',
      }],
      categories: [{
        id: 'bolos',
        name: 'Bolos',
        icon: 'cake',
        shape: 'bolo',
        color: '#688048',
        description: '',
        position: 0,
      }],
      products: [{
        id: 'product-1',
        category_id: 'bolos',
        name: 'Bolo de Cenoura',
        description: '',
        tags: '[]',
        price_cents: 5000,
        image_key: null,
        ifood_url: '',
        available: 1,
        position: 0,
        art: '{}',
      }],
      admin_settings: [{ key: 'default_catalog_imported', value: '1' }],
    },
  };
  const importBackup = (data) => worker.fetch(new Request('https://api.example.workers.dev/api/admin/backup/import', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }), env);

  const invalid = await importBackup({
    ...backup,
    tables: { ...backup.tables, products: [{ ...backup.tables.products[0], category_id: 'missing' }] },
  });
  assert.equal(invalid.status, 400);
  assert.equal(env.DB.batchLength, 0);

  const imported = await importBackup(backup);
  assert.equal(imported.status, 200);
  assert.deepEqual((await imported.json()).imported, { units: 1, categories: 1, products: 1, images: 0 });
  assert.deepEqual(env.DB.batchQueries.slice(0, 5), [
    'DELETE FROM products',
    'DELETE FROM categories',
    'DELETE FROM units',
    'DELETE FROM admin_settings',
    'DELETE FROM login_attempts',
  ]);
  assert.equal(env.DB.batchLength, 9);
  assert.equal(JSON.parse(env.DB.batchStatements[5].boundValues[0])[0].slug, 'nova-loja');
  assert.equal(JSON.parse(env.DB.batchStatements[7].boundValues[0])[0].name, 'Bolo de Cenoura');
});

test('ZIP backup restores every included image and rejects missing photos before replacing data', async () => {
  const imageKey = 'products/00000000-0000-4000-8000-000000000001.webp';
  const imageBytes = strToU8('webp-image-data');
  const backup = {
    format: 'la-bolaria-d1-backup',
    version: 1,
    tables: {
      units: [{
        id: 'store-1',
        name: 'Loja',
        slug: 'loja',
        whatsapp: '',
        position: 0,
        location_url: '',
        instagram_url: '',
        delivery99_url: '',
        ifood_url: '',
        yooga_url: '',
        facebook_url: '',
        custom_links: '[]',
      }],
      categories: [{
        id: 'bolos', name: 'Bolos', icon: 'cake', shape: 'bolo', color: '#688048', description: '', position: 0,
      }],
      products: [{
        id: 'product-1',
        category_id: 'bolos',
        name: 'Bolo',
        description: '',
        tags: '[]',
        price_cents: 5000,
        image_key: imageKey,
        ifood_url: '',
        available: 1,
        position: 0,
        art: '{}',
      }],
      admin_settings: [],
    },
  };
  const images = createImageBucket();
  const env = createEnv({ IMAGES: images });
  const token = await login(env);
  const importZip = (files) => worker.fetch(new Request('https://api.example.workers.dev/api/admin/backup/import', {
    method: 'POST',
    headers: { Origin: origin, Authorization: `Bearer ${token}`, 'Content-Type': 'application/zip' },
    body: zipSync(files),
  }), env);

  const missingImage = await importZip({ 'backup.json': strToU8(JSON.stringify(backup)) });
  assert.equal(missingImage.status, 400);
  assert.equal(env.DB.batchLength, 0);

  const imported = await importZip({
    'backup.json': strToU8(JSON.stringify(backup)),
    [`images/${imageKey}`]: imageBytes,
  });
  assert.equal(imported.status, 200);
  assert.deepEqual((await imported.json()).imported, { units: 1, categories: 1, products: 1, images: 1 });
  const productsInsert = env.DB.batchStatements.find((statement) => statement.query.startsWith('INSERT INTO products'));
  const restoredProduct = JSON.parse(productsInsert.boundValues[0])[0];
  assert.notEqual(restoredProduct.image_key, imageKey);
  assert.equal(images.objects.size, 1);
  assert.deepEqual([...images.objects.get(restoredProduct.image_key).bytes], [...imageBytes]);
});

test('admin imports ZIP backups in chunks and keeps restored images after replacing data', async () => {
  const imageKey = 'products/00000000-0000-4000-8000-000000000003.webp';
  const imageBytes = strToU8('chunked-webp-image');
  const backup = {
    format: 'la-bolaria-d1-backup',
    version: 1,
    tables: {
      units: [{
        id: 'store-1', name: 'Loja', slug: 'loja', whatsapp: '', position: 0,
        location_url: '', instagram_url: '', delivery99_url: '', ifood_url: '',
        yooga_url: '', facebook_url: '', custom_links: '[]',
      }],
      categories: [{
        id: 'bolos', name: 'Bolos', icon: 'cake', shape: 'bolo', color: '#688048', description: '', position: 0,
      }],
      products: [{
        id: 'product-1', category_id: 'bolos', name: 'Bolo', description: '', tags: '[]',
        price_cents: 5000, image_key: imageKey, ifood_url: '', available: 1, position: 0, art: '{}',
      }],
      admin_settings: [],
    },
  };
  const images = createImageBucket();
  const env = createEnv({ IMAGES: images });
  const token = await login(env);
  const headers = { Origin: origin, Authorization: `Bearer ${token}` };
  const archive = zipSync({
    'backup.json': strToU8(JSON.stringify(backup)),
    [`images/${imageKey}`]: imageBytes,
  });
  const start = () => worker.fetch(new Request('https://api.example.workers.dev/api/admin/backup/import/start', {
    method: 'POST',
    headers,
  }), env);

  const upload = await (await start()).json();
  assert.equal(upload.chunkBytes, 25 * 1024 * 1024);
  const chunk = await worker.fetch(new Request(
    `https://api.example.workers.dev/api/admin/backup/import/chunk/${upload.uploadId}/0`,
    { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/octet-stream' }, body: archive },
  ), env);
  assert.equal(chunk.status, 201);

  const completed = await worker.fetch(new Request('https://api.example.workers.dev/api/admin/backup/import/complete', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ uploadId: upload.uploadId, size: archive.byteLength, chunks: 1 }),
  }), env);
  assert.equal(completed.status, 200);
  assert.deepEqual((await completed.json()).imported, { units: 1, categories: 1, products: 1, images: 1 });
  const productsInsert = env.DB.batchStatements.find((statement) => statement.query.startsWith('INSERT INTO products'));
  const restoredProduct = JSON.parse(productsInsert.boundValues[0])[0];
  assert.notEqual(restoredProduct.image_key, imageKey);
  assert.deepEqual([...images.objects.get(restoredProduct.image_key).bytes], [...imageBytes]);
  assert.deepEqual([...images.objects.keys()], [restoredProduct.image_key]);

  images.objects.set('backup-uploads/expired/0.part', {
    bytes: strToU8('expired'),
    uploaded: new Date(Date.now() - 25 * 60 * 60 * 1000),
  });
  const incompleteUpload = await (await start()).json();
  assert.equal(images.objects.has('backup-uploads/expired/0.part'), false);
  const incomplete = await worker.fetch(new Request('https://api.example.workers.dev/api/admin/backup/import/complete', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ uploadId: incompleteUpload.uploadId, size: archive.byteLength, chunks: 1 }),
  }), env);
  assert.equal(incomplete.status, 400);
  assert.equal(env.DB.batchLength, 9);
  assert.deepEqual([...images.objects.keys()], [restoredProduct.image_key]);
});

test('empty catalogs can be initialized with products and categories', async () => {
  const env = createEnv();
  const token = await login(env);
  const response = await worker.fetch(new Request('https://api.example.workers.dev/api/admin/seed', {
    method: 'POST',
    headers: {
      Origin: origin,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      categories: [{ id: 'bolos', nome: 'Bolos', icone: 'cake', cor: '#688048' }],
      products: [{ nome: 'Bolo de Cenoura', categoria: 'bolos', preco: 0 }],
    }),
  }), env);

  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { ok: true, imported: 1, alreadyImported: false });
  assert.equal(env.DB.batchLength, 3);
});

test('priced catalog seed runs only once on a partially populated database', async () => {
  const env = createEnv({ DB: new MockDatabase(0, { products: 1, categories: 1 }) });
  const token = await login(env);
  const request = () => worker.fetch(new Request('https://api.example.workers.dev/api/admin/seed', {
      method: 'POST',
      headers: {
        Origin: origin,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        categories: [{ id: 'bolos', nome: 'Bolos' }],
        products: [{ nome: 'Bolo de Cenoura', categoria: 'bolos', preco: 0 }],
      }),
    }), env);

  const imported = await request();
  assert.equal(imported.status, 201);
  assert.deepEqual(await imported.json(), { ok: true, imported: 1, alreadyImported: false });
  const repeated = await request();
  assert.equal(repeated.status, 200);
  assert.deepEqual(await repeated.json(), { ok: true, imported: 0, alreadyImported: true });
  assert.equal(env.DB.batchLength, 3);
});

test('catalog seed rejects products without a price', async () => {
  const env = createEnv();
  const token = await login(env);
  const response = await worker.fetch(new Request('https://api.example.workers.dev/api/admin/seed', {
    method: 'POST',
    headers: {
      Origin: origin,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      categories: [{ id: 'bolos', nome: 'Bolos' }],
      products: [{ nome: 'Bolo de Cenoura', categoria: 'bolos' }],
    }),
  }), env);

  assert.equal(response.status, 400);
  assert.equal(env.DB.batchLength, 0);
});

test('unit settings update WhatsApp and links while validating HTTPS URLs', async () => {
  const env = createEnv();
  env.DB.units.push({
    id: 'store-1',
    name: 'Minha loja',
    slug: 'minha-loja',
    whatsapp: '',
  });
  const token = await login(env);
  const update = (settings) => worker.fetch(new Request('https://api.example.workers.dev/api/admin/units/store-1', {
    method: 'PUT',
    headers: {
      Origin: origin,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(settings),
  }), env);

  const invalid = await update({ whatsapp: '123' });
  assert.equal(invalid.status, 400);
  const nonNumeric = await update({ whatsapp: 'número inválido' });
  assert.equal(nonNumeric.status, 400);
  const invalidUrl = await update({ whatsapp: '', locationUrl: 'http://maps.example' });
  assert.equal(invalidUrl.status, 400);
  const invalidCustomLink = await update({
    whatsapp: '',
    customLinks: [{ title: 'Cardápio', url: 'http://menu.example', icon: 'book-open' }],
  });
  assert.equal(invalidCustomLink.status, 400);
  const valid = await update({
    whatsapp: '(41) 99999-1234',
    locationUrl: 'https://maps.example/agua-verde',
    instagramUrl: 'https://instagram.com/agua.verde',
    delivery99Url: 'https://99app.com/agua-verde',
    ifoodUrl: 'https://ifood.com.br/agua-verde',
    yoogaUrl: 'https://saibamais.yooga.com.br/',
    facebookUrl: 'https://facebook.com/agua.verde',
    customLinks: [{ title: 'Reservar', url: 'https://example.com/reservar', icon: 'calendar-days' }],
  });
  assert.equal(valid.status, 200);
  assert.deepEqual(env.DB.lastBindings, [
    '5541999991234',
    'https://maps.example/agua-verde',
    'https://instagram.com/agua.verde',
    'https://99app.com/agua-verde',
    'https://ifood.com.br/agua-verde',
    'https://saibamais.yooga.com.br/',
    'https://facebook.com/agua.verde',
    JSON.stringify([{ title: 'Reservar', url: 'https://example.com/reservar', icon: 'calendar-days' }]),
    'store-1',
  ]);
  env.DB.units[0].custom_links = env.DB.lastBindings.at(-2);
  const menu = await worker.fetch(new Request('https://api.example.workers.dev/api/menu', {
    headers: { Origin: origin },
  }), env);
  assert.deepEqual((await menu.json()).units[0].customLinks, [
    { title: 'Reservar', url: 'https://example.com/reservar', icon: 'calendar-days' },
  ]);
});

test('products require a non-negative price and accept zero', async () => {
  const env = createEnv();
  const token = await login(env);
  const createProduct = (product) => worker.fetch(new Request('https://api.example.workers.dev/api/admin/products', {
    method: 'POST',
    headers: {
      Origin: origin,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(product),
  }), env);
  const baseProduct = { nome: 'Bolo de Cenoura', categoria: 'bolos', descricao: '' };

  const missingPrice = await createProduct(baseProduct);
  assert.equal(missingPrice.status, 400);
  const negativePrice = await createProduct({ ...baseProduct, preco: -1 });
  assert.equal(negativePrice.status, 400);
  const zeroPrice = await createProduct({ ...baseProduct, preco: 0 });
  assert.equal(zeroPrice.status, 201);
  assert.equal(env.DB.lastBindings[5], 0);
});

test('authenticated image uploads are stored in R2 and return a public URL', async () => {
  const storedKeys = [];
  const env = createEnv({
    IMAGES: {
      async get() { return null; },
      async put(key) { storedKeys.push(key); },
      async delete() {},
    },
  });
  const token = await login(env);
  const uploadImage = (image) => {
    const form = new FormData();
    form.set('image', image);
    return worker.fetch(new Request('https://api.example.workers.dev/api/admin/upload', {
      method: 'POST',
      headers: { Origin: origin, Authorization: `Bearer ${token}` },
      body: form,
    }), env, { waitUntil() {} });
  };
  const originalImage = await uploadImage(new File(['jpeg-bytes'], 'bolo.jpg', { type: 'image/jpeg' }));
  assert.equal(originalImage.status, 400);
  assert.deepEqual(storedKeys, []);

  const response = await uploadImage(new File(['image-bytes'], 'bolo.webp', { type: 'image/webp' }));
  const result = await response.json();

  assert.equal(response.status, 201);
  assert.match(result.imageKey, /^products\/[a-f0-9-]+\.webp$/);
  assert.match(result.imageUrl, /^https:\/\/api\.example\.workers\.dev\/media\/[a-f0-9-]+\.webp$/);
  assert.deepEqual(storedKeys, [result.imageKey]);
});

test('public media requests read the matching object from R2', async () => {
  const imageName = '00000000-0000-4000-8000-000000000001.webp';
  const env = createEnv({
    IMAGES: {
      async get(key) {
        assert.equal(key, `products/${imageName}`);
        return { httpMetadata: { contentType: 'image/webp' }, body: 'image-bytes' };
      },
      async put() {},
      async delete() {},
    },
  });
  const response = await worker.fetch(new Request(`https://api.example.workers.dev/media/${imageName}`), env, {
    waitUntil() {},
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Type'), 'image/webp');
  assert.equal(await response.text(), 'image-bytes');
});
