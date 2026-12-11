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
      this.elements = { namedItem: (name) => ({ value: values[name] }) };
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
  });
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
});
