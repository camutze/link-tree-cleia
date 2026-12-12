# Plano de implementação · Pedidos agendados e Google Agenda

Plano completo para um agente implementar a tarefa 2 do [TAREFAS.md](./TAREFAS.md). Escrito em 12/12/2026, a partir do código em `main`. Leia antes o [AGENTS.md](./AGENTS.md); as regras de publicação de lá valem aqui.

**Como usar:** o trabalho está dividido em **10 partes** (seção 13), feitas em ordem, uma por vez. As seções 4 a 12 descrevem *o que* construir; a seção 13 diz *em que ordem* e qual seção cada parte cobre. **Parte 1 concluída; a próxima é a parte 2.** Para agentes com pouco contexto, use os cartões T01 a T23 do [TAREFAS-AGENDAMENTOS.md](./TAREFAS-AGENDAMENTOS.md); eles cobrem as partes 2 a 10.

## 1. Objetivo e resultado esperado

O cliente escolhe **para quando** quer o pedido:
- **O quanto antes**, igual a hoje;
- **Agendar**, escolhendo uma data e uma faixa de horário com vaga.

A loja aprova como hoje. Um pedido agendado:
- aparece numa lista **Agendados** no painel;
- leva a data na mensagem do WhatsApp, no PDF e no CSV do fechamento;
- pode ir para o Google Agenda da loja com um clique.

Ao final, está pronto quando:
1. Um pedido sem agendamento funciona exatamente como hoje, e os testes atuais continuam passando.
2. O Worker recusa data e faixa inválidas, sem vaga ou fora da antecedência. O cardápio só mostra as opções.
3. Dois pedidos simultâneos na última vaga: um entra e o outro recebe 409.
4. O fechamento de caixa não fecha nem apaga encomendas aprovadas com data futura.
5. O backup v3 exporta e restaura tudo, e ainda importa as versões 1 e 2.
6. Tudo está publicado, testado em produção com um pedido de teste e documentado.

## 2. Etapa 0: decisões (antes de codar)

Pergunte ao usuário se a Cleia confirmou a tabela abaixo. Se ele mandar seguir, use os padrões sugeridos.

Os itens 2 a 6 são configuração de cada loja, editável no painel, então errar o padrão custa pouco. Os itens 1, 7 e 9 mudam comportamento.

| # | Decisão | Padrão sugerido |
|---|---------|-----------------|
| 1 | Quem pode agendar | Todo pedido pode escolher "O quanto antes" ou "Agendar". Produto marcado **sob encomenda** obriga o agendamento. |
| 2 | Antecedência mínima | 24 h na loja. Cada produto sob encomenda pode exigir mais; vale a maior entre a loja e os itens. |
| 3 | Antecedência máxima | 30 dias. |
| 4 | Faixas de horário | 9h–12h, 12h–15h e 15h–18h. |
| 5 | Dias sem atendimento | Domingo fechado; feriados e folgas cadastrados como datas bloqueadas. |
| 6 | Limite por faixa | 5 pedidos por faixa e loja (contam os pendentes e os aprovados). |
| 7 | WhatsApp no agendamento | Obrigatório. Continua opcional no "o quanto antes". |
| 8 | Entrega agendada | Permitida, com o frete combinado como hoje. |
| 9 | Fechar caixa | Encomenda **aprovada com data futura** não fecha nem é apagada; fica em Agendados até o dia. Rejeitadas e canceladas fecham normalmente. |
| 10 | Google Agenda | Primeiro o botão "Adicionar ao Google Agenda" (etapa 8, sem configuração). A sincronização automática (etapa 9) é opcional. |
| 11 | Agendamento ligado ao publicar | Começa **desligado** em todas as lojas (`enabled: false`); a loja liga no painel. |

Pagamento ou sinal antecipado estão fora do escopo.

## 3. Como o código está hoje (pontos de partida)

- **Pedido público:** `handleCreateOrder` em [cloudflare/orders.mjs](./cloudflare/orders.mjs).
  - Valida o corpo, busca a loja e recalcula os itens com `getOrderProducts`.
  - Grava com um `INSERT INTO orders (...) VALUES (...)` simples e responde com o objeto `order`, que inclui `number`.
