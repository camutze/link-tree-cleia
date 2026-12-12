# Handoff para agentes

Leia este arquivo e o [README.md](./README.md) antes de alterar o projeto. Responda em português, salvo pedido em outro idioma.

## Decisões de produto

- Lojas e slugs são cadastrados pelo painel. `/` lista lojas existentes; nunca criar loja de teste em produção sem autorização.
- Todas as lojas compartilham categorias, produtos, preços e disponibilidade. Links e configurações são individuais por loja.
- O Linktree é um template único e passa a loja ao cardápio; não adicionar seletor de loja ao cardápio.
- Botões públicos sem URL ficam ocultos.
- Aprovação ou rejeição de pedidos é sempre decisão humana explícita.

## Estado implementado

- Worker Cloudflare, D1 e R2; página inicial com seletor de lojas e painel administrativo.
- Login exclusivo do Google Identity Services, vínculo de uma conta pelo `sub` em `admin_google_account` e sessão de 12 horas.
- Catálogo compartilhado, painel de disponibilidade rápida, fotos WebP e botões personalizados por loja (até 20).
- Backup ZIP autenticado do banco e imagens, com limites e importação em blocos; contém dados pessoais de pedidos e deve ser protegido.
- Melhorias mobile do Linktree, autenticação Google direta na página inicial e animações da logo com suporte a `prefers-reduced-motion`.
- Fluxo público de pedidos com endereço livre, origem manual por loja, subtotal recalculado no Worker, pedido pendente e link de rota gratuito; migration 0009 aplicada e Worker publicado.
- Painel de pedidos pendentes/histórico, decisões humanas e mensagem de aprovação manual; migration 0010 aplicada e funcionalidade publicada.
- PDF térmico de 80 mm para pedido aprovado ([cloudflare/order-receipt.mjs](./cloudflare/order-receipt.mjs)), com link assinado por HMAC (`SESSION_SECRET`) válido por 7 dias e sem tabela no D1. Cancelar o pedido invalida o PDF.
- Cardápio 100% alimentado pelo cadastro: sem catálogo fixo no código e sem ilustrações geradas; produto sem foto mostra o ícone e a cor da categoria. A rota `/api/admin/seed` foi removida. As colunas `products.art` e `categories.shape` são legadas (gravadas como `{}`/`NULL`, mantidas por compatibilidade de backup).

## Produção — última verificação em 2026-12-12

- Worker `link-tree-cleia`; `https://cleia.camutze.com`; D1 e R2 `la-bolaria-cardapio` (IDs e bindings em [wrangler.toml](./wrangler.toml)).
- Migrations 0001–0010 estão aplicadas (0011 pendente, ver Etapa B2); o fluxo público e o painel administrativo de pedidos estão publicados. Não as reaplique. Migration 0007 é legado; mantenha suas tabelas.
- A conta Google administradora está vinculada; variáveis `GOOGLE_CLIENT_ID` e `ADMIN_GOOGLE_EMAIL` estão no `[vars]` de `wrangler.toml`; `SESSION_SECRET` é secret e continua necessário.
- Não crie lojas de teste em produção. Crie lojas pelo painel somente quando solicitado.

## Regras de desenvolvimento e publicação

- **Nunca publique código que não esteja commitado e enviado ao `origin/main`.** Em 12/12/2026 o PDF de pedidos foi publicado sem commit e teve de ser recuperado do bundle da Cloudflare. `npm run deploy:worker` recusa publicar com a árvore suja.
- Testes: `npm test` (`node --test`). Antes de concluir, rode testes relevantes, `git diff --check` e revise `git diff`/`git status`.
- Deploy: `npm run deploy:worker`. Migrations remotas: `npm run db:migrate:remote`, somente após confirmar explicitamente conta, banco, migration pendente e impacto.
- Para futuras alterações, não aplicar migrations remotas nem publicar sem confirmação explícita do usuário. Não configurar faturamento ou chaves pagas de Maps.
- Não configure as variáveis Google somente pelo painel Cloudflare: `wrangler deploy` as substitui pelos valores em `[vars]`. Nunca grave secrets no código ou documentação.
- Atualizações de CSS/JS exigem incrementar `?v=N` no HTML correspondente. Não revertir alterações preexistentes do worktree.

## Arquivos principais

- [cloudflare/worker.mjs](./cloudflare/worker.mjs) — rotas, autenticação, pedidos e backups.
- [cloudflare/order-receipt.mjs](./cloudflare/order-receipt.mjs) — gerador do PDF térmico; [cloudflare/backup-archive.mjs](./cloudflare/backup-archive.mjs) — ZIP de backup.
- [cloudflare/migrations/](./cloudflare/migrations/) — schema D1.
- [pages/stores.html](./pages/stores.html), [script/stores.js](./script/stores.js) — raiz e seletor.
- [linktree.html](./linktree.html), [script/links.js](./script/links.js) — Linktree.
- [pages/cardapio.html](./pages/cardapio.html), [script/cardapio.js](./script/cardapio.js) — catálogo e checkout.
- [pages/admin.html](./pages/admin.html), [script/admin.js](./script/admin.js) — painel.
- [tests/cloudflare-worker.test.mjs](./tests/cloudflare-worker.test.mjs), [tests/admin-ui.test.mjs](./tests/admin-ui.test.mjs) — testes.

## Plano (reestruturado em 2026-12-12)

Regra de cada etapa: decisões de produto confirmadas → testes (`npm test`) → `?v=N` atualizado → commit e push → autorização explícita → deploy → conferência em produção. Marque `[x]` só depois da conferência em produção.

