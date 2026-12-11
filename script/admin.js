const adminApiUrl = window.LABOLARIA_API_URL?.trim().replace(/\/+$/, '') || '';
const adminState = {
  token: sessionStorage.getItem('labolaria-admin-token') || '',
  categories: [],
  products: [],
  units: [],
  editingProductId: '',
  imageKey: '',
  imageUrl: '',
};

const admin$ = (selector) => document.querySelector(selector);
const adminFormValue = (form, name) => form.elements.namedItem(name).value;

function showFeedback(message, isError = false) {
  const feedback = admin$('#feedback');
  feedback.textContent = message;
  feedback.className = `mb-5 rounded-2xl px-4 py-3 text-sm ${isError ? 'bg-red-50 text-red-800' : 'bg-bolaria-sageLight text-bolaria-forest'}`;
}

function escapeAdminHtml(value) {
  const element = document.createElement('span');
  element.textContent = value ?? '';
  return element.innerHTML;
}

function adminUrl(path) {
  if (!adminApiUrl) throw new Error('Configure LABOLARIA_API_URL em script/config.js com o endereço do Worker.');
  return `${adminApiUrl}${path}`;
}

async function adminRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (adminState.token) headers.set('Authorization', `Bearer ${adminState.token}`);
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const response = await fetch(adminUrl(path), { ...options, headers });
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(`Resposta inválida do servidor (${response.status}).`);
  }
  if (response.status === 401 && path.startsWith('/api/admin/')) {
    sessionStorage.removeItem('labolaria-admin-token');
    adminState.token = '';
    setAuthenticated(false);
  }
  if (!response.ok) throw new Error(data.error || `A operação falhou (${response.status}).`);
  return data;
}

function setAuthenticated(authenticated) {
  admin$('#login-panel').classList.toggle('hidden', authenticated);
  admin$('#admin-panel').classList.toggle('hidden', !authenticated);
  admin$('#logout').classList.toggle('hidden', !authenticated);
}

function categoryName(id) {
  return adminState.categories.find((category) => category.id === id)?.nome || 'Categoria removida';
}

function renderProductList() {
  const list = admin$('#product-list');
  if (!adminState.products.length) {
    list.innerHTML = '<p class="py-6 text-center text-sm text-bolaria-forest/60">Nenhum produto cadastrado.</p>';
    return;
  }
  list.innerHTML = adminState.products.map((product) => `
    <article class="flex items-center gap-3 py-3">
      <div class="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-bolaria-sageLight">
        ${product.imagem ? `<img src="${escapeAdminHtml(product.imagem)}" alt="" class="h-full w-full object-cover" loading="lazy" />` : ''}
      </div>
      <div class="min-w-0 flex-1">
        <p class="truncate font-semibold">${escapeAdminHtml(product.nome)}</p>
        <p class="text-xs text-bolaria-forest/60">${escapeAdminHtml(categoryName(product.categoria))} · ${product.preco == null ? 'Sem preço' : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(product.preco)} · ${product.disponivel ? 'Disponível' : 'Indisponível'}</p>
      </div>
      <button type="button" data-edit-product="${escapeAdminHtml(product.id)}" class="rounded-full px-3 py-2 text-sm font-semibold text-bolaria-olive hover:bg-bolaria-sageLight">Editar</button>
      <button type="button" data-delete-product="${escapeAdminHtml(product.id)}" class="rounded-full px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50">Excluir</button>
    </article>
  `).join('');
}

function renderCategoryOptions(selectedId = '') {
  const select = admin$('#product-form').elements.namedItem('categoria');
  select.innerHTML = adminState.categories
    .map((category) => `<option value="${escapeAdminHtml(category.id)}">${escapeAdminHtml(category.nome)}</option>`)
    .join('');
  if (selectedId) select.value = selectedId;
}

