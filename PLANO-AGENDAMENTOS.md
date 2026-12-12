# Plano · Pedidos agendados (encomendas) e Google Agenda

Escrito em 12/12/2026. Substitui o esboço da etapa 2 do [TAREFAS.md](./TAREFAS.md). Leia também o [AGENTS.md](./AGENTS.md) antes de implementar.

## Objetivo

O cliente escolhe **para quando** quer o pedido: o quanto antes, como hoje, ou numa data e faixa de horário. A loja aprova normalmente. Pedidos agendados aparecem numa lista própria no painel, no PDF, nas mensagens e no Google Agenda da conta da loja.

## 1. Decisões da Cleia (antes de codar)

Cada item traz uma sugestão de padrão; basta confirmar ou ajustar.

| # | Pergunta | Sugestão |
|---|----------|----------|
| 1 | Todo pedido pode ser agendado, ou só alguns produtos? | Todo pedido pode escolher “O quanto antes” ou “Agendar”. Produtos marcados como **sob encomenda** (ex.: bolos grandes, decorados) obrigam o agendamento. |
| 2 | Antecedência mínima | 24 h para pedidos agendados; cada produto sob encomenda pode exigir mais (ex.: 48 h). Vale a maior antecedência entre os itens do pedido. |
| 3 | Com quanto tempo de antecedência máxima? | Até 30 dias. |
| 4 | Faixas de horário (por loja) | Manhã 9h–12h, tarde 12h–15h e 15h–18h. A loja pode editar. |
| 5 | Dias em que a loja não atende | Domingo fechado; feriados e folgas cadastrados no painel como datas bloqueadas. |
| 6 | Limite por faixa | 5 pedidos agendados por faixa e loja; faixa cheia aparece como esgotada. |
| 7 | WhatsApp obrigatório no agendamento? | Sim, porque a loja precisa confirmar com o cliente. Em pedidos “o quanto antes” continua opcional. |
| 8 | Entrega agendada | Permitida, com o mesmo frete combinado de hoje. |
| 9 | Fechar caixa com encomendas futuras | Pedidos aprovados com data **futura** não entram no fechamento; continuam em “Agendados” até o dia. |
| 10 | Google Agenda | Começar pelo botão “Adicionar ao Google Agenda” (fase 4), sem configuração. A sincronização automática (fase 5) fica opcional. |

Pagamento ou sinal antecipado não faz parte deste plano: pagamento online está fora do escopo.

## 2. Modelo de dados (migration 0014)

Faça backup do D1 antes. Aplique a migration **antes** do deploy, porque o código novo lê as colunas novas.

- `orders`
  - `scheduled_date TEXT` (`AAAA-MM-DD`, horário de Brasília), `NULL` = “o quanto antes”;
  - `scheduled_slot TEXT` (id da faixa, ex.: `09-12`);
  - `calendar_event_id TEXT` e `calendar_sync_error TEXT`, só para a fase 5.
  - Índice `orders(unit_id, scheduled_date, status)`.
- `products`
  - `made_to_order INTEGER NOT NULL DEFAULT 0`;
  - `lead_time_hours INTEGER` (`NULL` = usa o padrão da loja).
- `units`
  - `schedule_config TEXT NOT NULL DEFAULT '{}'`, um JSON validado no Worker:
    ```json
    {
      "enabled": true,
      "leadTimeHours": 24,
      "maxDaysAhead": 30,
      "closedWeekdays": [0],
      "blockedDates": ["2026-12-25", "2027-01-01"],
      "slots": [
        { "id": "09-12", "label": "9h–12h", "capacity": 5 },
        { "id": "12-15", "label": "12h–15h", "capacity": 5 },
        { "id": "15-18", "label": "15h–18h", "capacity": 5 }
      ]
    }
    ```
- **Backup:** passa para a versão 3. Exporta e restaura as colunas novas e continua aceitando as versões 1 e 2, com as colunas novas ficando vazias.

## 3. Regras no Worker ([cloudflare/orders.mjs](./cloudflare/orders.mjs))

O cardápio apenas mostra as opções; quem decide é sempre o Worker.

