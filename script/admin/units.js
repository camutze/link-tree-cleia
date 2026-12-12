// Painel · lojas: links do Linktree, slug, criar, editar e apagar loja.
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

/** Endereço do cardápio público de uma loja (o cardápio precisa de `?unidade=<id>`). */
function publicMenuUrl(unit) {
  return `cardapio.html?unidade=${encodeURIComponent(unit.id)}`;
}

/** Links "Ver cardápio público" no topo do painel, um por loja. */
function renderPublicMenuLinks() {
  const container = admin$('#public-menu-links');
  if (!container) return;
  container.innerHTML = adminState.units.length
    ? `<span class="font-semibold">Ver cardápio público:</span>${adminState.units.map((unit) =>
      `<a href="${escapeAdminHtml(publicMenuUrl(unit))}" target="_blank" rel="noopener noreferrer" class="font-semibold text-bolaria-olive underline">${escapeAdminHtml(unit.nome)}</a>`).join('')}`
    : 'Cadastre uma loja para ver o cardápio público.';
}

function renderUnitList() {
  renderPublicMenuLinks();
  admin$('#unit-list').innerHTML = adminState.units.map((unit) => `
    <form data-unit-form="${escapeAdminHtml(unit.id)}" class="rounded-2xl bg-bolaria-cream p-4">
      <div class="flex items-center justify-between gap-3">
        <div class="min-w-0">
          <h3 class="font-semibold">${escapeAdminHtml(unit.nome)}</h3>
          <a href="/${encodeURIComponent(unit.slug)}" target="_blank" rel="noopener noreferrer" class="text-xs font-medium text-bolaria-olive underline">${escapeAdminHtml(window.location.origin)}/${escapeAdminHtml(unit.slug)}</a>
          <a href="${escapeAdminHtml(publicMenuUrl(unit))}" target="_blank" rel="noopener noreferrer" class="ml-2 text-xs font-semibold text-bolaria-olive underline">Ver cardápio</a>
        </div>
        <button type="submit" class="shrink-0 rounded-full bg-bolaria-gold px-4 py-2 text-sm font-bold text-bolaria-oliveDark hover:bg-[#EBC377]">Salvar alterações</button>
      </div>
      <div class="mt-3 space-y-3">
        ${UNIT_LINK_FIELDS.map((field) => `
          <div class="flex items-center gap-2 rounded-xl bg-white p-2 ring-1 ring-black/5">
            <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${['99', 'ifood'].includes(field.icon) ? 'overflow-hidden' : 'bg-bolaria-sageLight'} text-bolaria-olive">${UNIT_LINK_ICONS[field.icon]}</span>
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

async function deleteUnit(unitId) {
  const unit = adminState.units.find((item) => item.id === unitId);
  if (!unit) return;
  const typedName = window.prompt(`Para confirmar a exclusão permanente, digite o nome exato da loja: "${unit.nome}"`);
  if (typedName === null) return;
  // Ignora espaços nas pontas e maiúsculas ("hauer" confirma "HAUER"), comuns no celular.
  if (typedName.trim().toLocaleLowerCase('pt-BR') !== unit.nome.trim().toLocaleLowerCase('pt-BR')) {
    showFeedback('O nome digitado não confere. A loja não foi apagada.', true);
    return;
  }
  const path = `/api/admin/units/${encodeURIComponent(unit.id)}`;
  let result;
  try {
    result = await adminRequest(path, { method: 'DELETE' });
  } catch (error) {
    // Loja com pedidos: o servidor informa quantos são; só apaga tudo com uma segunda confirmação.
    const orderCount = error.status === 409 ? Number(error.data?.orderCount || 0) : 0;
    if (!orderCount) throw error;
    const closedCount = Number(error.data?.closedOrderCount || 0);
    const closedNote = closedCount ? `, ${closedCount} deles já fechados no caixa` : '';
    const confirmed = window.confirm(`A loja "${unit.nome}" tem ${orderCount} pedido(s)${closedNote}.\n\nApagar a loja E TODOS esses pedidos para sempre? O histórico deles some do painel e do banco; só fica nos CSVs já baixados e em backups feitos antes.\n\nSe quiser guardar, cancele e baixe um backup na aba Lojas e backup.`);
    if (!confirmed) {
      showFeedback('A loja não foi apagada.');
      return;
    }
    result = await adminRequest(`${path}?pedidos=apagar`, { method: 'DELETE' });
  }
  await refreshMenu();
  if (result?.deletedOrders) await refreshOrders().catch(() => {});
  showFeedback(result?.deletedOrders ? `Loja apagada, junto com ${result.deletedOrders} pedido(s).` : 'Loja apagada.');
}
