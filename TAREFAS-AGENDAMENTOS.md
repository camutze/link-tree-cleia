# Tarefas pequenas · Pedidos agendados

Cartões curtos para um agente com pouco contexto. Cada um cabe numa sessão e termina com um commit. Faça **na ordem** (T01, T02…), salvo os que dizem que podem ir em paralelo.

O plano completo, para tirar dúvidas, é o [PLANO-AGENDAMENTOS.md](./PLANO-AGENDAMENTOS.md). Cada cartão aponta a seção dele. A parte 1 (regras puras em [cloudflare/schedule.mjs](./cloudflare/schedule.mjs)) já está pronta: **use essas funções, não as reescreva.**

## Antes de qualquer cartão (vale para todos)

1. Leia a seção "Regras de trabalho" do [AGENTS.md](./AGENTS.md) e o cartão inteiro. Não precisa ler o resto do projeto.
2. Responda ao usuário em português.
3. Rode `npm test` antes de mexer. Tem de estar tudo verde; se não estiver, pare e avise.
4. **Testes do Worker:** ficam em [tests/cloudflare-worker.test.mjs](./tests/cloudflare-worker.test.mjs) e usam um banco falso, o `MockDatabase` no topo do arquivo, que reconhece cada query **pelo texto** (`query.includes(...)` ou `startsWith(...)`). Query nova ou alterada = suporte novo no mock, senão o teste quebra. Ponha os testes novos **no fim** do arquivo.
5. **Testes do painel e do cardápio:** ficam em [tests/admin-ui.test.mjs](./tests/admin-ui.test.mjs) e carregam os scripts num `vm`, com `loadScript` e `loadAdminScripts`. Copie o padrão de um teste parecido. Arrays criados dentro do `vm` precisam de spread antes do `deepEqual`: `[...arr]`.
6. **Ao terminar:**
   1. `npm test` verde e `git diff --check` sem saída;
   2. confira o `git diff`;
   3. alterou um `.js` ou `.css` de `script/` ou `css/`? Incremente o `?v=N` dele no HTML que o carrega;
   4. commit com a mensagem `Agendamentos T0X: <resumo>`, terminando com a linha de coautoria pedida pelo seu ambiente;
   5. `git push origin main`;
   6. marque `[x]` no cartão.
7. **Só publique** (`npm run deploy:worker`) quando o cartão disser **Publicar: sim**. Depois de publicar, confira o que o cartão pedir em `https://cleia.camutze.com`.
8. **Nunca:**
   - crie loja de teste em produção;
   - grave secrets;
   - use chaves pagas do Google;
   - use `wa.me` (use `api.whatsapp.com/send`);
   - reaplique migrations.
9. Travou, ou o código não bate com o cartão? Pare e descreva o problema ao usuário em vez de improvisar.

**Andamento (12/12/2026):** T01 a T22 feitas e publicadas. Cardápio, painel (agenda das lojas, lista "Agendados", botão do Google Agenda) e PDF prontos; a agenda segue desligada em todas as lojas. A migration 0014 foi aplicada em produção, com backup antes em `~/backups-la-bolaria/d1-antes-0014-2026-12-12.sql`. T23: a conferência local (passo 1) foi feita em 12/12/2026 com o D1 local, a 390 px: escolha de data, item sob encomenda travando em "Agendar", faixa esgotada (o 2º pedido recebeu 409), formulário da agenda, lista "Agendados" e PDF. Falta o passo 2 (produção, com autorização) e o 3 (documentação).

O agendamento começa **desligado** em todas as lojas. Por isso publicar no meio do caminho não muda nada para o cliente.

---

## Parte 2 · Banco

