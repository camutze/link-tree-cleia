/**
 * La Bolaria · Cardápio compartilhado entre as lojas.
 *
 * Categorias, produtos, preços, fotos e disponibilidade vêm de `/api/menu` e são
 * cadastrados no painel administrativo. A loja ativa chega pelo parâmetro `?unidade=`.
 */

const CATEGORIA_TODOS = { id: 'todos', nome: 'Todos', icone: 'layout-grid', cor: '#3B4B26' };
const COR_PADRAO = '#688048';

let categorias = [CATEGORIA_TODOS];
let bolos = [];

function requestedUnitId() {
  return new URLSearchParams(window.location.search).get('unidade') || '';
}

const STORAGE_KEY = `labolaria-${requestedUnitId() || 'sem-loja'}:sacola`;
let unidades = [];

/** Remove acentos e caixa ("Fubá" → "fuba"). */
function normalize(text) {
  return (text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** Mistura uma cor com branco (p > 0) ou com preto (p < 0). */
function clarear(hex, p) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c) => Math.max(0, Math.min(255, Math.round(p >= 0 ? c + (255 - c) * p : c * (1 + p))));
  const r = mix((n >> 16) & 255), g = mix((n >> 8) & 255), b = mix(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

const state = {
  categoria: 'todos',
  busca: '',
  sacola: {}, // { [id]: quantidade }; restaurada de localStorage após carregar o catálogo
  unidadeId: requestedUnitId(),
};
let orderSubmitting = false;

const $ = (sel) => document.querySelector(sel);

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text ?? '';
  return div.innerHTML;
}

function refreshIcons() {
  if (window.lucide) window.lucide.createIcons();
}

/* ---------- Sacola (persistida no navegador) ---------- */
function loadBag() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    const valid = {};
    for (const [id, qtd] of Object.entries(raw)) {
      const bolo = bolos.find((b) => b.id === id);
      if (bolo && isValidPrice(bolo.preco) && bolo.disponivel !== false && Number.isInteger(qtd) && qtd > 0) {
        valid[id] = Math.min(qtd, 99);
      }
    }
    return valid;
  } catch {
    return {};
  }
}

function saveBag() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.sacola));
  } catch {
    /* modo privado: segue sem persistir */
  }
}

function bagCount() {
  return Object.values(state.sacola).reduce((sum, n) => sum + n, 0);
}

function bagSubtotalCents() {
  return Object.entries(state.sacola).reduce((sum, [id, quantity]) => {
    const product = bolos.find((item) => item.id === id);
    return sum + (product ? Math.round(product.preco * 100) * quantity : 0);
  }, 0);
}

function setQty(id, qtd) {
  const next = Math.max(0, Math.min(99, qtd));
  if (next === 0) delete state.sacola[id];
  else state.sacola[id] = next;
  saveBag();
  updateCardAction(id);
  renderBag();
}

/* ---------- Visual do produto ---------- */
function categoriaDe(bolo) {
  return categorias.find((c) => c.id === bolo.categoria);
}

/** Foto do produto ou, sem foto, o ícone da categoria sobre a cor dela. */
function productVisual(bolo, { iconSize = 'h-10 w-10', frameSize = 'h-20 w-20' } = {}) {
  if (bolo.imagem) {
    return `<img src="${escapeHtml(bolo.imagem)}" alt="${escapeHtml(bolo.nome)}" loading="lazy" class="product-photo h-full w-full object-cover" />`;
  }
  const categoria = categoriaDe(bolo);
  return `
    <span class="flex h-full w-full items-center justify-center" aria-hidden="true">
      <span class="flex ${frameSize} items-center justify-center rounded-full bg-white/75 shadow-sm" style="color:${categoria?.cor || COR_PADRAO}">
        <i data-lucide="${escapeHtml(categoria?.icone || 'cake')}" class="${iconSize}"></i>
      </span>
    </span>`;
}

function productBackground(bolo) {
  const cor = categoriaDe(bolo)?.cor || COR_PADRAO;
  return `linear-gradient(160deg, ${clarear(cor, 0.88)} 0%, ${clarear(cor, 0.72)} 100%)`;
}

