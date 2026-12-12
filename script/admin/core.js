// Painel · núcleo: estado, API autenticada, feedback e utilidades. Carregue antes dos outros scripts do painel.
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
  // Pedidos com a "Mensagem de aprovação" aberta: renderOrders mantém abertos ao redesenhar.
  openOrderMessages: new Set(),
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

function formatAdminPrice(value) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

function formatAdminCurrency(cents) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
}