- **Painel:**
  - `handleOrdersAdmin` lista `view=pending|history` e aprova, rejeita ou cancela.
  - `orderForAdmin` converte a linha do banco para o painel.
  - O fechamento é `close` + `purge`, descrito no AGENTS.md.
- **Cardápio:**
  - `getMenu` em [cloudflare/catalog.mjs](./cloudflare/catalog.mjs) monta `/api/menu` com `categories`, `products` e `units`.
  - Produtos são criados e editados por `handleCatalogAdmin`, com `validateProduct`, `INSERT INTO products` e `UPDATE products SET …`.
- **Lojas:** `handleUnitsAdmin` em [cloudflare/units.mjs](./cloudflare/units.mjs) trata `PUT|DELETE /api/admin/units/:id` (regex `^/api/admin/units/([a-z0-9-]+)$`).
- **PDF:** `createOrderReceiptPdf(order)` em [cloudflare/order-receipt.mjs](./cloudflare/order-receipt.mjs).
  - Recebe a linha do banco (`SELECT orders.*`), então as colunas novas chegam sozinhas.
  - Helpers internos: `addBar`, `addText`, `addRow`, `addRule`.
- **Painel (frente):**
  - [script/admin/orders.js](./script/admin/orders.js): `renderOrders`, `buildOrderApprovalMessage`, `refreshOrders(view)` e os botões `data-order-view` em [pages/admin.html](./pages/admin.html).
  - O CSV (`ordersToCsv`) **já** tem a linha "Agendados" e a coluna "Agendado para", que leem `order.scheduledDate` (`AAAA-MM-DD`) e `order.scheduledSlot` (`09-12`). Basta o Worker devolver esses campos.
- **Cardápio (frente):** [script/cardapio.js](./script/cardapio.js).
  - `renderBag`, `setupDeliveryOption` e `selectedFulfillment` cuidam do fieldset `#bag-fulfillment`.
  - `submitOrder` envia o pedido; `buildWhatsAppUrl` monta a mensagem para a loja.
- **Testes:**
  - O `MockDatabase` em [tests/cloudflare-worker.test.mjs](./tests/cloudflare-worker.test.mjs) reconhece queries pelo texto. **Cada query nova precisa de suporte no mock.**
  - `node --test` roda todo `tests/*.test.mjs`.

## 4. Etapa 1: migration 0014

Arquivo `cloudflare/migrations/0014_scheduled_orders.sql`:

```sql
ALTER TABLE orders ADD COLUMN scheduled_date TEXT;          -- 'AAAA-MM-DD' em Brasília; NULL = o quanto antes
ALTER TABLE orders ADD COLUMN scheduled_slot TEXT;          -- id da faixa, ex.: '09-12'
ALTER TABLE orders ADD COLUMN calendar_event_id TEXT;       -- só etapa 9
ALTER TABLE orders ADD COLUMN calendar_sync_error TEXT;     -- só etapa 9
CREATE INDEX orders_unit_schedule ON orders(unit_id, scheduled_date, scheduled_slot, status);

ALTER TABLE products ADD COLUMN made_to_order INTEGER NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN lead_time_hours INTEGER;    -- NULL = usa a antecedência da loja

ALTER TABLE units ADD COLUMN schedule_config TEXT NOT NULL DEFAULT '{}';
```

`'{}'` significa agendamento desligado. A configuração efetiva sai de `normalizeScheduleConfig` (seção 5).

**Publicação:** a migration adiciona colunas que o código novo lê. Ordem:
1. backup do D1;
2. `npm run db:migrate:remote`;
3. deploy.

O código antigo ignora as colunas novas, então aplicar a migration antes é seguro.

## 5. Etapa 2: módulo de regras `cloudflare/schedule.mjs` (✅ feito na parte 1)

[cloudflare/schedule.mjs](./cloudflare/schedule.mjs) já existe, com testes em [tests/schedule.test.mjs](./tests/schedule.test.mjs). São funções **puras**, sem D1; o Worker e o PDF importam daqui. Resumo da API:

| Função | O que faz |
|--------|-----------|
| `DEFAULT_SCHEDULE` | Padrão desligado: 24 h, 30 dias, domingo fechado, faixas 09-12, 12-15 e 15-18 com 5 vagas. |
| `validateScheduleConfig(body)` | `{ config }` normalizada (campos ausentes recebem o padrão; faixas ordenadas; rótulo padrão a partir do id) ou `{ error }`. Regras: antecedência de 0 a 720 h; de 1 a 90 dias; dias fechados de 0 a 6, sem repetir e nunca os 7; até 100 datas bloqueadas válidas; de 1 a 8 faixas com id `HH-HH` (início < fim, horas 00–23), rótulo de até 20 caracteres e de 1 a 100 vagas. |
| `normalizeScheduleConfig(text)` | Lê `units.schedule_config`. Vazio, quebrado ou inválido vira o padrão. |
| `publicScheduleConfig(config)` | O que vai para `/api/menu`, sem os limites de vagas. |
| `requiredLeadHours(config, itemLeadTimes)` | A maior antecedência entre a da loja e a dos itens (`null` = usa a da loja). |
| `availableDays(config, { now, leadHours, counts })` | `[{ date, label: 'sáb 19/12', slots: [{ id, label, vagas, disponivel }] }]`. Omite dias fechados ou bloqueados e dias sem faixa que cumpra a antecedência; faixa cheia vem com `vagas: 0`. `counts` é um Map ou objeto `${data}|${faixa}` → pedidos. |
| `validateScheduleChoice(config, { date, slotId, now, leadHours })` | `{ ok, slot }` ou `{ error, status: 400 }`. Não confere vagas: quem garante a vaga é o `INSERT` condicional. |
| `scheduledLabel(config, date, slotId)` | `'sáb 19/12 · 9h–12h'`. Faixa removida da config usa o id (`15h–18h`). |
| `brasiliaToday(now)`, `slotStartEpoch(date, slotId)`, `addDays`, `dayLabel`, `isValidDate`, `parseSlotId`, `slotLabelFromId` | Auxiliares. Hoje e hora em `America/Sao_Paulo` via `Intl`. O início da faixa usa o offset fixo `-03:00` (sem horário de verão desde 2019), só nessa função. |

## 6. Etapa 3: Worker

**`/api/menu`** ([catalog.mjs](./cloudflare/catalog.mjs), `getMenu`)
- Em `units[]`, adicione `agenda` com a config pública: `enabled`, `leadTimeHours`, `maxDaysAhead`, `closedWeekdays`, `blockedDates` e `slots` com `id` e `label`, sem `capacity`.
- Em `products[]` (`productForClient`), adicione `sobEncomenda` (boolean) e `antecedenciaHoras` (número ou `null`).
- Lembre de incluir `schedule_config` no `SELECT` das lojas.

**Nova rota pública `GET /api/units/:id/agenda`** (em `orders.mjs`; registre no `worker.mjs` antes do `if (url.pathname.startsWith('/api/'))`)
- Responde `{ days: availableDays(...) }` para a loja. `?itens=<id1,id2>` (opcional, até 50 ids) aplica a antecedência dos produtos da sacola.
- Vagas usadas, em uma query:
  ```sql
  SELECT scheduled_date, scheduled_slot, COUNT(*) AS n FROM orders
  WHERE unit_id = ? AND status IN ('pending','approved') AND scheduled_date BETWEEN ? AND ?
  GROUP BY scheduled_date, scheduled_slot
  ```
- `Cache-Control: no-store`. O volume é baixo, e a checagem final é sempre no `INSERT`.
- Loja inexistente: 404. Agendamento desligado: `{ days: [] }`.

**`POST /api/orders`** (`handleCreateOrder`)
- Aceita o campo opcional `agendamento: { data: 'AAAA-MM-DD', faixa: '09-12' }`.
- **Sem `agendamento`:**
  - continua como hoje;
  - se a sacola tiver produto `made_to_order = 1`, responde 400: "Este pedido tem item sob encomenda: escolha uma data.";
  - `getOrderProducts` precisa passar a ler `made_to_order` e `lead_time_hours`.