### Concluído

- [x] Painel e acesso: disponibilidade rápida, seletor de lojas, layout mobile, login Google direto.
- [x] Efeitos visuais: animação da logo e bolinhas interativas com `prefers-reduced-motion`.
- [x] Pedidos sem API paga: retirada/entrega com endereço livre, frete a combinar, subtotal no Worker, rate limit e backup (migration 0009).
- [x] Decisões administrativas: pendentes/histórico, aprovar/rejeitar/cancelar com confirmação humana, frete combinado (migration 0010).
- [x] PDF térmico de 80 mm com link de 7 dias (publicado em 12/12/2026; código recuperado e commitado depois).

### Etapa A — Reconciliação e limpeza (código pronto, aguardando commit/deploy)

- [x] Recuperar no repositório o PDF que estava só em produção; testes de token (expiração, adulteração, outro pedido, outro segredo, pedido cancelado) e da interface.
- [x] Cardápio: remover catálogo fixo (~80 bolos), gerador de ilustrações SVG e rota `/api/admin/seed`; produto sem foto usa ícone da categoria; `arte`/`forma` saem de `/api/menu`.
- [x] Corrigir: falha de rede no cardápio apagava a sacola salva; link `?categoria=` era ignorado; botão “Falar no WhatsApp” tinha `class` duplicado e ficava sem estilo.
- [x] Testes de UI deixam de fixar números de `?v=N`; `deploy:worker` exige árvore limpa.
- [ ] Commit, push, deploy autorizado e conferência de `/<slug>`, `/pages/cardapio?unidade=…`, `/pages/admin` e de um PDF real.

### Etapa B — Validação com a loja (pequena, sem código)

- [ ] Imprimir um PDF real na impressora térmica de 80 mm e ajustar margens/fonte se necessário.
- [ ] Cadastrar foto em todos os produtos; revisar ícones e cores das categorias (agora são o visual de quem não tem foto).

### Etapa B2 — Tamanhos no cardápio (código pronto; aguardando migration 0011 + deploy)

O catálogo oficial foi primeiro cadastrado como um produto por tamanho; a Cleia quer **um produto com opções de tamanho escolhidas ao adicionar**. Backup do D1 antes da primeira carga: `~/backups-la-bolaria/d1-antes-cardapio-2026-12-12.sql` (máquina do desenvolvedor).

- [x] Migration `0011_product_variants.sql`: tabela `product_variants` (nome, preço, disponibilidade, posição; `UNIQUE(product_id, name)`, `ON DELETE CASCADE`). Com tamanhos, `products.price_cents` guarda o menor preço (“a partir de”).
- [x] Worker: `/api/menu` expõe `tamanhos`; criar/editar produto aceita até 10 tamanhos e preserva ids existentes; pedido exige `variantId` válido e disponível e cobra o preço do tamanho (nome do item: “Produto · Tamanho”); backup ZIP exporta/valida/restaura `product_variants` (backups antigos continuam aceitos).
- [x] Painel: editor de tamanhos no formulário (atalho Baby/Médio/Grande); lista mostra “N tamanhos · a partir de”.
- [x] Cardápio: seletor de tamanho no card; sacola por produto+tamanho; tamanhos indisponíveis aparecem desabilitados.
- [ ] Aplicar 0011 no D1 remoto, publicar e substituir o catálogo por 116 produtos/165 tamanhos (script gerado a partir da lista oficial; combinações “-” omitidas).
- [ ] Extras do cardápio impresso (café, copo, sacola, vela) ficaram fora por não terem preço; cadastrar quando houver valores.

### Etapa C — Dívida técnica (média, sem mudança de comportamento)

- [ ] Dividir `cloudflare/worker.mjs` (~1.600 linhas) em módulos: `auth`, `catalog`, `units`, `orders`, `backup`, mantendo os testes atuais como rede de segurança.
- [ ] Planejar migration que remova as tabelas legadas da 0007 (`admin_credentials`, `admin_recovery_tokens`) e as colunas `products.art`/`categories.shape`/`products.ifood_url`, ajustando o formato do backup (versão 2, aceitando a 1). Só aplicar com autorização.

### Etapa D — Encomendas agendadas (grande; começar pelas decisões)

1. [ ] Decisões com a Cleia: quais produtos são “sob encomenda” (flag por produto ou categoria); antecedência mínima; horários de retirada/entrega; limite por dia; dias bloqueados. Telefone passa a ser obrigatório nesse fluxo.
2. [ ] Migration + API: data/horário agendado no pedido, flag no produto, validações no Worker e no backup.
3. [ ] Cardápio: seletor de data/horário somente quando a sacola tiver item sob encomenda.
4. [ ] Painel: filtro por data, visão “próximas encomendas” e data no PDF.
5. [ ] Google Agenda: OAuth separado (authorization code, escopo `calendar.events`, `GOOGLE_CLIENT_SECRET` como secret, refresh token criptografado no D1, restrito ao `sub` vinculado). Criar evento só na aprovação manual; remover no cancelamento; falha da API não desfaz a aprovação (`calendar_sync_error`).

### Etapa E — Pagamento (depois da D)

- [ ] Escolher provedor. Pagamento nunca aprova pedido automaticamente.

### Etapa F — Domínio próprio (bloqueada)

- [ ] Aguardar a compra do domínio. Depois: zona/Custom Domain, `ALLOWED_ORIGINS`, origem no OAuth (e redirect da Etapa D), testes de rotas, mantendo `cleia.camutze.com`.
