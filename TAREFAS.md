# Tarefas · La Bolaria

Lista única do que falta fazer. Leia antes o [AGENTS.md](./AGENTS.md) (regras e estado) e o [README.md](./README.md) (produto).
Atualizada em 12/12/2026.

## Como trabalhar uma tarefa

1. Confirme as decisões de produto em aberto com a usuária antes de codar.
2. Implemente com testes (`npm test`); rode `git diff --check`.
3. Alterou CSS/JS? Incremente `?v=N` no HTML que o carrega.
4. Commit e push para `origin/main`.
5. Publique com `npm run deploy:worker` (sem pedir confirmação enquanto o projeto não estiver em uso real; veja o AGENTS.md). Migration remota: faça antes um backup com `npx wrangler d1 export la-bolaria-cardapio --remote --output ~/backups-la-bolaria/<nome>.sql` e só então `npm run db:migrate:remote`.
6. Confira em produção (`https://cleia.camutze.com`) e só então marque `[x]` e mova o item para “Concluído”.

Legenda de tamanho: **P** = horas, **M** = um dia, **G** = vários dias.

## 0. Pedidos da loja em 12/12/2026 (fazer primeiro)

Pedidos diretos da Cleia que ainda dependem de uma resposta dela.

### A confirmar com a Cleia antes de codar

- [ ] **Botão de pedido agendado + Google Agenda.** É a etapa 2 abaixo (encomendas agendadas): no checkout, um botão “Agendar” com data/horário; na aprovação, criar evento no Google Agenda da conta vinculada. Começar pelas decisões da etapa 2.1.

## 1. Validação com a loja (P, quase sem código)

Depende da loja; não bloqueia as outras etapas.

- [ ] Fazer um pedido real com dois tamanhos do mesmo bolo e conferir sacola, mensagem do WhatsApp e painel (o item aparece como “Produto · Tamanho”). Rejeitar o pedido de teste depois.
- [ ] Testar o link “Para a loja aprovar” da mensagem: com login Google, um pedido de retirada deve ser aprovado na hora; um de entrega deve abrir o pedido pedindo o frete.
- [ ] Gerar e imprimir um PDF real na impressora térmica de 80 mm; ajustar margens/fonte em [cloudflare/order-receipt.mjs](./cloudflare/order-receipt.mjs) se necessário.
- [ ] Cadastrar foto em todos os produtos e revisar ícones/cores das categorias (são o visual de quem não tem foto).
- [ ] Cadastrar os extras do cardápio impresso (café, copo, sacola, vela) quando a loja passar os preços.
- [ ] (Opcional) Apagar no R2 as 2 fotos órfãs de produtos de teste já excluídos.

## 2. Encomendas agendadas (G; começar pelas decisões)

1. [ ] (Pedido pela Cleia em 12/12/2026: botão de pedido agendado vinculado ao Google Agenda.) Decidir com a Cleia: quais produtos são “sob encomenda” (flag por produto ou por categoria); antecedência mínima; horários de retirada/entrega; limite por dia; dias bloqueados. O telefone passa a ser obrigatório nesse fluxo.
2. [ ] Migration + API: data/horário no pedido, flag no produto, validações no Worker ([cloudflare/orders.mjs](./cloudflare/orders.mjs)) e no backup.
3. [ ] Cardápio: botão/opção “Agendar pedido” com seletor de data/horário (confirmar se vale para todo pedido ou só para itens sob encomenda).
4. [ ] Painel: filtro por data, visão “próximas encomendas” e data no PDF.
5. [ ] Google Agenda: OAuth separado (authorization code, escopo `calendar.events`, `GOOGLE_CLIENT_SECRET` como secret, refresh token criptografado no D1, restrito ao `sub` vinculado). Criar o evento só na aprovação; remover no cancelamento; falha da API não desfaz a aprovação (gravar `calendar_sync_error`).

## 3. Domínio próprio (bloqueada até a compra)

- [ ] Depois da compra: zona e Custom Domain na Cloudflare, `ALLOWED_ORIGINS` no `wrangler.toml`, origem autorizada no OAuth do Google (e redirect da etapa 2.5), testar `/`, `/<slug>`, `/pages/admin`, `/api/menu`. Manter `cleia.camutze.com` funcionando na transição.

## Concluído

Conferido em produção, do mais recente para o mais antigo.