- Toda data é calculada em `America/Sao_Paulo` com `Intl`, nunca no fuso do servidor.
- Uma faixa é válida quando:
  - a loja está com agendamento ativo;
  - a data não cai em dia fechado nem em data bloqueada;
  - a data está dentro de `maxDaysAhead`;
  - o início da faixa respeita a maior antecedência entre a da loja e a de cada item;
  - a faixa tem vaga.
- **Vaga:** contam os pedidos `pending` e `approved` com a mesma loja, data e faixa.
  - Para não estourar o limite com dois pedidos simultâneos, grave com um `INSERT … SELECT … WHERE (SELECT COUNT(*) …) < capacity` e confira `meta.changes`. Se não gravou, responda 409 “Essa faixa acabou de esgotar”.
- Carrinho com item sob encomenda e sem data: 400, com mensagem clara.
- Agendado sem WhatsApp válido: 400.

## 4. API

| Rota | Quem | O que faz |
|------|------|-----------|
| `GET /api/menu` | público | `units[].agenda` (config pública, sem as contagens) e `products[].sobEncomenda`, `products[].antecedenciaHoras`. |
| `GET /api/units/:id/agenda?from=AAAA-MM-DD` | público | Próximos dias válidos com as faixas e `vagas` restantes. Cache de borda de 30 s, invalidado quando um pedido entra ou sai da faixa. |
| `POST /api/orders` | público | Aceita `agendamento: { data, faixa }`; resposta inclui `scheduledLabel` (ex.: “sáb 20/12 · 9h–12h”). |
| `PUT /api/admin/units/:id/agenda` | admin | Salva `schedule_config` validado. |
| `GET /api/admin/orders?view=scheduled&from&to` | admin | Pedidos pendentes e aprovados com data, agrupados por dia. |
| `PUT /api/admin/products/:id` | admin | Já existente; passa a aceitar `sobEncomenda` e `antecedenciaHoras`. |

## 5. Telas

**Cardápio (sacola)**
- Novo bloco “Para quando?” com dois botões, no mesmo estilo de Retirada/Entrega: **O quanto antes** e **Agendar**.
- “Agendar” mostra os próximos dias válidos em botões de data e, embaixo, as faixas do dia; faixa esgotada aparece desabilitada.
- Com item sob encomenda na sacola, “Agendar” vem marcado e não dá para desmarcar. Um aviso explica a antecedência.
- O WhatsApp vira obrigatório quando o pedido é agendado.
- Na mensagem para a loja entra a linha `📅 *Agendado para:* sáb 20/12 · 9h–12h`.

**Painel**
- Pedidos: nova aba **Agendados**, ao lado de Pendentes e Histórico. Mostra os próximos dias com contagem por faixa e destaca **hoje** e **amanhã**. Os cartões de pedido ganham a etiqueta 📅 com a data.
- Lojas: seção **Agenda** em cada loja, com:
  - ativar ou desativar o agendamento;
  - antecedência;
  - dias fechados;
  - faixas e limite;
  - datas bloqueadas.
- Produtos: caixa “Sob encomenda” e o campo de antecedência (horas) no formulário.
- Mensagem de aprovação: `📅 Agendado para sáb 20/12 · 9h–12h`.
- PDF: linha `AGENDADO: 20/12/2026 · 09:00–12:00` em destaque, logo abaixo do número do pedido.
- CSV do fechamento: coluna “Agendado para”.
- O CSV do fechamento já está pronto para isso: tem a linha “Agendados” no cabeçalho e a coluna “Agendado para”, que leem `scheduledDate` (`AAAA-MM-DD`) e `scheduledSlot` (`09-12`) de cada pedido. Basta `orderForAdmin` e o fechamento devolverem esses campos.
- Fechar caixa (decisão 9): fecha só os pedidos decididos cuja data já passou, ou seja, a data agendada; quando não há agendamento, a data do pedido. Encomendas aprovadas para depois de hoje continuam.

## 6. Google Agenda

**Fase 4: botão “Adicionar ao Google Agenda”**
- Não precisa de configuração, chave nem custo.
- Em cada pedido agendado e aprovado, um botão abre `https://calendar.google.com/calendar/render?action=TEMPLATE&text=…&dates=…&details=…&location=…`. O evento vem preenchido:
  - título “🧁 Pedido 1212153045 · Ana”;
  - a faixa de horário;
  - os itens, o WhatsApp e o link do PDF;
  - o endereço, se for entrega.