function renderCategoryList() {
  const list = admin$('#category-list');
  list.innerHTML = adminState.categories.map((category) => `
    <div class="flex items-center justify-between gap-2 rounded-xl bg-bolaria-cream px-3 py-2">
      <span class="flex min-w-0 items-center gap-2 text-sm font-medium">
        <span class="h-3 w-3 shrink-0 rounded-full" style="background:${escapeAdminHtml(category.cor)}"></span>
        <span class="truncate">${escapeAdminHtml(category.nome)}</span>
      </span>
      <button type="button" data-delete-category="${escapeAdminHtml(category.id)}" class="shrink-0 rounded-full px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50">Excluir</button>
    </div>
  `).join('');
  admin$('#category-form').querySelector('button[type="submit"]').disabled = adminState.categories.length >= 30;
  admin$('#category-form').querySelector('button[type="submit"]').classList.toggle('opacity-50', adminState.categories.length >= 30);
}

function renderUnitList() {
  admin$('#unit-list').innerHTML = adminState.units.map((unit) => `
    <form data-unit-form="${escapeAdminHtml(unit.id)}" class="rounded-2xl bg-bolaria-cream p-4">
      <label class="block text-sm font-semibold" for="whatsapp-${escapeAdminHtml(unit.id)}">${escapeAdminHtml(unit.nome)}</label>
      <div class="mt-2 flex gap-2">
        <input id="whatsapp-${escapeAdminHtml(unit.id)}" name="whatsapp" type="tel" inputmode="tel"
          value="${escapeAdminHtml(unit.whatsapp || '')}" placeholder="(41) 99999-9999" maxlength="24"
          class="min-w-0 flex-1 rounded-xl border border-bolaria-sage/40 bg-white px-3 py-2.5 font-normal" />
        <button type="submit" class="shrink-0 rounded-full bg-bolaria-olive px-4 py-2 text-sm font-semibold text-white hover:bg-bolaria-oliveDark">Salvar</button>
      </div>
    </form>
  `).join('');
}

function applyMenu(menu) {
  adminState.categories = menu.categories;
  adminState.products = menu.products;
  adminState.units = menu.units || [];
  renderCategoryOptions();
  renderCategoryList();
  renderProductList();
  renderUnitList();
  admin$('#empty-catalog').classList.toggle('hidden', adminState.products.length > 0 || adminState.categories.length > 0);
}

async function refreshMenu(seedIfEmpty = false) {
  let menu = await adminRequest('/api/menu');
  if (seedIfEmpty) {
    applyMenu(menu);
    const importButton = admin$('#import-defaults');
    importButton.disabled = true;
    try {
      const defaults = window.LABOLARIA_DEFAULT_MENU;
      if (!defaults || !defaults.categories.length || !defaults.products.length) {
        throw new Error('Não foi possível carregar o catálogo inicial do site.');
      }
      const result = await adminRequest('/api/admin/seed', {
        method: 'POST',
        body: JSON.stringify(defaults),
      });
      menu = await adminRequest('/api/menu');
      if (result.imported) showFeedback(`Catálogo inicial cadastrado (${result.imported} produtos).`);
    } catch (error) {
      showFeedback(`Não foi possível cadastrar o catálogo inicial: ${error.message}`, true);
    } finally {
      importButton.disabled = false;
    }
  }
  applyMenu(menu);
}

