# Handoff para agentes

Leia este arquivo, o [README.md](./README.md) e o [TAREFAS.md](./TAREFAS.md) antes de alterar o projeto. Responda em português, salvo pedido em outro idioma.

## Decisões de produto

- Lojas e slugs são cadastrados pelo painel. `/` lista lojas existentes; nunca criar loja de teste em produção sem autorização.
- Todas as lojas compartilham categorias, produtos, preços e disponibilidade. Links e configurações são individuais por loja.
- O Linktree é um template único e passa a loja ao cardápio; não adicionar seletor de loja ao cardápio.
- Botões públicos sem URL ficam ocultos.
- Apagar loja apaga também todos os pedidos dela (inclusive de caixa fechado), mas só depois de digitar o nome e de uma segunda confirmação com a contagem de pedidos (`?pedidos=apagar`). Sugira backup antes.
- Aprovação ou rejeição de pedidos é sempre decisão humana explícita. Abrir o link “Para a loja aprovar” com a conta Google vinculada conta como decisão humana (pedidos de entrega ainda exigem o frete). Pagamento online está fora do escopo por enquanto.

## Estado implementado

- Worker Cloudflare, D1 e R2; página inicial com seletor de lojas e painel administrativo.
- Login exclusivo do Google Identity Services, vínculo de uma conta pelo `sub` em `admin_google_account` e sessão de 12 horas; o token fica no `localStorage` (vale em todas as abas, para o link de aprovação não pedir login de novo) e “Sair” o apaga.
- Catálogo compartilhado, painel de disponibilidade rápida, fotos WebP e botões personalizados por loja (até 20).
- Backup ZIP autenticado do banco e imagens, com limites e importação em blocos; contém dados pessoais de pedidos e deve ser protegido.
- Melhorias mobile do Linktree, autenticação Google direta na página inicial e animações da logo com suporte a `prefers-reduced-motion`.
- Fluxo público de pedidos com endereço livre, origem manual por loja, subtotal recalculado no Worker, pedido pendente e link de rota gratuito; migration 0009 aplicada e Worker publicado.
- Painel de pedidos pendentes/histórico, decisões humanas e mensagem de aprovação manual; migration 0010 aplicada e funcionalidade publicada.
- PDF térmico de 80 mm para pedido aprovado ([cloudflare/order-receipt.mjs](./cloudflare/order-receipt.mjs)), com link assinado por HMAC (`SESSION_SECRET`) válido por 7 dias e sem tabela no D1. Cancelar o pedido invalida o PDF. Na entrega, o PDF traz um QR code de largura total com a rota do Google Maps só com destino (`deliveryRouteUrl`, sem origem: parte de onde o motoboy estiver), gerado com `qrcode-generator`.
- Cardápio 100% alimentado pelo cadastro: sem catálogo fixo no código e sem ilustrações geradas; produto sem foto mostra o ícone e a cor da categoria. A rota `/api/admin/seed` foi removida. A migration 0012 apagou `products.art`, `products.ifood_url`, `categories.shape` e as tabelas do login por senha (0007); o backup passou para a versão 2 e ainda importa a versão 1. `units.ifood_url` continua (botão iFood da loja).
- Fechar caixa (migration 0013), em duas etapas: `POST /api/admin/orders/close` marca todos os pedidos decididos com o mesmo `orders.closed_at` (inclusive os de um fechamento cuja limpeza falhou) e os devolve; depois de gerar o CSV, o painel chama `POST /api/admin/orders/purge` com esse `closedAt`, que **apaga** esses pedidos do D1 (decisão do usuário: o CSV passa a ser o registro). o painel pede o nome de quem fecha o caixa (lembra o último no `localStorage`) e baixa um CSV (`;`, vírgula decimal, BOM) com um cabeçalho do fechamento (título “La Bolaria — <loja> — Fechamento de caixa”, caixa, data, contagens, agendados e total aprovado; coluna “Agendado para” já preparada para os pedidos agendados) e depois os pedidos; o nome não é gravado no D1. Pendentes nunca são marcados nem apagados.
- Número do pedido exibido: DDMMHHMMSS de `created_at` no horário de Brasília (`formatOrderNumber`); o UUID continua sendo a chave.
- Link de aprovação na mensagem do pedido: `/pages/admin?aprovar=<id>`; o painel aprova depois do login (retirada) ou abre o pedido pedindo o frete (entrega).
- Cache: estáticos não passam pelo Worker (`run_worker_first` com exclusões em `wrangler.toml`); `/api/menu` público fica 60 s no cache de borda por POP e é invalidado (só no POP atual) a cada alteração administrativa de catálogo, lojas ou backup. Em outros POPs a mudança pode levar até 60 s para aparecer.
- Tamanhos de produto (`product_variants`, migration 0011): `/api/menu` expõe `tamanhos`; com tamanhos, `products.price_cents` guarda o menor preço. A sacola usa a chave `produto|tamanho`.

