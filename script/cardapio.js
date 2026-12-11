/**
 * La Bolaria Hauer · Curitiba — Cardápio interativo
 *
 * Para editar o cardápio, mexa SOMENTE nos arrays `categorias` e `bolos` abaixo.
 * A página é montada automaticamente, na mesma ordem dos arrays.
 *
 * Campos de cada bolo:
 *   id         (obrigatório) Identificador único, sem espaços nem acentos.
 *   nome       (obrigatório) Nome que aparece no card e na mensagem do WhatsApp.
 *   descricao  (obrigatório) Uma ou duas frases sobre o bolo.
 *   categoria  (obrigatório) O `id` de uma das categorias.
 *   tags       (opcional)    Selos do card, ex.: ['Mais pedido'].
 *   imagem     (opcional)    Caminho de uma foto, ex.: '../src/bolos/fuba.jpg'.
 *                            Sem foto, o card mostra uma ilustração do bolo.
 *   arte       (opcional)    Cores da ilustração (usada quando não há foto):
 *                              massa:     cor da massa
 *                              cobertura: cor da calda (omita para bolo sem cobertura)
 *                              confeitos: true = granulado colorido por cima
 *                              fundo:     cor de fundo do card
 *   disponivel (opcional)    false = aparece como "Indisponível" e não entra no pedido.
 */

const WHATSAPP_NUMERO = '5541984525572';

const categorias = [
  { id: 'todos', nome: 'Todos', icone: 'layout-grid' },
  { id: 'tradicionais', nome: 'Tradicionais', icone: 'wheat' },
  { id: 'cobertura', nome: 'Com cobertura', icone: 'cake' },
  { id: 'pote', nome: 'Bolo no pote', icone: 'cup-soda' },
  { id: 'natal', nome: 'Natal', icone: 'gift' },
];

