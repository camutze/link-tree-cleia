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
    this.adminCredential = null;
    this.recoveryTokens = new Map();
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
        if (query.includes('FROM admin_recovery_tokens')) {
          return { results: [...database.recoveryTokens.values()] };
        }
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
        if (query.includes('FROM admin_credentials')) return database.adminCredential;
        if (query.includes('FROM admin_recovery_tokens')) return database.recoveryTokens.get(values[0]) || null;
        if (query.includes('admin_settings')) return database.defaultSeeded ? { value: '1' } : null;
        if (query.includes('AS products')) return database.catalogCounts;
        return null;
      },
      async run() {
        database.lastBindings = values;
        if (query.includes('INSERT INTO admin_credentials')) {
          database.adminCredential = {
            password_salt: values[0],
            password_hash: values[1],
            recovery_email: values[2],
            recovery_email_verified: 0,
            updated_at: values[3],
          };
        } else if (query.includes('INSERT INTO admin_recovery_tokens')) {
          database.recoveryTokens.set(values[0], {
            token_hash: values[0],
            purpose: values[1],
            expires_at: values[2],
            created_at: values[3],
          });
        } else if (query.includes('DELETE FROM admin_recovery_tokens')) {
          if (query.includes('WHERE purpose = ?')) {
            for (const [hash, token] of database.recoveryTokens) {
              if (token.purpose === values[0]) database.recoveryTokens.delete(hash);
            }
          } else if (query.includes('WHERE token_hash = ?')) {
            database.recoveryTokens.delete(values[0]);
          } else {
            database.recoveryTokens.clear();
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
      if (query.includes('UPDATE admin_credentials SET recovery_email_verified')) {
        const [updatedAt, tokenHash, now] = values;
        const token = this.recoveryTokens.get(tokenHash);
        if (this.adminCredential && token?.purpose === 'verify_email' && token.expires_at >= now) {
          this.adminCredential.recovery_email_verified = 1;
          this.adminCredential.updated_at = updatedAt;
          return { meta: { changes: 1 } };
        }
        return { meta: { changes: 0 } };
      }
      if (query.includes('UPDATE admin_credentials SET password_salt')) {
        const [salt, hash, updatedAt, tokenHash, now] = values;
        const token = this.recoveryTokens.get(tokenHash);
        if (this.adminCredential?.recovery_email_verified
          && token?.purpose === 'password_reset' && token.expires_at >= now) {
          Object.assign(this.adminCredential, {
            password_salt: salt,
            password_hash: hash,
            updated_at: updatedAt,
          });
          return { meta: { changes: 1 } };
        }
        return { meta: { changes: 0 } };
      }
      if (query.includes('DELETE FROM admin_recovery_tokens')) {
        if (query.includes('WHERE token_hash = ?')) this.recoveryTokens.delete(values[0]);
        else if (query.includes("WHERE purpose = 'password_reset'")) {
          for (const [hash, token] of this.recoveryTokens) {
            if (token.purpose === 'password_reset') this.recoveryTokens.delete(hash);
          }
        }
      }
      return { meta: { changes: 1 } };
    });
  }
}

function createEnv(overrides = {}) {
  return {
    DB: new MockDatabase(),
    IMAGES: { async get() { return null; }, async put() {}, async delete() {} },
    ASSETS: { async fetch(request) { return new Response(`asset:${new URL(request.url).pathname}`); } },
    ADMIN_USERNAME: 'admin',
    ADMIN_PASSWORD: 'correct horse battery staple',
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

async function login(env) {
  if (!env.DB.adminCredential) env.DB.adminCredential = await verifiedAdminCredentialFixture();
  const response = await worker.fetch(new Request('https://api.example.workers.dev/api/auth/login', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'correct horse battery staple' }),
  }), env);
  return (await response.json()).token;
}

let adminCredentialFixture;
async function verifiedAdminCredentialFixture() {
  if (!adminCredentialFixture) {
    adminCredentialFixture = (async () => {
      const salt = new Uint8Array(16).fill(1);
      const key = await crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode('correct horse battery staple'),
        'PBKDF2',
        false,
        ['deriveBits'],
      );
      const hash = new Uint8Array(await crypto.subtle.deriveBits({
        name: 'PBKDF2',
        hash: 'SHA-256',
        salt,
        iterations: 100_000,
      }, key, 256));
      return {
        password_salt: Buffer.from(salt).toString('base64url'),
        password_hash: Buffer.from(hash).toString('base64url'),
        recovery_email: 'admin@example.test',
        recovery_email_verified: 1,
        updated_at: Date.now(),
      };
    })();
  }
  return adminCredentialFixture;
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

