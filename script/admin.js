const adminApiUrl = window.LABOLARIA_API_URL?.trim().replace(/\/+$/, '') || '';
// Link enviado na mensagem do cliente: /pages/admin?aprovar=<id do pedido>.
function readApprovalLinkOrderId(search = '') {
  if (!search) return '';
  const orderId = new URLSearchParams(search).get('aprovar') || '';
  return /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(orderId) ? orderId.toLowerCase() : '';
}

function readStoredOrderSort() {
  try {
    return globalThis.localStorage?.getItem('labolaria-order-sort') === 'newest' ? 'newest' : 'oldest';
  } catch {
    return 'oldest';
  }
}

const adminState = {
  token: sessionStorage.getItem('labolaria-admin-token') || '',
  categories: [],
  products: [],
  units: [],
  orders: [],
  orderView: 'pending',
  orderSort: readStoredOrderSort(),
  approvalLinkOrderId: readApprovalLinkOrderId(window.location?.search),
  receiptLinks: {},
  editingProductId: '',
  imageKey: '',
  imageUrl: '',
};

const admin$ = (selector) => document.querySelector(selector);
const adminFormValue = (form, name) => form.elements.namedItem(name).value;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_PRODUCT_SIZES = 10;
const DEFAULT_SIZE_NAMES = ['Baby', 'Médio', 'Grande'];
const UNIT_LINK_FIELDS = [
  { name: 'whatsapp', label: 'WhatsApp', type: 'tel', icon: 'whatsapp', placeholder: '(41) 98452-5572' },
  { name: 'locationUrl', label: 'Localização', type: 'url', icon: 'google-maps', placeholder: 'Link do Google Maps' },
  { name: 'delivery99Url', label: '99', type: 'url', icon: '99', placeholder: 'Link da loja na 99' },
  { name: 'ifoodUrl', label: 'iFood', type: 'url', icon: 'ifood', placeholder: 'Link da loja no iFood' },
  { name: 'yoogaUrl', label: 'Yooga', type: 'url', icon: 'yooga', placeholder: 'https://saibamais.yooga.com.br/' },
  { name: 'instagramUrl', label: 'Instagram', type: 'url', icon: 'instagram', placeholder: 'Link do Instagram' },
  { name: 'facebookUrl', label: 'Facebook', type: 'url', icon: 'facebook', placeholder: 'Link do Facebook' },
];
const CUSTOM_LINK_ICONS = ['link', 'external-link', 'globe', 'map-pin', 'phone', 'mail', 'clock', 'calendar-days', 'shopping-bag', 'utensils', 'instagram', 'facebook'];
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
  return element.innerHTML.replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function adminUrl(path) {
  if (!adminApiUrl) throw new Error('Configure LABOLARIA_API_URL em script/config.js com o endereço do Worker.');
  return `${adminApiUrl}${path}`;
}

async function adminRequest(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (adminState.token) headers.set('Authorization', `Bearer ${adminState.token}`);
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', options.body instanceof Blob ? options.body.type || 'application/octet-stream' : 'application/json');
  }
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
  setAuthPanel(authenticated ? 'admin-panel' : 'login-panel');
  admin$('#logout').classList.toggle('hidden', !authenticated);
}

