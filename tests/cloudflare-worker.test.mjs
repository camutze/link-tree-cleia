import test from 'node:test';
import assert from 'node:assert/strict';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import worker from '../cloudflare/worker.mjs';

class MockDatabase {
  constructor(recentLoginAttempts = 0) {
    this.recentLoginAttempts = recentLoginAttempts;
    this.batchLength = 0;
    this.units = [];
    this.categories = [];
    this.products = [];
    this.orders = [];
    this.orderRateLimits = [];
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
        if (query.includes('FROM orders') && query.includes('JOIN units')) {
          const history = query.includes("orders.status IN ('approved'");
          return {
            results: database.orders
              .filter((order) => history ? order.status !== 'pending' : order.status === 'pending')
              .sort((left, right) => right.created_at - left.created_at || right.id.localeCompare(left.id))
              .slice(0, 100)
              .map((order) => ({
                ...order,
                unit_name: database.units.find((unit) => unit.id === order.unit_id)?.name || '',
              })),
          };
        }
        if (query.includes('FROM orders')) return { results: database.orders };
        if (query.includes('FROM admin_settings')) return { results: database.settings };
        return { results: [] };
      },
      async first() {
        if (query.includes('FROM units WHERE slug = ?')) {
          return database.units.find((unit) => unit.slug === values[0]) || null;
        }
        if (query.includes('FROM units WHERE id = ?')) {
          return database.units.find((unit) => unit.id === values[0]) || null;
        }
        if (query.includes('FROM orders JOIN units') && query.includes('WHERE orders.id = ?')) {
          const order = database.orders.find((item) => item.id === values[0]);
          const unit = order && database.units.find((item) => item.id === order.unit_id);
          return order && unit ? { ...order, unit_name: unit.name } : null;
        }
        if (query.includes('FROM orders WHERE id = ?')) {
          const order = database.orders.find((item) => item.id === values[0]);
          return order ? {
            id: order.id,
            fulfillment: order.fulfillment,
            status: order.status,
            subtotal_cents: order.subtotal_cents,
          } : null;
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
        if (query.includes('order_rate_limits')) {
          const cutoff = values[1];
          return {
            count: database.orderRateLimits.filter((attempt) =>
              attempt.ip_hash === values[0] && attempt.attempted_at > cutoff).length,
          };
        }
        if (query.includes('FROM admin_google_account')) return database.linkedGoogleAdmin;
        return null;
      },
      async run() {
        database.lastBindings = values;
        if (query.startsWith('UPDATE products SET available = ? WHERE id = ?')) {
          const product = database.products.find((item) => item.id === values[1]);
          if (!product) return { meta: { changes: 0 } };
          product.available = values[0];
          return { meta: { changes: 1 } };
        }
        if (query.startsWith('UPDATE units SET whatsapp = ?')) {
          const unit = database.units.find((item) => item.id === values.at(-1));
          if (!unit) return { meta: { changes: 0 } };
          [
            'whatsapp', 'location_url', 'instagram_url', 'delivery99_url', 'ifood_url',
            'yooga_url', 'facebook_url',
          ].forEach((field, index) => {
            if (values[index + 1] !== null) unit[field] = values[index + 1];
          });
          if (values[7] !== null) unit.custom_links = values[7];
          if (values[8] !== null) unit.delivery_origin_address = values[8];
          return { meta: { changes: 1 } };
        }
        if (query.startsWith('INSERT INTO orders')) {
          database.orders.push({
            id: values[0],
            unit_id: values[1],
            customer_name: values[2],
            customer_phone: values[3],
            items: values[4],
            notes: values[5],
            fulfillment: values[6],
            delivery_address: values[7],
            subtotal_cents: values[8],
            status: 'pending',
            payment_status: 'pending',
            created_at: values[9],
            status_updated_at: values[10],
          });
          return { meta: { changes: 1 } };
        }
        if (query.startsWith('UPDATE orders SET status =')) {
          const isApproval = query.includes("status = 'approved'");
          const isRejection = query.includes("status = 'rejected'");
          const orderId = isApproval ? values[2] : values[1];
          const order = database.orders.find((item) => item.id === orderId);
          const allowed = isApproval || isRejection
            ? order?.status === 'pending'
            : ['pending', 'approved'].includes(order?.status);
          if (!allowed) return { meta: { changes: 0 } };
          order.status = isApproval ? 'approved' : isRejection ? 'rejected' : 'cancelled';
          order.status_updated_at = isApproval ? values[1] : values[0];
          if (isApproval) order.delivery_fee_cents = values[0];
          return { meta: { changes: 1 } };
        }
        if (query.startsWith('DELETE FROM order_rate_limits')) {
          database.orderRateLimits = database.orderRateLimits.filter((attempt) => attempt.attempted_at >= values[0]);
          return { meta: { changes: 1 } };
        }
        if (query.startsWith('INSERT INTO order_rate_limits')) {
          database.orderRateLimits.push({ ip_hash: values[0], attempted_at: values[1] });
          return { meta: { changes: 1 } };
        }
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

function makeOrderRecord({
  id = crypto.randomUUID(),
  status = 'pending',
  fulfillment = 'delivery',
  createdAt = Date.now(),
} = {}) {
  return {
    id,
    unit_id: 'store-1',
    customer_name: 'Cliente',
    customer_phone: '5541999991234',
    items: JSON.stringify([{ productId: 'cake-1', name: 'Bolo', quantity: 2, unitPriceCents: 2500, lineTotalCents: 5000 }]),
    notes: 'Sem cobertura',
    fulfillment,
    delivery_address: fulfillment === 'delivery' ? 'Rua das Flores, 123' : '',
    subtotal_cents: 5000,
    delivery_fee_cents: null,
    status,
    payment_status: 'pending',
    created_at: createdAt,
    status_updated_at: createdAt,
  };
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
    delivery_origin_address: '',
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

test('paid Maps config and quote endpoints are no longer available', async () => {
  const config = await worker.fetch(new Request('https://api.example.workers.dev/api/maps/config', {
    headers: { Origin: origin },
  }), createEnv());
  const quote = await worker.fetch(new Request('https://api.example.workers.dev/api/shipping/quote', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ unitId: 'store-1', placeId: 'unused' }),
  }), createEnv());
  assert.equal(config.status, 404);
  assert.equal(quote.status, 404);
});

test('pickup orders can be registered without a customer phone number', async () => {
  const env = createEnv();
  env.DB.units.push({ id: 'store-1', name: 'Loja', whatsapp: '5541999991234' });
  env.DB.products.push({ id: 'cake-1', name: 'Bolo', price_cents: 2500, available: 1 });
  const response = await worker.fetch(new Request('https://api.example.workers.dev/api/orders', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      unitId: 'store-1',
      customerName: 'Cliente',
      fulfillment: 'pickup',
      items: [{ productId: 'cake-1', quantity: 2 }],
    }),
  }), env);
  assert.equal(response.status, 201);
  const order = await response.json();
  assert.equal(order.customerPhone, '');
  assert.equal(order.routeUrl, '');
  assert.equal(order.subtotalCents, 5000);
  assert.equal(order.status, 'pending');
  assert.equal(env.DB.orders[0].customer_phone, '');
});

