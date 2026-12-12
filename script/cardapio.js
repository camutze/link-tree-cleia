/**
 * La Bolaria · Cardápio compartilhado entre as lojas
 *
 * Os arrays `categorias` e `bolos` abaixo são o catálogo local de fallback.
 * O catálogo publicado é carregado da API e editado pelo painel administrativo.
 * Sabores baseados no cardápio oficial da marca (https://labolaria.com.br/).
 *
 * Campos de cada bolo:
 *   nome       (obrigatório) Nome que aparece no card e na mensagem do WhatsApp.
 *   categoria  (obrigatório) O `id` de uma das categorias.
 *   descricao  (opcional)    Uma frase curta sobre o sabor.
 *   tags       (opcional)    Selos do card, ex.: ['Mais pedido'].
 *   imagem     (opcional)    Caminho de uma foto, ex.: '../src/bolos/cenoura.jpg'.
 *                            Sem foto, o card mostra uma ilustração com as cores
 *                            do sabor, deduzidas automaticamente pelo nome.
 *   arte       (opcional)    Força cores da ilustração:
 *                            { massa, cobertura, fundo, mesclado, gotas, confeitos, coco, morango, castanhas, forma }.
 *   disponivel (opcional)    false = aparece como "Indisponível" e não entra no pedido.
 *
 * Campos de cada categoria:
 *   id, nome, icone (Lucide), forma (desenho: bolo | pote | piscininha | torta | broa | pudim),
 *   cor (destaque do filtro e do título da seção), descricao (opcional).
 */

let categorias = [
  { id: 'todos', nome: 'Todos', icone: 'layout-grid', cor: '#3B4B26' },
  { id: 'bolos', nome: 'Nossos Bolos', icone: 'cake', forma: 'bolo', cor: '#688048',
    descricao: 'Bolos caseiros com aquele toque mineiro, do jeitinho da casa de vó.' },
  { id: 'piscininha', nome: 'Piscininha', icone: 'waves', forma: 'piscininha', cor: '#C9852C',
    descricao: 'Bolo na forma, afundadinho em cobertura cremosa. Para comer de colher.' },
  { id: 'pote', nome: 'Bolo no Pote', icone: 'cup-soda', forma: 'pote', cor: '#B05A6A',
    descricao: 'Camadas de bolo e creme no pote, prontas para levar.' },
  { id: 'molhadinhos', nome: 'Molhadinhos', icone: 'droplets', forma: 'piscininha', cor: '#4F86A0',
    descricao: 'Bolos bem molhadinhos e geladinhos.' },
  { id: 'tortas', nome: 'Tortas', icone: 'pie-chart', forma: 'torta', cor: '#916E2A',
    descricao: 'Tortas cremosas para dividir (ou não).' },
  { id: 'broas', nome: 'Broas', icone: 'wheat', forma: 'broa', cor: '#B07A1F',
    descricao: 'Broas mineiras quentinhas, perfeitas com café.' },
  { id: 'fit-diet', nome: 'Fit & Diet', icone: 'leaf', forma: 'bolo', cor: '#4F8A5B',
    descricao: 'Opções fit e diet, sem abrir mão do sabor.' },
  { id: 'pudins', nome: 'Pudins', icone: 'circle-dot', forma: 'pudim', cor: '#A0522D' },
];