function setAuthPanel(panelId) {
  for (const id of ['login-panel', 'admin-panel']) {
    admin$(`#${id}`).classList.toggle('hidden', id !== panelId);
  }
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
    <article data-product-row="${escapeAdminHtml(product.id)}" class="flex items-center gap-3 py-3">
      <div class="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-bolaria-sageLight">
        ${product.imagem ? `<img src="${escapeAdminHtml(product.imagem)}" alt="" class="h-full w-full object-cover" loading="lazy" />` : ''}
      </div>
      <div class="min-w-0 flex-1">
        <p class="truncate font-semibold">${escapeAdminHtml(product.nome)}</p>
        <p class="text-xs text-bolaria-forest/60">${escapeAdminHtml(categoryName(product.categoria))} · ${productPriceSummary(product)}<span data-product-availability> · ${product.disponivel ? 'Disponível' : 'Indisponível'}</span></p>
      </div>
      <div class="flex w-full items-center justify-end gap-1 sm:w-auto">
        <button type="button" data-edit-product="${escapeAdminHtml(product.id)}" class="rounded-full px-3 py-2 text-sm font-semibold text-bolaria-olive hover:bg-bolaria-sageLight">Editar</button>
        <button type="button" role="switch" data-toggle-availability="${escapeAdminHtml(product.id)}" aria-checked="${Boolean(product.disponivel)}" aria-label="${escapeAdminHtml(product.nome)}: ${product.disponivel ? 'disponível' : 'indisponível'}" class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors motion-reduce:transition-none ${product.disponivel ? 'bg-bolaria-olive' : 'bg-gray-300'} disabled:opacity-60"><span aria-hidden="true" data-switch-thumb class="pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${product.disponivel ? 'translate-x-5' : 'translate-x-0'}"></span></button>
        <button type="button" data-delete-product="${escapeAdminHtml(product.id)}" class="rounded-full px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50">Excluir</button>
      </div>
    </article>
  `).join('');
}

function formatAdminPrice(value) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

function productPriceSummary(product) {
  const sizes = product.tamanhos || [];
  if (sizes.length) {
    const lowest = Math.min(...sizes.map((size) => size.preco));
    return `${sizes.length} ${sizes.length === 1 ? 'tamanho' : 'tamanhos'} · a partir de ${formatAdminPrice(lowest)}`;
  }
  return product.preco == null ? 'Sem preço' : formatAdminPrice(product.preco);
}

/* ---------- Tamanhos do produto ---------- */

/** Valida as linhas de tamanho do formulário e devolve o formato da API. */
function collectProductSizes(rows) {
  const filled = rows.filter((row) => row.nome.trim() || String(row.preco).trim());
  if (filled.length > MAX_PRODUCT_SIZES) throw new Error(`Cadastre no máximo ${MAX_PRODUCT_SIZES} tamanhos.`);
  const names = new Set();
  return filled.map((row) => {
    const nome = row.nome.trim();
    if (!nome || nome.length > 40) throw new Error('Dê um nome com até 40 caracteres para cada tamanho.');
    if (names.has(nome.toLowerCase())) throw new Error(`O tamanho "${nome}" está repetido.`);
    names.add(nome.toLowerCase());
    const raw = String(row.preco).trim();
    const preco = Number(raw);
    if (raw === '' || !Number.isFinite(preco) || preco < 0 || preco > 100000
      || Math.abs(preco * 100 - Math.round(preco * 100)) > 1e-6) {
      throw new Error(`Informe o preço do tamanho "${nome}" entre R$ 0,00 e R$ 100.000,00.`);
    }
    return { ...(row.id ? { id: row.id } : {}), nome, preco, disponivel: row.disponivel !== false };
  });
}

function sizeRowHtml(size = {}) {
  return `
    <div data-size-row data-size-id="${escapeAdminHtml(size.id || '')}" class="flex flex-wrap items-center gap-2 rounded-xl bg-bolaria-sageLight/50 p-2">
      <input data-size-name aria-label="Nome do tamanho" maxlength="40" placeholder="Ex.: Médio" value="${escapeAdminHtml(size.nome || '')}" class="min-w-0 flex-1 rounded-lg border border-bolaria-sage/40 px-2.5 py-2 text-sm" />
      <input data-size-price aria-label="Preço do tamanho em reais" type="number" min="0" max="100000" step="0.01" placeholder="R$" value="${size.preco ?? ''}" class="w-24 rounded-lg border border-bolaria-sage/40 px-2.5 py-2 text-sm" />
      <label class="flex items-center gap-1 text-xs font-semibold"><input data-size-available type="checkbox" ${size.disponivel === false ? '' : 'checked'} class="h-4 w-4 accent-bolaria-olive" /> Disponível</label>
      <button type="button" data-remove-size class="rounded-full px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50" aria-label="Remover tamanho">Remover</button>
    </div>`;
}

function readSizeRows() {
  return [...admin$('#size-rows').querySelectorAll('[data-size-row]')].map((row) => ({
    id: row.dataset.sizeId || '',
    nome: row.querySelector('[data-size-name]').value,
    preco: row.querySelector('[data-size-price]').value,
    disponivel: row.querySelector('[data-size-available]').checked,
  }));
}

function updatePriceFieldForSizes() {
  const hasSizes = admin$('#size-rows').querySelector('[data-size-row]') !== null;
  const price = admin$('#product-form').elements.namedItem('preco');
  price.required = !hasSizes;
  price.disabled = hasSizes;
  admin$('#add-default-sizes').classList.toggle('hidden', hasSizes);
}

function renderSizeRows(sizes = []) {
  admin$('#size-rows').innerHTML = sizes.map(sizeRowHtml).join('');
  updatePriceFieldForSizes();
}

function addSizeRows(sizes) {
  const container = admin$('#size-rows');
  if (container.querySelectorAll('[data-size-row]').length + sizes.length > MAX_PRODUCT_SIZES) {
    throw new Error(`Cadastre no máximo ${MAX_PRODUCT_SIZES} tamanhos.`);
  }
  container.insertAdjacentHTML('beforeend', sizes.map(sizeRowHtml).join(''));
  updatePriceFieldForSizes();
  container.querySelector('[data-size-row]:last-child [data-size-name]')?.focus();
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

function renderCustomLinkRow(link = {}) {
  const selectedIcon = typeof link.icon === 'string' && /^[a-z0-9-]{1,40}$/i.test(link.icon) ? link.icon : 'link';
  const availableIcons = [...new Set([...CUSTOM_LINK_ICONS, selectedIcon])];
  return `
    <div data-custom-link class="grid gap-2 rounded-xl bg-white p-3 sm:grid-cols-[1fr_1.4fr_auto]">
      <input data-custom-link-title maxlength="60" required value="${escapeAdminHtml(link.title || '')}" placeholder="Nome do botão" aria-label="Nome do botão personalizado" class="min-w-0 rounded-lg border border-bolaria-sage/30 px-2.5 py-2 text-sm" />
      <input data-custom-link-url type="url" maxlength="500" required value="${escapeAdminHtml(link.url || '')}" placeholder="https://..." aria-label="Link HTTPS do botão personalizado" class="min-w-0 rounded-lg border border-bolaria-sage/30 px-2.5 py-2 text-sm" />
      <div class="flex items-center gap-1">
        <select data-custom-link-icon aria-label="Ícone do botão personalizado" class="min-w-0 flex-1 rounded-lg border border-bolaria-sage/30 px-2 py-2 text-sm">
          ${availableIcons.map((icon) => `<option value="${icon}" ${icon === selectedIcon ? 'selected' : ''}>${icon}</option>`).join('')}
        </select>
        <button type="button" data-move-custom-link="up" aria-label="Mover botão para cima" class="rounded-lg px-2 py-2 text-sm font-bold hover:bg-bolaria-sageLight">↑</button>
        <button type="button" data-move-custom-link="down" aria-label="Mover botão para baixo" class="rounded-lg px-2 py-2 text-sm font-bold hover:bg-bolaria-sageLight">↓</button>
        <button type="button" data-remove-custom-link aria-label="Remover botão personalizado" class="rounded-lg px-2 py-2 text-sm font-semibold text-red-700 hover:bg-red-50">×</button>
      </div>
    </div>
  `;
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
        <section class="rounded-xl border border-bolaria-sage/25 p-3">
          <h4 class="text-sm font-semibold">Entrega</h4>
          <p class="mt-1 text-xs text-bolaria-forest/65">Informe o endereço de origem para oferecer entrega. O frete será combinado pelo WhatsApp; rotas acima de 7 km precisam de conferência manual e não são recusadas automaticamente.</p>
          <label class="mt-3 block text-xs font-semibold text-bolaria-forest" for="${escapeAdminHtml(unit.id)}-delivery-origin">Endereço de origem da loja
            <input id="${escapeAdminHtml(unit.id)}-delivery-origin" data-delivery-origin type="text" maxlength="300" autocomplete="street-address" value="${escapeAdminHtml(unit.deliveryOriginAddress || '')}" placeholder="Rua, número, bairro, cidade - UF" class="mt-1 w-full rounded-lg border border-bolaria-sage/30 bg-white px-2.5 py-2 text-sm font-normal" />
          </label>
          <p class="mt-1 text-xs text-bolaria-forest/65">Esse endereço será usado como origem no link de rota enviado ao cliente.</p>
        </section>
        <section class="rounded-xl border border-bolaria-sage/25 p-3">
          <div class="flex items-center justify-between gap-2">
            <h4 class="text-sm font-semibold">Botões personalizados</h4>
            <button type="button" data-add-custom-link class="rounded-full px-3 py-2 text-xs font-bold text-bolaria-olive hover:bg-bolaria-sageLight">Adicionar botão</button>
          </div>
          <p class="mt-1 text-xs text-bolaria-forest/65">Até 20 botões por loja. O link precisa começar com https://.</p>
          <div data-custom-links-list class="mt-3 space-y-2">
            ${(Array.isArray(unit.customLinks) ? unit.customLinks : []).map((link) => renderCustomLinkRow(link)).join('')}
          </div>
        </section>
        <button type="submit" class="w-full rounded-full bg-bolaria-gold px-4 py-3 text-sm font-bold text-bolaria-oliveDark hover:bg-[#EBC377]">Salvar alterações</button>
        <div class="flex justify-end pt-1">
          <button type="button" data-delete-unit="${escapeAdminHtml(unit.id)}" class="rounded-full px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50">Apagar loja</button>
        </div>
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
  const [menu, settings] = await Promise.all([
    adminRequest('/api/menu'),
    adminRequest('/api/admin/units'),
  ]);
  const settingsById = new Map((settings.units || []).map((unit) => [unit.id, unit]));
  menu.units = (menu.units || []).map((unit) => {
    const delivery = settingsById.get(unit.id) || {};
    return {
      ...unit,
      deliveryOriginAddress: delivery.delivery_origin_address || '',
    };
  });
  applyMenu(menu);
}

function formatAdminCurrency(cents) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
}

function orderStatusLabel(status) {
  return {
    pending: 'Pendente',
    approved: 'Aprovado',
    rejected: 'Rejeitado',
    cancelled: 'Cancelado',
  }[status] || 'Status desconhecido';
}

function buildOrderApprovalMessage(order) {
  const lines = [
    `Olá, ${order.customerName}!`,
    `Seu pedido #${order.id.slice(0, 8)} da ${order.unitName} foi aprovado.`,
    '',
    'Resumo do pedido:',
    ...order.items.map((item) => `${item.quantity} x ${item.name} — ${formatAdminCurrency(item.lineTotalCents)}`),
    `Subtotal: ${formatAdminCurrency(order.subtotalCents)}`,
  ];
  if (order.fulfillment === 'delivery') {
    lines.push(order.deliveryFeeCents == null
      ? 'Frete: a combinar com a loja.'
      : `Frete combinado: ${formatAdminCurrency(order.deliveryFeeCents)}`);
    if (order.deliveryFeeCents != null) {
      lines.push(`Total: ${formatAdminCurrency(order.subtotalCents + order.deliveryFeeCents)}`);
    }
    lines.push(`Endereço de entrega: ${order.deliveryAddress}`);
  } else {
    lines.push('Retirada na loja.');
  }
  const receiptLink = adminState.receiptLinks[order.id];
  if (receiptLink) {
    lines.push('', `PDF do pedido (link válido até ${new Date(receiptLink.expiresAt).toLocaleString('pt-BR')}):`, receiptLink.url);
  }
  return lines.join('\n');
}