test('delivery orders require an address and configured origin, then return a free Maps route link', async () => {
  const env = createEnv();
  const unit = { id: 'store-1', name: 'Loja', whatsapp: '5541999991234' };
  env.DB.units.push(unit);
  env.DB.products.push({ id: 'cake-1', name: 'Bolo', price_cents: 1200, available: 1 });
  const submit = (body) => worker.fetch(new Request('https://api.example.workers.dev/api/orders', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      unitId: 'store-1',
      customerName: 'Cliente',
      fulfillment: 'delivery',
      items: [{ productId: 'cake-1', quantity: 2 }],
      ...body,
    }),
  }), env);

  const missingAddress = await submit({});
  assert.equal(missingAddress.status, 400);
  const missingOrigin = await submit({ address: 'Rua das Flores, Curitiba' });
  assert.equal(missingOrigin.status, 409);
  unit.delivery_origin_address = 'Rua de origem, Curitiba';
  const response = await submit({
    address: 'Rua das Flores, Curitiba',
    addressDetails: '123, casa 2',
    notes: 'Sem cobertura',
    subtotalCents: 1,
  });
  assert.equal(response.status, 201);
  const order = await response.json();
  assert.equal(order.subtotalCents, 2400);
  assert.equal(order.customerPhone, '');
  assert.equal(order.deliveryAddress, 'Rua das Flores, Curitiba, 123, casa 2');
  assert.equal(order.status, 'pending');
  assert.equal('deliveryFeeCents' in order, false);
  assert.equal('routeDistanceMeters' in order, false);
  assert.equal(env.DB.orders.length, 1);
  assert.equal(env.DB.orders[0].delivery_address, order.deliveryAddress);
  assert.equal(JSON.parse(env.DB.orders[0].items)[0].lineTotalCents, 2400);

  const route = new URL(order.routeUrl);
  assert.equal(route.origin, 'https://www.google.com');
  assert.equal(route.pathname, '/maps/dir/');
  assert.equal(route.searchParams.get('api'), '1');
  assert.equal(route.searchParams.get('origin'), unit.delivery_origin_address);
  assert.equal(route.searchParams.get('destination'), order.deliveryAddress);
  assert.equal(route.searchParams.get('travelmode'), 'driving');
});

