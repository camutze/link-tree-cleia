/**
 * La Bolaria Hauer · Curitiba — Página de links
 *
 * Para editar, adicionar ou remover botões, mexa SOMENTE no array `linksData`.
 * Cada item vira um botão na página, na mesma ordem do array.
 *
 * Campos:
 *   title     (obrigatório) Texto principal do botão.
 *   subtitle  (opcional)    Linha menor abaixo do título.
 *   url       (opcional)    Link de destino. Vazio ('') = botão aparece como "Em breve".
 *                           Links internos ('./...') abrem na mesma aba.
 *   icon      (obrigatório) Nome de um ícone Lucide (https://lucide.dev/icons)
 *                           ou uma das marcas: 'whatsapp' | 'instagram'.
 *   highlight (opcional)    true = botão em destaque (verde-oliva), para o principal.
 *   cor       (opcional)    Cor do ícone do botão, ex.: '#B05A6A'.
 */
const linksData = [
  {
    title: 'Faça seu pedido no WhatsApp',
    subtitle: '(41) 98452-5572',
    url: 'https://wa.me/5541984525572?text=Ol%C3%A1!%20Vim%20pelo%20Instagram%20da%20La%20Bolaria%20Hauer%20e%20gostaria%20de%20fazer%20um%20pedido.',
    icon: 'whatsapp',
    highlight: true,
  },
  {
    title: 'Localização',
    subtitle: 'Hauer · Curitiba/PR',
    url: 'https://maps.app.goo.gl/7yaiewKTDXM7eFkc6',
    icon: 'map-pin',
    cor: '#B05A6A',
  },
  {
    title: 'Cardápio La Bolaria',
    subtitle: 'Nossos bolos mineiros · monte seu pedido',
    url: './pages/cardapio.html?unidade=hauer',
    icon: 'book-open',
    cor: '#C9852C',
  },
  {
    title: 'La Bolaria Cardápio Natal',
    subtitle: 'Especiais da temporada',
    url: '', // TODO: colar aqui o link do cardápio de Natal
    icon: 'gift',
    cor: '#4F86A0',
  },
  {
    title: 'Instagram',
    subtitle: '@labolaria.hauercuritiba',
    url: 'https://www.instagram.com/labolaria.hauercuritiba?dmpr=MWlqNzN0djU5YjNxMA==',
    icon: 'instagram',
    cor: '#916E2A',
  },
];

/* ------------------------------------------------------------------ */
/* Daqui para baixo não é preciso editar para manutenção do conteúdo. */
/* ------------------------------------------------------------------ */

// Ícones de marca em SVG (o Lucide não garante ícones de marcas).
const BRAND_ICONS = {
  whatsapp:
    '<svg viewBox="0 0 24 24" fill="currentColor" class="h-6 w-6 md:h-7 md:w-7" aria-hidden="true"><path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.04 21.5h-.01a9.45 9.45 0 0 1-4.82-1.32l-.35-.21-3.58.94.96-3.49-.23-.36a9.43 9.43 0 0 1-1.45-5.03c0-5.22 4.25-9.47 9.48-9.47 2.53 0 4.91.99 6.7 2.78a9.41 9.41 0 0 1 2.77 6.7c0 5.22-4.25 9.47-9.47 9.47zm8.06-17.53A11.33 11.33 0 0 0 12.04.63C5.76.63.65 5.74.65 12.02c0 2.01.52 3.97 1.52 5.69L.55 23.6l6.04-1.58a11.37 11.37 0 0 0 5.44 1.39h.01c6.28 0 11.39-5.11 11.39-11.39 0-3.04-1.18-5.9-3.33-8.05z"/></svg>',
  instagram:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="h-6 w-6 md:h-7 md:w-7" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.5" cy="6.5" r="0.6" fill="currentColor"/></svg>',
};

function renderIcon(name) {
  if (BRAND_ICONS[name]) return BRAND_ICONS[name];
  return `<i data-lucide="${name}" class="h-6 w-6 md:h-7 md:w-7" aria-hidden="true"></i>`;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text ?? '';
  return div.innerHTML;
}