### [x] T01 · Escrever a migration 0014
- **Arquivo novo:** `cloudflare/migrations/0014_scheduled_orders.sql`, com exatamente o SQL do PLANO §4: colunas em `orders`, `products` e `units`, mais o índice.
- **Conferir localmente:** `npx wrangler d1 migrations apply la-bolaria-cardapio --local` deve aplicar sem erro. Depois, `npx wrangler d1 execute la-bolaria-cardapio --local --command "PRAGMA table_info(orders)"` deve listar `scheduled_date`.
- **Pronto quando:** o arquivo está commitado e a aplicação local funciona.
- **Não faça:** aplicar no remoto, porque isso é o T02.
- **Publicar:** não.

### [x] T02 · Aplicar a migration 0014 em produção
- Precisa do wrangler logado na conta da Cloudflare. Se não estiver, pare e peça ao usuário.
- **Passos:**
  1. `mkdir -p ~/backups-la-bolaria && npx wrangler d1 export la-bolaria-cardapio --remote --output ~/backups-la-bolaria/d1-antes-0014-$(date +%F).sql`
  2. Confira que o arquivo do backup tem mais de 0 bytes.
  3. `npm run db:migrate:remote`. Deve listar só a 0014 como pendente; se aparecer outra, pare.
  4. `npx wrangler d1 execute la-bolaria-cardapio --remote --command "PRAGMA table_info(units)"` deve mostrar `schedule_config`.
  5. Abra `https://cleia.camutze.com/api/menu`: deve continuar respondendo 200. O código atual ignora as colunas novas.
- **Pronto quando:** as colunas existem no remoto e o site segue funcionando. Anote o caminho do backup no commit.
- **Publicar:** não (é só o banco).

## Parte 3 · Worker: catálogo e lojas

### [x] T03 · `/api/menu` devolve a agenda pública de cada loja
- **Arquivo:** [cloudflare/catalog.mjs](./cloudflare/catalog.mjs), função `getMenu`.
- **Passos:**
  1. No `SELECT … FROM units`, inclua `schedule_config`.
  2. Em cada loja devolvida, acrescente `agenda: publicScheduleConfig(normalizeScheduleConfig(row.schedule_config))`, importando de `./schedule.mjs`.
- **Teste:**
  - loja com `schedule_config` válido e `enabled: true`: `/api/menu` traz `units[0].agenda.enabled === true` e as faixas **sem** `capacity`;
  - loja sem a coluna: `agenda.enabled === false`.
- **Pronto quando:** os testes passam. **Publicar:** não, porque vai junto com o T05.

### [x] T04 · Produto "sob encomenda" no Worker
- **Arquivo:** [cloudflare/catalog.mjs](./cloudflare/catalog.mjs).
- **Passos:**
  1. `productForClient`: acrescente `sobEncomenda: row.made_to_order === 1` e `antecedenciaHoras: row.lead_time_hours ?? null`.
  2. `validateProduct`:
     - `sobEncomenda`, se vier, tem de ser boolean;
     - `antecedenciaHoras`, se vier, tem de ser `null` ou um inteiro de 0 a 720;
     - mensagens em português.
  3. Em `POST /api/admin/products` e `PUT /api/admin/products/:id`, grave `made_to_order` (`body.sobEncomenda ? 1 : 0`) e `lead_time_hours` (`body.antecedenciaHoras ?? null`) no `INSERT` e no `UPDATE`.
- **Atenção:**
  - o mock e os testes que leem `batchStatements` de `INSERT INTO products` dependem da **ordem** das colunas. Acrescente as colunas novas no **fim** da lista e ajuste esses testes;
  - o backup tem o próprio `INSERT INTO products` em [cloudflare/backup.mjs](./cloudflare/backup.mjs). Não mexa nele agora; é o T14.
- **Teste:** criar e editar produto com `sobEncomenda: true, antecedenciaHoras: 48`; `antecedenciaHoras: -1` dá 400.
- **Publicar:** não.