## Produção — última verificação em 2026-12-12

- Worker `link-tree-cleia`; `https://cleia.camutze.com`; D1 e R2 `la-bolaria-cardapio` (IDs e bindings em [wrangler.toml](./wrangler.toml)).
- Migrations 0001–0013 estão aplicadas; o fluxo público e o painel administrativo de pedidos estão publicados. Não as reaplique.
- A conta Google administradora está vinculada; variáveis `GOOGLE_CLIENT_ID` e `ADMIN_GOOGLE_EMAIL` estão no `[vars]` de `wrangler.toml`; `SESSION_SECRET` é secret e continua necessário.
- Não crie lojas de teste em produção. Crie lojas pelo painel somente quando solicitado.

## Regras de desenvolvimento e publicação

- **Nunca publique código que não esteja commitado e enviado ao `origin/main`.** Em 12/12/2026 o PDF de pedidos foi publicado sem commit e teve de ser recuperado do bundle da Cloudflare. `npm run deploy:worker` recusa publicar com a árvore suja.
- Testes: `npm test` (`node --test`). Antes de concluir, rode testes relevantes, `git diff --check` e revise `git diff`/`git status`.
- Deploy: `npm run deploy:worker`. Migrations remotas: `npm run db:migrate:remote`, somente após confirmar explicitamente conta, banco, migration pendente e impacto.
- **Fase atual (desde 12/12/2026): o projeto ainda não está em uso real.** O usuário dispensou a confirmação para publicar (`npm run deploy:worker`) e para aplicar migrations remotas. Continua obrigatório: commit e push antes do deploy, backup do D1 antes de migration e conferir produção depois. Quando a loja passar a usar o site de verdade, volte a pedir confirmação. Não configurar faturamento ou chaves pagas de Maps.
- Não configure as variáveis Google somente pelo painel Cloudflare: `wrangler deploy` as substitui pelos valores em `[vars]`. Nunca grave secrets no código ou documentação.
- O site publica a raiz do repositório como arquivos estáticos; tudo que não deve ser público precisa estar no [.assetsignore](./.assetsignore) (inclui `*.md`, `cloudflare/`, `tests/`).
- Atualizações de CSS/JS exigem incrementar `?v=N` no HTML correspondente. Não revertir alterações preexistentes do worktree.

## Arquivos principais

- [cloudflare/worker.mjs](./cloudflare/worker.mjs) — ponto de entrada: roteamento de páginas, API pública e rotas administrativas (exige sessão).
- [cloudflare/http.mjs](./cloudflare/http.mjs) — JSON, CORS, leitura de corpo; [cloudflare/auth.mjs](./cloudflare/auth.mjs) — login Google e sessão.
- [cloudflare/catalog.mjs](./cloudflare/catalog.mjs) — cardápio, categorias, produtos, tamanhos e fotos; [cloudflare/units.mjs](./cloudflare/units.mjs) — lojas.
- [cloudflare/orders.mjs](./cloudflare/orders.mjs) — pedidos, decisões e link do PDF; [cloudflare/order-receipt.mjs](./cloudflare/order-receipt.mjs) — gerador do PDF térmico.
- [cloudflare/backup.mjs](./cloudflare/backup.mjs) — backup (exportar/validar/restaurar); [cloudflare/backup-archive.mjs](./cloudflare/backup-archive.mjs) — formato ZIP.
- [cloudflare/migrations/](./cloudflare/migrations/) — schema D1.
- [pages/stores.html](./pages/stores.html), [script/stores.js](./script/stores.js) — raiz e seletor.
- [linktree.html](./linktree.html), [script/links.js](./script/links.js) — Linktree (abre o cardápio com `?unidade=<id da loja>`, não o slug).
- [pages/cardapio.html](./pages/cardapio.html), [script/cardapio.js](./script/cardapio.js) — catálogo e checkout.
- [pages/admin.html](./pages/admin.html) e [script/admin/](./script/admin/) — painel em três abas na mesma página, com endereço próprio: `#pedidos` (principal), `#cardapio` (produtos, novo produto, categorias) e `#lojas` (lojas e backup); `showAdminTab`/`adminTabFromHash` em `core.js`. Painel, um script por tela, carregados nesta ordem: `core` (estado, API, utilidades), `catalog`, `units`, `orders`, `backup`, `main` (login, listeners). São scripts comuns que compartilham o escopo global; os testes os carregam na mesma ordem com `loadAdminScripts`.
- [tests/cloudflare-worker.test.mjs](./tests/cloudflare-worker.test.mjs), [tests/admin-ui.test.mjs](./tests/admin-ui.test.mjs) — testes.

## Tarefas

A lista do que falta fazer, com contexto, ordem e o que já foi concluído, está em [TAREFAS.md](./TAREFAS.md). Atualize-a ao terminar cada item.
