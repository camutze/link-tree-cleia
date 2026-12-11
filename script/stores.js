const storesContainer = document.getElementById('store-list');

function renderStores(units) {
  storesContainer.replaceChildren();
  const stores = units.filter((unit) => typeof unit.nome === 'string' && typeof unit.slug === 'string');
  if (!stores.length) {
    const empty = document.createElement('p');
    empty.className = 'text-center text-bolaria-forest/70';
    empty.textContent = 'Nenhuma loja está disponível no momento.';
    storesContainer.appendChild(empty);
    return;
  }

  for (const unit of stores) {
    const link = document.createElement('a');
    link.href = `/${encodeURIComponent(unit.slug)}`;
    link.className = 'flex min-h-24 items-center justify-center rounded-3xl bg-white px-6 py-6 text-center font-serif text-2xl font-semibold text-bolaria-oliveDark shadow-sm ring-1 ring-bolaria-sage/20 transition hover:-translate-y-0.5 hover:bg-bolaria-sageLight focus:outline-none focus:ring-4 focus:ring-bolaria-sage/40';
    link.textContent = unit.nome;
    storesContainer.appendChild(link);
  }
}

async function loadStores() {
  const apiUrl = (window.LABOLARIA_API_URL?.trim() || window.location.origin).replace(/\/+$/, '');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(`${apiUrl}/api/menu`, { signal: controller.signal });
    if (!response.ok) throw new Error(`O servidor respondeu ${response.status}.`);
    const menu = await response.json();
    renderStores(Array.isArray(menu.units) ? menu.units : []);
  } catch (error) {
    console.error('Não foi possível carregar as lojas.', error);
    const message = document.createElement('p');
    message.className = 'text-center text-red-800';
    message.textContent = 'Não foi possível carregar as lojas. Tente novamente mais tarde.';
    storesContainer.replaceChildren(message);
  } finally {
    clearTimeout(timeout);
  }
}

loadStores();