/* ---------- Filtros ---------- */
function renderChips() {
  $('#chips').innerHTML = categorias
    .map((c) => {
      const total = c.id === 'todos' ? bolos.length : bolos.filter((b) => b.categoria === c.id).length;
      return `
        <button type="button" class="chip flex shrink-0 items-center gap-2 rounded-full border bg-white px-4 py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-bolaria-gold"
          style="--chip:${c.cor}" data-categoria="${escapeHtml(c.id)}" aria-pressed="${state.categoria === c.id}">
          <i data-lucide="${escapeHtml(c.icone)}" class="h-4 w-4" aria-hidden="true"></i>
          ${escapeHtml(c.nome)}
          <span class="chip-count rounded-full px-2 text-[11px] font-bold">${total}</span>
        </button>`;
    })
    .join('');
}

function filteredBolos() {
  const termo = normalize(state.busca);
  return bolos.filter((b) => {
    if (state.categoria !== 'todos' && b.categoria !== state.categoria) return false;
    if (!termo) return true;
    const cat = categorias.find((c) => c.id === b.categoria);
    const alvo = normalize([b.nome, b.descricao, cat?.nome, ...(b.tags || [])].join(' '));
    return termo.split(/\s+/).every((t) => alvo.includes(t));
  });
}

/* ---------- Cards ---------- */
function actionHtml(bolo) {
  if (bolo.disponivel === false) {
    return `<span class="rounded-full bg-bolaria-sageLight px-4 py-2 text-xs font-semibold uppercase tracking-wide text-bolaria-forest/60">Indisponível</span>`;
  }
  const qtd = state.sacola[bolo.id] || 0;
  if (!qtd) {
    return `
      <button type="button" data-add="${bolo.id}"
        class="flex items-center gap-1.5 rounded-full bg-bolaria-gold px-4 py-2.5 text-sm font-bold text-bolaria-oliveDark shadow-sm shadow-bolaria-gold/40 transition hover:-translate-y-0.5 hover:bg-[#EBC377] hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-bolaria-oliveDark focus-visible:ring-offset-2"
        aria-label="Adicionar ${escapeHtml(bolo.nome)} ao pedido">
        <i data-lucide="plus" class="h-4 w-4" aria-hidden="true"></i> Adicionar
      </button>`;
  }
  return `
    <div class="flex items-center gap-1 rounded-full bg-bolaria-creamWarm p-1 ring-1 ring-bolaria-creamBorder" role="group" aria-label="Quantidade de ${escapeHtml(bolo.nome)}">
      <button type="button" data-dec="${bolo.id}" class="flex h-9 w-9 items-center justify-center rounded-full bg-white text-bolaria-oliveDark shadow-sm transition hover:bg-bolaria-oliveDark hover:text-white" aria-label="Diminuir">
        <i data-lucide="${qtd === 1 ? 'trash-2' : 'minus'}" class="h-4 w-4" aria-hidden="true"></i>
      </button>
      <span class="pop w-8 text-center text-sm font-bold text-bolaria-oliveDark" aria-live="polite">${qtd}</span>
      <button type="button" data-inc="${bolo.id}" class="flex h-9 w-9 items-center justify-center rounded-full bg-bolaria-olive text-white shadow-sm transition hover:bg-bolaria-oliveDark" aria-label="Aumentar">
        <i data-lucide="plus" class="h-4 w-4" aria-hidden="true"></i>
      </button>
    </div>`;
}

