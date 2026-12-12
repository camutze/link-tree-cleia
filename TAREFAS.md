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

- [ ] **Botão de pedido agendado + Google Agenda.** Planejado em [PLANO-AGENDAMENTOS.md](./PLANO-AGENDAMENTOS.md) (etapa 2 abaixo). Começar pelas decisões da seção 1 do plano.

## 1. Validação com a loja (P, quase sem código)

Depende da loja; não bloqueia as outras etapas.

- [ ] Fazer um pedido real com dois tamanhos do mesmo bolo e conferir sacola, mensagem do WhatsApp e painel (o item aparece como “Produto · Tamanho”). Rejeitar o pedido de teste depois.
- [ ] Testar o link “Para a loja aprovar” da mensagem: com login Google, um pedido de retirada deve ser aprovado na hora; um de entrega deve abrir o pedido pedindo o frete.
- [ ] Gerar e imprimir um PDF real na impressora térmica de 80 mm; ajustar margens/fonte em [cloudflare/order-receipt.mjs](./cloudflare/order-receipt.mjs) se necessário. Conferir se as faixas pretas saem bem e se o **QR code da rota** é lido pelo celular do motoboy.
- [ ] Conferir os **emojis** das mensagens no WhatsApp do celular e no WhatsApp Web/Desktop (links trocados para `api.whatsapp.com`). Se ainda aparecer “�”, trocar por símbolos simples.
- [ ] Conferir no painel logado: faixa flutuante de avisos, três abas e botão “Aprovar com frete grátis”.
- [ ] Primeiro “Fechar caixa” com a limpeza: o CSV vai incluir também os 7 pedidos fechados antes da mudança; conferir se o CSV abre certo no Excel e se o banco ficou só com os pendentes.
- [ ] Cadastrar foto em todos os produtos e revisar ícones/cores das categorias (são o visual de quem não tem foto).
- [ ] Cadastrar os extras do cardápio impresso (café, copo, sacola, vela) quando a loja passar os preços.
- [ ] (Opcional) Apagar no R2 as 2 fotos órfãs de produtos de teste já excluídos.

## 2. Encomendas agendadas e Google Agenda (G)

Plano completo, com decisões sugeridas, modelo de dados, API, telas, fases e testes: [PLANO-AGENDAMENTOS.md](./PLANO-AGENDAMENTOS.md).

1. [ ] Fase 0 — Cleia confirma as decisões da seção 1 do plano.
2. [ ] Fase 1 — Migration 0014, regras de data/faixa/vaga no Worker, API e backup v3.
3. [ ] Fase 2 — Cardápio: bloco “Para quando?” (o quanto antes / agendar).
4. [ ] Fase 3 — Painel: aba Agendados, agenda da loja, produtos sob encomenda, PDF, CSV e fechamento.
5. [ ] Fase 4 — Botão “Adicionar ao Google Agenda” (sem configuração).
6. [ ] Fase 5 (opcional) — Sincronização automática com o Google Agenda (OAuth).

## 3. Motoboys e rotas (futuro, pedido em 12/12/2026; G)

Ideia da loja: uma aba **Motoboys** para cadastrar nome e WhatsApp de cada motoboy. Ao **aprovar** um pedido de entrega, o painel pergunta para qual motoboy vai; depois, organizar as rotas do dia.

**Perguntas para decidir antes de codar**
- Motoboy é de uma loja ou atende todas?
- Dá para trocar o motoboy depois de aprovado? E aprovar sem motoboy e definir depois?
- O motoboy recebe uma taxa por entrega que deve aparecer no fechamento de caixa ou no CSV?
- O motoboy recebe a mensagem pelo WhatsApp (clicando num botão no painel) ou só pelo PDF impresso?

**Esboço técnico**
1. [ ] Migration: tabela `couriers` (`id`, `name`, `whatsapp`, `active`, `unit_id` opcional, `position`) e coluna `orders.courier_id` (`REFERENCES couriers ON DELETE SET NULL`). O backup inclui as duas.
2. [ ] Painel, nova aba **Motoboys**: cadastrar, editar, ativar ou desativar e apagar, no mesmo padrão das lojas. O WhatsApp usa a máscara do cardápio.
3. [ ] Aprovação de entrega: junto do frete combinado, um seletor “Motoboy”, com os ativos da loja e a opção “Definir depois”. Vale também para o link de aprovação da mensagem, que hoje já abre o pedido pedindo o frete. O Worker valida se o motoboy existe e está ativo.
4. [ ] No pedido aprovado:
   - o nome do motoboy aparece no cartão e no PDF;
   - um botão **“Enviar para o motoboy”** abre `api.whatsapp.com/send?phone=<motoboy>` (não `wa.me`, que estraga emojis) com nome e telefone do cliente, endereço, link de rota (já gerado hoje) e valor a cobrar (total com frete).
