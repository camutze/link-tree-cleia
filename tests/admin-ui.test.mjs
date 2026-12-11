import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function loadScript(file, globals = {}) {
  const context = vm.createContext({
    document: { addEventListener() {} },
    window: {},
    sessionStorage: { getItem: () => '', setItem() {}, removeItem() {} },
    ...globals,
  });
  vm.runInContext(readFileSync(new URL(file, import.meta.url), 'utf8'), context);
  return context;
}

test('saving a store uses the submitted form from the delegated submit event', async () => {
  class TestForm {
    constructor() {
      this.dataset = { unitForm: 'store-1' };
      const values = {
        whatsapp: '5541999999999',
        locationUrl: '',
        instagramUrl: '',
        delivery99Url: '',
        ifoodUrl: '',
        yoogaUrl: '',
        facebookUrl: '',
      };
      this.elements = {
        namedItem: (name) => ({ value: values[name] }),
      };
      this.querySelectorAll = () => [{
        querySelector(selector) {
          return {
            '[data-custom-link-title]': { value: 'Reservar' },
            '[data-custom-link-url]': { value: 'https://example.test/reservar' },
            '[data-custom-link-icon]': { value: 'calendar-days' },
          }[selector];
        },
      }];
    }
  }
  const calls = [];
  const context = loadScript('../script/admin.js', {
    HTMLFormElement: TestForm,
    window: { LABOLARIA_API_URL: 'https://api.example.test', location: { origin: 'https://admin.example.test' } },
  });
  context.adminRequest = async (...args) => { calls.push(args); };
  context.refreshMenu = async () => {};
  context.showFeedback = () => {};
  vm.runInContext("adminState.units = [{ id: 'store-1', nome: 'Loja teste' }]", context);

  const form = new TestForm();
  let prevented = false;
  await context.saveUnit({
    target: form,
    currentTarget: {},
    preventDefault() { prevented = true; },
  });

  assert.equal(prevented, true);
  assert.equal(calls[0][0], '/api/admin/units/store-1');
  assert.equal(calls[0][1].method, 'PUT');
  assert.deepEqual(JSON.parse(calls[0][1].body), {
    whatsapp: '5541999999999',
    locationUrl: '',
    instagramUrl: '',
    delivery99Url: '',
    ifoodUrl: '',
    yoogaUrl: '',
    facebookUrl: '',
    customLinks: [{ title: 'Reservar', url: 'https://example.test/reservar', icon: 'calendar-days' }],
  });
});

test('admin page exposes only Google sign-in and no password recovery form', () => {
  const html = readFileSync(new URL('../pages/admin.html', import.meta.url), 'utf8');
  const script = readFileSync(new URL('../script/admin.js', import.meta.url), 'utf8');

  assert.match(html, /id="google-signin-button"/);
  assert.doesNotMatch(html, /type="password"|id="login-form"|password-recovery-form|account-setup-form/);
  assert.match(script, /accounts\.google\.com\/gsi\/client/);
  assert.match(script, /\/api\/auth\/google/);
});

test('Linktree renders only links with a non-empty URL', () => {
  const container = { children: [], replaceChildren(fragment) { this.children = fragment.children; } };
  const createElement = (tagName) => ({
    tagName,
    className: '',
    style: { setProperty() {}, animationDelay: '' },
    setAttribute() {},
    set innerHTML(value) { this.html = value; },
    get innerHTML() {
      return this.html ?? String(this.textContent || '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;');
    },
  });
  const document = {
    addEventListener() {},
    getElementById: () => container,
    createElement,
    createDocumentFragment: () => ({
      children: [],
      appendChild(element) { this.children.push(element); },
    }),
  };
  const context = loadScript('../script/links.js', { document });

  context.renderLinks([
    { title: 'Vazio', url: '' },
    { title: 'Espaços', url: '   ' },
  ]);
  assert.equal(container.children.length, 0);

  context.renderLinks([
    { title: 'Vazio', url: '' },
    { title: 'Pedido', subtitle: 'WhatsApp', url: 'https://example.test/order', icon: 'whatsapp' },
  ]);
  assert.equal(container.children.length, 1);
  assert.equal(container.children[0].href, 'https://example.test/order');

  const customLinks = context.linksForUnit({
    id: '',
    nome: 'Loja',
    customLinks: [{ title: 'Reservar', url: 'https://example.test/reservar', icon: 'calendar-days' }],
  });
  context.renderLinks(customLinks);
  assert.equal(container.children.length, 1);
  assert.match(container.children[0].innerHTML, /Reservar/);
});