- **Com `agendamento`:**
  - loja com agendamento desligado: 400;
  - WhatsApp ausente: 400, "Informe o WhatsApp para agendar.";
  - aplica `validateScheduleChoice` com `requiredLeadHours(config, leadTimesDosItens)`.
- **Gravação com vaga garantida.** Troque o `INSERT … VALUES` por um `INSERT … SELECT` condicional, só quando houver agendamento:
  ```sql
  INSERT INTO orders (id, unit_id, ..., scheduled_date, scheduled_slot, created_at, status_updated_at)
  SELECT ?, ?, ..., ?, ?, ?, ?
  WHERE (SELECT COUNT(*) FROM orders
         WHERE unit_id = ? AND scheduled_date = ? AND scheduled_slot = ?
           AND status IN ('pending','approved')) < ?
  ```
  Se `meta.changes === 0`, responda 409: "Essa faixa acabou de esgotar. Escolha outro horário."
- A resposta ganha `scheduledDate`, `scheduledSlot` e `scheduledLabel`.

**Painel** (`handleOrdersAdmin`)
- `orderForAdmin`: adicione `scheduledDate`, `scheduledSlot` e `scheduledLabel`. Para ter os rótulos, faça `JOIN` com `units.schedule_config`, ou passe a config da loja.
- `GET /api/admin/orders?view=scheduled`:
  ```sql
  WHERE orders.status IN ('pending','approved') AND orders.scheduled_date >= <hoje em Brasília>
  ORDER BY scheduled_date, scheduled_slot, created_at
  LIMIT 200
  ```
  Atualize a validação de `view` e a mensagem de erro.
- `pending` e `history` continuam iguais; os agendados aparecem nelas com a etiqueta.
- **Fechamento (decisão 9):** em `POST /api/admin/orders/close`, troque o `WHERE` do `UPDATE` por:
  ```sql
  WHERE status IN ('approved','rejected','cancelled')
    AND NOT (status = 'approved' AND scheduled_date IS NOT NULL AND scheduled_date > ?)  -- ? = hoje em Brasília
  ```
  O `purge` não muda: ele só apaga o que o `close` marcou.
- `PUT /api/admin/units/:id/agenda`:
  - valida com `validateScheduleConfig` e grava em `units.schedule_config`;
  - chama `invalidateMenuCache(url.origin)`;
  - atenção: a regex atual de `unitMatch` não aceita `/agenda`, então crie uma regex própria **antes** dela.
- Produtos (`validateProduct`, `INSERT`, `UPDATE`):
  - aceitam `sobEncomenda` (boolean) e `antecedenciaHoras` (inteiro de 0 a 720, ou `null`);
  - gravam em `made_to_order` e `lead_time_hours`.

**Aprovação**
- Nada muda. Aprovar uma encomenda com data passada é permitido, porque é decisão humana.

## 7. Etapa 4: backup v3 ([cloudflare/backup.mjs](./cloudflare/backup.mjs))

- `BACKUP_VERSION = 3` e `SUPPORTED_BACKUP_VERSIONS = new Set([1, 2, 3])`.
- Exporte e restaure as colunas novas de `orders`, `products` e `units`.
- Valide: `scheduled_date` nula ou `AAAA-MM-DD`; `scheduled_slot` nulo ou no padrão; `made_to_order` 0 ou 1; `lead_time_hours` nulo ou inteiro; `schedule_config` texto JSON de até 10 KB.
- Importar v1 ou v2: as colunas novas ficam nos valores padrão.
- Testes: exportar v3, importar v3 e importar v2 sem as colunas novas.

## 8. Etapa 5: cardápio ([pages/cardapio.html](./pages/cardapio.html), [script/cardapio.js](./script/cardapio.js))

- **Bloco "Para quando?"** na sacola, logo abaixo de Retirar/Entrega:
  - fieldset `#bag-when` com dois botões no mesmo estilo de `#bag-fulfillment`: **O quanto antes** e **Agendar**;
  - só aparece se `unidadeAtiva().agenda?.enabled`.