test('invalid optional phone numbers are rejected', async () => {
  const env = createEnv();
  env.DB.units.push({ id: 'store-1', name: 'Loja', whatsapp: '5541999991234' });
  env.DB.products.push({ id: 'cake-1', name: 'Bolo', price_cents: 2500, available: 1 });
  const response = await worker.fetch(new Request('https://api.example.workers.dev/api/orders', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      unitId: 'store-1',
      customerName: 'Cliente',
      customerPhone: 'telefone inválido',
      fulfillment: 'pickup',
      items: [{ productId: 'cake-1', quantity: 1 }],
    }),
  }), env);
  assert.equal(response.status, 400);
  assert.equal(env.DB.orders.length, 0);
});

test('order registration is rate limited without calling Maps APIs', async () => {
  const env = createEnv();
  env.DB.units.push({ id: 'store-1', name: 'Loja', whatsapp: '5541999991234' });
  env.DB.products.push({ id: 'cake-1', name: 'Bolo', price_cents: 2500, available: 1 });
  const submit = () => worker.fetch(new Request('https://api.example.workers.dev/api/orders', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      unitId: 'store-1',
      customerName: 'Cliente',
      fulfillment: 'pickup',
      items: [{ productId: 'cake-1', quantity: 1 }],
    }),
  }), env);
  for (let attempt = 0; attempt < 30; attempt += 1) {
    assert.equal((await submit()).status, 201);
  }
  const limited = await submit();
  assert.equal(limited.status, 429);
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