test('valid login creates a token accepted by protected admin routes', async () => {
  const env = createEnv();
  const token = await login(env);

  assert.equal(typeof token, 'string');

  const session = await worker.fetch(new Request('https://api.example.workers.dev/api/admin/session', {
    headers: { Origin: origin, Authorization: `Bearer ${token}` },
  }), env);

  assert.equal(session.status, 200);
  assert.deepEqual(await session.json(), { username: 'admin', needsSetup: false });
});

test('first login forces password setup, email verification, and secure password recovery', async () => {
  const env = createEnv({
    RESEND_API_KEY: 'test-resend-key',
    RESEND_FROM_EMAIL: 'La Bolaria <noreply@example.test>',
  });
  const sentEmails = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    sentEmails.push(JSON.parse(options.body));
    return new Response(JSON.stringify({ id: `email-${sentEmails.length}` }), { status: 200 });
  };
  const post = (path, body, token) => worker.fetch(new Request(`https://api.example.workers.dev${path}`, {
    method: 'POST',
    headers: {
      Origin: origin,
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  }), env);

  try {
    const firstLogin = await post('/api/auth/login', {
      username: 'admin',
      password: 'correct horse battery staple',
    });
    const firstLoginResult = await firstLogin.json();
    assert.equal(firstLoginResult.needsSetup, true);

    const setup = await post('/api/admin/account/setup', {
      password: 'a-new-secure-password',
      confirmPassword: 'a-new-secure-password',
      recoveryEmail: 'owner@example.test',
      confirmRecoveryEmail: 'owner@example.test',
    }, firstLoginResult.token);
    assert.equal(setup.status, 200);
    assert.equal(sentEmails[0].to[0], 'owner@example.test');
    assert.match(sentEmails[0].html, /válido por 30 minutos/);

    const verificationUrl = new URL(sentEmails[0].html.match(/href="([^"]+)"/)[1]);
    const verified = await post('/api/auth/verify-recovery-email', {
      token: verificationUrl.searchParams.get('verifyRecovery'),
    });
    assert.equal(verified.status, 200);
    assert.equal(env.DB.adminCredential.recovery_email_verified, 1);

    const regularLogin = await post('/api/auth/login', {
      username: 'admin',
      password: 'a-new-secure-password',
    });
    const regularLoginResult = await regularLogin.json();
    assert.equal(regularLoginResult.needsSetup, false);

    const resetRequested = await post('/api/auth/request-password-reset', {});
    assert.equal(resetRequested.status, 200);
    assert.equal(sentEmails[1].to[0], 'owner@example.test');
    const resetUrl = new URL(sentEmails[1].html.match(/href="([^"]+)"/)[1]);
    const resetToken = resetUrl.searchParams.get('resetPassword');

    const reset = await post('/api/auth/reset-password', {
      token: resetToken,
      password: 'another-secure-password',
      confirmPassword: 'another-secure-password',
    });
    assert.equal(reset.status, 200);
    const replay = await post('/api/auth/reset-password', {
      token: resetToken,
      password: 'third-secure-password',
      confirmPassword: 'third-secure-password',
    });
    assert.equal(replay.status, 400);

    const staleSession = await worker.fetch(new Request('https://api.example.workers.dev/api/admin/session', {
      headers: { Origin: origin, Authorization: `Bearer ${regularLoginResult.token}` },
    }), env);
    assert.equal(staleSession.status, 401);

    const finalLogin = await post('/api/auth/login', {
      username: 'admin',
      password: 'another-secure-password',
    });
    assert.equal((await finalLogin.json()).needsSetup, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('invalid login is rejected', async () => {
  const response = await worker.fetch(new Request('https://api.example.workers.dev/api/auth/login', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'wrong-password' }),
  }), createEnv());

  assert.equal(response.status, 401);
});

test('admin/admin is only accepted on localhost and production requires a strong bootstrap secret', async () => {
  const env = createEnv({
    ADMIN_USERNAME: '',
    ADMIN_PASSWORD: '',
    ALLOWED_ORIGINS: `${origin},http://127.0.0.1:8787`,
  });
  const local = await worker.fetch(new Request('http://127.0.0.1:8787/api/auth/login', {
    method: 'POST',
    headers: { Origin: 'http://127.0.0.1:8787', 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin' }),
  }), env);
  assert.equal(local.status, 200);
  assert.equal((await local.json()).needsSetup, true);

  const production = await worker.fetch(new Request('https://api.example.workers.dev/api/auth/login', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin' }),
  }), env);
  assert.equal(production.status, 503);
});

test('login is throttled after repeated failed attempts', async () => {
  const response = await worker.fetch(new Request('https://api.example.workers.dev/api/auth/login', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'wrong-password' }),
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