- **Ao tocar em "Agendar":**
  - chama `GET /api/units/<id>/agenda?itens=<ids da sacola>`;
  - mostra os dias numa fileira de botões rolável (`sáb 19/12`) e, embaixo, as faixas do dia;
  - faixa sem vaga ou sem antecedência fica desabilitada, com "esgotado" ou "indisponível";
  - guarda a escolha em `state.agendamento = { data, faixa, label }`.
- **Item sob encomenda na sacola:**
  - "Agendar" fica marcado e travado;
  - um aviso explica: "Este pedido tem item sob encomenda (antecedência de 48 h)".
- **WhatsApp:** fica `required` quando o pedido é agendado; ajuste o texto do campo.
- **Envio (`submitOrder`):**
  - manda `agendamento`;
  - em 409, mostra a mensagem, recarrega a agenda e limpa a faixa escolhida.
- **Mensagem para a loja (`buildWhatsAppUrl`):** logo após o número do pedido, a linha `📅 *Agendado para:* ${order.scheduledLabel}`.
- **Etiqueta no card:** produto sob encomenda mostra "Sob encomenda".
- **Versão do arquivo:** incremente `cardapio.js?v=N` (e `style.css?v=N`, se mexer nele).

## 9. Etapa 6: painel ([pages/admin.html](./pages/admin.html), [script/admin/](./script/admin/))

- **Aba Pedidos:**
  - terceiro botão `data-order-view="scheduled"`, "Agendados", ao lado de Pendentes e Histórico;
  - `refreshOrders('scheduled')`;
  - a lista agrupa por data com o título "Hoje", "Amanhã" ou "sáb 19/12", com subgrupos por faixa e a contagem "3/5";
  - todo cartão de pedido agendado (em qualquer lista) ganha a etiqueta `📅 sáb 19/12 · 9h–12h` ao lado do status.
- **Mensagem de aprovação (`buildOrderApprovalMessage`):** a linha `📅 Agendado para: …`, antes do resumo.
- **Aba Lojas e backup, seção "Agenda" no cartão de cada loja** (formulário próprio, `PUT /api/admin/units/:id/agenda`):
  - ativar ou desativar;
  - antecedência em horas;
  - antecedência máxima em dias;
  - dias fechados (7 caixas);
  - faixas (início, fim e limite; adicionar e remover);
  - datas bloqueadas (campo de data com botão "Adicionar" e lista com remover).
- **Aba Cardápio, formulário de produto:**
  - caixa "Sob encomenda";
  - campo "Antecedência (horas)", que só aparece com a caixa marcada e fica vazio para usar o padrão da loja.
- **CSV:** nada a fazer, já lê `scheduledDate` e `scheduledSlot`. Confira se o `close` devolve esses campos.
- **Versões:** incremente os `?v=N` dos scripts alterados.

## 10. Etapa 7: PDF ([cloudflare/order-receipt.mjs](./cloudflare/order-receipt.mjs))

- Logo abaixo da faixa "PEDIDO APROVADO", entra uma faixa `AGENDADO` e um texto grande em negrito, por exemplo `SÁB 19/12 · 9h–12h`, com `addBar` e `addText` de `size: 13, bold: true`.
- `handleOrderReceipt` precisa passar o rótulo, porque o PDF não conhece a config da loja: calcule-o com `scheduledLabel` antes de chamar `createOrderReceiptPdf`.
- Teste: o PDF de um pedido agendado contém o hex de `AGENDADO`, e o de um pedido comum não.

## 11. Etapa 8: botão "Adicionar ao Google Agenda" (sem configuração)

No cartão de um pedido agendado e **aprovado**, um link `target="_blank"` para:

```
https://calendar.google.com/calendar/render?action=TEMPLATE
  &text=🧁 Pedido #1212153045 · Ana
  &dates=20261219T090000/20261219T120000
  &ctz=America/Sao_Paulo
  &details=<itens, WhatsApp, total, link do PDF se houver>
  &location=<endereço da entrega ou "Retirada na loja <nome>">
```

- Use `URLSearchParams`.
- Monte `dates` a partir de `scheduledDate` e do id da faixa.
- Crie uma função pura `googleCalendarUrl(order)` em `orders.js`, com teste.

