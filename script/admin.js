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
const UNIT_LINK_FIELDS = [
  { name: 'whatsapp', label: 'WhatsApp', type: 'tel', icon: 'whatsapp', placeholder: '(41) 98452-5572' },
  { name: 'locationUrl', label: 'Localização', type: 'url', icon: 'google-maps', placeholder: 'Link do Google Maps' },
  { name: 'delivery99Url', label: '99', type: 'url', icon: '99', placeholder: 'Link da loja na 99' },
  { name: 'ifoodUrl', label: 'iFood', type: 'url', icon: 'ifood', placeholder: 'Link da loja no iFood' },
  { name: 'yoogaUrl', label: 'Yooga', type: 'url', icon: 'yooga', placeholder: 'https://saibamais.yooga.com.br/' },
  { name: 'instagramUrl', label: 'Instagram', type: 'url', icon: 'instagram', placeholder: 'Link do Instagram' },
  { name: 'facebookUrl', label: 'Facebook', type: 'url', icon: 'facebook', placeholder: 'Link do Facebook' },
];
const UNIT_LINK_ICONS = {
  whatsapp: '<svg viewBox="0 0 24 24" class="h-6 w-6" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#25D366"/><path d="M7.2 5.4 9 5.2c.4 0 .7.2.8.6l.5 1.8c.1.3 0 .6-.2.9L9 9.6a9 9 0 0 0 5.4 5.4l1.1-1.1c.2-.2.6-.3.9-.2l1.8.5c.4.1.6.4.6.8l-.2 1.8c0 .5-.4.8-.9.8A12 12 0 0 1 6.4 6.3c0-.5.3-.9.8-.9Z" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"/></svg>',
  'google-maps': '<svg viewBox="0 0 24 24" class="h-6 w-6" aria-hidden="true"><defs><linearGradient id="admin-maps-gradient" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#34A853"/><stop offset=".34" stop-color="#FBBC04"/><stop offset=".67" stop-color="#EA4335"/><stop offset="1" stop-color="#4285F4"/></linearGradient></defs><path fill="url(#admin-maps-gradient)" d="M12 1.5a8.5 8.5 0 0 0-8.5 8.5c0 5.8 8.5 12.5 8.5 12.5S20.5 15.8 20.5 10A8.5 8.5 0 0 0 12 1.5Z"/><circle cx="12" cy="10" r="3.1" fill="#fff"/></svg>',
  '99': '<span class="font-black text-sm" style="color:#D2A000">99</span>',
  ifood: '<span class="text-[11px] font-black text-[#EA1D2C]">iFood</span>',
  yooga: '<span class="text-[11px] font-black text-[#6953A6]">Yooga</span>',
  instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="h-5 w-5" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.5" cy="6.5" r="0.6" fill="currentColor"/></svg>',
  facebook: '<svg viewBox="0 0 24 24" fill="currentColor" class="h-5 w-5" aria-hidden="true"><path d="M13.5 21v-8h2.7l.4-3h-3.1V8.1c0-.9.3-1.5 1.6-1.5h1.7V3.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V10H7.3v3h2.8v8h3.4z"/></svg>',
};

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
  select.innerHTML = '<option value="" disabled selected>Selecione ou cadastre uma categoria</option>' + adminState.categories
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
      <div class="flex items-center justify-between gap-3">
        <div class="min-w-0">
          <h3 class="font-semibold">${escapeAdminHtml(unit.nome)}</h3>
          <a href="/${encodeURIComponent(unit.slug)}" target="_blank" rel="noopener noreferrer" class="text-xs font-medium text-bolaria-olive underline">${escapeAdminHtml(window.location.origin)}/${escapeAdminHtml(unit.slug)}</a>
        </div>
        <button type="submit" class="shrink-0 rounded-full bg-bolaria-gold px-4 py-2 text-sm font-bold text-bolaria-oliveDark hover:bg-[#EBC377]">Salvar alterações</button>
      </div>
      <div class="mt-3 space-y-3">
        ${UNIT_LINK_FIELDS.map((field) => `
          <div class="flex items-center gap-2 rounded-xl bg-white p-2 ring-1 ring-black/5">
            <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${field.icon === '99' ? 'bg-[#FFF3C4]' : 'bg-bolaria-sageLight'} text-bolaria-olive">${UNIT_LINK_ICONS[field.icon]}</span>
            <label class="min-w-0 flex-1 text-xs font-semibold text-bolaria-forest" for="${escapeAdminHtml(unit.id)}-${field.name}">${field.label}
              <input id="${escapeAdminHtml(unit.id)}-${field.name}" name="${field.name}" type="${field.type}" ${field.type === 'tel' ? 'inputmode="tel" maxlength="24"' : 'maxlength="500"'} value="${escapeAdminHtml(unit[field.name] || '')}" placeholder="${field.placeholder}" disabled class="mt-1 w-full min-w-0 rounded-lg border border-bolaria-sage/30 bg-bolaria-cream px-2.5 py-2 text-sm font-normal text-bolaria-oliveDark disabled:opacity-70" />
            </label>
            <button type="button" data-edit-link="${field.name}" aria-label="${unit[field.name] ? 'Editar' : 'Adicionar'} botão ${field.label} da unidade ${escapeAdminHtml(unit.nome)}" class="shrink-0 rounded-full px-3 py-2 text-xs font-bold text-bolaria-olive hover:bg-bolaria-sageLight">${unit[field.name] ? 'Editar botão' : 'Adicionar botão'}</button>
          </div>
        `).join('')}
        <button type="submit" class="w-full rounded-full bg-bolaria-gold px-4 py-3 text-sm font-bold text-bolaria-oliveDark hover:bg-[#EBC377]">Salvar alterações</button>
      </div>
    </form>
  `).join('');
  if (window.lucide) window.lucide.createIcons();
}

function applyMenu(menu) {
  adminState.categories = menu.categories;
  adminState.products = menu.products;
  adminState.units = menu.units || [];
  renderCategoryOptions();
  renderCategoryList();
  renderProductList();
  renderUnitList();
  admin$('#empty-catalog').classList.toggle('hidden', adminState.products.length > 0);
}

async function refreshMenu() {
  applyMenu(await adminRequest('/api/menu'));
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
  const rawPrice = adminFormValue(form, 'preco').trim();
  const parsedPrice = Number(rawPrice);
  if (rawPrice === '' || !Number.isFinite(parsedPrice) || parsedPrice < 0 || parsedPrice > 100000) {
    throw new Error('Informe o preço do produto entre R$ 0,00 e R$ 100.000,00.');
  }

  const imageFile = form.elements.namedItem('image').files[0];
  if (imageFile) {
    const upload = new FormData();
    upload.set('image', imageFile);
    const result = await adminRequest('/api/admin/upload', { method: 'POST', body: upload });
    adminState.imageKey = result.imageKey;
    adminState.imageUrl = result.imageUrl;
  }

  const product = {
    nome: adminFormValue(form, 'nome').trim(),
    categoria: adminFormValue(form, 'categoria'),
    descricao: adminFormValue(form, 'descricao').trim(),
    preco: parsedPrice,
    tags: adminFormValue(form, 'tags').split(',').map((tag) => tag.trim()).filter(Boolean),
    imageKey: adminState.imageKey,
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
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) throw new Error('Formulário da loja inválido.');
  const unitId = form.dataset.unitForm;
  await adminRequest(`/api/admin/units/${encodeURIComponent(unitId)}`, {
    method: 'PUT',
    body: JSON.stringify({
      whatsapp: adminFormValue(form, 'whatsapp').trim(),
      locationUrl: adminFormValue(form, 'locationUrl').trim(),
      instagramUrl: adminFormValue(form, 'instagramUrl').trim(),
      delivery99Url: adminFormValue(form, 'delivery99Url').trim(),
      ifoodUrl: adminFormValue(form, 'ifoodUrl').trim(),
      yoogaUrl: adminFormValue(form, 'yoogaUrl').trim(),
      facebookUrl: adminFormValue(form, 'facebookUrl').trim(),
    }),
  });
  await refreshMenu();
  showFeedback(`Links da unidade ${adminState.units.find((unit) => unit.id === unitId)?.nome || ''} atualizados.`);
}

function makeStoreSlug(value) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50)
    .replace(/-+$/g, '');
}

function updateStoreUrlPreview() {
  const slug = admin$('#create-unit-form').elements.namedItem('slug').value;
  admin$('#store-url-origin').textContent = `${window.location.origin}/`;
  admin$('#store-url-preview').textContent = `${window.location.origin}/${slug || 'nome-da-loja'}`;
}

async function createUnit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const result = await adminRequest('/api/admin/units', {
    method: 'POST',
    body: JSON.stringify({
      nome: adminFormValue(form, 'nome').trim(),
      slug: adminFormValue(form, 'slug').trim(),
    }),
  });
  form.reset();
  form.elements.namedItem('slug').dataset.customized = '';
  updateStoreUrlPreview();
  await refreshMenu();
  showFeedback(`Loja criada: ${window.location.origin}/${result.slug}`);
}

async function exportBackup() {
  const response = await fetch(adminUrl('/api/admin/backup/export'), {
    headers: { Authorization: `Bearer ${adminState.token}` },
  });
  if (!response.ok) {
    let data = {};
    try {
      data = await response.json();
    } catch {
      throw new Error(`Não foi possível exportar o backup (${response.status}).`);
    }
    if (response.status === 401) {
      sessionStorage.removeItem('labolaria-admin-token');
      adminState.token = '';
      setAuthenticated(false);
    }
    throw new Error(data.error || `Não foi possível exportar o backup (${response.status}).`);
  }
  const file = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = file;
  link.download = `la-bolaria-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(file), 1000);
  showFeedback('Backup do banco exportado.');
}

