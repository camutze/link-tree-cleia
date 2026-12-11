# Handoff para agentes

Leia este arquivo e o `README.md` antes de alterar o projeto. Responda ao usuário em português, a menos que ele peça outro idioma.

## Objetivo e decisões de produto

- O sistema publica Linktrees para várias lojas. Cada loja é criada pelo painel e recebe um slug escolhido pelo usuário, acessível em `/<slug>`.
- Não existem lojas ou slugs padrão no código. `/` serve o template genérico e uma loja inexistente retorna 404. Não cadastre uma loja de teste em produção sem autorização.
- Todas as lojas usam o mesmo catálogo D1: categorias, produtos, preços e disponibilidade são compartilhados.
- WhatsApp, localização, Instagram, Facebook, 99, iFood e Yooga são configurações individuais da loja. O Linktree passa a loja selecionada para o cardápio; não adicionar seletor de loja ao cardápio.
- Botões públicos sem URL configurada devem ficar ocultos, não aparecer desabilitados como “Em breve”.
- A página pública é um template único (`linktree.html`), não um HTML gerado por loja.

## Implementado

- Worker Cloudflare serve páginas e API; D1 contém catálogo, lojas e configurações; R2 guarda imagens.
- Painel administrativo em `pages/admin.html`: autenticação, criação de lojas e gerenciamento do catálogo e dos links.
- Cardápio compartilhado com preço, fotos, disponibilidade, busca/filtros, sacola e subtotal do pedido.
- Exportação/importação autenticada de backup JSON. Importar substitui os dados cobertos pelo backup e requer confirmação; imagens do R2 não são incluídas.
- `cloudflare/migrations/0005_remove_default_stores.sql` remove as lojas iniciais Hauer e Água Verde.
- Os HTMLs versionam CSS/JS nas URLs (`?v=N`) para evitar que o navegador reaproveite scripts antigos após publicação. Ao alterar esses assets, atualize a versão correspondente.

## Estado da produção (última verificação: 2026-12-11)

- Repositório: branch `main`; última alteração funcional publicada: `78a4dbf` (`fix: save store links and hide empty buttons`).
- Worker `link-tree-cleia`, domínio `https://cleia.camutze.com` e endpoint alternativo `https://link-tree-cleia.camutze.workers.dev`.
- Última versão publicada do Worker: `dea83ade-f7bd-42c5-822b-ac0dbed94afd`.
- D1 `la-bolaria-cardapio`, R2 `la-bolaria-cardapio`; confira IDs e bindings em `wrangler.toml`.
- Migrations remotas `0001`–`0005` já foram aplicadas. A migration 0005 removeu as duas lojas iniciais, mas não apagou o catálogo.
- A API pública `/api/menu` retornou uma loja com slug `hauer`. A raiz usa o template genérico; `/hauer` mostrou apenas o botão de cardápio, pois os demais links não estão configurados. Não altere nem remova essa loja sem solicitação.
- A raiz e os recursos versionados foram verificados após o deploy; 19 testes passaram, incluindo regressões para o salvamento dos links e a ocultação de links vazios.
- O push para `main` não publicou o Worker automaticamente durante o trabalho anterior. Para publicar, execute `npm run deploy:worker` com Wrangler autenticado.

## Desenvolvimento e publicação

```bash
npm test
npm run deploy:worker
```

`npm run db:migrate:remote` aplica migrations remotas. Só execute se houver uma nova migration pendente e depois de confirmar a conta, o banco alvo e o impacto; não repita migrations antigas como parte de um deploy comum. Testes usam `node --test`.

Segredos `ADMIN_USERNAME`, `ADMIN_PASSWORD` e `SESSION_SECRET` devem ser configurados como secrets do Worker; nunca os inclua em commits, documentação pública ou saída de comandos. `ALLOWED_ORIGINS` é uma variável normal configurada em `wrangler.toml`.

Antes de concluir alterações, valide os testes relevantes, revise `git diff`/`git status` e, se publicou, confira a URL de produção. Um backup contém dados de lojas, categorias, produtos e configurações, mas não os objetos de imagem do R2; importar substitui os dados cobertos pelo backup.

## Arquivos principais

- `cloudflare/worker.mjs` — rotas, autenticação, API e backup.
- `cloudflare/migrations/` — schema e mudanças incrementais do D1.
- `linktree.html`, `script/links.js` — template e configuração pública por loja.
- `pages/cardapio.html`, `script/cardapio.js` — cardápio e pedidos.
- `pages/admin.html`, `script/admin.js` — painel.
- `tests/cloudflare-worker.test.mjs` — testes da API e do Worker.