## 12. Etapa 9 (opcional): sincronização automática com o Google Agenda

Só com pedido explícito do usuário, porque exige configuração no Google Cloud.

**Configuração**
- No mesmo projeto do login atual:
  - tela de consentimento publicada em "Produção" (em "Teste", o refresh token expira em 7 dias);
  - escopo `https://www.googleapis.com/auth/calendar.events`;
  - redirect `https://cleia.camutze.com/api/admin/google-calendar/callback`.
- `GOOGLE_CLIENT_SECRET` com `wrangler secret put`, nunca no código.

**Fluxo**
1. "Conectar Google Agenda" no painel dispara o OAuth com código de autorização (`access_type=offline`, `prompt=consent`). O callback confere se o `sub` é o da conta vinculada.
2. O refresh token vai para uma nova tabela `google_calendar` (migration 0015), **criptografado** com AES-GCM e chave derivada (HKDF) do `SESSION_SECRET`.
3. O Worker cria a agenda "Encomendas La Bolaria" e guarda o id dela.
4. O evento acompanha o pedido:
   - aprovar um pedido agendado cria o evento;
   - cancelar remove o evento;
   - uma falha do Google não desfaz a decisão: o erro vai para `orders.calendar_sync_error`, e o painel mostra "Tentar de novo".
5. Token revogado: o painel mostra "Reconectar Google Agenda".

## 13. As 10 partes (uma por sessão de trabalho, um commit cada)

Cada parte termina com `npm test` verde, commit e push. Marque aqui e no [TAREFAS.md](./TAREFAS.md) ao concluir. Até a parte 10, o agendamento fica **desligado** em todas as lojas (padrão), então publicar uma parte não muda o que o cliente vê.

| # | Parte | Seções | Publica? | Depende de |
|---|-------|--------|----------|------------|
| 1 | ✅ **Regras puras:** `cloudflare/schedule.mjs` + `tests/schedule.test.mjs` | 5 | Não precisa: nada importa o módulo ainda | — |
| 2 | **Migration 0014:** escrever, backup do D1, `npm run db:migrate:remote`, conferir o schema remoto. O código atual ignora as colunas novas | 4 | Só a migration | — |
| 3 | **Worker, catálogo e lojas:** `/api/menu` com `agenda` e `sobEncomenda`; produto aceita `sobEncomenda` e `antecedenciaHoras`; `PUT /api/admin/units/:id/agenda`; suporte no mock e testes | 6 (menu, produtos, agenda da loja) | Sim | 1, 2 |
| 4 | **Worker, pedidos públicos:** `GET /api/units/:id/agenda` e `POST /api/orders` com `agendamento` e `INSERT … SELECT` condicional; teste da última vaga | 6 (rota pública, `POST /api/orders`) | Sim | 3 |
| 5 | **Worker, painel e fechamento:** `orderForAdmin` com os campos novos, `view=scheduled`, regra do `close` para encomendas futuras, PDF com `AGENDADO` | 6 (painel), 10 | Sim | 4 |
| 6 | **Backup v3:** exportar e restaurar as colunas novas; importar v1 e v2 | 7 | Sim | 2 |
| 7 | **Cardápio:** bloco "Para quando?", agenda com vagas, item sob encomenda, WhatsApp obrigatório, 409, linha 📅 na mensagem | 8 | Sim | 4 |
| 8 | **Painel, configuração:** seção Agenda em cada loja e "Sob encomenda" e antecedência no produto | 9 (lojas, produto) | Sim | 3 |
| 9 | **Painel, pedidos:** lista Agendados, etiqueta 📅 nos cartões, linha na mensagem de aprovação, botão "Adicionar ao Google Agenda" | 9 (pedidos), 11 | Sim | 5 |
| 10 | **Conferência final:** teste no navegador, ligar a agenda de uma loja (com autorização), pedido de teste em produção e documentação final | 14 (navegador), 15 | Sim | todas |

As partes 7 e 8 podem andar em paralelo, porque mexem em `script/cardapio.js` e em `script/admin/*`. Ponha os testes novos no **fim** dos arquivos de teste para evitar conflito. A sincronização automática com o Google Agenda (seção 12) fica fora das 10 partes: só com pedido explícito.