async function importBackup(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const file = form.elements.namedItem('backup').files[0];
  if (!file) throw new Error('Selecione um arquivo JSON de backup.');
  if (file.size > 20 * 1024 * 1024) throw new Error('O arquivo de backup excede 20 MB.');

  const content = await file.text();
  try {
    JSON.parse(content);
  } catch {
    throw new Error('O arquivo selecionado não contém JSON válido.');
  }
  if (!window.confirm('A importação substituirá todas as lojas, links, categorias e produtos atuais. Deseja continuar?')) return;

  const result = await adminRequest('/api/admin/backup/import', { method: 'POST', body: content });
  form.reset();
  await refreshMenu();
  showFeedback(`Backup importado: ${result.imported.units} lojas, ${result.imported.categories} categorias e ${result.imported.products} produtos.`);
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
  await refreshMenu();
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
  admin$('#create-unit-form').addEventListener('submit', (event) => {
    createUnit(event).catch((error) => showFeedback(error.message, true));
  });
  admin$('#export-backup').addEventListener('click', () => {
    exportBackup().catch((error) => showFeedback(error.message, true));
  });
  admin$('#import-backup-form').addEventListener('submit', (event) => {
    importBackup(event).catch((error) => showFeedback(error.message, true));
  });
  const storeNameInput = admin$('#create-unit-form').elements.namedItem('nome');
  const storeSlugInput = admin$('#create-unit-form').elements.namedItem('slug');
  storeNameInput.addEventListener('input', () => {
    if (!storeSlugInput.dataset.customized) storeSlugInput.value = makeStoreSlug(storeNameInput.value);
    updateStoreUrlPreview();
  });
  storeSlugInput.addEventListener('input', () => {
    storeSlugInput.dataset.customized = 'true';
    storeSlugInput.value = makeStoreSlug(storeSlugInput.value);
    updateStoreUrlPreview();
  });
  updateStoreUrlPreview();
  admin$('#unit-list').addEventListener('submit', (event) => {
    if (event.target.matches('[data-unit-form]')) {
      saveUnit(event).catch((error) => showFeedback(error.message, true));
    }
  });
  admin$('#unit-list').addEventListener('click', (event) => {
    const button = event.target.closest('[data-edit-link]');
    if (!button) return;
    const form = button.closest('[data-unit-form]');
    const field = form.elements.namedItem(button.dataset.editLink);
    field.disabled = false;
    field.focus();
    button.textContent = field.value.trim() ? 'Editando botão' : 'Adicionando botão';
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
    await refreshMenu();
  } catch (error) {
    sessionStorage.removeItem('labolaria-admin-token');
    adminState.token = '';
    setAuthenticated(false);
    showFeedback(error.message, true);
  }
});