function cardHtml(bolo, index) {
  const categoria = categoriaDe(bolo);
  const tags = (bolo.tags || [])
    .map((t) => `<span class="rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-bolaria-oliveDark shadow-sm">${escapeHtml(t)}</span>`)
    .join('');

  return `
    <article class="menu-card fade-in-up flex flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-black/5" style="--accent:${categoria?.cor || COR_PADRAO};animation-delay:${Math.min(index, 8) * 0.04}s">
      <div class="relative aspect-[4/3] overflow-hidden" style="background:${productBackground(bolo)}">
        ${productVisual(bolo)}
        <div class="absolute left-3 top-3 flex flex-wrap gap-1.5">${tags}</div>
      </div>
      <div class="card-accent h-1 w-full"></div>
      <div class="flex flex-1 flex-col gap-3 p-5">
        <div>
          <p class="text-[11px] font-bold uppercase tracking-[0.18em]" style="color:var(--accent)">${escapeHtml(categoria?.nome || '')}</p>
          <h3 class="mt-1 font-serif text-xl font-semibold leading-snug text-bolaria-oliveDark">${escapeHtml(bolo.nome)}</h3>
          ${bolo.descricao ? `<p class="mt-1.5 text-sm leading-relaxed text-bolaria-forest/70">${escapeHtml(bolo.descricao)}</p>` : ''}
        </div>
        <div class="mt-auto flex flex-wrap items-center justify-between gap-3 pt-1">
          <span class="text-sm font-semibold text-bolaria-oliveDark">${formatCurrency(bolo.preco)}</span>
          <div class="flex flex-wrap items-center gap-2">
            <div data-action="${bolo.id}">${actionHtml(bolo)}</div>
          </div>
        </div>
      </div>
    </article>`;
}

function sectionHeaderHtml(cat, primeira) {
  return `
    <div class="col-span-full ${primeira ? '' : 'mt-8'} flex items-end gap-4 border-b-2 pb-3" style="border-color:${cat.cor}40">
      <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-md" style="background:${cat.cor}"><i data-lucide="${escapeHtml(cat.icone)}" class="h-5 w-5" aria-hidden="true"></i></span>
      <div>
        <h2 class="font-serif text-2xl font-semibold leading-tight md:text-3xl" style="color:${cat.cor}">${escapeHtml(cat.nome)}</h2>
        ${cat.descricao ? `<p class="mt-0.5 text-sm text-bolaria-forest/65">${escapeHtml(cat.descricao)}</p>` : ''}
      </div>
    </div>`;
}

function renderGrid() {
  const lista = filteredBolos();
  let html = '';
  if (state.categoria === 'todos') {
    // Agrupa por categoria, com um título colorido em cada grupo
    let i = 0;
    categorias.slice(1).forEach((cat) => {
      const doGrupo = lista.filter((b) => b.categoria === cat.id);
      if (!doGrupo.length) return;
      html += sectionHeaderHtml(cat, i === 0) + doGrupo.map((b) => cardHtml(b, i++)).join('');
    });
  } else {
    const cat = categorias.find((c) => c.id === state.categoria);
    html = (lista.length ? sectionHeaderHtml(cat, true) : '') + lista.map(cardHtml).join('');
  }
  $('#grid').innerHTML = html;
  $('#empty').classList.toggle('hidden', lista.length > 0);
  const cat = categorias.find((c) => c.id === state.categoria);
  $('#result-info').textContent =
    `${lista.length} ${lista.length === 1 ? 'opção' : 'opções'}` +
    (state.categoria !== 'todos' ? ` em ${cat.nome}` : '') +
    (state.busca.trim() ? ` para “${state.busca.trim()}”` : '');
  refreshIcons();
}

function formatCurrency(value) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

function unidadeAtiva() {
  return unidades.find((unit) => unit.id === state.unidadeId)
    || { id: state.unidadeId, slug: '', nome: 'Loja não identificada', whatsapp: '' };
}

function formatPhone(number) {
  if (number.length === 13 && number.startsWith('55')) {
    return `+55 (${number.slice(2, 4)}) ${number.slice(4, 9)}-${number.slice(9)}`;
  }
  if (number.length === 12 && number.startsWith('55')) {
    return `+55 (${number.slice(2, 4)}) ${number.slice(4, 8)}-${number.slice(8)}`;
  }
  if (number.length === 11) return `(${number.slice(0, 2)}) ${number.slice(2, 7)}-${number.slice(7)}`;
  if (number.length === 10) return `(${number.slice(0, 2)}) ${number.slice(2, 6)}-${number.slice(6)}`;
  return number ? `+${number}` : '';
}