test('store selector renders large links to each configured store slug', () => {
  const container = {
    children: [],
    replaceChildren(...children) { this.children = children; },
    appendChild(child) { this.children.push(child); },
  };
  const document = {
    getElementById: () => container,
    createElement: (tagName) => ({ tagName }),
  };
  const context = loadScript('../script/stores.js', {
    document,
    fetch: () => new Promise(() => {}),
    AbortController: class { signal = {}; abort() {} },
    setTimeout: () => 1,
    clearTimeout() {},
    window: { location: { origin: 'https://bolaria.example' } },
  });

  context.renderStores([
    { nome: 'Loja Centro', slug: 'centro' },
    { nome: 'Loja São José', slug: 'sao-jose' },
  ]);

  assert.equal(container.children.length, 2);
  assert.deepEqual(container.children.map(({ href, textContent }) => [href, textContent]), [
    ['/centro', 'Loja Centro'],
    ['/sao-jose', 'Loja São José'],
  ]);
});

test('selected product images are converted to WebP without retaining the source file', async () => {
  let closed = false;
  const bitmap = { width: 4, height: 3, close() { closed = true; } };
  const context2d = { drawImage(image) { assert.equal(image, bitmap); } };
  const canvas = {
    getContext: () => context2d,
    toBlob(callback, type, quality) {
      assert.equal(type, 'image/webp');
      assert.equal(quality, 0.9);
      callback(new Blob(['converted-image'], { type }));
    },
  };
  const context = loadScript('../script/admin.js', {
    File,
    createImageBitmap: async () => bitmap,
    document: { addEventListener() {}, createElement: () => canvas },
  });

  const converted = await context.convertImageToWebP(new File(['jpeg'], 'bolo.jpg', { type: 'image/jpeg' }));

  assert.equal(converted.type, 'image/webp');
  assert.equal(converted.name, 'bolo.webp');
  assert.equal(await converted.text(), 'converted-image');
  assert.equal(closed, true);
});

test('ZIP uploads are sent in ordered chunks and finalized after all chunks succeed', async () => {
  const calls = [];
  const context = loadScript('../script/admin.js', {
    window: { LABOLARIA_API_URL: 'https://api.example.test', location: { origin: 'https://admin.example.test' } },
  });
  context.showFeedback = () => {};
  context.adminRequest = async (path, options = {}) => {
    calls.push({ path, options });
    if (path.endsWith('/start')) return { uploadId: '00000000-0000-4000-8000-000000000001', chunkBytes: 2 };
    if (path.endsWith('/complete')) return { ok: true };
    return { ok: true };
  };

  const result = await context.uploadBackupZip({
    size: 5,
    slice(start, end) { return new Uint8Array(end - start); },
  });

  assert.deepEqual(result, { ok: true });
  assert.deepEqual(calls.map(({ path }) => path), [
    '/api/admin/backup/import/start',
    '/api/admin/backup/import/chunk/00000000-0000-4000-8000-000000000001/0',
    '/api/admin/backup/import/chunk/00000000-0000-4000-8000-000000000001/1',
    '/api/admin/backup/import/chunk/00000000-0000-4000-8000-000000000001/2',
    '/api/admin/backup/import/complete',
  ]);
  assert.deepEqual(calls.slice(1, 4).map(({ options }) => options.body.byteLength), [2, 2, 1]);
  assert.deepEqual(JSON.parse(calls.at(-1).options.body), {
    uploadId: '00000000-0000-4000-8000-000000000001',
    size: 5,
    chunks: 3,
  });
});

test('failed ZIP chunk uploads trigger server-side cleanup', async () => {
  const calls = [];
  const context = loadScript('../script/admin.js', {
    window: { LABOLARIA_API_URL: 'https://api.example.test', location: { origin: 'https://admin.example.test' } },
  });
  context.adminRequest = async (path) => {
    calls.push(path);
    if (path.endsWith('/start')) return { uploadId: '00000000-0000-4000-8000-000000000001', chunkBytes: 2 };
    if (path.endsWith('/0')) throw new Error('upload failed');
    return { ok: true };
  };

  await assert.rejects(
    context.uploadBackupZip({ size: 3, slice(start, end) { return new Uint8Array(end - start); } }),
    /upload failed/,
  );
  assert.deepEqual(calls, [
    '/api/admin/backup/import/start',
    '/api/admin/backup/import/chunk/00000000-0000-4000-8000-000000000001/0',
    '/api/admin/backup/import/cancel/00000000-0000-4000-8000-000000000001',
  ]);
});