### [x] T05 · Rotas `GET` e `PUT /api/admin/units/:id/agenda`
- **Arquivo:** [cloudflare/units.mjs](./cloudflare/units.mjs), função `handleUnitsAdmin`.
- **Passos:**
  1. **Antes** da linha `const unitMatch = …`, trate `^/api/admin/units/([a-z0-9-]+)/agenda$`.
  2. `GET`: responda `{ agenda: normalizeScheduleConfig(row.schedule_config) }`, a config **completa**, com `capacity`, para o formulário do painel (T20). Loja inexistente dá 404.
  3. `PUT`: leia o corpo com `readJson(request)`, já importado de `./http.mjs`.
  4. `validateScheduleConfig(body)` de `./schedule.mjs`. Erro vira 400 com a mensagem.
  5. `UPDATE units SET schedule_config = ? WHERE id = ?` com `JSON.stringify(config)`. Sem `meta.changes`, responda 404.
  6. `await invalidateMenuCache(url.origin)` e responda `{ ok: true, agenda: config }`.
- **Teste:** 401 sem login (`GET` e `PUT`); 400 com faixa inválida; o `PUT` grava, o `GET` devolve com `capacity` e `/api/menu` passa a trazer `agenda.enabled: true`.
- **Publicar: sim.** Depois, confira se `https://cleia.camutze.com/api/menu` traz `agenda` em cada loja e `sobEncomenda` nos produtos.

## Parte 4 · Worker: pedidos públicos

### [x] T06 · O pedido conhece itens sob encomenda
- **Arquivo:** [cloudflare/orders.mjs](./cloudflare/orders.mjs).
- **Passos:**
  1. Em `getOrderProducts`, o `SELECT … FROM products` passa a ler também `made_to_order` e `lead_time_hours`.
  2. Devolva, além de `snapshots` e `subtotalCents`, `hasMadeToOrder` (boolean) e `leadTimes` (array com o `lead_time_hours` dos produtos sob encomenda).
  3. Em `handleCreateOrder`: sem `body.agendamento` e com `hasMadeToOrder`, responda 400 "Este pedido tem item sob encomenda: escolha uma data."
- **Teste:** pedido comum continua 201; pedido com produto `made_to_order: 1` e sem agendamento dá 400.
- **Publicar:** não.

### [x] T07 · Rota pública `GET /api/units/:id/agenda`
- **Arquivos:** [cloudflare/orders.mjs](./cloudflare/orders.mjs), com uma função nova `handleUnitAgenda(env, url, origin, unitId)`, e [cloudflare/worker.mjs](./cloudflare/worker.mjs).
- **Registro:** no `worker.mjs`, junto das outras rotas públicas e **antes** de `if (url.pathname.startsWith('/api/'))`, com `url.pathname.match(/^\/api\/units\/([a-z0-9-]+)\/agenda$/i)` e `GET`.
- **Passos:**
  1. Busque `schedule_config` da loja (404 se não existir) e aplique `normalizeScheduleConfig`.
  2. `?itens=id1,id2` (opcional, até 50 ids): busque o `lead_time_hours` desses produtos e calcule `requiredLeadHours(config, leadTimes)`.
  3. Conte as vagas usadas com a query do PLANO §6 ("Vagas usadas"), entre hoje (`brasiliaToday().date`) e `addDays(hoje, config.maxDaysAhead)`. Monte `counts` como `{ 'AAAA-MM-DD|09-12': n }`.
  4. Responda `{ days: availableDays(config, { leadHours, counts }) }` com o cabeçalho `Cache-Control: no-store`.
- **Teste:** agenda desligada devolve `days: []`; ligada, com 2 pedidos na faixa de capacidade 5, devolve `vagas: 3`. Use `now` real: escolha datas relativas com `addDays`.
- **Publicar:** não.