function renderUnitDetails() {
  const unit = unidadeAtiva();
  const number = unit.whatsapp || '';
  const homeLink = $('#unit-home-link');
  homeLink.href = unit.slug ? `../${encodeURIComponent(unit.slug)}` : '#';
  homeLink.setAttribute('aria-disabled', String(!unit.slug));
  homeLink.classList.toggle('pointer-events-none', !unit.slug);
  $('#unit-heading').textContent = `${unit.nome} · Curitiba`;
  document.querySelectorAll('[data-unit-name]').forEach((element) => {
    element.textContent = unit.nome;
  });

  const contactLink = $('#contact-whatsapp');
  contactLink.href = number
    ? `https://wa.me/${number}?text=${encodeURIComponent(`Olá! Vim pelo cardápio online da La Bolaria ${unit.nome} e gostaria de tirar uma dúvida.`)}`
    : '#';
  contactLink.setAttribute('aria-disabled', String(!number));
  contactLink.classList.toggle('pointer-events-none', !number);
  contactLink.classList.toggle('opacity-60', !number);

  const footerLink = $('#footer-whatsapp');
  footerLink.href = number ? `https://wa.me/${number}` : '#';
  footerLink.setAttribute('aria-disabled', String(!number));
  footerLink.classList.toggle('pointer-events-none', !number);
  footerLink.classList.toggle('opacity-60', !number);
  footerLink.querySelector('[data-whatsapp-label]').textContent = number
    ? formatPhone(number)
    : 'WhatsApp não cadastrado';
  $('#unit-whatsapp-status').textContent = number
    ? ''
    : `O WhatsApp da unidade ${unit.nome} ainda não foi cadastrado. Entre em contato com a La Bolaria por outro canal.`;
  $('#unit-whatsapp-status').classList.toggle('hidden', Boolean(number));
  const sendButton = $('#bag-send');
  sendButton.disabled = !number;
  sendButton.classList.toggle('cursor-not-allowed', !number);
  sendButton.classList.toggle('opacity-60', !number);
  $('#bag-send-label').textContent = number
    ? 'Enviar pedido pelo WhatsApp'
    : 'WhatsApp da unidade não cadastrado';
}

function setupDeliveryOption() {
  const unit = unidadeAtiva();
  const option = $('#delivery-option');
  const fields = $('#delivery-fields');
  const fulfillment = $('#bag-fulfillment');
  const address = $('#delivery-address');
  option.hidden = !unit.deliveryEnabled;
  const updateDeliveryFields = () => {
    const deliverySelected = fulfillment.value === 'delivery' && unit.deliveryEnabled;
    fields.classList.toggle('hidden', !deliverySelected);
    address.required = deliverySelected;
    if (!deliverySelected) {
      address.value = '';
      $('#delivery-address-details').value = '';
    }
  };
  fulfillment.addEventListener('change', updateDeliveryFields);
  updateDeliveryFields();
}

function showMenuStatus(message) {
  const status = $('#menu-status');
  status.textContent = message;
  status.classList.toggle('hidden', !message);
}

