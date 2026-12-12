# Tarefas · La Bolaria

Lista única do que falta fazer. Leia antes o [AGENTS.md](./AGENTS.md) (regras e estado) e o [README.md](./README.md) (produto).
Atualizada em 12/12/2026.

## Como trabalhar uma tarefa

1. Confirme as decisões de produto em aberto com a usuária antes de codar.
2. Implemente com testes (`npm test`); rode `git diff --check`.
3. Alterou CSS/JS? Incremente `?v=N` no HTML que o carrega.
4. Commit e push para `origin/main`.
5. Só com autorização explícita: migration remota (`npm run db:migrate:remote`, depois de um backup com `npx wrangler d1 export la-bolaria-cardapio --remote --output ~/backups-la-bolaria/<nome>.sql`) e deploy (`npm run deploy:worker`).
6. Confira em produção (`https://cleia.camutze.com`) e só então marque `[x]` e mova o item para “Concluído”.

Legenda de tamanho: **P** = horas, **M** = um dia, **G** = vários dias.

## 0. Pedidos da loja em 12/12/2026 (fazer primeiro)

Pedidos diretos da Cleia, com a causa já investigada. Itens de **cardápio/checkout** afetam clientes: priorize-os.

### Feito no código, aguardando publicação

- [x] Campo WhatsApp aceita só números, no máximo DDD + 9 dígitos, e formata enquanto digita: `(41) 99999-9999` (`formatPhoneInput` em [script/cardapio.js](./script/cardapio.js)).
- [x] Mensagem do pedido termina com “✅ *Vendedor, clique para aprovar:*” e o link na linha de baixo.
- [x] PDF da impressora com a logo La Bolaria em arte ASCII (Courier, `RECEIPT_LOGO` em [cloudflare/order-receipt.mjs](./cloudflare/order-receipt.mjs)), WhatsApp formatado e “camutze dev” discreto no fim.
- [x] Menos uso da Cloudflare: arquivos estáticos (`/css`, `/script`, `/src`, `/pages`, `/linktree`, ícones) servidos sem passar pelo Worker (`run_worker_first` em [wrangler.toml](./wrangler.toml)); `GET /api/menu` público fica 60 s no cache de borda (`menuResponse` em [cloudflare/catalog.mjs](./cloudflare/catalog.mjs)), invalidado ao alterar catálogo, lojas ou restaurar backup. O painel (com `Authorization`) sempre lê direto do D1.
- [ ] Publicar (sem migration) e conferir um PDF real na impressora térmica. Depois de publicar, conferir que `/pages/admin`, `/pages/cardapio`, `/linktree` e `/<slug>` abrem e que `/api/menu` responde com `Cache-Control: public, max-age=0, s-maxage=60`.

### Checkout e cardápio (bugs)

- [ ] **Nome e WhatsApp somem ao escolher Entrega.** Causa: o rodapé da sacola (`#bag-footer` em [pages/cardapio.html](./pages/cardapio.html)) tem `max-h-[52vh] overflow-y-auto`; com os campos de endereço, Nome/WhatsApp ficam fora da área visível e parecem ter sumido. Corrigir o layout da gaveta para que o formulário inteiro fique acessível (ex.: lista de itens e formulário rolando juntos, ou rodapé sem altura máxima e só o botão Enviar fixo). Conferir no celular (≈390×800).
- [ ] **Endereço em uma caixa só.** Remover o campo “Número e complemento” (`#delivery-address-details`); manter apenas `#delivery-address` com placeholder “Rua, número, complemento, bairro”. O Worker já aceita `addressDetails` opcional ([cloudflare/orders.mjs](./cloudflare/orders.mjs)); basta não enviá-lo. Ajustar testes de UI.
- [ ] **Tamanho selecionado fica sem texto** (botão “Grande” some a fonte). Causa em [css/style.css](./css/style.css): `.size-option:hover:not(:disabled)` tem especificidade maior que `.size-option[aria-checked='true']` e troca o fundo para quase branco, mantendo a letra branca. Fazer o estado selecionado vencer o hover (ex.: `.size-option[aria-checked='true'], .size-option[aria-checked='true']:hover { … }`) e conferir contraste com cores claras de categoria.

### Painel administrativo

- [ ] **Disponibilidade com botão deslizante.** Trocar o botão de texto “Tornar indisponível/Tornar disponível” da lista de produtos por um interruptor (switch) acessível: `role="switch"` + `aria-checked`, rótulo com o nome do produto, sem texto “Tornar…”. Código: `productRowHtml`/`toggleProductAvailability` em [script/admin.js](./script/admin.js) (procure `data-toggle-availability`). Manter a atualização otimista e o teste existente.
- [ ] **Apagar loja.** Hoje não existe rota para excluir loja (`cloudflare/units.mjs` só tem criar/editar). Criar `DELETE /api/admin/units/:id` e botão “Apagar loja” no painel com confirmação digitando o nome. Decidir com a Cleia o que fazer com pedidos da loja (a tabela `orders` referencia `unit_id`): bloquear se houver pedidos, ou manter pedidos e só ocultar a loja. Não apagar lojas de produção em testes.
- [ ] **“Sair” leva para a página da Cleia.** Hoje o botão `#logout` só esconde o painel. Depois de sair, redirecionar para `/` ([pages/stores.html](./pages/stores.html), “Seja bem-vinda, Cléia Kochem”).