function resetProductForm() {
  const form = admin$('#product-form');
  form.reset();
  adminState.editingProductId = '';
  adminState.imageKey = '';
  adminState.imageUrl = '';
  admin$('#product-form-title').textContent = 'Novo produto';
  admin$('#cancel-product-edit').classList.add('hidden');
  admin$('#image-preview').classList.add('hidden');
  admin$('#image-preview img').removeAttribute('src');
  admin$('#new-product').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function editProduct(product) {
  const form = admin$('#product-form');
  adminState.editingProductId = product.id;
  adminState.imageKey = product.imageKey || '';
  adminState.imageUrl = product.imagem || '';
  renderCategoryOptions(product.categoria);
  form.elements.namedItem('nome').value = product.nome;
  form.elements.namedItem('descricao').value = product.descricao || '';
  form.elements.namedItem('preco').value = product.preco ?? '';
  form.elements.namedItem('tags').value = (product.tags || []).join(', ');
  form.elements.namedItem('ifoodUrl').value = product.ifoodUrl || '';
  form.elements.namedItem('disponivel').checked = product.disponivel !== false;
  form.elements.namedItem('image').value = '';
  admin$('#product-form-title').textContent = 'Editar produto';
  admin$('#cancel-product-edit').classList.remove('hidden');
  admin$('#image-preview').classList.toggle('hidden', !adminState.imageUrl);
  if (adminState.imageUrl) admin$('#image-preview img').src = adminState.imageUrl;
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function saveProduct(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const imageFile = form.elements.namedItem('image').files[0];
  if (imageFile) {
    const upload = new FormData();
    upload.set('image', imageFile);
    const result = await adminRequest('/api/admin/upload', { method: 'POST', body: upload });
    adminState.imageKey = result.imageKey;
    adminState.imageUrl = result.imageUrl;
  }

  const rawPrice = adminFormValue(form, 'preco').trim();
  const parsedPrice = rawPrice === '' ? null : Number(rawPrice);
  if (parsedPrice !== null && !Number.isFinite(parsedPrice)) throw new Error('Informe um preço válido.');
  const product = {
    nome: adminFormValue(form, 'nome').trim(),
    categoria: adminFormValue(form, 'categoria'),
    descricao: adminFormValue(form, 'descricao').trim(),
    preco: parsedPrice,
    tags: adminFormValue(form, 'tags').split(',').map((tag) => tag.trim()).filter(Boolean),
    imageKey: adminState.imageKey,
    ifoodUrl: adminFormValue(form, 'ifoodUrl').trim(),
    disponivel: form.elements.namedItem('disponivel').checked,
  };
  if (adminState.editingProductId) {
    await adminRequest(`/api/admin/products/${encodeURIComponent(adminState.editingProductId)}`, {
      method: 'PUT',
      body: JSON.stringify(product),
    });
  } else {
    await adminRequest('/api/admin/products', { method: 'POST', body: JSON.stringify(product) });
  }
  resetProductForm();
  await refreshMenu();
  showFeedback('Produto salvo. O cardápio público já pode exibir a alteração.');
}

async function addCategory(event) {
  event.preventDefault();
  const form = event.currentTarget;
  await adminRequest('/api/admin/categories', {
    method: 'POST',
    body: JSON.stringify({
      nome: adminFormValue(form, 'nome').trim(),
      icone: adminFormValue(form, 'icone').trim() || 'cake',
      cor: adminFormValue(form, 'cor'),
      descricao: adminFormValue(form, 'descricao').trim(),
    }),
  });
  form.reset();
  form.elements.namedItem('icone').value = 'cake';
  form.elements.namedItem('cor').value = '#688048';
  await refreshMenu();
  showFeedback('Categoria adicionada.');
}

async function saveUnit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const unitId = form.dataset.unitForm;
  await adminRequest(`/api/admin/units/${encodeURIComponent(unitId)}`, {
    method: 'PUT',
    body: JSON.stringify({ whatsapp: adminFormValue(form, 'whatsapp').trim() }),
  });
  await refreshMenu();
  showFeedback(`WhatsApp da unidade ${adminState.units.find((unit) => unit.id === unitId)?.nome || ''} atualizado.`);
}

async function handleLogin(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const result = await adminRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      username: adminFormValue(form, 'username').trim(),
      password: adminFormValue(form, 'password'),
    }),
  });
  adminState.token = result.token;
  sessionStorage.setItem('labolaria-admin-token', result.token);
  form.reset();
  setAuthenticated(true);
  showFeedback('Acesso autorizado.');
  await refreshMenu(true);
}