function isValidPrice(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/** Carrega o catálogo da API. Em falha, mostra o aviso sem apagar a sacola salva. */
async function loadRemoteMenu() {
  const apiUrl = window.LABOLARIA_API_URL?.trim().replace(/\/+$/, '');
  if (!apiUrl) {
    showMenuStatus('O endereço do cardápio não está configurado.');
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${apiUrl}/api/menu`, { signal: controller.signal });
    if (!response.ok) throw new Error(`O servidor respondeu ${response.status}.`);
    const menu = await response.json();
    if (!Array.isArray(menu.categories) || !Array.isArray(menu.products)) {
      throw new Error('O servidor retornou um cardápio inválido.');
    }
    if (Array.isArray(menu.units)) unidades = menu.units;
    categorias = [CATEGORIA_TODOS, ...menu.categories];
    bolos = menu.products.filter((product) => isValidPrice(product.preco));
    state.sacola = loadBag();
    saveBag();
    if (!bolos.length) showMenuStatus('O cardápio está sendo preparado. Volte em instantes!');
  } catch (error) {
    console.error('Não foi possível carregar o cardápio atualizado.', error);
    showMenuStatus('Não foi possível carregar o cardápio. Verifique sua conexão e recarregue a página.');
  } finally {
    clearTimeout(timeout);
  }
}

function updateCardAction(id) {
  const slot = document.querySelector(`[data-action="${CSS.escape(id)}"]`);
  const bolo = bolos.find((b) => b.id === id);
  if (slot && bolo) {
    slot.innerHTML = actionHtml(bolo);
    refreshIcons();
  }
}

/* ---------- Sacola / pedido ---------- */
function renderBag() {
  const count = bagCount();
  const ids = Object.keys(state.sacola);

  document.querySelectorAll('[data-bag-count]').forEach((el) => {
    el.textContent = count;
    el.classList.toggle('hidden', count === 0);
  });
  const bar = $('#bag-bar');
  bar.classList.toggle('translate-y-[150%]', count === 0);
  bar.setAttribute('aria-hidden', String(count === 0));
  bar.querySelector('button').tabIndex = count === 0 ? -1 : 0;
  $('#bag-bar-label').textContent = `${count} ${count === 1 ? 'item' : 'itens'} no pedido`;

  const list = $('#bag-list');
  if (!ids.length) {
    list.innerHTML = `
      <div class="flex flex-col items-center gap-3 py-12 text-center text-bolaria-forest/70">
        <span class="flex h-16 w-16 items-center justify-center rounded-full bg-bolaria-creamWarm text-bolaria-goldDark"><i data-lucide="shopping-bag" class="h-7 w-7"></i></span>
        <p class="font-serif text-lg text-bolaria-oliveDark">Seu pedido está vazio</p>
        <p class="max-w-[16rem] text-sm">Adicione os sabores que quiser e envie tudo de uma vez pelo WhatsApp.</p>
      </div>`;
  } else {
    list.innerHTML = ids
      .map((id) => {
        const b = bolos.find((x) => x.id === id);
        const qtd = state.sacola[id];
        const cat = categorias.find((c) => c.id === b.categoria);
        return `
          <li class="flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-black/5">
            <span class="h-14 w-14 shrink-0 overflow-hidden rounded-xl" style="background:${productBackground(b)}">
              ${productVisual(b, { iconSize: 'h-5 w-5', frameSize: 'h-9 w-9' })}
            </span>
            <div class="min-w-0 flex-1">
              <p class="line-clamp-2 font-serif font-semibold leading-tight text-bolaria-oliveDark">${escapeHtml(b.nome)}</p>
              <p class="mt-0.5 text-xs font-semibold" style="color:${cat?.cor}">${escapeHtml(cat?.nome || '')}</p>
              <p class="mt-0.5 text-xs text-bolaria-forest/60">${formatCurrency(b.preco)} cada</p>
            </div>
            <div class="flex items-center gap-1 rounded-full bg-bolaria-creamWarm p-1">
              <button type="button" data-dec="${id}" class="flex h-8 w-8 items-center justify-center rounded-full bg-white text-bolaria-oliveDark hover:bg-bolaria-oliveDark hover:text-white" aria-label="Diminuir ${escapeHtml(b.nome)}">
                <i data-lucide="${qtd === 1 ? 'trash-2' : 'minus'}" class="h-3.5 w-3.5"></i>
              </button>
              <span class="w-6 text-center text-sm font-bold">${qtd}</span>
              <button type="button" data-inc="${id}" class="flex h-8 w-8 items-center justify-center rounded-full bg-bolaria-olive text-white hover:bg-bolaria-oliveDark" aria-label="Aumentar ${escapeHtml(b.nome)}">
                <i data-lucide="plus" class="h-3.5 w-3.5"></i>
              </button>
            </div>
          </li>`;
      })
      .join('');
  }
  $('#bag-subtotal').textContent = formatCurrency(bagSubtotalCents() / 100);
  $('#bag-footer').classList.toggle('hidden', !ids.length);
  refreshIcons();
}

function buildWhatsAppUrl(order) {
  const unit = unidadeAtiva();
  const lines = order.items.map((item) =>
    `• ${item.quantity}x ${item.name} — ${formatCurrency(item.unitPriceCents / 100)} cada`
  );
  const msg = [
    `Olá! Vim pelo cardápio online da La Bolaria ${unit.nome} e gostaria de confirmar este pedido:`,
    `Pedido: #${order.id.slice(0, 8)}`,
    `Cliente: ${order.customerName}`,
    ...(order.customerPhone ? [`WhatsApp para contato: ${formatPhone(order.customerPhone)}`] : []),
    '',
    ...lines,
    '',
    `Modalidade: ${order.fulfillment === 'delivery' ? 'Entrega' : 'Retirada na loja'}`,
    ...(order.fulfillment === 'delivery'
      ? [
        `Endereço: ${order.deliveryAddress}`,
        'Frete: a combinar com a loja.',
        '⚠️ A loja deve conferir manualmente a rota; acima de 7 km, confirme a possibilidade de entrega. O pedido não é recusado automaticamente.',
        `Abrir rota no Google Maps: ${order.routeUrl}`,
      ]
      : []),
    `Subtotal: ${formatCurrency(order.subtotalCents / 100)}`,
    ...(order.notes ? ['', `Observações: ${order.notes}`] : []),
    '',
    'Este pedido foi registrado como pendente. Por favor, confirme a disponibilidade e combine os próximos passos do pedido. 😊',
  ].join('\n');
  return `https://wa.me/${unit.whatsapp}?text=${encodeURIComponent(msg)}`;
}

let lastFocus = null;
function openBag() {
  lastFocus = document.activeElement;
  $('#drawer').dataset.open = 'true';
  $('#backdrop').dataset.open = 'true';
  $('#drawer').removeAttribute('inert');
  document.body.style.overflow = 'hidden';
  setTimeout(() => $('#bag-close').focus(), 50);
}
function closeBag() {
  $('#drawer').dataset.open = 'false';
  $('#backdrop').dataset.open = 'false';
  $('#drawer').setAttribute('inert', '');
  document.body.style.overflow = '';
  if (lastFocus) lastFocus.focus();
}

/* ---------- Toast ---------- */
let toastTimer;
function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.remove('opacity-0', 'translate-y-4');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add('opacity-0', 'translate-y-4'), 2200);
}