const bolos = [
  // ---------- Tradicionais ----------
  {
    id: 'fuba-cremoso',
    nome: 'Fubá Cremoso',
    descricao: 'Aquele bolo de fubá molhadinho, com camadinha de creme no meio. Sabor de tarde na casa de vó.',
    categoria: 'tradicionais',
    tags: ['Casa de Vó', 'Mais pedido'],
    arte: { massa: '#E9C46A', fundo: '#FBF3DD' },
  },
  {
    id: 'milho',
    nome: 'Milho Verde',
    descricao: 'Feito com milho de verdade, fofinho e com aquele perfume de festa junina o ano todo.',
    categoria: 'tradicionais',
    tags: ['Clássico'],
    arte: { massa: '#F2CF5B', fundo: '#FBF5DA' },
  },
  {
    id: 'laranja',
    nome: 'Laranja',
    descricao: 'Massa leve com suco de laranja espremido na hora. Perfeito para acompanhar um cafezinho.',
    categoria: 'tradicionais',
    tags: ['Clássico'],
    arte: { massa: '#F0B95A', cobertura: '#F7D9A0', fundo: '#FDF0DC' },
  },
  {
    id: 'mandioca',
    nome: 'Mandioca com Coco',
    descricao: 'Receita mineira de mandioca ralada com coco, úmido e cheio de sabor.',
    categoria: 'tradicionais',
    tags: ['Casa de Vó'],
    arte: { massa: '#E8C98A', fundo: '#F8F1E2' },
  },
  {
    id: 'formigueiro',
    nome: 'Formigueiro',
    descricao: 'Massa amanteigada com granulado de chocolate por dentro. Alegria de criança.',
    categoria: 'tradicionais',
    arte: { massa: '#E6C79A', fundo: '#F6EEE3' },
  },
  {
    id: 'banana-canela',
    nome: 'Banana com Canela',
    descricao: 'Bananas maduras e canela na medida certa, com casquinha açucarada.',
    categoria: 'tradicionais',
    arte: { massa: '#C99A5B', fundo: '#F5EADB' },
  },

  // ---------- Com cobertura ----------
  {
    id: 'chocolate-brigadeiro',
    nome: 'Chocolate com Brigadeiros',
    descricao: 'Massa de chocolate fofinha, coberta de brigadeiro cremoso. Puro chamego.',
    categoria: 'cobertura',
    tags: ['Mais pedido'],
    arte: { massa: '#7A4A2E', cobertura: '#4A2A1A', fundo: '#F1E6DE' },
  },
  {
    id: 'cenoura-chocolate',
    nome: 'Cenoura com Chocolate',
    descricao: 'O clássico dos clássicos: cenoura fofinha com calda generosa de chocolate.',
    categoria: 'cobertura',
    tags: ['Clássico'],
    arte: { massa: '#E8893A', cobertura: '#4A2A1A', fundo: '#FBE8D8' },
  },
  {
    id: 'maracuja',
    nome: 'Maracujá',
    descricao: 'Aquele azedinho irresistível: massa amanteigada com calda de maracujá e sementes.',
    categoria: 'cobertura',
    tags: ['Mais pedido'],
    arte: { massa: '#EDCB7A', cobertura: '#E8A317', fundo: '#FCF1D6' },
  },
  {
    id: 'limao-papoula',
    nome: 'Limão com Papoula',
    descricao: 'Massa cítrica com sementes de papoula e cobertura cremosa de limão. Azedinho na medida.',
    categoria: 'cobertura',
    tags: ['Novidade'],
    arte: { massa: '#EAD9A0', cobertura: '#F6EFD2', fundo: '#EEF3E4' },
  },
  {
    id: 'coco-doce-de-leite',
    nome: 'Coco com Doce de Leite',
    descricao: 'Bolo de coco molhadinho, finalizado com doce de leite e coco ralado.',
    categoria: 'cobertura',
    arte: { massa: '#F3E6C8', cobertura: '#B9772E', fundo: '#F8EEDF' },
  },
  {
    id: 'colorido',
    nome: 'Festa Colorida',
    descricao: 'Massa branquinha com cobertura cremosa e confeitos coloridos. Pronto para comemorar!',
    categoria: 'cobertura',
    tags: ['Para festa'],
    arte: { massa: '#E9C98F', cobertura: '#FFF8EC', confeitos: true, fundo: '#F3F0FA' },
  },

  // ---------- Bolo no pote ----------
  {
    id: 'pote-chocolate',
    nome: 'Pote de Chocolate',
    descricao: 'Camadas de bolo de chocolate e brigadeiro cremoso para comer de colher.',
    categoria: 'pote',
    tags: ['Mais pedido'],
    arte: { massa: '#7A4A2E', cobertura: '#4A2A1A', fundo: '#F1E6DE' },
  },
  {
    id: 'pote-ninho',
    nome: 'Pote de Ninho',
    descricao: 'Bolo branco intercalado com creme de leite Ninho. Geladinho é ainda melhor.',
    categoria: 'pote',
    arte: { massa: '#EBD3A3', cobertura: '#FFF9EE', fundo: '#F7F3EA' },
  },
  {
    id: 'pote-maracuja',
    nome: 'Pote de Maracujá',
    descricao: 'Creme de maracujá azedinho com bolo amanteigado. Refrescante para os dias quentes.',
    categoria: 'pote',
    arte: { massa: '#EDCB7A', cobertura: '#E8A317', fundo: '#FCF1D6' },
  },

  // ---------- Natal ----------
  {
    id: 'natal-frutas',
    nome: 'Bolo de Natal com Frutas',
    descricao: 'Massa especiada com frutas cristalizadas e castanhas. Edição da temporada.',
    categoria: 'natal',
    tags: ['Temporada'],
    arte: { massa: '#A8683A', cobertura: '#FFF8EC', fundo: '#F6E9E4' },
  },
  {
    id: 'natal-nozes',
    nome: 'Nozes com Doce de Leite',
    descricao: 'Bolo de nozes com recheio e cobertura de doce de leite. Para adoçar a ceia.',
    categoria: 'natal',
    tags: ['Temporada'],
    arte: { massa: '#B98A5A', cobertura: '#B9772E', fundo: '#F5EADB' },
  },
];