test('admin orders list is authenticated and separates pending orders from history', async () => {
  const env = createEnv();
  env.DB.units.push({ id: 'store-1', name: 'Loja' });
  env.DB.orders.push(
    makeOrderRecord({ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', createdAt: 100 }),
    makeOrderRecord({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', status: 'approved', createdAt: 200 }),
  );
  const unauthorized = await worker.fetch(new Request('https://api.example.workers.dev/api/admin/orders?view=pending', {
    headers: { Origin: origin },
  }), env);
  assert.equal(unauthorized.status, 401);

  const token = await login(env);
  const requestOrders = (view) => worker.fetch(new Request(
    `https://api.example.workers.dev/api/admin/orders?view=${view}`,
    { headers: { Origin: origin, Authorization: `Bearer ${token}` } },
  ), env);
  const pending = await requestOrders('pending');
  assert.equal(pending.status, 200);
  const pendingBody = await pending.json();
  assert.equal(pendingBody.orders.length, 1);
  assert.equal(pendingBody.orders[0].customerName, 'Cliente');
  assert.equal(pendingBody.orders[0].unitName, 'Loja');
  assert.equal(pendingBody.orders[0].items[0].lineTotalCents, 5000);

  const history = await requestOrders('history');
  assert.equal(history.status, 200);
  assert.deepEqual((await history.json()).orders.map((order) => order.status), ['approved']);
  assert.equal((await requestOrders('invalid')).status, 400);
});

test('admin approval requires a human-specified delivery fee and stores the approved amount', async () => {
  const env = createEnv();
  env.DB.units.push({ id: 'store-1', name: 'Loja' });
  const deliveryOrder = makeOrderRecord({ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' });
  const pickupOrder = makeOrderRecord({
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    fulfillment: 'pickup',
  });
  const freeDeliveryOrder = makeOrderRecord({ id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' });
  env.DB.orders.push(deliveryOrder, pickupOrder, freeDeliveryOrder);
  const token = await login(env);
  const approve = (id, body) => worker.fetch(new Request(
    `https://api.example.workers.dev/api/admin/orders/${id}/approve`,
    {
      method: 'POST',
      headers: { Origin: origin, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  ), env);

  assert.equal((await approve(deliveryOrder.id, {})).status, 400);
  const invalidFee = await approve(deliveryOrder.id, { deliveryFeeCents: -1 });
  assert.equal(invalidFee.status, 400);
  const unsafeTotal = await approve(deliveryOrder.id, { deliveryFeeCents: Number.MAX_SAFE_INTEGER });
  assert.equal(unsafeTotal.status, 400);
  const approved = await approve(deliveryOrder.id, { deliveryFeeCents: 875 });
  assert.equal(approved.status, 200);
  assert.equal(deliveryOrder.status, 'approved');
  assert.equal(deliveryOrder.delivery_fee_cents, 875);
  assert.ok(deliveryOrder.status_updated_at >= deliveryOrder.created_at);
  assert.equal((await approve(deliveryOrder.id, { deliveryFeeCents: 875 })).status, 409);

  assert.equal((await approve(pickupOrder.id, { deliveryFeeCents: 0 })).status, 400);
  assert.equal((await approve(pickupOrder.id, {})).status, 200);
  assert.equal(pickupOrder.delivery_fee_cents, null);
  assert.equal((await approve(freeDeliveryOrder.id, { deliveryFeeCents: 0 })).status, 200);
  assert.equal(freeDeliveryOrder.delivery_fee_cents, 0);
});

test('admin can reject pending orders and cancel active orders only', async () => {
  const env = createEnv();
  env.DB.units.push({ id: 'store-1', name: 'Loja' });
  const pending = makeOrderRecord({ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' });
  const approved = makeOrderRecord({
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    status: 'approved',
  });
  const rejected = makeOrderRecord({
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    status: 'rejected',
  });
  env.DB.orders.push(pending, approved, rejected);
  const token = await login(env);
  const action = (id, name) => worker.fetch(new Request(
    `https://api.example.workers.dev/api/admin/orders/${id}/${name}`,
    {
      method: 'POST',
      headers: { Origin: origin, Authorization: `Bearer ${token}` },
    },
  ), env);

  const rejectedResponse = await action(pending.id, 'reject');
  assert.equal(rejectedResponse.status, 200);
  assert.equal(pending.status, 'rejected');
  assert.equal((await action(pending.id, 'approve')).status, 409);

  const cancelledResponse = await action(approved.id, 'cancel');
  assert.equal(cancelledResponse.status, 200);
  assert.equal(approved.status, 'cancelled');
  assert.equal((await action(rejected.id, 'cancel')).status, 409);
  assert.equal((await action('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'reject')).status, 404);
});

test('approved orders get an expiring signed PDF link that rejects tampering', async () => {
  const env = createEnv();
  env.DB.units.push({ id: 'store-1', name: 'Loja Centro' });
  const approved = makeOrderRecord({ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', status: 'approved' });
  approved.delivery_fee_cents = 875;
  const pending = makeOrderRecord({ id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' });
  env.DB.orders.push(approved, pending);
  const requestLink = (id, token) => worker.fetch(new Request(
    `https://api.example.workers.dev/api/admin/orders/${id}/receipt-link`,
    { method: 'POST', headers: { Origin: origin, ...(token ? { Authorization: `Bearer ${token}` } : {}) } },
  ), env);
  const openPdf = (url) => worker.fetch(new Request(url), env);

  assert.equal((await requestLink(approved.id)).status, 401);
  const token = await login(env);
  assert.equal((await requestLink(pending.id, token)).status, 409);
  assert.equal((await requestLink('cccccccc-cccc-4ccc-8ccc-cccccccccccc', token)).status, 404);

  const before = Date.now();
  const response = await requestLink(approved.id, token);
  assert.equal(response.status, 201);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store, max-age=0');
  const { url, expiresAt } = await response.json();
  const receiptUrl = new URL(url);
  assert.equal(receiptUrl.pathname, `/api/order-receipts/${approved.id}.pdf`);
  assert.ok(expiresAt >= before + 7 * 24 * 60 * 60 * 1000 && expiresAt <= Date.now() + 7 * 24 * 60 * 60 * 1000);

  const pdf = await openPdf(url);
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get('Content-Type'), 'application/pdf');
  assert.equal(pdf.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  const body = new TextDecoder('latin1').decode(await pdf.arrayBuffer());
  assert.ok(body.startsWith('%PDF-1.4'));
  assert.ok(body.trimEnd().endsWith('%%EOF'));
  assert.match(body, /\/MediaBox \[0 0 226\.77 /);

  // Token de outro pedido, token adulterado e segredo diferente são rejeitados.
  const otherOrderUrl = new URL(url);
  otherOrderUrl.pathname = `/api/order-receipts/${pending.id}.pdf`;
  assert.equal((await openPdf(otherOrderUrl)).status, 404);
  const tampered = new URL(url);
  tampered.searchParams.set('token', `${tampered.searchParams.get('token')}x`);
  assert.equal((await openPdf(tampered)).status, 404);
  assert.equal((await openPdf(new URL(`/api/order-receipts/${approved.id}.pdf`, url))).status, 404);
  const otherSecretEnv = createEnv({ SESSION_SECRET: 'another-secret-with-enough-entropy-654321' });
  otherSecretEnv.DB = env.DB;
  assert.equal((await worker.fetch(new Request(url), otherSecretEnv)).status, 404);

  // Pedido cancelado depois de gerar o link deixa de ter PDF.
  approved.status = 'cancelled';
  assert.equal((await openPdf(url)).status, 410);
});

test('expired PDF links answer 410', async (t) => {
  const env = createEnv();
  env.DB.units.push({ id: 'store-1', name: 'Loja' });
  const approved = makeOrderRecord({ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', status: 'approved' });
  env.DB.orders.push(approved);
  const token = await login(env);
  const response = await worker.fetch(new Request(
    `https://api.example.workers.dev/api/admin/orders/${approved.id}/receipt-link`,
    { method: 'POST', headers: { Origin: origin, Authorization: `Bearer ${token}` } },
  ), env);
  const { url, expiresAt } = await response.json();
  t.mock.method(Date, 'now', () => expiresAt + 1);
  assert.equal((await worker.fetch(new Request(url), env)).status, 410);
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
  env.DB.orders.push({
    id: 'existing-order',
    unit_id: 'existing',
    customer_name: 'Cliente',
    customer_phone: '5541999991234',
    items: JSON.stringify([{
      productId: 'existing-product',
      name: 'Old product',
      quantity: 1,
      unitPriceCents: 5000,
      lineTotalCents: 5000,
    }]),
    notes: '',
    fulfillment: 'pickup',
    delivery_address: '',
    subtotal_cents: 5000,
    status: 'pending',
    payment_status: 'pending',
    created_at: Date.now(),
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
  assert.equal(exportedBackup.tables.orders[0].id, 'existing-order');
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
      orders: [{
        id: 'new-order',
        unit_id: 'new-store-id',
        customer_name: 'Cliente',
        customer_phone: '',
        items: JSON.stringify([{
          productId: 'product-1',
          name: 'Bolo de Cenoura',
          quantity: 1,
          unitPriceCents: 5000,
          lineTotalCents: 5000,
        }]),
        notes: '',
        fulfillment: 'pickup',
        delivery_address: '',
        subtotal_cents: 5000,
        status: 'pending',
        payment_status: 'pending',
        created_at: Date.now(),
      }],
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
  assert.deepEqual((await imported.json()).imported, { units: 1, categories: 1, products: 1, orders: 1, images: 0 });
  assert.deepEqual(env.DB.batchQueries.slice(0, 6), [
    'DELETE FROM orders',
    'DELETE FROM products',
    'DELETE FROM categories',
    'DELETE FROM units',
    'DELETE FROM admin_settings',
    'DELETE FROM login_attempts',
  ]);
  assert.equal(env.DB.batchLength, 11);
  assert.equal(JSON.parse(env.DB.batchStatements[6].boundValues[0])[0].slug, 'nova-loja');
  assert.equal(JSON.parse(env.DB.batchStatements[8].boundValues[0])[0].name, 'Bolo de Cenoura');
  assert.equal(JSON.parse(env.DB.batchStatements[10].boundValues[0])[0].customer_phone, '');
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
  assert.deepEqual((await imported.json()).imported, { units: 1, categories: 1, products: 1, orders: 0, images: 1 });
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
  assert.deepEqual((await completed.json()).imported, { units: 1, categories: 1, products: 1, orders: 0, images: 1 });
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
  assert.equal(env.DB.batchLength, 11);
  assert.deepEqual([...images.objects.keys()], [restoredProduct.image_key]);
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
  const invalidDeliveryOrigin = await update({
    whatsapp: '',
    deliveryOriginAddress: 'a'.repeat(301),
  });
  assert.equal(invalidDeliveryOrigin.status, 400);
  const valid = await update({
    whatsapp: '(41) 99999-1234',
    locationUrl: 'https://maps.example/agua-verde',
    instagramUrl: 'https://instagram.com/agua.verde',
    delivery99Url: 'https://99app.com/agua-verde',
    ifoodUrl: 'https://ifood.com.br/agua-verde',
    yoogaUrl: 'https://saibamais.yooga.com.br/',
    facebookUrl: 'https://facebook.com/agua.verde',
    customLinks: [{ title: 'Reservar', url: 'https://example.com/reservar', icon: 'calendar-days' }],
    deliveryOriginAddress: 'Rua de origem, Curitiba',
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
    'Rua de origem, Curitiba',
    'store-1',
  ]);
  const menu = await worker.fetch(new Request('https://api.example.workers.dev/api/menu', {
    headers: { Origin: origin },
  }), env);
  const menuData = await menu.json();
  assert.deepEqual(menuData.units[0].customLinks, [
    { title: 'Reservar', url: 'https://example.com/reservar', icon: 'calendar-days' },
  ]);
  assert.equal(menuData.units[0].deliveryEnabled, true);
  assert.equal('deliveryOriginAddress' in menuData.units[0], false);
  const privateSettings = await worker.fetch(new Request('https://api.example.workers.dev/api/admin/units', {
    headers: { Origin: origin, Authorization: `Bearer ${token}` },
  }), env);
  assert.equal(privateSettings.status, 200);
  assert.equal((await privateSettings.json()).units[0].delivery_origin_address, 'Rua de origem, Curitiba');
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

test('product availability can only be toggled by an admin with a boolean value', async () => {
  const env = createEnv();
  const product = {
    id: '00000000-0000-4000-8000-000000000001',
    category_id: 'bolos',
    name: 'Bolo de Cenoura',
    description: 'Receita da casa',
    available: 1,
  };
  env.DB.products.push(product);
  const path = `https://api.example.workers.dev/api/admin/products/${product.id}/availability`;
  const request = (body, token) => worker.fetch(new Request(path, {
    method: 'PATCH',
    headers: {
      Origin: origin,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  }), env);

  const unauthenticated = await request({ available: false });
  assert.equal(unauthenticated.status, 401);

  const token = await login(env);
  const invalid = await request({ available: 'false' }, token);
  assert.equal(invalid.status, 400);
  assert.equal(product.available, 1);

  const notFound = await worker.fetch(new Request(
    'https://api.example.workers.dev/api/admin/products/00000000-0000-4000-8000-000000000002/availability',
    {
      method: 'PATCH',
      headers: { Origin: origin, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ available: false }),
    },
  ), env);
  assert.equal(notFound.status, 404);

  const updated = await request({ available: false }, token);
  assert.equal(updated.status, 200);
  assert.deepEqual(await updated.json(), { ok: true, available: false });
  assert.equal(product.available, 0);
  assert.equal(product.name, 'Bolo de Cenoura');
  assert.equal(product.description, 'Receita da casa');
  assert.deepEqual(env.DB.lastBindings, [0, product.id]);

  const options = await worker.fetch(new Request(path, {
    method: 'OPTIONS',
    headers: { Origin: origin },
  }), env);
  assert.match(options.headers.get('Access-Control-Allow-Methods'), /\bPATCH\b/);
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