/* ---------- Eventos ---------- */
function selectCategoria(id) {
  state.categoria = id;
  document.querySelectorAll('#chips [data-categoria]').forEach((b) =>
    b.setAttribute('aria-pressed', String(b.dataset.categoria === id))
  );
  document.querySelector(`#chips [data-categoria="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
  const url = new URL(window.location.href);
  if (id === 'todos') url.searchParams.delete('categoria');
  else url.searchParams.set('categoria', id);
  history.replaceState(null, '', url);
  renderGrid();
}

function bindEvents() {
  $('#chips').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-categoria]');
    if (btn) selectCategoria(btn.dataset.categoria);
  });

  let searchTimer;
  $('#search').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    $('#search-clear').classList.toggle('hidden', !e.target.value);
    searchTimer = setTimeout(() => {
      state.busca = e.target.value;
      renderGrid();
    }, 120);
  });
  const limparBusca = () => {
    $('#search').value = '';
    state.busca = '';
    $('#search-clear').classList.add('hidden');
  };
  $('#search-clear').addEventListener('click', () => {
    limparBusca();
    $('#search').focus();
    renderGrid();
  });
  $('#empty-reset').addEventListener('click', () => {
    limparBusca();
    selectCategoria('todos');
  });

  document.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    const inc = e.target.closest('[data-inc]');
    const dec = e.target.closest('[data-dec]');
    if (add) {
      const id = add.dataset.add;
      setQty(id, 1);
      showToast(`${bolos.find((b) => b.id === id).nome} adicionado ao pedido 🍰`);
      document.querySelector(`[data-action="${CSS.escape(id)}"] [data-inc]`)?.focus();
    } else if (inc) {
      setQty(inc.dataset.inc, (state.sacola[inc.dataset.inc] || 0) + 1);
    } else if (dec) {
      setQty(dec.dataset.dec, (state.sacola[dec.dataset.dec] || 0) - 1);
    }
  });

  document.querySelectorAll('[data-open-bag]').forEach((b) => b.addEventListener('click', openBag));
  $('#bag-close').addEventListener('click', closeBag);
  $('#backdrop').addEventListener('click', closeBag);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('#drawer').dataset.open === 'true') closeBag();
  });

  $('#bag-clear').addEventListener('click', () => {
    const ids = Object.keys(state.sacola);
    state.sacola = {};
    saveBag();
    ids.forEach(updateCardAction);
    renderBag();
  });

  $('#bag-send').addEventListener('click', () => {
    submitOrder().catch((error) => showToast(error.message));
  });
}

async function submitOrder() {
  if (orderSubmitting || !bagCount() || !unidadeAtiva().whatsapp) return;
  const fulfillment = $('#bag-fulfillment').value;
  const customerName = $('#customer-name').value.trim();
  const customerPhone = $('#customer-phone').value.trim();
  if (!customerName) {
    $('#customer-name').reportValidity();
    throw new Error('Informe seu nome para registrar o pedido.');
  }
  const phoneDigits = customerPhone.replace(/\D/g, '');
  const normalizedPhone = phoneDigits.length === 10 || phoneDigits.length === 11
    ? `55${phoneDigits}`
    : phoneDigits;
  if (customerPhone && !/^[1-9]\d{9,14}$/.test(normalizedPhone)) {
    throw new Error('Informe um número de WhatsApp válido ou deixe o campo em branco.');
  }
  if (fulfillment === 'delivery' && !$('#delivery-address').value.trim()) {
    $('#delivery-address').reportValidity();
    throw new Error('Informe o endereço onde deseja receber o pedido.');
  }
  const popup = window.open('about:blank', '_blank');
  if (!popup) throw new Error('Permita a abertura de uma nova guia para continuar no WhatsApp.');
  const button = $('#bag-send');
  const originalLabel = $('#bag-send-label').textContent;
  let orderSaved = false;
  orderSubmitting = true;
  button.disabled = true;
  $('#bag-send-label').textContent = 'Registrando pedido…';
  try {
    const apiUrl = window.LABOLARIA_API_URL?.trim().replace(/\/+$/, '');
    if (!apiUrl) throw new Error('O endereço do serviço de pedidos não está configurado.');
    const response = await fetch(`${apiUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        unitId: unidadeAtiva().id,
        customerName,
        customerPhone,
        fulfillment,
        address: fulfillment === 'delivery' ? $('#delivery-address').value.trim() : '',
        addressDetails: fulfillment === 'delivery' ? $('#delivery-address-details').value.trim() : '',
        notes: $('#bag-notes').value.trim(),
        items: Object.entries(state.sacola).map(([productId, quantity]) => ({ productId, quantity })),
      }),
    });
    let order;
    try {
      order = await response.json();
    } catch {
      throw new Error(`Resposta inválida ao registrar o pedido (${response.status}).`);
    }
    if (!response.ok) throw new Error(order.error || 'Não foi possível registrar o pedido.');
    orderSaved = true;
    state.sacola = {};
    saveBag();
    renderBag();
    if (popup.closed) {
      throw new Error(`Pedido #${order.id.slice(0, 8)} registrado, mas a guia do WhatsApp foi fechada. Entre em contato com a loja para confirmar.`);
    }
    popup.opener = null;
    popup.location.href = buildWhatsAppUrl(order);
    showToast('Pedido registrado. Revise e envie a mensagem no WhatsApp.');
  } catch (error) {
    if (!orderSaved) popup.close();
    throw error;
  } finally {
    orderSubmitting = false;
    button.disabled = false;
    $('#bag-send-label').textContent = originalLabel;
  }
}

/* ---------- Inicialização ---------- */
document.addEventListener('DOMContentLoaded', async () => {
  if (!$('#grid')) return;
  // Validada depois que as categorias chegam da API.
  state.categoria = new URLSearchParams(window.location.search).get('categoria') || 'todos';

  $('#year').textContent = new Date().getFullYear();
  await loadRemoteMenu();
  renderUnitDetails();
  setupDeliveryOption();
  if (!categorias.some((category) => category.id === state.categoria)) {
    state.categoria = 'todos';
    const url = new URL(window.location.href);
    url.searchParams.delete('categoria');
    history.replaceState(null, '', url);
  }
  renderChips();
  renderGrid();
  renderBag();
  bindEvents();

  if (state.categoria !== 'todos') {
    document.querySelector(`#chips [data-categoria="${state.categoria}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
});