let bolos = [
  // ---------- Nossos Bolos ----------
  { nome: 'Bolo de Cenoura', categoria: 'bolos', tags: ['Clássico'] },
  { nome: 'Bolo de Cenoura com Gotas de Chocolate', categoria: 'bolos' },
  { nome: 'Bolo de Mármore (Cenoura com Chocolate)', categoria: 'bolos', arte: { massa: '#E8893A', mesclado: '#6B3F26' } },
  { nome: 'Bolo de Chocolate', categoria: 'bolos' },
  { nome: 'Bolo de Chocolate com Cobertura de Chocolate ao Leite Vulcão e Confetes', categoria: 'bolos', arte: { massa: '#6B3F26', cobertura: '#7A4A2E', confeitos: true } },
  { nome: 'Bolo Formigueiro', categoria: 'bolos', arte: { massa: '#EAD2A4', gotas: '#4A2A1A' } },
  { nome: 'Bolo Mesclado (Baunilha com Chocolate)', categoria: 'bolos', arte: { massa: '#F1DCA7', mesclado: '#6B3F26' } },
  { nome: 'Bolo Dois Amores (Ninho com Chocolate)', categoria: 'bolos', arte: { massa: '#6B3F26', cobertura: '#FFF4E0' } },
  { nome: 'Bolo de Ninho', categoria: 'bolos' },
  { nome: 'Bolo de Ninho Colorido com Cobertura Vulcão de Leite Ninho e Brigadeiro Colorido', categoria: 'bolos', arte: { massa: '#F3E3C3', cobertura: '#FFF8EC', confeitos: true } },
  { nome: 'Bolo de Coco', categoria: 'bolos' },
  { nome: 'Bolo Bombom de Prestígio', categoria: 'bolos', arte: { massa: '#6B3F26', cobertura: '#4A2A1A', coco: true } },
  { nome: 'Bolo Choconut', categoria: 'bolos', arte: { massa: '#6B3F26', coco: true } },
  { nome: 'Bolo Caribe (Banana + Gotas de Chocolate)', categoria: 'bolos', arte: { massa: '#E2B866', gotas: '#4A2A1A' } },
  { nome: 'Bolo de Banana com Canela', categoria: 'bolos' },
  { nome: 'Bolo de Canela', categoria: 'bolos' },
  { nome: 'Bolo de Café', categoria: 'bolos' },
  { nome: 'Bolo de Café com Brigadeiro de Chocolate', categoria: 'bolos' },
  { nome: 'Bolo de Amendoim', categoria: 'bolos' },
  { nome: 'Bolo de Laranja com Geleia de Laranja', categoria: 'bolos' },
  { nome: 'Bolo de Iogurte com Raspas de Limão', categoria: 'bolos' },
  { nome: 'Bolo de Maçã com Castanhas', categoria: 'bolos' },
  { nome: 'Bolo de Ferrero Rocher', categoria: 'bolos' },
  { nome: 'Bolo de Mandioca', categoria: 'bolos', tags: ['Casa de Vó'] },

  // ---------- Piscininha ----------
  { nome: 'Piscininha de Cenoura com Brigadeiro de Chocolate', categoria: 'piscininha' },
  { nome: 'Piscininha de Chocolate com Chocolate', categoria: 'piscininha' },
  { nome: 'Piscininha de Chocolate ao Duo', categoria: 'piscininha', arte: { massa: '#6B3F26', cobertura: '#FFF4E0', mesclado: '#4A2A1A' } },
  { nome: 'Piscininha de Chocolate com Brigadeiro de Ninho e Nutella', categoria: 'piscininha', arte: { massa: '#6B3F26', cobertura: '#FFF4E0', mesclado: '#5A3420' } },
  { nome: 'Piscininha de Chocolate com Mousse de Maracujá', categoria: 'piscininha' },
  { nome: 'Piscininha de Chocolate com Prestígio', categoria: 'piscininha' },
  { nome: 'Piscininha de Ninho com Brigadeiro de Ninho', categoria: 'piscininha' },
  { nome: 'Piscininha de Ninho com Brigadeiro de Ninho com Cookies', categoria: 'piscininha', arte: { massa: '#F3E3C3', cobertura: '#FFF4E0', gotas: '#5A3420' } },
  { nome: 'Piscininha de Ninho com Brigadeiro de Ninho e Nutella', categoria: 'piscininha', arte: { massa: '#F3E3C3', cobertura: '#FFF4E0', mesclado: '#5A3420' } },
  { nome: 'Piscininha de Ninho com Mousse de Maracujá', categoria: 'piscininha' },
  { nome: 'Piscininha de Red Velvet com Brigadeiro de Ninho', categoria: 'piscininha' },
  { nome: 'Piscininha Coração Red Velvet', categoria: 'piscininha', arte: { massa: '#B3261E', cobertura: '#FFF8EC' } },
  { nome: 'Piscininha de Coco com Cobertura de Prestígio', categoria: 'piscininha' },
  { nome: 'Piscininha Toalha Felpuda', categoria: 'piscininha' },
  { nome: 'Piscininha de Banana com Doce de Leite', categoria: 'piscininha' },
  { nome: 'Piscininha de Maçã com Doce de Leite', categoria: 'piscininha' },
  { nome: 'Piscininha de Churros com Doce de Leite', categoria: 'piscininha' },
  { nome: 'Piscininha de Iogurte com Mousse de Limão', categoria: 'piscininha' },
  { nome: 'Piscininha de Broa de Milho com Curau', categoria: 'piscininha', arte: { massa: '#EBC867', cobertura: '#F6E2A0' } },

  // ---------- Bolo no Pote ----------
  { nome: 'Bolo no Pote de Chocolate', categoria: 'pote' },
  { nome: 'Bolo no Pote de Chocolate com Nutella', categoria: 'pote' },
  { nome: 'Bolo no Pote de Chocolate com Mousse de Maracujá', categoria: 'pote' },
  { nome: 'Bolo no Pote de Cenoura com Chocolate', categoria: 'pote' },
  { nome: 'Bolo no Pote de Café com Brigadeiro de Chocolate', categoria: 'pote' },
  { nome: 'Bolo no Pote de Ferrero Rocher', categoria: 'pote' },
  { nome: 'Bolo no Pote de Ninho com Nutella', categoria: 'pote' },
  { nome: 'Bolo no Pote de Ninho com Geleia de Morango', categoria: 'pote' },
  { nome: 'Bolo no Pote de Ninho com Mousse de Maracujá', categoria: 'pote' },
  { nome: 'Bolo no Pote de Ninho com Abacaxi', categoria: 'pote' },
  { nome: 'Bolo no Pote de Coco', categoria: 'pote' },
  { nome: 'Bolo no Pote de Toalha Felpuda', categoria: 'pote' },
  { nome: 'Bolo no Pote de Iogurte com Mousse de Limão', categoria: 'pote' },
  { nome: 'Bolo no Pote de Banoffee', categoria: 'pote' },
  { nome: 'Bolo no Pote de Sensação', categoria: 'pote', arte: { massa: '#6B3F26', cobertura: '#E5677B' } },
  { nome: 'Bolo no Pote Red Velvet', categoria: 'pote', arte: { massa: '#B3261E', cobertura: '#FFF8EC' } },
  { nome: 'Bolo no Pote de Tiramisù', categoria: 'pote', arte: { massa: '#A87B5A', cobertura: '#F6EAD2' } },

  // ---------- Molhadinhos ----------
  { nome: 'Esponja de Chocolate', categoria: 'molhadinhos', arte: { massa: '#6B3F26', cobertura: '#4A2A1A' } },
  { nome: 'Fofinho de Ninho', categoria: 'molhadinhos', arte: { massa: '#F3E3C3', cobertura: '#FFF4E0' } },
  { nome: 'Toalha Felpuda', categoria: 'molhadinhos' },

  // ---------- Tortas ----------
  { nome: 'Torta Delícia de Abacaxi', categoria: 'tortas' },
  { nome: 'Torta de Banoffee', categoria: 'tortas' },
  { nome: 'Torta de Chocolate com Maracujá', categoria: 'tortas' },
  { nome: 'Torta de Ferrero Rocher', categoria: 'tortas' },
  { nome: 'Torta Nuvem de Ninho com Morango', categoria: 'tortas', arte: { massa: '#F3E3C3', cobertura: '#FFF8EC', morango: true } },
  { nome: 'Torta Red Velvet', categoria: 'tortas', arte: { massa: '#B3261E', cobertura: '#FFF8EC' } },

  // ---------- Broas ----------
  { nome: 'Broa Mineira (Milho, Coco e Queijo)', categoria: 'broas', tags: ['Casa de Vó'] },
  { nome: 'Broa de Fubá Fofinho', categoria: 'broas' },
  { nome: 'Broa de Fubá com Queijo', categoria: 'broas' },
  { nome: 'Broa de Fubá com Goiabada', categoria: 'broas' },
  { nome: 'Broa de Milho com Queijo', categoria: 'broas' },
  { nome: 'Broa de Coco e Erva-Doce', categoria: 'broas' },
  { nome: 'Broa Romeu e Julieta', categoria: 'broas', arte: { massa: '#EBC867', cobertura: '#B23A48' } },

  // ---------- Fit & Diet ----------
  { nome: 'Bolo Fit de Banana', categoria: 'fit-diet', tags: ['Fit'] },
  { nome: 'Bolo Fit de Maçã', categoria: 'fit-diet', tags: ['Fit'] },
  { nome: 'Bolo Diet de Cenoura', categoria: 'fit-diet', tags: ['Diet'] },
  { nome: 'Bolo Diet de Laranja', categoria: 'fit-diet', tags: ['Diet'] },
  { nome: 'Bolo Diet de Pamonha', categoria: 'fit-diet', tags: ['Diet'] },
  { nome: 'Broa de Fubá com Queijo (Diet)', categoria: 'fit-diet', tags: ['Diet'], arte: { forma: 'broa' } },

  // ---------- Pudins ----------
  { nome: 'Pudim Individual', categoria: 'pudins' },
  { nome: 'Pudim Família', categoria: 'pudins' },
];