function sortOrders(orders, direction) {
  const sign = direction === 'newest' ? -1 : 1;
  return [...orders].sort((a, b) => sign * ((a.createdAt - b.createdAt) || a.id.localeCompare(b.id)));
}

function orderDayLabel(timestamp, now = new Date()) {
  const date = new Date(timestamp);
  const dayStart = (value) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const diffDays = Math.round((dayStart(now) - dayStart(date)) / 86400000);
  if (diffDays === 0) return 'Hoje';
  if (diffDays === 1) return 'Ontem';
  return date.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
}

function renderOrders() {
  const list = admin$('#orders-list');
  if (!adminState.orders.length) {
    list.innerHTML = adminState.orderView === 'pending'
      ? '<p class="rounded-2xl bg-bolaria-cream p-5 text-center text-sm text-bolaria-forest/70">Não há pedidos pendentes.</p>'
      : '<p class="rounded-2xl bg-bolaria-cream p-5 text-center text-sm text-bolaria-forest/70">Ainda não há pedidos no histórico.</p>';
    return;
  }

  let currentDay = '';
  list.innerHTML = sortOrders(adminState.orders, adminState.orderSort).map((order) => {
    const day = orderDayLabel(order.createdAt);
    const dayHeading = day !== currentDay
      ? `<h3 class="pt-2 text-sm font-semibold capitalize text-bolaria-forest/70">${escapeAdminHtml(day)}</h3>`
      : '';
    currentDay = day;
    const time = new Date(order.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const message = order.status === 'approved' ? buildOrderApprovalMessage(order) : '';
    const receiptLink = adminState.receiptLinks[order.id];
    const whatsappUrl = order.customerPhone
      ? `https://wa.me/${encodeURIComponent(order.customerPhone)}?text=${encodeURIComponent(message)}`
      : '';
    const itemRows = order.items.map((item) => `
      <li class="flex justify-between gap-3 text-sm">
        <span>${item.quantity} × ${escapeAdminHtml(item.name)}</span>
        <span class="shrink-0">${formatAdminCurrency(item.lineTotalCents)}</span>
      </li>
    `).join('');
    const deliveryFeeField = order.status === 'pending' && order.fulfillment === 'delivery'
      ? `<label class="block text-xs font-semibold">Frete combinado (R$)
           <input data-delivery-fee type="number" min="0" step="0.01" inputmode="decimal" required placeholder="Ex.: 8.00" class="mt-1 w-full rounded-lg border border-bolaria-sage/40 bg-white px-3 py-2 text-sm font-normal" />
         </label>`
      : '';
    const decisionButtons = order.status === 'pending'
      ? `<div class="flex flex-wrap gap-2">
           <button type="button" data-order-action="approve" data-order-id="${escapeAdminHtml(order.id)}" class="rounded-full bg-bolaria-olive px-4 py-2 text-sm font-semibold text-white hover:bg-bolaria-oliveDark">Aprovar</button>
           <button type="button" data-order-action="reject" data-order-id="${escapeAdminHtml(order.id)}" class="rounded-full border border-red-300 px-4 py-2 text-sm font-semibold text-red-800 hover:bg-red-50">Rejeitar</button>
         </div>`
      : order.status === 'approved'
        ? `<button type="button" data-order-action="cancel" data-order-id="${escapeAdminHtml(order.id)}" class="rounded-full border border-red-300 px-4 py-2 text-sm font-semibold text-red-800 hover:bg-red-50">Cancelar pedido</button>`
        : '';
    const approvalMessage = order.status === 'approved'
      ? `<details class="rounded-xl bg-bolaria-sageLight/60 p-3">
           <summary class="cursor-pointer text-sm font-semibold">Mensagem de aprovação para WhatsApp</summary>
           <textarea data-order-message readonly rows="8" aria-label="Mensagem de aprovação para ${escapeAdminHtml(order.customerName)}" class="mt-3 w-full rounded-lg border border-bolaria-sage/30 bg-white p-3 text-sm">${escapeAdminHtml(message)}</textarea>
           <div class="mt-3 rounded-xl border border-bolaria-sage/25 p-3">
             <div class="flex flex-wrap items-center gap-2">
               <button type="button" data-order-receipt data-order-id="${escapeAdminHtml(order.id)}" class="rounded-full border border-bolaria-sage px-4 py-2 text-sm font-semibold hover:bg-white">${receiptLink ? 'Gerar novo link do PDF' : 'Gerar PDF e link (7 dias)'}</button>
               ${receiptLink ? `<a href="${escapeAdminHtml(receiptLink.url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" class="rounded-full bg-bolaria-olive px-4 py-2 text-sm font-semibold text-white hover:bg-bolaria-oliveDark">Abrir PDF</a><button type="button" data-copy-receipt-link data-order-id="${escapeAdminHtml(order.id)}" class="rounded-full border border-bolaria-sage px-4 py-2 text-sm font-semibold hover:bg-white">Copiar link</button>` : ''}
             </div>
             ${receiptLink ? `<p class="mt-2 text-xs text-bolaria-forest/70">Link protegido, válido até ${new Date(receiptLink.expiresAt).toLocaleString('pt-BR')}. A mensagem abaixo também inclui esse link.</p>` : ''}
           </div>
           <div class="mt-2 flex flex-wrap items-center gap-2">
             <button type="button" data-copy-order-message class="rounded-full border border-bolaria-sage px-4 py-2 text-sm font-semibold hover:bg-white">Copiar mensagem</button>
             ${whatsappUrl ? `<a href="${escapeAdminHtml(whatsappUrl)}" target="_blank" rel="noopener noreferrer" class="rounded-full bg-bolaria-olive px-4 py-2 text-sm font-semibold text-white hover:bg-bolaria-oliveDark">Revisar no WhatsApp</a>` : '<span class="text-xs text-bolaria-forest/70">O cliente não informou telefone; copie a mensagem para enviá-la por outro meio.</span>'}
           </div>
           <p class="mt-2 text-xs text-bolaria-forest/70">A mensagem abre como rascunho. Revise e envie manualmente; nada é enviado automaticamente.</p>
         </details>`
      : '';
    const delivery = order.fulfillment === 'delivery'
      ? `<p><span class="font-semibold">Entrega:</span> ${escapeAdminHtml(order.deliveryAddress)}</p>`
      : '<p><span class="font-semibold">Modalidade:</span> Retirada</p>';
    const fee = order.fulfillment === 'delivery' && order.deliveryFeeCents != null
      ? `<p><span class="font-semibold">Frete combinado:</span> ${formatAdminCurrency(order.deliveryFeeCents)}</p>`
      : '';
    const total = order.fulfillment === 'delivery' && order.deliveryFeeCents != null
      ? `<p><span class="font-semibold">Total:</span> ${formatAdminCurrency(order.subtotalCents + order.deliveryFeeCents)}</p>`
      : '';
    return `${dayHeading}
      <article data-order-row="${escapeAdminHtml(order.id)}" class="rounded-2xl border border-bolaria-sage/25 p-4 md:p-5">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 class="font-semibold"><time datetime="${escapeAdminHtml(new Date(order.createdAt).toISOString())}" class="mr-1 rounded-lg bg-bolaria-sageLight px-2 py-0.5 text-sm">${escapeAdminHtml(time)}</time> ${escapeAdminHtml(order.customerName)} <span class="font-normal text-bolaria-forest/60">· ${escapeAdminHtml(order.unitName)}</span></h3>
            <p class="mt-1 text-xs text-bolaria-forest/65">Pedido #${escapeAdminHtml(order.id.slice(0, 8))} · ${new Date(order.createdAt).toLocaleString('pt-BR')}</p>
          </div>
          <span class="rounded-full bg-bolaria-sageLight px-3 py-1 text-xs font-semibold">${orderStatusLabel(order.status)}</span>
        </div>
        <div class="mt-3 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(220px,.7fr)]">
          <div class="space-y-2">
            <ul class="space-y-1">${itemRows}</ul>
            <p><span class="font-semibold">Subtotal:</span> ${formatAdminCurrency(order.subtotalCents)}</p>
            ${fee}${total}${delivery}
            <p><span class="font-semibold">WhatsApp:</span> ${order.customerPhone ? escapeAdminHtml(order.customerPhone) : 'não informado'}</p>
            ${order.notes ? `<p><span class="font-semibold">Observações:</span> ${escapeAdminHtml(order.notes)}</p>` : ''}
            <p class="text-xs text-bolaria-forest/60">Status atualizado em ${new Date(order.statusUpdatedAt).toLocaleString('pt-BR')}</p>
          </div>
          ${order.status === 'pending'
            ? `<div class="space-y-3">${deliveryFeeField}${decisionButtons}</div>`
            : decisionButtons ? `<div class="flex items-start">${decisionButtons}</div>` : ''}
        </div>
        ${approvalMessage ? `<div class="mt-4">${approvalMessage}</div>` : ''}
      </article>
    `;
  }).join('');
}

function highlightOrder(orderId) {
  const row = document.querySelector(`[data-order-row="${orderId}"]`);
  if (!row) return null;
  row.classList.add('ring-2', 'ring-bolaria-olive');
  row.scrollIntoView({ behavior: 'smooth', block: 'center' });
  return row;
}

function clearApprovalLinkFromUrl() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('aprovar');
    window.history.replaceState(null, '', url);
  } catch {
    // Sem histórico disponível: o link continua na barra, mas não aprova de novo (o pedido deixa de estar pendente).
  }
}