async function seedDefaultMenu() {
  const defaults = window.LABOLARIA_DEFAULT_MENU;
  if (!defaults || !defaults.categories.length || !defaults.products.length) {
    throw new Error('Não foi possível carregar o catálogo inicial do site.');
  }
  const result = await adminRequest('/api/admin/seed', {
    method: 'POST',
    body: JSON.stringify(defaults),
  });
  await refreshMenu();
  showFeedback(result.imported
    ? `Catálogo inicial importado (${result.imported} produtos).`
    : 'O catálogo inicial já havia sido importado.');
}

document.addEventListener('DOMContentLoaded', async () => {
  if (!adminApiUrl) showFeedback('O painel precisa do endereço do Worker em script/config.js antes do primeiro acesso.', true);
  admin$('#login-form').addEventListener('submit', (event) => {
    handleLogin(event).catch((error) => showFeedback(error.message, true));
  });
  admin$('#product-form').addEventListener('submit', (event) => {
    saveProduct(event).catch((error) => showFeedback(error.message, true));
  });
  admin$('#category-form').addEventListener('submit', (event) => {
    addCategory(event).catch((error) => showFeedback(error.message, true));
  });
  admin$('#unit-list').addEventListener('submit', (event) => {
    if (event.target.matches('[data-unit-form]')) {
      saveUnit(event).catch((error) => showFeedback(error.message, true));
    }
  });
  admin$('#logout').addEventListener('click', () => {
    sessionStorage.removeItem('labolaria-admin-token');
    adminState.token = '';
    setAuthenticated(false);
    showFeedback('Você saiu do painel.');
  });
  admin$('#new-product').addEventListener('click', resetProductForm);
  admin$('#cancel-product-edit').addEventListener('click', resetProductForm);
  admin$('#remove-image').addEventListener('click', () => {
    adminState.imageKey = '';
    adminState.imageUrl = '';
    admin$('#product-form').elements.namedItem('image').value = '';
    admin$('#image-preview').classList.add('hidden');
  });
  admin$('#product-list').addEventListener('click', async (event) => {
    const editButton = event.target.closest('[data-edit-product]');
    const deleteButton = event.target.closest('[data-delete-product]');
    try {
      if (editButton) {
        const product = adminState.products.find((item) => item.id === editButton.dataset.editProduct);
        if (product) editProduct(product);
      } else if (deleteButton && window.confirm('Excluir este produto e a foto associada?')) {
        await adminRequest(`/api/admin/products/${encodeURIComponent(deleteButton.dataset.deleteProduct)}`, { method: 'DELETE' });
        await refreshMenu();
        showFeedback('Produto excluído.');
      }
    } catch (error) {
      showFeedback(error.message, true);
    }
  });
  admin$('#category-list').addEventListener('click', async (event) => {
    const button = event.target.closest('[data-delete-category]');
    if (!button || !window.confirm('Excluir esta categoria? Ela precisa estar sem produtos.')) return;
    try {
      await adminRequest(`/api/admin/categories/${encodeURIComponent(button.dataset.deleteCategory)}`, { method: 'DELETE' });
      await refreshMenu();
      showFeedback('Categoria excluída.');
    } catch (error) {
      showFeedback(error.message, true);
    }
  });
  admin$('#import-defaults').addEventListener('click', async () => {
    try {
      await seedDefaultMenu();
    } catch (error) {
      showFeedback(error.message, true);
    }
  });
  admin$('#product-form').elements.namedItem('image').addEventListener('change', (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    admin$('#image-preview img').src = previewUrl;
    admin$('#image-preview').classList.remove('hidden');
  });

  if (!adminState.token || !adminApiUrl) return;
  try {
    await adminRequest('/api/admin/session');
    setAuthenticated(true);
    await refreshMenu(true);
  } catch (error) {
    sessionStorage.removeItem('labolaria-admin-token');
    adminState.token = '';
    setAuthenticated(false);
    showFeedback(error.message, true);
  }
});