/* ------------------------------------------------------------------ */
/* Daqui para baixo não é preciso editar para manutenção do conteúdo. */
/* ------------------------------------------------------------------ */

function requestedUnitId() {
  return new URLSearchParams(window.location.search).get('unidade') || '';
}

const STORAGE_KEY = `labolaria-${requestedUnitId() || 'sem-loja'}:sacola`;
let unidades = [];

/** Remove acentos e caixa ("Fubá" → "fuba"). */
function normalize(text) {
  return (text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

function slugify(text) {
  return normalize(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/* ---------- Cores automáticas a partir do nome ---------- */
// Ordem importa: termos mais específicos primeiro.
const SABORES = [
  ['red velvet', '#B3261E'],
  ['brigadeiro de ninho', '#FFF4E0'],
  ['brigadeiro colorido', '#FFF8EC'],
  ['brigadeiro', '#4A2A1A'],
  ['mousse de maracuja', '#F2B632'],
  ['mousse de limao', '#E3E9B0'],
  ['geleia de morango', '#D6455B'],
  ['geleia de laranja', '#F29E2E'],
  ['doce de leite', '#B9772E'],
  ['nutella', '#5A3420'],
  ['ferrero', '#7A4E2D'],
  ['prestigio', '#F7F1E3'],
  ['toalha felpuda', '#F7F1E3'],
  ['chocolate', '#6B3F26'],
  ['cafe', '#8A5A3B'],
  ['cenoura', '#E8893A'],
  ['ninho', '#F3E3C3'],
  ['iogurte', '#F1E7C6'],
  ['coco', '#F4ECDA'],
  ['banoffee', '#C98A4B'],
  ['banana', '#E2B866'],
  ['laranja', '#F0B95A'],
  ['limao', '#E3E9B0'],
  ['maracuja', '#F2B632'],
  ['abacaxi', '#F2D15C'],
  ['morango', '#E5677B'],
  ['churros', '#C98A4B'],
  ['canela', '#C68E5B'],
  ['amendoim', '#C9965A'],
  ['maca', '#E3C089'],
  ['mandioca', '#E8C98A'],
  ['pamonha', '#EBC867'],
  ['curau', '#F6E2A0'],
  ['goiabada', '#B23A48'],
  ['queijo', '#F6E2A0'],
  ['erva-doce', '#EAD9A0'],
  ['fuba', '#EBC867'],
  ['milho', '#EBC867'],
  ['pudim', '#F2D49B'],
];

function corDoTrecho(trecho) {
  const t = normalize(trecho);
  const achado = SABORES.find(([chave]) => t.includes(chave));
  return achado ? achado[1] : null;
}

/** Mistura uma cor com branco (p > 0) ou com preto (p < 0). */
function clarear(hex, p) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c) => Math.max(0, Math.min(255, Math.round(p >= 0 ? c + (255 - c) * p : c * (1 + p))));
  const r = mix((n >> 16) & 255), g = mix((n >> 8) & 255), b = mix(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function arteAutomatica(bolo) {
  const nome = bolo.nome.replace(/\(.*?\)/g, '');
  const [base, ...resto] = nome.split(/\s+com\s+|\s+e\s+(?=brigadeiro|nutella)/i);
  const topo = resto.join(' ');
  const n = normalize(bolo.nome);
  const arte = {
    massa: corDoTrecho(base) || corDoTrecho(nome) || '#E9C46A',
    cobertura: topo ? corDoTrecho(topo) : null,
  };
  if (/gotas|cookies/.test(n)) arte.gotas = '#4A2A1A';
  if (/confete|colorido/.test(n)) arte.confeitos = true;
  if (/prestigio|coco/.test(n) && arte.cobertura) arte.coco = true;
  if (/toalha felpuda/.test(n)) Object.assign(arte, { massa: '#F1DCA7', cobertura: '#FFF8EC', coco: true });
  if (/morango/.test(n)) arte.morango = true;
  if (/castanha|amendoim|ferrero/.test(n)) arte.castanhas = true;
  if (/pudim/.test(n)) arte.cobertura = '#9C4A14';
  return { ...arte, ...(bolo.arte || {}) };
}

// Normaliza o catálogo: id, arte e fundo calculados uma vez só.
bolos.forEach((b, i) => {
  b.id = b.id || slugify(b.nome);
  b.arte = arteAutomatica(b);
  const corBase = b.arte.cobertura && !/^#FFF/i.test(b.arte.cobertura) ? b.arte.cobertura : b.arte.massa;
  b.arte.fundo = b.arte.fundo || clarear(corBase, 0.78);
  b.seed = i * 13 + 5;
});

const state = {
  categoria: 'todos',
  busca: '',
  sacola: loadBag(), // { [id]: quantidade }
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
      if (bolo && typeof bolo.preco === 'number' && Number.isFinite(bolo.preco) && bolo.preco >= 0
        && bolo.disponivel !== false && Number.isInteger(qtd) && qtd > 0) {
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

/* ---------- Ilustrações (SVG) ---------- */
function randomFrom(seed) {
  let s = seed + 7;
  return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
}

const CORES_CONFEITOS = ['#E76F51', '#2A9D8F', '#E9C46A', '#F4A261', '#8E7DBE', '#4EA8DE', '#EF476F'];

/** Granulado, coco ralado, castanhas e morangos espalhados numa elipse (cx, cy, rx, ry). */
function decoracao(arte, rand, cx, cy, rx, ry) {
  let out = '';
  const ponto = () => {
    const ang = rand() * Math.PI * 2;
    const r = Math.sqrt(rand());
    return [cx + Math.cos(ang) * rx * r, cy + Math.sin(ang) * ry * r];
  };
  const f = (v) => v.toFixed(1);
  if (arte.confeitos) {
    for (let i = 0; i < 26; i++) {
      const [x, y] = ponto();
      const cor = CORES_CONFEITOS[Math.floor(rand() * CORES_CONFEITOS.length)];
      out += `<rect x="${f(x)}" y="${f(y)}" width="3.2" height="1.2" rx="0.6" fill="${cor}" transform="rotate(${Math.round(rand() * 180)} ${f(x)} ${f(y)})"/>`;
    }
  }
  if (arte.coco) {
    for (let i = 0; i < 22; i++) {
      const [x, y] = ponto();
      out += `<rect x="${f(x)}" y="${f(y)}" width="2.4" height="0.9" rx="0.4" fill="#FFFFFF" opacity="0.95" transform="rotate(${Math.round(rand() * 180)} ${f(x)} ${f(y)})"/>`;
    }
  }
  if (arte.castanhas) {
    for (let i = 0; i < 9; i++) {
      const [x, y] = ponto();
      out += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="2" ry="1.3" fill="#9C6B3A"/>`;
    }
  }
  if (arte.morango) {
    for (let i = 0; i < 5; i++) {
      const [x, y] = ponto();
      out += `<path d="M${f(x)} ${f(y - 2.4)} c2.6 0 3.2 2.4 0 5 c-3.2-2.6-2.6-5 0-5z" fill="#D6455B"/><path d="M${f(x - 1)} ${f(y - 2.6)} h2" stroke="#4F8A5B" stroke-width="0.9" stroke-linecap="round"/>`;
    }
  }
  return out;
}

function gotasNoCorpo(arte, rand, x0, x1, y0, y1) {
  if (!arte.gotas) return '';
  let out = '';
  for (let i = 0; i < 16; i++) {
    const x = x0 + rand() * (x1 - x0);
    const y = y0 + rand() * (y1 - y0);
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(0.8 + rand() * 0.7).toFixed(1)}" fill="${arte.gotas}" opacity="0.85"/>`;
  }
  return out;
}

const VAPOR = `
  <g class="steam" stroke="rgba(59,75,38,.32)" stroke-width="1.6" fill="none" stroke-linecap="round">
    <path d="M57 26 c-3-4 3-6 0-10 c-2-3 1-5 0-7"/>
    <path d="M64 25 c-2-3 2-5 0-8"/>
  </g>`;

function prato(y) {
  return `<ellipse cx="60" cy="${y}" rx="50" ry="9" fill="#fff"/>
          <ellipse cx="60" cy="${y - 2}" rx="50" ry="8" fill="#fff" stroke="rgba(59,75,38,.12)"/>`;
}

function sombra(id) {
  return `<defs><linearGradient id="${id}" x1="0" x2="1">
      <stop offset="0" stop-color="#000" stop-opacity="0.35"/>
      <stop offset="0.35" stop-color="#000" stop-opacity="0"/>
      <stop offset="0.75" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.3"/>
    </linearGradient></defs>`;
}

const CALDA_ESCORRIDA =
  'M20 48 a40 10 0 0 1 80 0 v4 c0 2-2 3-3 3s-2-1-2-3c0 5-2 8-4 8s-3-3-3-6c0 3-2 5-3.5 5s-3-2-3-4c0 6-2 9-4 9s-3.5-3-3.5-8c0 3-2 4-3.5 4s-3-2-3-4c0 4-2 6-4 6s-3-3-3-6c0 4-2 7-4 7s-3.5-3-3.5-7c0 2-1.5 3-3 3s-3-1.5-3-4c0 4-2 6-3.5 6S30 61 30 57c0 2-1.5 3-3 3s-3-2-3-4c0 2-1 3-2 3s-2-1-2-3z';

/** Bolo caseiro com furo no meio (forma de bolo mineiro), como na logo. */
function svgBolo(arte, uid, rand) {
  const altura = 26;
  const base = 48 + altura;
  const topo = arte.cobertura
    ? `<path d="${CALDA_ESCORRIDA}" fill="${arte.cobertura}"/><ellipse cx="60" cy="46" rx="30" ry="5" fill="#fff" opacity="0.18"/>`
    : `<ellipse cx="60" cy="48" rx="40" ry="10" fill="${arte.massa}"/><ellipse cx="60" cy="48" rx="40" ry="10" fill="#fff" opacity="0.16"/>`;
  const mescla = arte.mesclado
    ? `<path d="M20 60 q10 -6 20 0 t20 0 t20 0 t20 0 v6 q-10 6 -20 0 t-20 0 t-20 0 t-20 0z" fill="${arte.mesclado}" opacity="0.85"/>`
    : '';
  return `
    ${VAPOR}
    ${prato(base + 8)}
    <path d="M20 48 v${altura} a40 10 0 0 0 80 0 v-${altura} z" fill="${arte.massa}"/>
    ${mescla}
    ${gotasNoCorpo(arte, rand, 24, 96, 56, base)}
    <path d="M20 48 v${altura} a40 10 0 0 0 80 0 v-${altura} z" fill="url(#${uid})" opacity="0.35"/>
    ${topo}
    ${decoracao(arte, rand, 60, 48, 32, 7)}
    <ellipse cx="60" cy="48" rx="8" ry="2.4" fill="rgba(61,40,20,.55)"/>
    ${sombra(uid)}`;
}

/** Bolo na forma retangular, afundado em cobertura. */
function svgPiscininha(arte, uid, rand) {
  const cob = arte.cobertura || arte.massa;
  const mescla = arte.mesclado
    ? `<path d="M30 45 q8 4 16 0 t16 0 t16 0 t16 0" stroke="${arte.mesclado}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
       <path d="M24 51 q8 4 16 0 t16 0 t16 0 t16 0 t16 0" stroke="${arte.mesclado}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`
    : '';
  return `
    ${VAPOR}
    <ellipse cx="60" cy="88" rx="52" ry="5" fill="rgba(59,75,38,.10)"/>
    <path d="M10 56 L110 56 L104 85 L16 85 Z" fill="#E4EAEC"/>
    <path d="M14 58 L106 58 L101 81 L19 81 Z" fill="${arte.massa}"/>
    ${gotasNoCorpo(arte, rand, 22, 98, 64, 79)}
    <path d="M14 58 L106 58 L101 81 L19 81 Z" fill="url(#${uid})" opacity="0.3"/>
    <path d="M24 38 L96 38 L110 56 L10 56 Z" fill="#D7DFE2"/>
    <path d="M27 40 L93 40 L105 55 L15 55 Z" fill="${cob}"/>
    <path d="M27 40 L93 40 L97 45 L23 45 Z" fill="#fff" opacity="0.2"/>
    ${mescla}
    <path d="M14 58 q4 5 8 0 q4 6 9 0 q4 4 8 0 q4 7 9 0 q4 4 8 0 q4 6 9 0 q4 4 8 0 q4 6 9 0 q4 4 8 0 q4 5 8 0 q4 4 8 0 z" fill="${cob}"/>
    ${decoracao(arte, rand, 60, 47, 36, 5)}
    ${sombra(uid)}`;
}

/** Bolo no pote, em camadas. */
function svgPote(arte, uid, rand) {
  const cob = arte.cobertura || clarear(arte.massa, 0.55);
  const camadas = [
    [arte.massa, 74, 90], [cob, 66, 74], [arte.massa, 56, 66], [cob, 46, 56], [arte.massa, 38, 46],
  ]
    .map(([cor, y0, y1]) => `<rect x="30" y="${y0}" width="60" height="${y1 - y0}" fill="${cor}"/>`)
    .join('');
  return `
    <ellipse cx="60" cy="88" rx="34" ry="5" fill="rgba(59,75,38,.12)"/>
    <defs><clipPath id="${uid}-c"><path d="M35 34 L85 34 L80 86 Q60 90 40 86 Z"/></clipPath></defs>
    <g clip-path="url(#${uid}-c)">
      ${camadas}
      <path d="M30 38 q5 5 10 0 q5 6 10 0 q5 5 10 0 q5 6 10 0 q5 5 10 0 q5 6 10 0 V30 H30z" fill="${cob}"/>
      ${gotasNoCorpo(arte, rand, 40, 80, 58, 84)}
      <rect x="30" y="30" width="60" height="60" fill="url(#${uid})" opacity="0.25"/>
    </g>
    <path d="M35 34 L85 34 L80 86 Q60 90 40 86 Z" fill="none" stroke="#fff" stroke-width="2" opacity="0.9"/>
    <path d="M40 42 L38.8 80" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity="0.35"/>
    <ellipse cx="60" cy="34" rx="25" ry="5" fill="${cob}"/>
    ${decoracao(arte, rand, 60, 34, 20, 3)}
    <ellipse cx="60" cy="34" rx="25" ry="5" fill="none" stroke="#fff" stroke-width="2"/>
    <path d="M88 16 l-12 26" stroke="#C9A86A" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="89.5" cy="13" rx="4" ry="5.5" fill="#DDBF84" transform="rotate(24 89.5 13)"/>
    ${sombra(uid)}`;
}

/** Torta redonda baixa, com uma fatia em destaque. */
function svgTorta(arte, uid, rand) {
  const cob = arte.cobertura || arte.massa;
  return `
    ${prato(84)}
    <path d="M16 56 v14 a44 11 0 0 0 88 0 v-14 z" fill="#D9A867"/>
    <path d="M18 60 v8 a42 10 0 0 0 84 0 v-8 z" fill="${arte.massa}"/>
    <path d="M16 56 v14 a44 11 0 0 0 88 0 v-14 z" fill="url(#${uid})" opacity="0.35"/>
    <ellipse cx="60" cy="56" rx="44" ry="11" fill="${cob}"/>
    <ellipse cx="60" cy="53" rx="32" ry="5" fill="#fff" opacity="0.16"/>
    ${decoracao(arte, rand, 60, 55, 36, 7)}
    <path d="M16 56 q4 -3 8 0 q4 -3 8 0 q4 -3 8 0 q4 -3 8 0 q4 -3 8 0 q4 -3 8 0 q4 -3 8 0 q4 -3 8 0 q4 -3 8 0 q4 -3 8 0 q4 -3 8 0" fill="none" stroke="#D9A867" stroke-width="2.5" stroke-linecap="round"/>
    ${sombra(uid)}`;
}

/** Três broas no prato. */
function svgBroa(arte, uid) {
  const cor = arte.massa;
  const escura = clarear(cor, -0.25);
  const broa = (cx, cy, s) => `
    <path d="M${cx - 18 * s} ${cy + 6 * s} q0 -${20 * s} ${18 * s} -${20 * s} q${18 * s} 0 ${18 * s} ${20 * s} z" fill="${cor}"/>
    <path d="M${cx - 18 * s} ${cy + 6 * s} q0 -${20 * s} ${18 * s} -${20 * s} q${18 * s} 0 ${18 * s} ${20 * s} z" fill="url(#${uid})" opacity="0.4"/>
    <path d="M${cx - 18 * s} ${cy + 6 * s} q${18 * s} ${4 * s} ${36 * s} 0" stroke="${escura}" stroke-width="${1.5 * s}" fill="none"/>
    <path d="M${cx - 8 * s} ${cy - 6 * s} l${4 * s} ${-3 * s} M${cx + 3 * s} ${cy - 8 * s} l${4 * s} ${2 * s} M${cx - 2 * s} ${cy} l${5 * s} ${-2 * s}" stroke="#fff" stroke-width="${1.2 * s}" stroke-linecap="round" opacity="0.6"/>
    ${arte.cobertura ? `<ellipse cx="${cx}" cy="${cy - 9 * s}" rx="${6 * s}" ry="${2.6 * s}" fill="${arte.cobertura}"/>` : ''}`;
  return `
    ${VAPOR}
    ${prato(84)}
    ${broa(38, 70, 0.9)}
    ${broa(82, 70, 0.9)}
    ${broa(60, 76, 1.05)}
    ${sombra(uid)}`;
}

/** Pudim com calda de caramelo. */
function svgPudim(arte, uid) {
  const calda = arte.cobertura || '#9C4A14';
  return `
    ${prato(84)}
    <path d="M30 44 L90 44 L100 76 a40 8 0 0 1 -80 0 Z" fill="${arte.massa}"/>
    <path d="M30 44 L90 44 L100 76 a40 8 0 0 1 -80 0 Z" fill="url(#${uid})" opacity="0.3"/>
    <path d="M30 44 a30 7 0 0 1 60 0 v3 c0 2-2 3-3 3s-2-1-2-3c0 6-2 10-4 10s-3-4-3-8c0 3-2 5-3.5 5s-3-2-3-5c0 6-2 9-4 9s-3.5-3-3.5-8c0 3-2 4-3.5 4s-3-2-3-5c0 4-2 7-4 7s-3-3-3-7c0 2-1.5 3-3 3s-3-2-3-4z" fill="${calda}"/>
    <ellipse cx="60" cy="43" rx="22" ry="4" fill="#fff" opacity="0.22"/>
    <ellipse cx="60" cy="44" rx="6" ry="1.8" fill="rgba(80,30,5,.6)"/>
    <path d="M22 79 q20 6 40 4 q20 -2 36 -5" stroke="${calda}" stroke-width="3" fill="none" opacity="0.7" stroke-linecap="round"/>
    ${sombra(uid)}`;
}

function cakeSvg(bolo, sufixo = '') {
  const arte = bolo.arte;
  const forma = arte.forma || categorias.find((c) => c.id === bolo.categoria)?.forma || 'bolo';
  const uid = `g-${bolo.id}${sufixo}`;
  const rand = randomFrom(bolo.seed);
  const desenhos = {
    bolo: () => svgBolo(arte, uid, rand),
    piscininha: () => svgPiscininha(arte, uid, rand),
    pote: () => svgPote(arte, uid, rand),
    torta: () => svgTorta(arte, uid, rand),
    broa: () => svgBroa(arte, uid),
    pudim: () => svgPudim(arte, uid),
  };
  return `<svg viewBox="0 0 120 100" class="cake-art h-full w-full" aria-hidden="true">${(desenhos[forma] || desenhos.bolo)()}</svg>`;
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
    if (typeof b.preco !== 'number' || !Number.isFinite(b.preco) || b.preco < 0) return false;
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
  const categoria = categorias.find((c) => c.id === bolo.categoria);
  const visual = bolo.imagem
    ? `<img src="${escapeHtml(bolo.imagem)}" alt="${escapeHtml(bolo.nome)}" loading="lazy" class="cake-art h-full w-full object-cover" />`
    : `<div class="flex h-full w-full items-end justify-center px-8 pt-2">${cakeSvg(bolo)}</div>`;
  const tags = (bolo.tags || [])
    .map((t) => `<span class="rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-bold text-bolaria-oliveDark shadow-sm">${escapeHtml(t)}</span>`)
    .join('');

  return `
    <article class="menu-card fade-in-up flex flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-black/5" style="--accent:${categoria?.cor || '#688048'};animation-delay:${Math.min(index, 8) * 0.04}s">
      <div class="relative aspect-[4/3] overflow-hidden" style="background:radial-gradient(90% 70% at 50% 85%, ${bolo.arte.fundo} 0%, transparent 70%), linear-gradient(160deg, ${clarear(categoria?.cor || '#688048', 0.88)} 0%, ${clarear(categoria?.cor || '#688048', 0.72)} 100%)">
        ${visual}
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

async function loadRemoteMenu() {
  const apiUrl = window.LABOLARIA_API_URL?.trim().replace(/\/+$/, '');
  const status = $('#menu-status');
  if (!apiUrl) {
    categorias = [{ id: 'todos', nome: 'Todos', icone: 'layout-grid', cor: '#3B4B26' }];
    bolos = [];
    state.sacola = {};
    saveBag();
    status.textContent = 'Configure o cardápio para esta página. Produtos sem preço não são exibidos.';
    status.classList.remove('hidden');
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(`${apiUrl}/api/menu`, { signal: controller.signal });
    if (!response.ok) throw new Error(`O servidor respondeu ${response.status}.`);
    const menu = await response.json();
    if (Array.isArray(menu.units)) unidades = menu.units;
    if (!Array.isArray(menu.categories) || !Array.isArray(menu.products)) {
      throw new Error('O servidor retornou um cardápio inválido.');
    }
    if (!menu.products.length) {
      categorias = [
        { id: 'todos', nome: 'Todos', icone: 'layout-grid', cor: '#3B4B26' },
        ...menu.categories,
      ];
      bolos = [];
      state.sacola = {};
      saveBag();
      status.textContent = 'O cardápio está sendo preparado. Nenhum produto sem preço será exibido.';
      status.classList.remove('hidden');
      return;
    }

    categorias = [
      { id: 'todos', nome: 'Todos', icone: 'layout-grid', cor: '#3B4B26' },
      ...menu.categories,
    ];
    const pricedProducts = menu.products.filter((product) =>
      typeof product.preco === 'number' && Number.isFinite(product.preco) && product.preco >= 0);
    bolos = pricedProducts.map((product, index) => {
      const normalized = {
        ...product,
        arte: arteAutomatica({
          nome: product.nome,
          categoria: product.categoria,
          arte: product.arte || {},
        }),
        seed: index * 13 + 5,
      };
      const corBase = normalized.arte.cobertura && !/^#FFF/i.test(normalized.arte.cobertura)
        ? normalized.arte.cobertura
        : normalized.arte.massa;
      normalized.arte.fundo = normalized.arte.fundo || clarear(corBase, 0.78);
      return normalized;
    });
    state.sacola = loadBag();
    if (pricedProducts.length < menu.products.length) {
      status.textContent = 'Produtos sem preço cadastrado não são exibidos no cardápio.';
      status.classList.remove('hidden');
    }
  } catch (error) {
    console.error('Não foi possível carregar o cardápio atualizado.', error);
    categorias = [{ id: 'todos', nome: 'Todos', icone: 'layout-grid', cor: '#3B4B26' }];
    bolos = [];
    state.sacola = {};
    saveBag();
    status.textContent = 'Não foi possível carregar o cardápio. Produtos sem preço cadastrado não são exibidos.';
    status.classList.remove('hidden');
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
            <span class="h-14 w-14 shrink-0 overflow-hidden rounded-xl" style="background:${b.arte.fundo}">
              ${b.imagem ? `<img src="${escapeHtml(b.imagem)}" alt="" class="h-full w-full object-cover" />` : `<span class="flex h-full w-full items-end px-1">${cakeSvg(b, '-sacola')}</span>`}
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
  const param = new URLSearchParams(window.location.search).get('categoria');
  if (param && categorias.some((c) => c.id === param)) state.categoria = param;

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