function createLinkElement(link, index) {
  const isAvailable = Boolean(link.url && link.url.trim());
  const el = document.createElement(isAvailable ? 'a' : 'div');

  if (isAvailable) {
    el.href = link.url;
    if (!link.url.startsWith('.')) {
      el.target = '_blank';
      el.rel = 'noopener noreferrer';
    }
  } else {
    el.setAttribute('aria-disabled', 'true');
  }

  const base =
    'fade-in-up group flex items-center gap-4 rounded-full p-2 pr-6 md:p-3 md:pr-8 md:gap-5 transition duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-bolaria-gold focus-visible:ring-offset-2 focus-visible:ring-offset-bolaria-cream';

  const variant = link.highlight
    ? 'bg-gradient-to-r from-bolaria-olive to-bolaria-oliveDark text-white shadow-lg shadow-bolaria-olive/35 ring-1 ring-bolaria-gold/60 hover:-translate-y-0.5 hover:shadow-xl'
    : isAvailable
      ? 'link-colored bg-white text-bolaria-oliveDark ring-1 ring-black/5 shadow-sm hover:-translate-y-0.5 hover:shadow-md'
      : 'cursor-not-allowed bg-white/60 text-bolaria-oliveDark/60 ring-1 ring-black/5';

  const iconWrap = link.highlight
    ? 'bg-bolaria-gold text-bolaria-oliveDark'
    : 'link-icon';

  const trailing = isAvailable
    ? `<i data-lucide="chevron-right" class="h-5 w-5 opacity-60 transition group-hover:translate-x-1 group-hover:opacity-100" aria-hidden="true"></i>`
    : `<span class="rounded-full bg-bolaria-creamWarm px-3 py-1 text-[11px] md:text-xs font-semibold uppercase tracking-wide text-bolaria-goldDark">Em breve</span>`;

  el.className = `${base} ${variant}`;
  el.style.setProperty('--link', link.cor || '#688048');
  el.style.animationDelay = `${0.3 + index * 0.08}s`;
  el.innerHTML = `
    <span class="flex h-14 w-14 md:h-16 md:w-16 shrink-0 items-center justify-center rounded-full ${iconWrap}">
      ${renderIcon(link.icon)}
    </span>
    <span class="flex min-w-0 flex-1 flex-col">
      <span class="font-serif text-lg md:text-2xl leading-tight">${escapeHtml(link.title)}</span>
      ${link.subtitle ? `<span class="truncate text-xs md:text-sm md:mt-0.5 opacity-70">${escapeHtml(link.subtitle)}</span>` : ''}
    </span>
    ${trailing}
  `;

  return el;
}

function renderLinks() {
  const container = document.getElementById('links');
  const fragment = document.createDocumentFragment();
  linksData.forEach((link, i) => fragment.appendChild(createLinkElement(link, i)));
  container.replaceChildren(fragment);
}

/* ---------- Toast ---------- */
let toastTimer;
function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.remove('opacity-0', 'translate-y-4');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add('opacity-0', 'translate-y-4'), 2500);
}

/* ---------- Compartilhar (Web Share API + fallback) ---------- */
async function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  // Fallback para navegadores antigos / contexto sem HTTPS
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  textarea.remove();
  if (!ok) throw new Error('copy failed');
}

async function sharePage() {
  const shareData = {
    title: 'La Bolaria Hauer · Curitiba',
    text: 'Bolo mineiro com amor e tradição! 🍰',
    url: window.location.href,
  };

  if (navigator.share) {
    try {
      await navigator.share(shareData);
      return;
    } catch (err) {
      if (err.name === 'AbortError') return; // usuário cancelou
    }
  }

  try {
    await copyToClipboard(shareData.url);
    showToast('Link copiado! ✨');
  } catch {
    showToast('Não foi possível copiar o link.');
  }
}

/* ---------- Inicialização ---------- */
document.addEventListener('DOMContentLoaded', () => {
  renderLinks();
  document.getElementById('year').textContent = new Date().getFullYear();
  document.getElementById('share-btn').addEventListener('click', sharePage);
  if (window.lucide) window.lucide.createIcons();
});