## 14. Testes

**`tests/schedule.test.mjs` (novo)**
- Virada da meia-noite em Brasília (23:59 × 00:01, com `now` em UTC).
- Antecedência que atravessa o dia.
- Domingo fechado e data bloqueada.
- Limite de `maxDaysAhead`.
- Faixa cheia.
- Item com antecedência maior que a da loja.
- Config inválida (JSON quebrado, faixas repetidas, início ≥ fim).
- `scheduledLabel` com uma faixa que não existe mais.

**`tests/cloudflare-worker.test.mjs`**
- `POST /api/orders`:
  - sem agendamento, igual a hoje;
  - com item sob encomenda e sem data: 400;
  - agendado sem WhatsApp: 400;
  - faixa inválida: 400;
  - **última vaga com dois pedidos em sequência**: o mock precisa honrar o `WHERE (SELECT COUNT(*)…) < ?` do `INSERT … SELECT` e devolver `meta.changes`; o segundo recebe 409.
- `GET /api/units/:id/agenda`: vagas descontadas.
- `view=scheduled`.
- `close` não marca uma aprovada futura; o `purge` seguinte não a apaga.
- `PUT …/agenda`: válido, inválido e 401 sem login.
- Produto com `sobEncomenda`.
- Backup v3 e importação de v2.

**`tests/admin-ui.test.mjs`**
- Sacola: o bloco só aparece com agenda ativa; item sob encomenda trava em "Agendar"; WhatsApp `required`.
- O payload de `submitOrder` leva `agendamento`; o 409 recarrega a agenda.
- Mensagens (cliente e aprovação) com a linha 📅.
- Lista Agendados agrupada por dia.
- Formulário da agenda da loja monta o JSON certo.
- `googleCalendarUrl`.
- O CSV com um pedido agendado preenche "Agendado para" (o teste atual já cobre o formato; acrescente um pedido vindo do Worker).

**No navegador** (celular de cerca de 390 px, `npx wrangler dev`)
- Ligar a agenda de uma loja local.
- Escolher data e faixa; ver uma faixa esgotada.
- Aprovar e conferir o PDF e o botão da agenda.

## 15. Publicação final e conferência em produção

1. `npm test`, `git diff --check`, commit e push.
2. A migration já foi aplicada na parte 2. Se houver outra migration nova, faça backup do D1 antes.
3. `npm run deploy:worker`.
4. Conferir em produção que estes arquivos foram atualizados:
   - `/api/menu` com `agenda` e `sobEncomenda`;
   - `cardapio.js?v=N` e os scripts do painel na versão nova.
5. Com autorização do usuário, ligar a agenda de **uma** loja pelo painel e fazer **um** pedido agendado de teste numa data futura:
   1. aprovar;
   2. conferir o PDF, o CSV (sem fechar o caixa, ou fechando, se o usuário aceitar) e o botão do Google Agenda;
   3. rejeitar o pedido de teste.

   Não crie lojas de teste em produção.
6. Atualizar a documentação:
   - **AGENTS.md:** estado, migration 0014, backup v3 e a regra do fechamento com encomendas futuras;
   - **TAREFAS.md:** marcar e mover para o histórico;
   - **este plano:** apagar, ou reduzir a um parágrafo no AGENTS.md, porque deixa de ser necessário.

## 16. Riscos

- **Fuso:** todo cálculo de data passa por `brasiliaToday` e `slotStartEpoch`. Nunca use `new Date().getDate()` no Worker.
- **Corrida na última vaga:** resolvida pelo `INSERT … SELECT` condicional. Não conte as vagas numa query e grave em outra.
- **Sacola aberta há horas:** a faixa pode ter esgotado ou perdido a antecedência. O Worker responde 400 ou 409, e o cardápio recarrega a agenda.
- **Mudança de config com pedidos marcados:** remover uma faixa ou bloquear uma data não cancela pedidos existentes. O painel continua mostrando a faixa antiga pelo id.
- **Fechamento:** a regra da decisão 9 precisa de teste próprio. Um erro aqui apaga encomendas futuras do banco.