### [x] T08 · `POST /api/orders` aceita `agendamento`
- **Arquivo:** [cloudflare/orders.mjs](./cloudflare/orders.mjs), `handleCreateOrder`.
- **Passos:**
  1. Leia `body.agendamento`, que deve ser `{ data, faixa }` de strings. Formato errado dá 400.
  2. Com agendamento:
     - busque `schedule_config` da loja (acrescente ao `SELECT` existente) e aplique `normalizeScheduleConfig`;
     - sem `customerPhone`, responda 400 "Informe o WhatsApp para agendar.";
     - `validateScheduleChoice(config, { date, slotId, leadHours: requiredLeadHours(config, leadTimes) })`; erro vira o `status` e o `error` devolvidos.
  3. A resposta inclui `scheduledDate`, `scheduledSlot` e `scheduledLabel` (via `scheduledLabel()`). Sem agendamento, esses campos vêm `null`, `null` e `''`.
- **Grave** as colunas novas no `INSERT` (com `null` quando não for agendado). O `INSERT` condicional é o T09.
- **Teste:** agendado sem telefone dá 400; domingo dá 400; agendado válido dá 201 com `scheduledLabel`.
- **Publicar:** não.

### [x] T09 · Vaga garantida com `INSERT … SELECT`
- **Arquivo:** [cloudflare/orders.mjs](./cloudflare/orders.mjs).
- **Passos:**
  1. Só para pedido agendado, troque o `INSERT … VALUES` pelo `INSERT … SELECT … WHERE (SELECT COUNT(*) …) < ?` do PLANO §6, com a capacidade da faixa no último `?`.
  2. Se `result.meta.changes === 0`, responda 409 "Essa faixa acabou de esgotar. Escolha outro horário."
- **Mock:** reconheça essa query nova. Conte em `database.orders` os pedidos com a mesma loja, data e faixa e status `pending` ou `approved`. Só insira se a contagem for menor que a capacidade, e devolva `meta.changes` igual a 0 ou 1.
- **Teste:** faixa com capacidade 1: o primeiro pedido dá 201, o segundo dá 409, e um pedido "o quanto antes" continua 201.
- **Publicar: sim.** Confira se um pedido comum pelo cardápio de produção continua funcionando. Se fizer um, rejeite-o no painel depois.

## Parte 5 · Worker: painel, fechamento e PDF

### [x] T10 · O painel recebe os campos de agendamento
- **Arquivo:** [cloudflare/orders.mjs](./cloudflare/orders.mjs).
- **Passos:**
  1. Nas queries que fazem `SELECT orders.*, units.name AS unit_name … JOIN units` (listas e fechamento), acrescente `units.schedule_config AS unit_schedule_config`.
  2. Em `orderForAdmin`, acrescente:
     - `scheduledDate: order.scheduled_date ?? null`;
     - `scheduledSlot: order.scheduled_slot ?? null`;
     - `scheduledLabel`: `scheduledLabel(normalizeScheduleConfig(order.unit_schedule_config), …)`, ou `''` quando o pedido não for agendado.
- **Teste:** um pedido agendado no mock aparece em `view=pending` com `scheduledLabel` igual a `'sáb 19/12 · 9h–12h'` (use uma data fixa e um `schedule_config` com essa faixa).
- **Publicar:** não.

### [x] T11 · Lista `view=scheduled`
- **Arquivo:** [cloudflare/orders.mjs](./cloudflare/orders.mjs), começo de `handleOrdersAdmin`.
- **Passos:**
  1. Aceite `view=scheduled` e atualize a validação e a mensagem de erro.
  2. Query: `status IN ('pending','approved') AND scheduled_date >= ?`, com hoje em Brasília, `ORDER BY scheduled_date, scheduled_slot, created_at LIMIT 200`.
- **Mock e teste:** pedido agendado para amanhã aparece; pedido de ontem não aparece; pedido não agendado não aparece.
- **Publicar:** não.

### [x] T12 · Fechar caixa não apaga encomendas futuras (crítico)
- **Arquivo:** [cloudflare/orders.mjs](./cloudflare/orders.mjs), bloco `POST /api/admin/orders/close`.
- **Passo:** troque o `WHERE` do `UPDATE orders SET closed_at = ?` pelo do PLANO §6 (Fechamento), que exclui as aprovadas com `scheduled_date > hoje`. O `purge` não muda.
- **Mock:** o handler de `UPDATE orders SET closed_at = ?` precisa aplicar a mesma regra.
- **Teste obrigatório:**
  - uma aprovada para amanhã, uma aprovada sem data e uma rejeitada para amanhã;
  - `close` marca as duas últimas e não a primeira;
  - o `purge` apaga só essas duas, e a encomenda de amanhã continua no banco.
