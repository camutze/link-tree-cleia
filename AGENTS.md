# Handoff para agentes

Leia este arquivo e o `README.md` antes de alterar o projeto. Responda ao usuário em português, a menos que ele peça outro idioma.

## Objetivo e decisões de produto

- O sistema publica Linktrees para várias lojas. Cada loja é criada pelo painel e recebe um slug escolhido pelo usuário, acessível em `/<slug>`.
- Não existem lojas ou slugs padrão no código. `/` lista lojas existentes com botões grandes e uma loja inexistente retorna 404. Não cadastre uma loja de teste em produção sem autorização.
- Todas as lojas usam o mesmo catálogo D1: categorias, produtos, preços e disponibilidade são compartilhados.
- WhatsApp, localização, Instagram, Facebook, 99, iFood e Yooga são configurações individuais da loja. O Linktree passa a loja selecionada para o cardápio; não adicionar seletor de loja ao cardápio.
- Botões públicos sem URL configurada devem ficar ocultos, não aparecer desabilitados como “Em breve”.
- A página pública é um template único (`linktree.html`), não um HTML gerado por loja.

## Implementado

- Worker Cloudflare serve páginas e API; D1 contém catálogo, lojas e configurações; R2 guarda imagens.
- A página inicial lista apenas lojas existentes. `pages/stores.html` e `script/stores.js` implementam o seletor.
- Painel administrativo em `pages/admin.html`: autenticação, criação de lojas e gerenciamento do catálogo e dos links.
- O painel autentica exclusivamente por Google Identity Services. `ADMIN_GOOGLE_EMAIL` limita o primeiro vínculo à conta autorizada; o `sub` verificado é salvo uma única vez em `admin_google_account`, e outra conta não pode substituí-lo pelo login normal.
- Até 20 botões personalizados por loja (`nome`, URL HTTPS, ícone Lucide e ordem), além dos campos de link predefinidos.
- Cardápio compartilhado com preço, fotos, disponibilidade, busca/filtros, sacola e subtotal do pedido.
- Exportação autenticada de ZIP com `backup.json` e imagens R2; limite total de 150 MB e JSON interno limitado a 20 MB. Importar ZIP em blocos autenticados de 25 MB substitui os dados e restaura as fotos após confirmação. Partes são removidas ao concluir/cancelar; partes abandonadas com mais de 24 horas são removidas na próxima importação. JSONs antigos continuam importáveis, sem fotos.
- Fotos JPG/PNG/WebP de até 5 MB são convertidas no navegador para WebP (qualidade 90%) antes do envio. O endpoint do Worker aceita e armazena somente WebP; não conserva o arquivo original.
- `cloudflare/migrations/0005_remove_default_stores.sql` remove as lojas iniciais Hauer e Água Verde; `0006_custom_unit_links.sql` adiciona os botões personalizados. As migrations 0001–0008 estão aplicadas ao D1 remoto; não as reaplique.
- `cloudflare/migrations/0007_admin_credentials_and_recovery.sql` é legado e suas tabelas devem permanecer durante a transição. A migration 0008 criou a tabela do vínculo Google único.
- Os HTMLs versionam CSS/JS nas URLs (`?v=N`) para evitar que o navegador reaproveite scripts antigos após publicação. Ao alterar esses assets, atualize a versão correspondente.

## Estado da produção (última verificação: 2026-12-11)

- Repositório: branch `main`; login Google e documentação operacional publicados.
- Worker `link-tree-cleia`, domínio `https://cleia.camutze.com` e endpoint alternativo `https://link-tree-cleia.camutze.workers.dev`.
- D1 `la-bolaria-cardapio`, R2 `la-bolaria-cardapio`; confira IDs e bindings em `wrangler.toml`.
- Migrations 0001–0008 aplicadas ao D1 remoto. `units`, `categories`, `products`, `admin_settings`, `login_attempts`, `admin_recovery_tokens` e `admin_credentials` continuam vazias; `admin_google_account` agora tem a única conta autorizada vinculada. A imagem de produto foi removida do R2. Não foi feito backup, conforme autorização.
- `GOOGLE_CLIENT_ID` e `ADMIN_GOOGLE_EMAIL` estão configurados como variáveis de produção do Worker; `/api/auth/google/config` retorna 200 e o login foi testado com sucesso em `https://cleia.camutze.com/pages/admin`.
- Os secrets legados `ADMIN_PASSWORD` e `ADMIN_USERNAME` foram removidos após validar o login Google. `SESSION_SECRET` foi preservado e continua necessário.
- A página pública em `/` abre a lista de lojas, mas ela está vazia porque a limpeza anterior removeu as lojas. Crie a primeira loja pelo painel administrativo.

## Desenvolvimento e publicação

```bash
npm test
npm run deploy:worker
```

`npm run db:migrate:remote` aplica migrations remotas. Só execute se houver uma nova migration pendente e depois de confirmar a conta, o banco alvo e o impacto; não repita migrations antigas como parte de um deploy comum. Testes usam `node --test`.

`SESSION_SECRET` deve ser configurado como secret forte do Worker; `GOOGLE_CLIENT_ID` e `ADMIN_GOOGLE_EMAIL` são variáveis normais e ficam em `[vars]` no `wrangler.toml`. Não as configure só pelo painel da Cloudflare: `wrangler deploy` substitui as variáveis do Worker pelas do arquivo e o login passa a responder 503 ("O login Google ainda não foi configurado"), como ocorreu em 2026-12-11. Nunca inclua secrets em commits ou documentação. O Worker valida assinaturas Google com as chaves públicas oficiais e vincula um único `sub` ao D1. A Conta Google gerencia a recuperação de acesso; não há senha local ou envio de e-mail de redefinição. A biblioteca `fflate` é usada pelo Worker para processar ZIPs em streaming.

Antes de concluir alterações, valide os testes relevantes, revise `git diff`/`git status` e, se publicou, confira a URL de produção. Um backup ZIP contém dados de lojas, categorias, produtos e configurações, além das imagens do R2; importar substitui os dados cobertos pelo backup.

## Arquivos principais

- `cloudflare/worker.mjs` — rotas, autenticação, API e backup.
- `cloudflare/migrations/` — schema e mudanças incrementais do D1.
- `linktree.html`, `script/links.js` — template e configuração pública por loja.
- `pages/stores.html`, `script/stores.js` — página inicial com seletor de lojas.
- `pages/cardapio.html`, `script/cardapio.js` — cardápio e pedidos.
- `pages/admin.html`, `script/admin.js` — painel.
- `tests/cloudflare-worker.test.mjs` — testes da API e do Worker.
