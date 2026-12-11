import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/worker.mjs';

class MockDatabase {
  constructor(recentLoginAttempts = 0, catalogCounts = { products: 0, categories: 0 }, defaultSeeded = false) {
    this.recentLoginAttempts = recentLoginAttempts;
    this.catalogCounts = catalogCounts;
    this.defaultSeeded = defaultSeeded;
    this.batchLength = 0;
    this.units = [
      { id: 'hauer', name: 'Hauer', whatsapp: '5541984525572' },
      { id: 'agua-verde', name: 'Água Verde', whatsapp: '' },
    ];
    this.lastBindings = [];
  }

  prepare(query) {
    const database = this;
    let values = [];
    return {
      bind(...bindings) {
        values = bindings;
        return this;
      },
      async all() {
        if (query.includes('FROM units')) return { results: database.units };
        return { results: [] };
      },
      async first() {
        if (query.includes('login_attempts')) return { count: database.recentLoginAttempts };
        if (query.includes('admin_settings')) return database.defaultSeeded ? { value: '1' } : null;
        if (query.includes('AS products')) return database.catalogCounts;
        return null;
      },
      async run() {
        database.lastBindings = values;
        return { meta: { changes: 1 } };
      },
    };
  }

  async batch(statements) {
    this.batchLength = statements.length;
    this.defaultSeeded = true;
    return statements.map(() => ({ meta: { changes: 1 } }));
  }
}

function createEnv(overrides = {}) {
  return {
    DB: new MockDatabase(),
    IMAGES: { async get() { return null; }, async put() {}, async delete() {} },
    ADMIN_USERNAME: 'admin',
    ADMIN_PASSWORD: 'correct horse battery staple',
    SESSION_SECRET: 'test-secret-with-enough-entropy-123456',
    ALLOWED_ORIGINS: 'https://camutze.github.io',
    ...overrides,
  };
}

const origin = 'https://camutze.github.io';

async function login(env) {
  const response = await worker.fetch(new Request('https://api.example.workers.dev/api/auth/login', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'correct horse battery staple' }),
  }), env);
  return (await response.json()).token;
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
    units: [
      { id: 'hauer', nome: 'Hauer', whatsapp: '5541984525572' },
      { id: 'agua-verde', nome: 'Água Verde', whatsapp: '' },
    ],
  });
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
  assert.deepEqual(await session.json(), { username: 'admin' });
});

test('invalid login is rejected', async () => {
  const response = await worker.fetch(new Request('https://api.example.workers.dev/api/auth/login', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'wrong-password' }),
  }), createEnv());

  assert.equal(response.status, 401);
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
      products: [{ nome: 'Bolo de Cenoura', categoria: 'bolos' }],
    }),
  }), env);

  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { ok: true, imported: 1, alreadyImported: false });
  assert.equal(env.DB.batchLength, 3);
});

test('default catalog imports into a partially populated database only once', async () => {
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
        products: [{ nome: 'Bolo de Cenoura', categoria: 'bolos' }],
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

test('unit WhatsApp updates normalize local Brazilian numbers and reject invalid values', async () => {
  const env = createEnv();
  const token = await login(env);
  const update = (whatsapp) => worker.fetch(new Request('https://api.example.workers.dev/api/admin/units/agua-verde', {
    method: 'PUT',
    headers: {
      Origin: origin,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ whatsapp }),
  }), env);

  const invalid = await update('123');
  assert.equal(invalid.status, 400);
  const nonNumeric = await update('número inválido');
  assert.equal(nonNumeric.status, 400);
  const valid = await update('(41) 99999-1234');
  assert.equal(valid.status, 200);
  assert.deepEqual(env.DB.lastBindings, ['5541999991234', 'agua-verde']);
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
  const form = new FormData();
  form.set('image', new File(['image-bytes'], 'bolo.webp', { type: 'image/webp' }));
  const response = await worker.fetch(new Request('https://api.example.workers.dev/api/admin/upload', {
    method: 'POST',
    headers: { Origin: origin, Authorization: `Bearer ${token}` },
    body: form,
  }), env, { waitUntil() {} });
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