- **Publicar:** não.

### [x] T13 · PDF com a data agendada
- **Arquivos:** [cloudflare/order-receipt.mjs](./cloudflare/order-receipt.mjs) e [cloudflare/orders.mjs](./cloudflare/orders.mjs) (`handleOrderReceipt`).
- **Passos:**
  1. Em `handleOrderReceipt`, junte `units.schedule_config` na query e passe `scheduled_label` (calculado com `scheduledLabel`) dentro do objeto enviado a `createOrderReceiptPdf`.
  2. Em `createOrderReceiptPdf`, logo depois de `addBar('PEDIDO APROVADO')`, se `order.scheduled_label`:
     - `addBar('AGENDADO')`;
     - `addText(order.scheduled_label.toUpperCase(), { size: 13, bold: true, centered: true })`.
- **Teste:** o PDF de um pedido agendado contém o hex de `AGENDADO`, e o de um pedido comum não. Veja como o teste "receipt PDF starts with the ASCII logo" monta o `hex()`.
- **Publicar: sim.** Confira se `/api/menu` e o painel continuam abrindo.

## Parte 6 · Backup

### [x] T14 · Backup versão 3
- **Arquivo:** [cloudflare/backup.mjs](./cloudflare/backup.mjs).
- **Passos:**
  1. `BACKUP_VERSION = 3` e `SUPPORTED_BACKUP_VERSIONS = new Set([1, 2, 3])`.
  2. Exportar: as linhas já saem com `SELECT *`. Confira se as colunas novas aparecem.
  3. `validBackupRows`:
     - `scheduled_date` nulo ou data válida (`isValidDate`);
     - `scheduled_slot` nulo ou id válido (`parseSlotId`);
     - `made_to_order` 0 ou 1;
     - `lead_time_hours` nulo ou inteiro de 0 a 720;
     - `schedule_config` string de até 10 000 caracteres.
  4. Restaurar: inclua as colunas novas nos `INSERT` de `units`, `products` e `orders`, usando o padrão (`'{}'`, 0 ou `null`) quando o campo não existir (backups v1 e v2).
- **Teste:** exportar e importar com um pedido agendado preserva a data; importar um backup v2 continua funcionando.
- **Publicar: sim.**

## Parte 7 · Cardápio (pode ir em paralelo com a parte 8)

Arquivos: [pages/cardapio.html](./pages/cardapio.html) e [script/cardapio.js](./script/cardapio.js). Ao terminar cada cartão, incremente o `cardapio.js?v=N`.

### [x] T15 · Bloco "Para quando?" na sacola
- **HTML:** logo abaixo do `<fieldset id="bag-fulfillment">`, crie um `<fieldset id="bag-when" class="hidden">` com dois botões no **mesmo estilo** dos de Retirar/Entrega: **O quanto antes** (`value="asap"`, marcado) e **Agendar** (`value="scheduled"`). Embaixo, um `<div id="bag-schedule" class="hidden">` vazio.
- **JS:**
  - no `state`, acrescente `agendamento: null` e `quando: 'asap'`;
  - uma função `setupWhenOption()`, chamada junto de `setupDeliveryOption()`, mostra o fieldset só se `unidadeAtiva().agenda?.enabled` e alterna `state.quando`;
  - com "Agendar", mostra `#bag-schedule`.
- **Teste:** com `agenda.enabled` falso, o fieldset fica escondido; com verdadeiro, aparece e alterna.
- **Publicar:** não.