// Aprova pelo link da mensagem. Só roda depois do login Google: a sessão autenticada
// é a decisão humana. Entrega ainda exige o frete combinado, então só abre o pedido.
async function handleApprovalLink() {
  const orderId = adminState.approvalLinkOrderId;
  if (!orderId) return;
  adminState.approvalLinkOrderId = '';
  clearApprovalLinkFromUrl();
  const shortId = orderId.slice(0, 8);

  await refreshOrders('pending');
  const order = adminState.orders.find((item) => item.id === orderId);
  if (!order) {
    await refreshOrders('history');
    const decided = adminState.orders.find((item) => item.id === orderId);
    if (decided) {
      highlightOrder(orderId);
      showFeedback(`O pedido #${shortId} já está ${orderStatusLabel(decided.status).toLowerCase()}.`, decided.status !== 'approved');
    } else {
      showFeedback(`O pedido #${shortId} do link não foi encontrado.`, true);
    }
    return;
  }
  if (order.fulfillment === 'delivery') {
    highlightOrder(orderId)?.querySelector('[data-delivery-fee]')?.focus();
    showFeedback(`Pedido #${shortId} é de entrega: informe o frete combinado e toque em Aprovar.`);
    return;
  }
  await adminRequest(`/api/admin/orders/${encodeURIComponent(orderId)}/approve`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
  showFeedback(`Pedido #${shortId} de ${order.customerName} aprovado pelo link. Revise a mensagem de confirmação no histórico.`);
  await refreshOrders('history');
  highlightOrder(orderId);
}

async function refreshOrders(view = adminState.orderView) {
  const result = await adminRequest(`/api/admin/orders?view=${encodeURIComponent(view)}`);
  if (!Array.isArray(result.orders)) throw new Error('O servidor retornou uma lista de pedidos inválida.');
  adminState.orderView = view;
  adminState.orders = result.orders;
  for (const button of admin$('#order-filters').querySelectorAll('[data-order-view]')) {
    const selected = button.dataset.orderView === view;
    button.setAttribute('aria-pressed', String(selected));
    button.className = selected
      ? 'rounded-full bg-bolaria-olive px-4 py-2 text-sm font-semibold text-white'
      : 'rounded-full border border-bolaria-sage px-4 py-2 text-sm font-semibold hover:bg-bolaria-sageLight';
  }
  renderOrders();
}

async function performOrderAction(button) {
  const orderId = button.dataset.orderId;
  const action = button.dataset.orderAction;
  const order = adminState.orders.find((item) => item.id === orderId);
  if (!order) throw new Error('Atualize a lista antes de alterar este pedido.');

  let body = {};
  if (action === 'approve') {
    if (order.fulfillment === 'delivery') {
      const rawFee = button.closest('[data-order-row]').querySelector('[data-delivery-fee]').value.trim();
      const amount = Number(rawFee);
      if (!/^\d+(?:\.\d{1,2})?$/.test(rawFee)
        || !Number.isFinite(amount) || !Number.isSafeInteger(Math.round(amount * 100))) {
        throw new Error('Informe um valor válido para o frete combinado, incluindo 0 se não houver cobrança.');
      }
      body.deliveryFeeCents = Math.round(amount * 100);
    }
    const feeConfirmation = order.fulfillment === 'delivery'
      ? ` O frete combinado será ${formatAdminCurrency(body.deliveryFeeCents)}.`
      : '';
    if (!window.confirm(`Aprovar este pedido?${feeConfirmation}`)) return;
  } else if (action === 'reject') {
    if (!window.confirm('Rejeitar este pedido? Essa decisão não poderá ser desfeita.')) return;
  } else if (action === 'cancel') {
    if (!window.confirm('Cancelar este pedido aprovado? Essa decisão não poderá ser desfeita.')) return;
  } else {
    throw new Error('Ação de pedido desconhecida.');
  }

  button.disabled = true;
  try {
    await adminRequest(`/api/admin/orders/${encodeURIComponent(orderId)}/${action}`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    if (action === 'approve') {
      showFeedback('Pedido aprovado. A mensagem está no histórico para revisão e envio manual.');
      try {
        await refreshOrders('history');
      } catch (error) {
        showFeedback(`Pedido aprovado, mas não foi possível atualizar o histórico: ${error.message}`, true);
      }
    } else {
      showFeedback(action === 'reject' ? 'Pedido rejeitado.' : 'Pedido cancelado.');
      try {
        await refreshOrders();
      } catch (error) {
        showFeedback(`A ação foi salva, mas não foi possível atualizar a lista: ${error.message}`, true);
      }
    }
  } finally {
    button.disabled = false;
  }
}

async function generateOrderReceiptLink(button) {
  const orderId = button.dataset.orderId;
  const order = adminState.orders.find((item) => item.id === orderId);
  if (!order || order.status !== 'approved') throw new Error('O PDF só pode ser gerado para um pedido aprovado.');

  button.disabled = true;
  try {
    const result = await adminRequest(`/api/admin/orders/${encodeURIComponent(orderId)}/receipt-link`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const receiptUrl = new URL(result.url);
    const expectedOrigin = new URL(adminUrl('/')).origin;
    if (receiptUrl.origin !== expectedOrigin
      || receiptUrl.pathname !== `/api/order-receipts/${orderId}.pdf`
      || !receiptUrl.searchParams.has('token')
      || !Number.isSafeInteger(result.expiresAt)
      || result.expiresAt <= Date.now()
      || result.expiresAt > Date.now() + 7 * 24 * 60 * 60 * 1000 + 5000) {
      throw new Error('O servidor retornou um link de PDF inválido ou com validade incorreta.');
    }
    adminState.receiptLinks[orderId] = {
      url: receiptUrl.toString(),
      expiresAt: result.expiresAt,
    };
    renderOrders();
    showFeedback('Link do PDF gerado. Ele expira em 7 dias e foi incluído na mensagem de aprovação.');
  } finally {
    button.disabled = false;
  }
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
  renderSizeRows();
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
  renderSizeRows(product.tamanhos || []);
  admin$('#product-form-title').textContent = 'Editar produto';
  admin$('#cancel-product-edit').classList.remove('hidden');
  admin$('#image-preview').classList.toggle('hidden', !adminState.imageUrl);
  if (adminState.imageUrl) admin$('#image-preview img').src = adminState.imageUrl;
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function updateProductAvailabilityControls(product, button) {
  const available = product.disponivel === true;
  button.setAttribute('aria-checked', String(available));
  button.setAttribute(
    'aria-label',
    `${product.nome}: ${available ? 'disponível' : 'indisponível'}`,
  );
  button.classList?.toggle('bg-bolaria-olive', available);
  button.classList?.toggle('bg-gray-300', !available);
  const thumb = button.querySelector?.('[data-switch-thumb]');
  thumb?.classList?.toggle('translate-x-5', available);
  thumb?.classList?.toggle('translate-x-0', !available);
  const status = button.closest('[data-product-row]')?.querySelector('[data-product-availability]');
  if (status) status.textContent = ` · ${available ? 'Disponível' : 'Indisponível'}`;
  if (adminState.editingProductId === product.id) {
    admin$('#product-form').elements.namedItem('disponivel').checked = available;
  }
}

async function toggleProductAvailability(product, button) {
  const previousAvailability = product.disponivel === true;
  const available = !previousAvailability;
  product.disponivel = available;
  button.disabled = true;
  updateProductAvailabilityControls(product, button);
  try {
    await adminRequest(`/api/admin/products/${encodeURIComponent(product.id)}/availability`, {
      method: 'PATCH',
      body: JSON.stringify({ available }),
    });
  } catch (error) {
    product.disponivel = previousAvailability;
    updateProductAvailabilityControls(product, button);
    throw error;
  } finally {
    button.disabled = false;
  }
}

async function convertImageToWebP(file) {
  if (file.size > MAX_IMAGE_BYTES) throw new Error('A foto original deve ter até 5 MB.');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Envie uma imagem JPG, PNG ou WebP.');
  }
  if (file.type === 'image/webp') return file;

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('Não foi possível abrir esta imagem para conversão.');
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Este navegador não permite converter imagens.');
    context.drawImage(bitmap, 0, 0);
    const webp = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9));
    if (!webp || webp.type !== 'image/webp') throw new Error('Este navegador não conseguiu converter a imagem para WebP.');
    if (webp.size > MAX_IMAGE_BYTES) throw new Error('A imagem convertida excede o limite de 5 MB.');
    const name = file.name.replace(/\.[^.]+$/, '') || 'produto';
    return new File([webp], `${name}.webp`, { type: 'image/webp', lastModified: Date.now() });
  } finally {
    bitmap.close();
  }
}