/* ------------------------------------------------------------------ */
/* Daqui para baixo não é preciso editar para manutenção do conteúdo. */
/* ------------------------------------------------------------------ */

const STORAGE_KEY = 'labolaria-hauer:sacola';

const state = {
  categoria: 'todos',
  busca: '',
  sacola: loadBag(), // { [id]: quantidade }
};

const $ = (sel) => document.querySelector(sel);

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text ?? '';
  return div.innerHTML;
}

/** Remove acentos e caixa para a busca ("Fubá" encontra "fuba"). */
function normalize(text) {
  return (text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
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
      if (bolo && bolo.disponivel !== false && Number.isInteger(qtd) && qtd > 0) valid[id] = Math.min(qtd, 99);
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

function setQty(id, qtd) {
  const next = Math.max(0, Math.min(99, qtd));
  if (next === 0) delete state.sacola[id];
  else state.sacola[id] = next;
  saveBag();
  updateCardAction(id);
  renderBag();
}

/* ---------- Ilustração do bolo (SVG) ---------- */
function cakeSvg(arte = {}, seed = 0) {
  const massa = arte.massa || '#E9C46A';
  const cobertura = arte.cobertura;
  // pseudo-aleatório estável por bolo, para os confeitos não "pularem" a cada render
  let s = seed + 7;
  const rand = () => ((s = (s * 9301 + 49297) % 233280) / 233280);

  const confeitosCores = ['#E76F51', '#2A9D8F', '#E9C46A', '#F4A261', '#8E7DBE', '#4EA8DE', '#EF476F'];
  const confeitos = arte.confeitos
    ? Array.from({ length: 26 }, () => {
        const ang = rand() * Math.PI * 2;
        const rad = 14 + rand() * 22;
        const x = 60 + Math.cos(ang) * rad;
        const y = 48 + Math.sin(ang) * rad * 0.26;
        const rot = Math.round(rand() * 180);
        const cor = confeitosCores[Math.floor(rand() * confeitosCores.length)];
        return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="3.2" height="1.2" rx="0.6" fill="${cor}" transform="rotate(${rot} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
      }).join('')
    : '';

  const calda = cobertura
    ? `<path d="M20 48 a40 10 0 0 1 80 0 v4 c0 2-2 3-3 3s-2-1-2-3c0 5-2 8-4 8s-3-3-3-6c0 3-2 5-3.5 5s-3-2-3-4c0 6-2 9-4 9s-3.5-3-3.5-8c0 3-2 4-3.5 4s-3-2-3-4c0 4-2 6-4 6s-3-3-3-6c0 4-2 7-4 7s-3.5-3-3.5-7c0 2-1.5 3-3 3s-3-1.5-3-4c0 4-2 6-3.5 6S30 61 30 57c0 2-1.5 3-3 3s-3-2-3-4c0 2-1 3-2 3s-2-1-2-3z" fill="${cobertura}"/>
       <ellipse cx="60" cy="46" rx="30" ry="5" fill="#fff" opacity="0.18"/>`
    : `<ellipse cx="60" cy="48" rx="40" ry="10" fill="${massa}" style="filter:brightness(1.08)"/>
       <ellipse cx="60" cy="48" rx="40" ry="10" fill="#fff" opacity="0.12"/>`;

  return `
    <svg viewBox="0 0 120 100" class="cake-art h-full w-full" aria-hidden="true">
      <g class="steam" stroke="rgba(61,82,55,.35)" stroke-width="1.6" fill="none" stroke-linecap="round">
        <path d="M57 34 c-3-4 3-6 0-10 c-2-3 1-5 0-7"/>
        <path d="M64 33 c-2-3 2-5 0-8"/>
      </g>
      <ellipse cx="60" cy="82" rx="50" ry="9" fill="#fff"/>
      <ellipse cx="60" cy="80" rx="50" ry="8" fill="#fff" stroke="rgba(61,82,55,.12)"/>
      <path d="M20 48 v26 a40 10 0 0 0 80 0 v-26 z" fill="${massa}"/>
      <path d="M20 48 v26 a40 10 0 0 0 80 0 v-26 z" fill="url(#shade)" opacity="0.35"/>
      ${calda}
      ${confeitos}
      <ellipse cx="60" cy="48" rx="8" ry="2.4" fill="rgba(61,40,20,.55)"/>
      <defs>
        <linearGradient id="shade" x1="0" x2="1">
          <stop offset="0" stop-color="#000" stop-opacity="0.35"/>
          <stop offset="0.35" stop-color="#000" stop-opacity="0"/>
          <stop offset="0.75" stop-color="#000" stop-opacity="0"/>
          <stop offset="1" stop-color="#000" stop-opacity="0.3"/>
        </linearGradient>
      </defs>
    </svg>`;
}

/* ---------- Filtros ---------- */
function renderChips() {
  const wrap = $('#chips');
  wrap.innerHTML = categorias
    .map((c) => {
      const total = c.id === 'todos' ? bolos.length : bolos.filter((b) => b.categoria === c.id).length;
      return `
        <button type="button" class="chip flex shrink-0 items-center gap-2 rounded-full border border-bolaria-sage/50 bg-white px-4 py-2 text-sm font-semibold text-bolaria-forest transition hover:border-bolaria-forest focus:outline-none focus-visible:ring-2 focus-visible:ring-bolaria-caramel"
          data-categoria="${c.id}" aria-pressed="${state.categoria === c.id}">
          <i data-lucide="${c.icone}" class="h-4 w-4" aria-hidden="true"></i>
          ${escapeHtml(c.nome)}
          <span class="rounded-full bg-bolaria-sageLight px-2 text-[11px] font-bold text-bolaria-forest">${total}</span>
        </button>`;
    })
    .join('');
}

function filteredBolos() {
  const termo = normalize(state.busca);
  return bolos.filter((b) => {
    if (state.categoria !== 'todos' && b.categoria !== state.categoria) return false;
    if (!termo) return true;
    const alvo = normalize([b.nome, b.descricao, ...(b.tags || [])].join(' '));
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
        class="flex items-center gap-2 rounded-full bg-bolaria-forest px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-bolaria-sage focus:outline-none focus-visible:ring-2 focus-visible:ring-bolaria-caramel focus-visible:ring-offset-2"
        aria-label="Adicionar ${escapeHtml(bolo.nome)} ao pedido">
        <i data-lucide="plus" class="h-4 w-4" aria-hidden="true"></i> Adicionar
      </button>`;
  }
  return `
    <div class="flex items-center gap-1 rounded-full bg-bolaria-sageLight p-1" role="group" aria-label="Quantidade de ${escapeHtml(bolo.nome)}">
      <button type="button" data-dec="${bolo.id}" class="flex h-9 w-9 items-center justify-center rounded-full bg-white text-bolaria-forest shadow-sm transition hover:bg-bolaria-forest hover:text-white" aria-label="Diminuir">
        <i data-lucide="${qtd === 1 ? 'trash-2' : 'minus'}" class="h-4 w-4" aria-hidden="true"></i>
      </button>
      <span class="pop w-8 text-center text-sm font-bold" aria-live="polite">${qtd}</span>
      <button type="button" data-inc="${bolo.id}" class="flex h-9 w-9 items-center justify-center rounded-full bg-bolaria-forest text-white shadow-sm transition hover:bg-bolaria-sage" aria-label="Aumentar">
        <i data-lucide="plus" class="h-4 w-4" aria-hidden="true"></i>
      </button>
    </div>`;
}

function cardHtml(bolo, index) {
  const arte = bolo.arte || {};
  const fundo = arte.fundo || '#E6EDE2';
  const categoria = categorias.find((c) => c.id === bolo.categoria);
  const visual = bolo.imagem
    ? `<img src="${escapeHtml(bolo.imagem)}" alt="${escapeHtml(bolo.nome)}" loading="lazy" class="cake-art h-full w-full object-cover" />`
    : `<div class="flex h-full w-full items-end justify-center px-8 pt-4">${cakeSvg(arte, index * 13)}</div>`;
  const tags = (bolo.tags || [])
    .map((t) => {
      const destaque = /mais pedido|novidade|temporada/i.test(t);
      return `<span class="rounded-full px-2.5 py-1 text-[11px] font-semibold ${
        destaque ? 'bg-bolaria-caramel text-white' : 'bg-white/90 text-bolaria-forest'
      } shadow-sm">${escapeHtml(t)}</span>`;
    })
    .join('');

  return `
    <article class="menu-card fade-in-up flex flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-bolaria-sage/20" style="animation-delay:${Math.min(index, 10) * 0.05}s">
      <div class="relative aspect-[4/3] overflow-hidden" style="background:${fundo}">
        ${visual}
        <div class="absolute left-3 top-3 flex flex-wrap gap-1.5">${tags}</div>
      </div>
      <div class="flex flex-1 flex-col gap-3 p-5">
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-[0.18em] text-bolaria-caramel">${escapeHtml(categoria?.nome || '')}</p>
          <h3 class="mt-1 font-serif text-xl font-semibold leading-snug text-bolaria-forest">${escapeHtml(bolo.nome)}</h3>
          <p class="mt-1.5 text-sm leading-relaxed text-bolaria-forest/70">${escapeHtml(bolo.descricao)}</p>
        </div>
        <div class="mt-auto flex items-center justify-between gap-3 pt-1">
          <span class="text-xs font-medium text-bolaria-forest/60">Valor sob consulta</span>
          <div data-action="${bolo.id}">${actionHtml(bolo)}</div>
        </div>
      </div>
    </article>`;
}

function renderGrid() {
  const lista = filteredBolos();
  const grid = $('#grid');
  grid.innerHTML = lista.map(cardHtml).join('');
  $('#empty').classList.toggle('hidden', lista.length > 0);
  const cat = categorias.find((c) => c.id === state.categoria);
  $('#result-info').textContent =
    `${lista.length} ${lista.length === 1 ? 'sabor' : 'sabores'}` +
    (state.categoria !== 'todos' ? ` em ${cat.nome}` : '') +
    (state.busca.trim() ? ` para “${state.busca.trim()}”` : '');
  refreshIcons();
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

  // contadores
  document.querySelectorAll('[data-bag-count]').forEach((el) => {
    el.textContent = count;
    el.classList.toggle('hidden', count === 0);
  });
  const bar = $('#bag-bar');
  bar.classList.toggle('translate-y-[150%]', count === 0);
  bar.setAttribute('aria-hidden', String(count === 0));
  bar.querySelector('button').tabIndex = count === 0 ? -1 : 0;
  $('#bag-bar-label').textContent = `${count} ${count === 1 ? 'item' : 'itens'} no pedido`;

  // lista
  const list = $('#bag-list');
  if (!ids.length) {
    list.innerHTML = `
      <div class="flex flex-col items-center gap-3 py-12 text-center text-bolaria-forest/70">
        <span class="flex h-16 w-16 items-center justify-center rounded-full bg-bolaria-sageLight"><i data-lucide="shopping-bag" class="h-7 w-7"></i></span>
        <p class="font-serif text-lg text-bolaria-forest">Seu pedido está vazio</p>
        <p class="max-w-[16rem] text-sm">Adicione os sabores que quiser e envie tudo de uma vez pelo WhatsApp.</p>
      </div>`;
  } else {
    list.innerHTML = ids
      .map((id) => {
        const b = bolos.find((x) => x.id === id);
        const qtd = state.sacola[id];
        return `
          <li class="flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-bolaria-sage/20">
            <span class="h-14 w-14 shrink-0 overflow-hidden rounded-xl" style="background:${b.arte?.fundo || '#E6EDE2'}">
              ${b.imagem ? `<img src="${escapeHtml(b.imagem)}" alt="" class="h-full w-full object-cover" />` : `<span class="flex h-full w-full items-end px-1.5">${cakeSvg(b.arte, bolos.indexOf(b) * 13)}</span>`}
            </span>
            <div class="min-w-0 flex-1">
              <p class="truncate font-serif font-semibold text-bolaria-forest">${escapeHtml(b.nome)}</p>
              <p class="text-xs text-bolaria-forest/60">${escapeHtml(categorias.find((c) => c.id === b.categoria)?.nome || '')}</p>
            </div>
            <div class="flex items-center gap-1 rounded-full bg-bolaria-sageLight p-1">
              <button type="button" data-dec="${id}" class="flex h-8 w-8 items-center justify-center rounded-full bg-white text-bolaria-forest hover:bg-bolaria-forest hover:text-white" aria-label="Diminuir ${escapeHtml(b.nome)}">
                <i data-lucide="${qtd === 1 ? 'trash-2' : 'minus'}" class="h-3.5 w-3.5"></i>
              </button>
              <span class="w-6 text-center text-sm font-bold">${qtd}</span>
              <button type="button" data-inc="${id}" class="flex h-8 w-8 items-center justify-center rounded-full bg-bolaria-forest text-white hover:bg-bolaria-sage" aria-label="Aumentar ${escapeHtml(b.nome)}">
                <i data-lucide="plus" class="h-3.5 w-3.5"></i>
              </button>
            </div>
          </li>`;
      })
      .join('');
  }
  $('#bag-footer').classList.toggle('hidden', !ids.length);
  refreshIcons();
}

function buildWhatsAppUrl() {
  const linhas = Object.entries(state.sacola).map(([id, qtd]) => {
    const b = bolos.find((x) => x.id === id);
    return `• ${qtd}x ${b.nome}`;
  });
  const obs = $('#bag-notes').value.trim();
  const msg = [
    'Olá! Vim pelo cardápio online da La Bolaria Hauer e gostaria de encomendar:',
    '',
    ...linhas,
    ...(obs ? ['', `Observações: ${obs}`] : []),
    '',
    'Poderia me informar os valores e a disponibilidade? 😊',
  ].join('\n');
  return `https://wa.me/${WHATSAPP_NUMERO}?text=${encodeURIComponent(msg)}`;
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
function bindEvents() {
  $('#chips').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-categoria]');
    if (!btn) return;
    state.categoria = btn.dataset.categoria;
    document.querySelectorAll('#chips [data-categoria]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b === btn))
    );
    btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    const url = new URL(window.location.href);
    if (state.categoria === 'todos') url.searchParams.delete('categoria');
    else url.searchParams.set('categoria', state.categoria);
    history.replaceState(null, '', url);
    renderGrid();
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
  $('#search-clear').addEventListener('click', () => {
    $('#search').value = '';
    state.busca = '';
    $('#search-clear').classList.add('hidden');
    $('#search').focus();
    renderGrid();
  });
  $('#empty-reset').addEventListener('click', () => {
    $('#search').value = '';
    state.busca = '';
    $('#search-clear').classList.add('hidden');
    $('#chips [data-categoria="todos"]').click();
  });

  // Adicionar / quantidade (cards e sacola)
  document.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    const inc = e.target.closest('[data-inc]');
    const dec = e.target.closest('[data-dec]');
    if (add) {
      const id = add.dataset.add;
      setQty(id, 1);
      showToast(`${bolos.find((b) => b.id === id).nome} adicionado ao pedido 🍰`);
      // devolve o foco ao botão "+" que substituiu o "Adicionar"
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
    if (!bagCount()) return;
    window.open(buildWhatsAppUrl(), '_blank', 'noopener');
  });
}

/* ---------- Inicialização ---------- */
document.addEventListener('DOMContentLoaded', () => {
  const param = new URLSearchParams(window.location.search).get('categoria');
  if (param && categorias.some((c) => c.id === param)) state.categoria = param;

  $('#year').textContent = new Date().getFullYear();
  renderChips();
  renderGrid();
  renderBag();
  bindEvents();

  if (state.categoria !== 'todos') {
    document.querySelector(`#chips [data-categoria="${state.categoria}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
});
