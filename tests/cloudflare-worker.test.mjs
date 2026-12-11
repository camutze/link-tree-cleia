import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/worker.mjs';

class MockDatabase {
  constructor(recentLoginAttempts = 0, catalogCounts = { products: 0, categories: 0 }) {
    this.recentLoginAttempts = recentLoginAttempts;
    this.catalogCounts = catalogCounts;
    this.batchLength = 0;
  }

  prepare(query) {
    const database = this;
    return {
      bind() {
        return this;
      },
      async all() {
        return { results: [] };
      },
      async first() {
        if (query.includes('login_attempts')) return { count: database.recentLoginAttempts };
        if (query.includes('AS products')) return database.catalogCounts;
        return null;
      },
      async run() {
        return { meta: { changes: 1 } };
      },
    };
  }

  async batch(statements) {
    this.batchLength = statements.length;
    return [];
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
  assert.deepEqual(await response.json(), { categories: [], products: [] });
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
  assert.deepEqual(await response.json(), { ok: true, imported: 1 });
  assert.equal(env.DB.batchLength, 2);
});

test('catalog initialization is rejected if the database is not empty', async () => {
  const env = createEnv({ DB: new MockDatabase(0, { products: 0, categories: 1 }) });
  const token = await login(env);
  const response = await worker.fetch(new Request('https://api.example.workers.dev/api/admin/seed', {
    method: 'POST',
    headers: {
      Origin: origin,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ categories: [], products: [] }),
  }), env);

  assert.equal(response.status, 409);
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