async function saveProduct(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const tamanhos = collectProductSizes(readSizeRows());
  const rawPrice = adminFormValue(form, 'preco').trim();
  const parsedPrice = tamanhos.length ? Math.min(...tamanhos.map((size) => size.preco)) : Number(rawPrice);
  if (!tamanhos.length && (rawPrice === '' || !Number.isFinite(parsedPrice) || parsedPrice < 0 || parsedPrice > 100000)) {
    throw new Error('Informe o preço do produto entre R$ 0,00 e R$ 100.000,00.');
  }

  const selectedImage = form.elements.namedItem('image').files[0];
  if (selectedImage) {
    const imageFile = await convertImageToWebP(selectedImage);
    const upload = new FormData();
    upload.set('image', imageFile, imageFile.name);
    const result = await adminRequest('/api/admin/upload', { method: 'POST', body: upload });
    adminState.imageKey = result.imageKey;
    adminState.imageUrl = result.imageUrl;
  }

  const product = {
    nome: adminFormValue(form, 'nome').trim(),
    categoria: adminFormValue(form, 'categoria'),
    descricao: adminFormValue(form, 'descricao').trim(),
    preco: parsedPrice,
    tamanhos,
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
  const customLinks = [...form.querySelectorAll('[data-custom-link]')].map((row) => ({
    title: row.querySelector('[data-custom-link-title]').value.trim(),
    url: row.querySelector('[data-custom-link-url]').value.trim(),
    icon: row.querySelector('[data-custom-link-icon]').value,
  }));
  if (customLinks.some((link) => !link.title || !link.url)) {
    throw new Error('Preencha o nome e o link de cada botão personalizado ou remova a linha vazia.');
  }
  if (customLinks.length > 20) throw new Error('Cada loja pode ter até 20 botões personalizados.');
  const originAddress = form.querySelector('[data-delivery-origin]').value.trim();
  if (originAddress.length > 300) throw new Error('O endereço de origem deve ter até 300 caracteres.');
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
      customLinks,
      deliveryOriginAddress: originAddress,
    }),
  });
  await refreshMenu();
  showFeedback(`Configurações da unidade ${adminState.units.find((unit) => unit.id === unitId)?.nome || ''} atualizadas.`);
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
  link.download = `la-bolaria-backup-${new Date().toISOString().slice(0, 10)}.zip`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(file), 1000);
  showFeedback('Backup ZIP do banco e das fotos exportado.');
}

