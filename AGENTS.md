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

## Produção — última verificação em 2026-12-12

- Worker `link-tree-cleia`; `https://cleia.camutze.com`; D1 e R2 `la-bolaria-cardapio` (IDs e bindings em [wrangler.toml](./wrangler.toml)).
- Migrations 0001–0010 estão aplicadas; o fluxo público e o painel administrativo de pedidos estão publicados. Não as reaplique. Migration 0007 é legado; mantenha suas tabelas.
- A conta Google administradora está vinculada; variáveis `GOOGLE_CLIENT_ID` e `ADMIN_GOOGLE_EMAIL` estão no `[vars]` de `wrangler.toml`; `SESSION_SECRET` é secret e continua necessário.
- Não crie lojas de teste em produção. Crie lojas pelo painel somente quando solicitado.

## Regras de desenvolvimento e publicação

- Testes: `npm test` (`node --test`). Antes de concluir, rode testes relevantes, `git diff --check` e revise `git diff`/`git status`.
- Deploy: `npm run deploy:worker`. Migrations remotas: `npm run db:migrate:remote`, somente após confirmar explicitamente conta, banco, migration pendente e impacto.
- Para futuras alterações, não aplicar migrations remotas nem publicar sem confirmação explícita do usuário. Não configurar faturamento ou chaves pagas de Maps.
- Não configure as variáveis Google somente pelo painel Cloudflare: `wrangler deploy` as substitui pelos valores em `[vars]`. Nunca grave secrets no código ou documentação.
- Atualizações de CSS/JS exigem incrementar `?v=N` no HTML correspondente. Não revertir alterações preexistentes do worktree.

## Arquivos principais

- [cloudflare/worker.mjs](./cloudflare/worker.mjs) — rotas, autenticação, pedidos e backups.
- [cloudflare/migrations/](./cloudflare/migrations/) — schema D1.
- [pages/stores.html](./pages/stores.html), [script/stores.js](./script/stores.js) — raiz e seletor.
- [linktree.html](./linktree.html), [script/links.js](./script/links.js) — Linktree.
- [pages/cardapio.html](./pages/cardapio.html), [script/cardapio.js](./script/cardapio.js) — catálogo e checkout.
- [pages/admin.html](./pages/admin.html), [script/admin.js](./script/admin.js) — painel.
- [tests/cloudflare-worker.test.mjs](./tests/cloudflare-worker.test.mjs), [tests/admin-ui.test.mjs](./tests/admin-ui.test.mjs) — testes.

## Plano

### Etapas concluídas e publicadas

1. Painel e acesso: disponibilidade rápida de produtos, seletor de lojas, layout mobile e autenticação Google direta.
2. Efeitos visuais: animação da logo e bolinhas interativas, respeitando movimento reduzido.

### Pedidos sem API paga — fluxo público publicado

- Entrega exige endereço digitado; origem da loja é configurada manualmente. A mensagem WhatsApp inclui link do Google Maps, frete “a combinar” e aviso para conferir manualmente rotas acima de 7 km.
- Sem cálculo de distância e sem recusa automática. Telefone opcional em pedidos imediatos; será obrigatório quando o fluxo de agendamento for implementado.
- Worker valida endereço/itens, calcula subtotal, salva pedidos pendentes, limita tentativas e inclui pedidos no backup.
- Migration `0009_orders_and_delivery.sql` guarda origem, pedidos, snapshots e rate limit; não contém Places, distância nem taxa calculada. Foi aplicada ao D1 remoto.

### Decisões administrativas de pedidos — publicadas

- Painel lista pedidos pendentes e histórico; aprovar/rejeitar/cancelar exige sessão administrativa e confirmação humana.
- Na aprovação de entrega, registrar frete combinado em centavos (R$ 0,00 é válido); pedidos para retirada não têm frete.
- A mensagem de aprovação fica pronta para revisão e envio manual pelo WhatsApp. Nenhuma mensagem é enviada automaticamente; telefone do cliente pode estar ausente.
- Migration `0010_order_decisions.sql` persiste frete e horário da última mudança de status, com compatibilidade para backups antigos. Aplicada ao D1 remoto e publicada.

### Próximas etapas

3. PDF térmico compacto de 80 mm para pedido aprovado, com link protegido que expira em 7 dias; preparar envio manual no WhatsApp.
5. Agendamento: definir antecedência, horários, limites e dias bloqueados; telefone obrigatório nesse fluxo. Escolher provedor de pagamento. Pagamento não aprova pedidos automaticamente. Google Agenda só recebe encomendas agendadas aprovadas manualmente; exige OAuth separado e refresh token protegido.
6. Domínio próprio: bloqueado até a compra do domínio. Depois configurar zona/Custom Domain, `ALLOWED_ORIGINS`, OAuth e testar rotas mantendo `cleia.camutze.com`.