5. [ ] **Rotas (fase 2):** visão “Entregas do dia por motoboy”, com a lista e um link **gratuito** do Google Maps com várias paradas (`/maps/dir/?api=1&origin=…&destination=…&waypoints=a|b|c`, até ~9 paradas pelo link).
   - A ordem das paradas é definida arrastando a lista no painel.
   - Otimizar a ordem automaticamente exigiria a API paga de rotas do Google, o que vai contra a regra de não usar chaves pagas de Maps. Fica fora, salvo decisão explícita.
   - Se os agendamentos ([PLANO-AGENDAMENTOS.md](./PLANO-AGENDAMENTOS.md)) já existirem, agrupar as entregas por faixa de horário.

## 4. Domínio próprio (bloqueada até a compra)

- [ ] Depois da compra: zona e Custom Domain na Cloudflare, `ALLOWED_ORIGINS` no `wrangler.toml`, origem autorizada no OAuth do Google (e o redirect do Google Agenda, fase 5 do plano), testar `/`, `/<slug>`, `/pages/admin`, `/api/menu`. Manter `cleia.camutze.com` funcionando na transição.

## Concluído

Conferido em produção, do mais recente para o mais antigo.

- [x] **12/12/2026 — Pesquisa de produtos no painel (publicado).** Campo de busca (sem acentos, todas as palavras, inclusive tamanho, etiqueta e categoria) e filtro por categoria acima da lista; Enter com um único resultado abre a edição. Linhas da lista não espremem mais o nome no celular.
- [x] **12/12/2026 — Fechar caixa apaga os pedidos do banco (publicado; decisão do usuário).** Depois de baixar o CSV, o painel chama `POST /api/admin/orders/purge` e os pedidos daquele fechamento são apagados do D1. Se a limpeza falhar, eles entram de novo no próximo fechamento (nada é apagado sem ter ido para um CSV). Os pedidos fechados antes desta mudança são incluídos e limpos no próximo fechamento.
- [x] **12/12/2026 — Apagar loja mesmo com pedidos (publicado; decisão do usuário).** Depois de digitar o nome, se a loja tiver pedidos o painel mostra quantos são (e quantos já fechados no caixa) e pede uma segunda confirmação; confirmando, `DELETE /api/admin/units/<id>?pedidos=apagar` apaga os pedidos da loja e a loja no mesmo batch. Sem o parâmetro, o Worker responde 409 com `orderCount`. Os pedidos só ficam nos CSVs baixados e em backups anteriores.
- [x] **12/12/2026 — Painel em três abas (publicado).** Pedidos (principal, `#pedidos`), Cardápio (`#cardapio`: produtos, novo produto, categorias) e Lojas e backup (`#lojas`). Continua uma página só: login, link `?aprovar=` (abre a aba Pedidos) e o botão Voltar funcionam. Corrigido também o estouro lateral da área de produtos em telas médias.
- [x] **12/12/2026 — Avisos do painel visíveis e “Apagar loja” (publicado).** Os avisos viraram uma faixa flutuante no topo da tela (some em 6 s; erros em 12 s; toque fecha). “Apagar loja” parecia não funcionar porque a recusa (loja com pedidos) aparecia fora da vista. Depois o usuário decidiu permitir apagar loja com pedidos (ver item acima). A confirmação ignora maiúsculas e espaços nas pontas.
- [x] **12/12/2026 — “Ver cardápio público” por loja (publicado).** O painel lista um link por loja (`cardapio.html?unidade=<id>`), também no cartão de cada loja. O cardápio sem loja válida usa a única loja cadastrada ou manda para `/`, que lista as lojas.
- [x] **12/12/2026 — Emojis do WhatsApp (publicado).** Links com mensagem passaram de `wa.me` para `api.whatsapp.com/send`: o redirecionamento do `wa.me` trocava emojis por �. Falta confirmar no celular e no WhatsApp Web.
- [x] **12/12/2026 — Fechar caixa pede o nome e o CSV ganha cabeçalho (publicado).** Antes de fechar, o painel pergunta o nome da pessoa no caixa (sugere o último). O CSV começa com “La Bolaria — <loja> — Fechamento de caixa”, caixa, data/hora, número de pedidos, agendados (já preparado para a função de agendamento, com a coluna “Agendado para”), aprovados, rejeitados, cancelados e total aprovado; o nome também vai no nome do arquivo. O nome não fica no banco.
- [x] **12/12/2026 — Botão “Aprovar com frete grátis” (publicado).** Em pedido de entrega pendente, aprova com frete 0 sem digitar; mensagem mostra “Frete: grátis 🎉”, o cartão mostra “Frete: grátis” e o PDF “GRÁTIS”.
- [x] **12/12/2026 — Login do painel vale em todas as abas (publicado).** O token saiu do `sessionStorage` (por aba) para o `localStorage`; o link de aprovação aberto numa aba nova não pede login de novo dentro das 12 h da sessão.
- [x] **12/12/2026 — PDF do pedido restilizado e QR code da rota (publicado).** Número com `#`, títulos em faixa preta, valores à direita, linhas tracejada/grossa e total em destaque. Na entrega, QR code do tamanho da largura útil com link do Google Maps só com destino (sem origem), para o motoboy ler mesmo no meio do trajeto. Falta testar a leitura no papel térmico real.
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
