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
- O primeiro acesso local em `127.0.0.1:8787` aceita `admin/admin` e exige troca de senha e configuração/confirmação do e-mail. Em produção, use `ADMIN_PASSWORD` como segredo temporário forte; não disponibilize `admin/admin`.
- A senha final é armazenada como hash PBKDF2 em `admin_credentials`. Resend envia links de confirmação e redefinição de uso único, válidos por 30 minutos; requer `RESEND_API_KEY` e `RESEND_FROM_EMAIL`.
- Até 20 botões personalizados por loja (`nome`, URL HTTPS, ícone Lucide e ordem), além dos campos de link predefinidos.
- Cardápio compartilhado com preço, fotos, disponibilidade, busca/filtros, sacola e subtotal do pedido.
- Exportação autenticada de ZIP com `backup.json` e imagens R2; limite total de 150 MB e JSON interno limitado a 20 MB. Importar ZIP em blocos autenticados de 25 MB substitui os dados e restaura as fotos após confirmação. Partes são removidas ao concluir/cancelar; partes abandonadas com mais de 24 horas são removidas na próxima importação. JSONs antigos continuam importáveis, sem fotos.
- Fotos JPG/PNG/WebP de até 5 MB são convertidas no navegador para WebP (qualidade 90%) antes do envio. O endpoint do Worker aceita e armazena somente WebP; não conserva o arquivo original.
- `cloudflare/migrations/0005_remove_default_stores.sql` remove as lojas iniciais Hauer e Água Verde; `0006_custom_unit_links.sql` adiciona os botões personalizados. A migration 0006 foi aplicada ao D1 remoto durante o trabalho atual; não a reaplique.
- `cloudflare/migrations/0007_admin_credentials_and_recovery.sql` cria credenciais atualizáveis e tokens de recuperação. A migration 0007 ainda está pendente no D1 remoto.
- Os HTMLs versionam CSS/JS nas URLs (`?v=N`) para evitar que o navegador reaproveite scripts antigos após publicação. Ao alterar esses assets, atualize a versão correspondente.

## Estado da produção (última verificação: 2026-12-11)

- Repositório: branch `main`; última alteração funcional publicada: `78a4dbf` (`fix: save store links and hide empty buttons`).
- Worker `link-tree-cleia`, domínio `https://cleia.camutze.com` e endpoint alternativo `https://link-tree-cleia.camutze.workers.dev`.
- Última versão publicada do Worker: `dea83ade-f7bd-42c5-822b-ac0dbed94afd`.
- D1 `la-bolaria-cardapio`, R2 `la-bolaria-cardapio`; confira IDs e bindings em `wrangler.toml`.
- Migrations remotas `0001`–`0006` já foram aplicadas. A migration 0005 removeu as duas lojas iniciais, mas não apagou o catálogo; a migration 0007 desta tarefa ainda não foi aplicada.
- A API pública `/api/menu` retornou uma loja com slug `hauer`. Na versão publicada, a raiz ainda serve o template genérico; `/hauer` mostrou apenas o botão de cardápio, pois os demais links não estão configurados. Não altere nem remova essa loja sem solicitação.
- A migration 0006 está aplicada no banco remoto, mas as alterações locais de botões personalizados, ZIP, conversão WebP, seletor de lojas e autenticação ainda precisam ser validadas e publicadas no Worker.
- A raiz e os recursos versionados foram verificados após o deploy; 19 testes passaram, incluindo regressões para o salvamento dos links e a ocultação de links vazios.
- O push para `main` não publicou o Worker automaticamente durante o trabalho anterior. Para publicar, execute `npm run deploy:worker` com Wrangler autenticado.

## Desenvolvimento e publicação

```bash
npm test
npm run deploy:worker
```

`npm run db:migrate:remote` aplica migrations remotas. Só execute se houver uma nova migration pendente e depois de confirmar a conta, o banco alvo e o impacto; não repita migrations antigas como parte de um deploy comum. Testes usam `node --test`.

Segredos `ADMIN_PASSWORD`, `SESSION_SECRET` e `RESEND_API_KEY` devem ser configurados como secrets do Worker; nunca os inclua em commits, documentação pública ou saída de comandos. `RESEND_FROM_EMAIL` e `ALLOWED_ORIGINS` são variáveis normais configuradas no Cloudflare/`wrangler.toml`. O primeiro acesso de produção exige uma senha temporária forte, não a senha local `admin`. A biblioteca `fflate` é usada pelo Worker para processar ZIPs em streaming.

Antes de concluir alterações, valide os testes relevantes, revise `git diff`/`git status` e, se publicou, confira a URL de produção. Um backup ZIP contém dados de lojas, categorias, produtos e configurações, além das imagens do R2; importar substitui os dados cobertos pelo backup.

## Arquivos principais

- `cloudflare/worker.mjs` — rotas, autenticação, API e backup.
- `cloudflare/migrations/` — schema e mudanças incrementais do D1.
- `linktree.html`, `script/links.js` — template e configuração pública por loja.
- `pages/stores.html`, `script/stores.js` — página inicial com seletor de lojas.
- `pages/cardapio.html`, `script/cardapio.js` — cardápio e pedidos.
- `pages/admin.html`, `script/admin.js` — painel.
- `tests/cloudflare-worker.test.mjs` — testes da API e do Worker.