### [x] T16 · Dias e faixas disponíveis
- Ao escolher "Agendar", chame `GET ${LABOLARIA_API_URL}/api/units/<id>/agenda?itens=<ids da sacola>`. Os ids dos produtos saem das chaves de `state.sacola`, cortando no `|`.
- Renderize em `#bag-schedule`:
  - os dias, numa fileira rolável de botões (`day.label`);
  - as faixas do dia escolhido;
  - faixa com `disponivel: false` fica desabilitada, com "esgotado".
- Ao escolher uma faixa, guarde `state.agendamento = { data, faixa, label: `${day.label} · ${slot.label}` }`.
- Sem dias: "Sem horários disponíveis nos próximos dias."
- **Teste:** com um `fetch` falso, a escolha preenche `state.agendamento`.
- **Publicar:** não.

### [x] T17 · Sob encomenda e WhatsApp obrigatório
- Se algum produto da sacola tiver `sobEncomenda`:
  - "Agendar" fica marcado e "O quanto antes" desabilitado;
  - mostre o aviso "Este pedido tem item sob encomenda: escolha uma data." e, se houver, a maior `antecedenciaHoras`.
- Com `state.quando === 'scheduled'`, o campo de WhatsApp da sacola fica `required`.
- No card do produto, se `sobEncomenda`, mostre a etiqueta pequena "Sob encomenda".
- **Teste:** sacola com item sob encomenda trava em "Agendar"; o WhatsApp vira `required`.
- **Publicar:** não.

### [x] T18 · Enviar o pedido agendado
- `submitOrder`:
  - com `state.quando === 'scheduled'`, sem `state.agendamento` mostre "Escolha a data e o horário." e não envie;
  - com a escolha feita, envie `agendamento: { data, faixa }`.
- Resposta 409: mostre a mensagem, limpe `state.agendamento` e recarregue a agenda (T16).
- `buildWhatsAppUrl`: se `order.scheduledLabel`, acrescente a linha `📅 *Agendado para:* ${order.scheduledLabel}` logo depois da linha do número do pedido.
- **Teste:** o payload leva `agendamento`; a mensagem tem a linha 📅; o 409 limpa a escolha.
- **Publicar: sim.** O agendamento continua desligado nas lojas, então nada muda para o cliente. Confira se `cardapio.js?v=N` novo está no ar.

## Parte 8 · Painel: configuração (pode ir em paralelo com a parte 7)

### [x] T19 · Produto "Sob encomenda" no formulário
- **Arquivos:** [pages/admin.html](./pages/admin.html), dentro de `#product-form`, e [script/admin/catalog.js](./script/admin/catalog.js).
- **HTML:** uma caixa "Sob encomenda" (`name="sobEncomenda"`) e um campo "Antecedência (horas)" (`name="antecedenciaHoras"`, `type="number"`, `min=0`, `max=720`). O campo só aparece com a caixa marcada; vazio significa "usar a da loja".
- **JS:**
  - ao salvar, envie `sobEncomenda` (boolean) e `antecedenciaHoras` (número ou `null`);
  - ao editar (`editProduct`), preencha os dois;
  - no "Novo produto", limpe os dois.
- **Teste:** o payload de salvar leva os dois campos; editar preenche.
- **Publicar:** não.

### [x] T20 · Agenda de cada loja
- **Arquivo:** [script/admin/units.js](./script/admin/units.js), no `renderUnitList`. A aba é "Lojas e backup".
- **O que fazer:** em cada cartão de loja, um `<details>` "Agenda de encomendas" com um formulário **separado** (`data-unit-agenda-form="<id>"`) contendo:
  - ativar ou desativar;
  - antecedência (h) e dias à frente;
  - 7 caixas de dias fechados (dom a sáb);
  - faixas como linhas de início, fim e limite (selects de 00 a 23 e número), com botões adicionar e remover;
  - datas bloqueadas (campo de data, "Adicionar" e lista com ×).