- Salva no Google Agenda da conta logada no navegador, com um clique.

**Fase 5 (opcional): sincronização automática**
- Precisa de configuração única no Google Cloud, no mesmo projeto do login atual:
  - tela de consentimento;
  - escopo `https://www.googleapis.com/auth/calendar.events`;
  - URI de redirecionamento `https://cleia.camutze.com/api/admin/google-calendar/callback`;
  - `GOOGLE_CLIENT_SECRET` como secret do Worker (`wrangler secret put`), nunca no código.
- Fluxo:
  1. No painel, “Conectar Google Agenda” dispara o OAuth com código de autorização (`access_type=offline`, `prompt=consent`), restrito ao `sub` da conta já vinculada.
  2. O refresh token é guardado no D1 **criptografado** com AES-GCM; a chave é derivada do `SESSION_SECRET`.
  3. O Worker cria uma agenda “Encomendas La Bolaria” e guarda o id dela.
- Ao aprovar um pedido agendado, o Worker cria o evento. Remarcar atualiza o evento; cancelar ou rejeitar remove.
- Se o Google falhar, a decisão **não** é desfeita: o erro fica em `calendar_sync_error` e o painel mostra “Tentar de novo”.
- **Atenção:** com o app do Google no modo “Teste”, o refresh token expira em 7 dias. É preciso publicar o app em “Produção”. Sem a verificação do Google, aparece um aviso de “app não verificado” só na primeira conexão, o que é aceitável para uso da própria loja.
- **Alternativa sem OAuth:** um link `.ics` secreto que o Google Agenda assina. A limitação é que o Google atualiza agendas assinadas só a cada 8–24 h, então pedidos novos demorariam a aparecer. Não recomendado como único meio.

## 7. Fases e tamanho

| Fase | Entrega | Tamanho | Depende de |
|------|---------|---------|------------|
| 0 | Respostas da tabela da seção 1 | — | Cleia |
| 1 | Migration 0014, regras de data/faixa/vaga no Worker, API, backup v3, testes | M | 0 |
| 2 | Bloco “Para quando?” no cardápio, mensagem para a loja | M | 1 |
| 3 | Painel: aba Agendados, agenda da loja, produtos sob encomenda, PDF, CSV, fechamento, mensagem | M | 1 |
| 4 | Botão “Adicionar ao Google Agenda” | P | 3 |
| 5 | Sincronização automática com o Google Agenda | M–G | 3 + configuração no Google Cloud |

As fases 2 e 3 podem ser feitas em paralelo por agentes diferentes, porque mexem em arquivos distintos (`script/cardapio.js` × `script/admin/*`). Combine os testes no fim dos arquivos para evitar conflito.

## 8. Testes e conferência

- **Regras (unitários):**
  - virada da meia-noite em Brasília;
  - antecedência que atravessa o dia;
  - domingo fechado e data bloqueada;
  - `maxDaysAhead`;
  - faixa cheia;
  - item com antecedência maior que a da loja;
  - pedido sem agendamento continua igual ao de hoje.
- **Worker:**
  - 400 e 409 com mensagens claras;
  - concorrência na última vaga: o segundo pedido recebe 409;
  - backup v1, v2 e v3.
- **Interface:** sacola com e sem item sob encomenda, WhatsApp obrigatório, mensagens, aba Agendados, fechamento que mantém encomendas futuras.
- **No navegador** (celular ≈390 px): escolher data e faixa, ver faixa esgotada, aprovar e conferir o PDF.
- **Produção:**
  1. backup;
  2. migration;
  3. deploy;
  4. um pedido agendado de teste numa data futura;
  5. aprovar, conferir o PDF e o botão do Google Agenda;
  6. rejeitar o pedido de teste.

## 9. Riscos

- **Fuso:** o Brasil não tem horário de verão hoje, mas use sempre `America/Sao_Paulo` via `Intl` para não depender disso.
- **Vagas:** com contagem e inserção separadas, dá para estourar o limite. Use o `INSERT` condicional da seção 3.
- **Sacola aberta há muito tempo:** a faixa escolhida pode ter esgotado. O Worker responde 409 e o cardápio recarrega as vagas.
- **Google (fase 5):**
  - refresh token revogado pelo usuário: mostre “Reconectar Google Agenda”;
  - limites da API: o volume da loja fica muito abaixo.