### Página da Cleia (raiz `/`)

- [ ] **Imagem ao lado do nome da Cleia vira link para o site oficial** `https://labolaria.com.br/` (logo grande em [pages/stores.html](./pages/stores.html), `<img src="../src/logo.png" alt="Logo La Bolaria">`). Abrir em nova aba (`target="_blank" rel="noopener"`), com `aria-label` “Site oficial da La Bolaria”.

### A confirmar com a Cleia antes de codar

- [ ] **“Colocar o fechamento”.** Não está claro: pode ser (a) horário de funcionamento/fechamento da loja, mostrando “Fechado” no cardápio fora do horário, ou (b) fechamento do dia/caixa no painel (resumo dos pedidos aprovados do dia). Perguntar antes de implementar; se for (a), provavelmente precisa de migration (horários por loja).
- [ ] **Botão de pedido agendado + Google Agenda.** É a etapa 3 abaixo (encomendas agendadas): no checkout, um botão “Agendar” com data/horário; na aprovação, criar evento no Google Agenda da conta vinculada. Começar pelas decisões da etapa 3.1.

## 1. Validação com a loja (P, quase sem código)

Depende da loja; não bloqueia as outras etapas.

- [ ] Fazer um pedido real com dois tamanhos do mesmo bolo e conferir sacola, mensagem do WhatsApp e painel (o item aparece como “Produto · Tamanho”). Rejeitar o pedido de teste depois.
- [ ] Testar o link “Para a loja aprovar” da mensagem: com login Google, um pedido de retirada deve ser aprovado na hora; um de entrega deve abrir o pedido pedindo o frete.
- [ ] Gerar e imprimir um PDF real na impressora térmica de 80 mm; ajustar margens/fonte em [cloudflare/order-receipt.mjs](./cloudflare/order-receipt.mjs) se necessário.
- [ ] Cadastrar foto em todos os produtos e revisar ícones/cores das categorias (são o visual de quem não tem foto).
- [ ] Cadastrar os extras do cardápio impresso (café, copo, sacola, vela) quando a loja passar os preços.
- [ ] (Opcional) Apagar no R2 as 2 fotos órfãs de produtos de teste já excluídos.

## 2. Dívida técnica (M, sem mudança de comportamento)

- [ ] Dividir [script/admin.js](./script/admin.js) (~1.200 linhas) por tela: pedidos, lojas, catálogo, backup. Hoje os testes carregam o arquivo inteiro num `vm` ([tests/admin-ui.test.mjs](./tests/admin-ui.test.mjs)); ajuste o carregador de testes junto.
- [ ] Migration de limpeza (só aplicar com autorização): remover as tabelas legadas da 0007 (`admin_credentials`, `admin_recovery_tokens`) e as colunas `products.art`, `categories.shape`, `products.ifood_url`. O formato do backup ([cloudflare/backup.mjs](./cloudflare/backup.mjs)) vira versão 2 e continua aceitando a versão 1.

## 3. Encomendas agendadas (G; começar pelas decisões)

1. [ ] (Pedido pela Cleia em 12/12/2026: botão de pedido agendado vinculado ao Google Agenda.) Decidir com a Cleia: quais produtos são “sob encomenda” (flag por produto ou por categoria); antecedência mínima; horários de retirada/entrega; limite por dia; dias bloqueados. O telefone passa a ser obrigatório nesse fluxo.
2. [ ] Migration + API: data/horário no pedido, flag no produto, validações no Worker ([cloudflare/orders.mjs](./cloudflare/orders.mjs)) e no backup.
3. [ ] Cardápio: botão/opção “Agendar pedido” com seletor de data/horário (confirmar se vale para todo pedido ou só para itens sob encomenda).
4. [ ] Painel: filtro por data, visão “próximas encomendas” e data no PDF.
5. [ ] Google Agenda: OAuth separado (authorization code, escopo `calendar.events`, `GOOGLE_CLIENT_SECRET` como secret, refresh token criptografado no D1, restrito ao `sub` vinculado). Criar o evento só na aprovação; remover no cancelamento; falha da API não desfaz a aprovação (gravar `calendar_sync_error`).

## 4. Pagamento (G; depois das encomendas)

- [ ] Escolher o provedor. Pagamento nunca aprova pedido automaticamente; a aprovação continua sendo da loja.

## 5. Domínio próprio (bloqueada até a compra)

- [ ] Depois da compra: zona e Custom Domain na Cloudflare, `ALLOWED_ORIGINS` no `wrangler.toml`, origem autorizada no OAuth do Google (e redirect da etapa 3.5), testar `/`, `/<slug>`, `/pages/admin`, `/api/menu`. Manter `cleia.camutze.com` funcionando na transição.

## Concluído

Conferido em produção, do mais recente para o mais antigo.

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