- **Envio:**
  - monte o JSON no formato do `DEFAULT_SCHEDULE`, com o id da faixa `HH-HH` e o rótulo vazio (o Worker gera);
  - faça `PUT /api/admin/units/<id>/agenda`;
  - mostre o erro do Worker com `showFeedback(msg, true)`; no sucesso, `showFeedback('Agenda salva.')` e `refreshMenu()`.
- **Onde o formulário lê os dados:** ao abrir o `<details>` (evento `toggle`), chame `GET /api/admin/units/<id>/agenda`, criado no T05, e preencha o formulário. Não use `adminState.units[i].agenda`, porque `/api/menu` não traz `capacity`.
- **Listener:** em [script/admin/main.js](./script/admin/main.js), siga o padrão do `submit` de `#unit-list`.
- **Teste:** o formulário gera o JSON certo; a resposta de erro aparece no aviso.
- **Publicar: sim.**

## Parte 9 · Painel: pedidos

### [x] T21 · Lista "Agendados" e etiqueta 📅
- **Arquivos:** [pages/admin.html](./pages/admin.html) (perto dos botões `data-order-view`) e [script/admin/orders.js](./script/admin/orders.js).
- **Passos:**
  1. Terceiro botão `data-order-view="scheduled"`, "Agendados".
  2. `refreshOrders('scheduled')` já funciona pelo `view`. Confira se o estilo do botão ativo acompanha os outros.
  3. Em `renderOrders`, quando a view for `scheduled`, agrupe por `scheduledDate` com o título "Hoje", "Amanhã" ou o `dayLabel` (copie a lógica de `orderDayLabel`).
  4. Em qualquer lista, se `order.scheduledLabel`, mostre a etiqueta `📅 ${scheduledLabel}` ao lado do status.
- **Teste:** dois pedidos em datas diferentes geram dois títulos; a etiqueta aparece.
- **Publicar:** não.

### [x] T22 · Mensagem de aprovação e botão do Google Agenda
- **Arquivo:** [script/admin/orders.js](./script/admin/orders.js).
- **Passos:**
  1. `buildOrderApprovalMessage`: se `order.scheduledLabel`, acrescente `📅 Agendado para: ${order.scheduledLabel}` antes do "🛒 *Resumo do pedido*".
  2. Função pura nova, `googleCalendarUrl(order)`, que monta o link do PLANO §11:
     - `dates` a partir de `scheduledDate` e do id da faixa, por exemplo `20261219T090000/20261219T120000`;
     - `ctz=America/Sao_Paulo`;
     - `details` com os itens, o WhatsApp e o total;
     - `location` com o endereço ou "Retirada na loja <nome>".
  3. No cartão de pedido **aprovado e agendado**, um link "📅 Adicionar ao Google Agenda" (`target="_blank" rel="noopener noreferrer"`).
- **Teste:** `googleCalendarUrl` gera `dates` e `ctz` corretos; a mensagem tem a linha 📅.
- **Publicar: sim.**

## Parte 10 · Fechamento

### [ ] T23 · Conferência final (com o usuário)
1. **No navegador, local** (`npx wrangler dev`, tela de cerca de 390 px):
   1. ligue a agenda de uma loja **local**;
   2. faça um pedido agendado e veja uma faixa esgotada;
   3. aprove e confira o PDF e o botão da agenda.
2. **Produção:** peça autorização ao usuário. Então:
   1. ligue a agenda de **uma** loja pelo painel;
   2. faça **um** pedido agendado de teste numa data futura;
   3. aprove e confira a mensagem, o PDF e o botão;
   4. rejeite o pedido de teste;
   5. desligue a agenda se o usuário pedir.
3. **Documentação:**
   - [AGENTS.md](./AGENTS.md): estado, migration 0014, backup v3 e a regra do fechamento;
   - [TAREFAS.md](./TAREFAS.md): marcar a tarefa 2 como feita;
   - apague este arquivo e reduza o [PLANO-AGENDAMENTOS.md](./PLANO-AGENDAMENTOS.md) a um parágrafo no AGENTS.md.
- **Publicar: sim** (só se algo mudou).