async function uploadBackupZip(file) {
  const upload = await adminRequest('/api/admin/backup/import/start', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  const uploadId = upload.uploadId;
  if (typeof uploadId !== 'string' || !/^[a-f0-9-]{36}$/i.test(uploadId)) {
    throw new Error('O servidor retornou um identificador de envio inválido.');
  }
  try {
    if (!Number.isSafeInteger(upload.chunkBytes) || upload.chunkBytes <= 0) {
      throw new Error('O servidor retornou um tamanho de parte inválido.');
    }
    const chunks = Math.ceil(file.size / upload.chunkBytes);
    for (let index = 0; index < chunks; index += 1) {
      const start = index * upload.chunkBytes;
      const part = file.slice(start, Math.min(start + upload.chunkBytes, file.size));
      await adminRequest(`/api/admin/backup/import/chunk/${encodeURIComponent(uploadId)}/${index}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: part,
      });
      showFeedback(`Enviando backup: ${Math.round(((index + 1) / chunks) * 100)}%.`);
    }
    return await adminRequest('/api/admin/backup/import/complete', {
      method: 'POST',
      body: JSON.stringify({ uploadId, size: file.size, chunks }),
    });
  } catch (error) {
    try {
      await adminRequest(`/api/admin/backup/import/cancel/${encodeURIComponent(uploadId)}`, { method: 'DELETE' });
    } catch (cleanupError) {
      console.error('Não foi possível cancelar o envio incompleto do backup.', cleanupError);
      throw new Error(`${error.message} Também não foi possível limpar as partes temporárias do backup.`);
    }
    throw error;
  }
}

async function importBackup(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const file = form.elements.namedItem('backup').files[0];
  if (!file) throw new Error('Selecione um arquivo ZIP ou JSON de backup.');
  if (!file.size) throw new Error('O arquivo selecionado está vazio.');
  const isZip = /\.zip$/i.test(file.name) || /zip/i.test(file.type);
  if (file.size > (isZip ? 150 : 20) * 1024 * 1024) {
    throw new Error(`O arquivo ${isZip ? 'ZIP' : 'JSON'} excede o limite permitido.`);
  }

  let result;
  if (isZip) {
    if (!window.confirm('A importação substituirá os dados atuais, inclusive pedidos, e restaurará as fotos incluídas no ZIP. Deseja continuar?')) return;
    result = await uploadBackupZip(file);
  } else {
    const content = await file.text();
    try {
      JSON.parse(content);
    } catch {
      throw new Error('O arquivo selecionado não contém JSON válido.');
    }
    if (!window.confirm('A importação substituirá lojas, links, categorias, produtos e pedidos atuais. Deseja continuar?')) return;
    result = await adminRequest('/api/admin/backup/import', { method: 'POST', body: content });
  }

  form.reset();
  await refreshMenu();
  showFeedback(`Backup importado: ${result.imported.units} lojas, ${result.imported.categories} categorias, ${result.imported.products} produtos e ${result.imported.images || 0} fotos.`);
}

async function handleGoogleCredential(credential) {
  if (typeof credential !== 'string' || !credential) {
    throw new Error('O Google não retornou uma credencial válida.');
  }
  const result = await adminRequest('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({ credential }),
  });
  adminState.token = result.token;
  sessionStorage.setItem('labolaria-admin-token', result.token);
  setAuthenticated(true);
  showFeedback(`Acesso autorizado para ${result.email}.`);
  await refreshMenu();
  await refreshOrders();
  await handleApprovalLink();
}

async function initializeGoogleSignIn() {
  const { clientId } = await adminRequest('/api/auth/google/config');
  await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = resolve;
    script.onerror = () => reject(new Error('Não foi possível carregar o login do Google.'));
    document.head.appendChild(script);
  });
  if (!window.google?.accounts?.id) throw new Error('O login do Google não ficou disponível.');
  window.google.accounts.id.initialize({
    client_id: clientId,
    callback: ({ credential }) => {
      handleGoogleCredential(credential).catch((error) => showFeedback(error.message, true));
    },
    auto_select: false,
  });
  window.google.accounts.id.renderButton(admin$('#google-signin-button'), {
    theme: 'outline',
    size: 'large',
    shape: 'pill',
    text: 'signin_with',
    width: 320,
  });
}

async function deleteUnit(unitId) {
  const unit = adminState.units.find((item) => item.id === unitId);
  if (!unit) return;
  const typedName = window.prompt(`Para confirmar a exclusão permanente, digite o nome exato da loja: "${unit.nome}"`);
  if (typedName === null) return;
  if (typedName !== unit.nome) {
    showFeedback('O nome digitado não confere. A loja não foi apagada.', true);
    return;
  }
  await adminRequest(`/api/admin/units/${encodeURIComponent(unit.id)}`, { method: 'DELETE' });
  await refreshMenu();
  showFeedback('Loja apagada.');
}

function logoutAdmin() {
  sessionStorage.removeItem('labolaria-admin-token');
  adminState.token = '';
  window.google?.accounts?.id?.disableAutoSelect();
  setAuthenticated(false);
  showFeedback('Você saiu do painel.');
  window.location.assign('/');
}

document.addEventListener('DOMContentLoaded', async () => {
  if (!adminApiUrl) {
    showFeedback('O painel precisa do endereço do Worker em script/config.js antes do primeiro acesso.', true);
    return;
  }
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
    const deleteUnitButton = event.target.closest('[data-delete-unit]');
    if (deleteUnitButton) {
      deleteUnit(deleteUnitButton.dataset.deleteUnit).catch((error) => showFeedback(error.message, true));
      return;
    }

    const button = event.target.closest('[data-edit-link]');
    if (button) {
      const form = button.closest('[data-unit-form]');
      const field = form.elements.namedItem(button.dataset.editLink);
      field.disabled = false;
      field.focus();
      button.textContent = field.value.trim() ? 'Editando botão' : 'Adicionando botão';
      return;
    }

    const addButton = event.target.closest('[data-add-custom-link]');
    if (addButton) {
      const form = addButton.closest('[data-unit-form]');
      const list = form.querySelector('[data-custom-links-list]');
      if (list.children.length >= 20) {
        showFeedback('Cada loja pode ter até 20 botões personalizados.', true);
        return;
      }
      list.insertAdjacentHTML('beforeend', renderCustomLinkRow());
      list.lastElementChild.querySelector('[data-custom-link-title]').focus();
      return;
    }

    const removeButton = event.target.closest('[data-remove-custom-link]');
    if (removeButton) {
      removeButton.closest('[data-custom-link]').remove();
      return;
    }

    const moveButton = event.target.closest('[data-move-custom-link]');
    if (moveButton) {
      const row = moveButton.closest('[data-custom-link]');
      const sibling = moveButton.dataset.moveCustomLink === 'up' ? row.previousElementSibling : row.nextElementSibling;
      if (!sibling) return;
      if (moveButton.dataset.moveCustomLink === 'up') row.parentElement.insertBefore(row, sibling);
      else row.parentElement.insertBefore(sibling, row);
    }
  });
  admin$('#order-filters').addEventListener('click', (event) => {
    const button = event.target.closest('[data-order-view]');
    if (!button) return;
    refreshOrders(button.dataset.orderView).catch((error) => showFeedback(error.message, true));
  });
  admin$('#order-sort').value = adminState.orderSort;
  admin$('#order-sort').addEventListener('change', (event) => {
    adminState.orderSort = event.target.value === 'newest' ? 'newest' : 'oldest';
    try {
      localStorage.setItem('labolaria-order-sort', adminState.orderSort);
    } catch {
      // Preferência apenas local; sem armazenamento, vale até recarregar.
    }
    renderOrders();
  });
  admin$('#refresh-orders').addEventListener('click', () => {
    refreshOrders().catch((error) => showFeedback(error.message, true));
  });
  admin$('#orders-list').addEventListener('click', async (event) => {
    const actionButton = event.target.closest('[data-order-action]');
    if (actionButton) {
      try {
        await performOrderAction(actionButton);
      } catch (error) {
        showFeedback(error.message, true);
      }
      return;
    }

    const receiptButton = event.target.closest('[data-order-receipt]');
    if (receiptButton) {
      try {
        await generateOrderReceiptLink(receiptButton);
      } catch (error) {
        showFeedback(error.message, true);
      }
      return;
    }

    const copyReceiptButton = event.target.closest('[data-copy-receipt-link]');
    if (copyReceiptButton) {
      try {
        const receiptLink = adminState.receiptLinks[copyReceiptButton.dataset.orderId];
        if (!receiptLink) throw new Error('Gere um link de PDF válido antes de copiá-lo.');
        if (!navigator.clipboard?.writeText) throw new Error('A cópia não está disponível neste navegador.');
        await navigator.clipboard.writeText(receiptLink.url);
        showFeedback('Link protegido do PDF copiado. Ele expira em 7 dias.');
      } catch (error) {
        showFeedback(error.message, true);
      }
      return;
    }

    const copyButton = event.target.closest('[data-copy-order-message]');
    if (copyButton) {
      try {
        const message = copyButton.closest('[data-order-row]').querySelector('[data-order-message]').value;
        if (!navigator.clipboard?.writeText) throw new Error('A cópia não está disponível neste navegador.');
        await navigator.clipboard.writeText(message);
        showFeedback('Mensagem copiada. Revise e envie manualmente pelo WhatsApp.');
      } catch (error) {
        showFeedback(error.message, true);
      }
    }
  });
  admin$('#logout').addEventListener('click', logoutAdmin);
  admin$('#new-product').addEventListener('click', resetProductForm);
  admin$('#add-size').addEventListener('click', () => {
    try { addSizeRows([{}]); } catch (error) { showFeedback(error.message, true); }
  });
  admin$('#add-default-sizes').addEventListener('click', () => {
    try { addSizeRows(DEFAULT_SIZE_NAMES.map((nome) => ({ nome }))); } catch (error) { showFeedback(error.message, true); }
  });
  admin$('#size-rows').addEventListener('click', (event) => {
    const remove = event.target.closest('[data-remove-size]');
    if (!remove) return;
    remove.closest('[data-size-row]').remove();
    updatePriceFieldForSizes();
  });
  admin$('#cancel-product-edit').addEventListener('click', resetProductForm);
  admin$('#remove-image').addEventListener('click', () => {
    adminState.imageKey = '';
    adminState.imageUrl = '';
    admin$('#product-form').elements.namedItem('image').value = '';
    admin$('#image-preview').classList.add('hidden');
  });
  admin$('#product-list').addEventListener('click', async (event) => {
    const editButton = event.target.closest('[data-edit-product]');
    const availabilityButton = event.target.closest('[data-toggle-availability]');
    const deleteButton = event.target.closest('[data-delete-product]');
    try {
      if (editButton) {
        const product = adminState.products.find((item) => item.id === editButton.dataset.editProduct);
        if (product) editProduct(product);
      } else if (availabilityButton) {
        const product = adminState.products.find((item) => item.id === availabilityButton.dataset.toggleAvailability);
        if (product) await toggleProductAvailability(product, availabilityButton);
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

  if (adminState.token) {
    try {
      await adminRequest('/api/admin/session');
      setAuthenticated(true);
      await refreshMenu();
      try {
        await refreshOrders();
        await handleApprovalLink();
      } catch (error) {
        showFeedback(error.message, true);
      }
    } catch (error) {
      sessionStorage.removeItem('labolaria-admin-token');
      adminState.token = '';
      setAuthenticated(false);
      showFeedback(error.message, true);
    }
  }
  if (!adminState.token) {
    try {
      await initializeGoogleSignIn();
    } catch (error) {
      showFeedback(error.message, true);
    }
  }
});