- [x] **12/12/2026 — Fechar caixa, mensagens com emojis e WhatsApp flutuante (publicado; migration 0013).** O “fechamento” pedido pela Cleia era o fechamento de caixa: botão “Fechar caixa” no painel baixa um CSV com os pedidos do histórico e os tira da lista (`orders.closed_at`; nada é apagado, pendentes ficam). Mensagens do cliente e de aprovação reescritas com emojis. Linktree sem o botão “Faça seu pedido no WhatsApp”, com ícone flutuante do WhatsApp. PDF assinado “camutze solutions”.
- [x] **12/12/2026 — Pedidos: número legível e PDF automático (publicado).** Número do pedido DDMMHHMMSS no horário de Brasília (`formatOrderNumber` em [cloudflare/order-receipt.mjs](./cloudflare/order-receipt.mjs); calculado de `created_at`, sem migration; o UUID continua sendo a chave) no painel, na mensagem do cliente, no PDF e no nome do arquivo. Aprovar (botão ou link da mensagem) já gera o link do PDF e abre a mensagem no histórico; “Gerar PDF” não fecha mais a mensagem nem faz a página pular (`adminState.openOrderMessages`).
- [x] **12/12/2026 — Manutenção do código (publicado).** `script/admin.js` dividido em `script/admin/` (core, catalog, units, orders, backup, main); migration 0012 removeu `products.art`, `products.ifood_url`, `categories.shape` e as tabelas `admin_credentials`/`admin_recovery_tokens`; backup versão 2 (importa a 1). Backup do D1 antes: `~/backups-la-bolaria/d1-antes-0012-2026-12-12.sql`.
- [x] **12/12/2026 — Pedidos da loja, painel e cache (publicado).**
  - Cardápio: WhatsApp com máscara `(41) 99999-9999`; sacola rola inteira (Nome/WhatsApp não somem com Entrega); endereço numa caixa só; tamanho selecionado legível no hover.
  - Mensagem do pedido termina com “✅ *Vendedor, clique para aprovar:*” e o link.
  - PDF térmico com logo em arte ASCII, WhatsApp formatado e crédito discreto no fim (hoje “camutze solutions”).
  - Painel: interruptor deslizante de disponibilidade; “Sair” volta para `/`; “Apagar loja” (recusa com 409 se a loja tiver pedidos).
  - Página inicial: as duas logos abrem `https://labolaria.com.br/`; `/` não redireciona mais para `/pages/stores`.
  - Cloudflare: estáticos fora do Worker; `/api/menu` 60 s no cache de borda e `no-cache` no navegador (a zona tem Browser Cache TTL de 4 h, que sobrescrevia `max-age=0`).
- [x] **12/12/2026 — Link de aprovação, organização e checkout.**
  - A mensagem do pedido leva o link `/pages/admin?aprovar=<id>`. A loja, com login Google, aprova o pedido de retirada só por abrir o link; o de entrega abre destacado pedindo o frete combinado. O link é consumido e não aprova duas vezes.
  - Checkout com dois botões sempre visíveis (Retirar na loja / Entrega); Entrega mostra o endereço e foca o campo. Entrega não depende mais da origem cadastrada na loja (antes o botão sumia e o pedido era recusado).
  - Painel de pedidos separado por dia, com horário em destaque e ordem “mais antigos/mais recentes” (padrão: mais antigos).
  - `cloudflare/worker.mjs` dividido em módulos (`http`, `auth`, `catalog`, `units`, `orders`, `backup`); o worker ficou só com o roteamento.
  - Remoto do git atualizado para `git@github.com:camutze/la-bolaria.git`.
  - Arquivos `.md` deixaram de ser publicados como páginas do site (o antigo `handoff.md` estava acessível).
- [x] **12/12/2026 — Tamanhos de produto (migration 0011).** Um produto com até 10 tamanhos, cada um com preço e disponibilidade; pedido exige e cobra o tamanho; editor no painel com atalho Baby/Médio/Grande; backup inclui `product_variants`. Catálogo oficial: 11 categorias, 116 produtos, 165 tamanhos (combinações “-” da lista foram omitidas). Backups do D1 antes das cargas: `~/backups-la-bolaria/d1-antes-cardapio-2026-12-12.sql` e `d1-antes-tamanhos-2026-12-12.sql` (máquina do desenvolvedor).
- [x] **12/12/2026 — Reconciliação e limpeza.** PDF de pedidos recuperado do bundle da Cloudflare (estava publicado sem commit); cardápio sem catálogo fixo nem ilustrações SVG; `/api/admin/seed` removida; corrigidos sacola apagada em falha de rede, `?categoria=` ignorado e botão “Falar no WhatsApp” sem estilo; `deploy:worker` exige árvore limpa.
- [x] PDF térmico de 80 mm com link assinado de 7 dias.
- [x] Decisões administrativas: pendentes/histórico, aprovar/rejeitar/cancelar com confirmação humana, frete combinado (migration 0010).
- [x] Pedidos sem API paga: retirada/entrega com endereço livre, frete a combinar, subtotal no Worker, rate limit e backup (migration 0009).
- [x] Painel e acesso: disponibilidade rápida, seletor de lojas, layout mobile, login Google direto; animação da logo com `prefers-reduced-motion`.
