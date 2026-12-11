# La Bolaria · Linktree e cardápio

Nenhuma loja ou slug vem pré-cadastrado. A raiz (`/`) mostra o Linktree genérico; crie cada loja pelo painel e escolha o endereço, por exemplo `/sao-jose`. Todas as páginas usam o mesmo template e compartilham o catálogo do cardápio.

## Funcionalidades

- Linktree com cardápio, localização, WhatsApp, Instagram, Facebook, 99, iFood e Yooga por loja.
- Catálogo compartilhado de categorias e produtos, com preço, foto e disponibilidade.
- Busca, filtros e sacola de pedidos.
- Identificação da loja pelo link de entrada e envio do pedido ao WhatsApp correspondente, sem seletor.
- Painel administrativo com login em `pages/admin.html`, para criar lojas, gerenciar produtos e links, e exportar ou importar o banco.
- Cloudflare Worker para API/autenticação, D1 para os dados e R2 para fotos.

## Unidades e links

Todas as lojas compartilham produtos e preços. WhatsApp, localização, Instagram, Facebook, 99, iFood e Yooga são editados individualmente por loja no painel. Ao criar uma loja, o painel sugere um slug a partir do nome; ele pode ser ajustado e não pode duplicar outro endereço. Lojas ainda não criadas retornam 404. O rodapé permite acessar as outras lojas, mostra a assinatura Camutze e o acesso ao painel. Números locais de 10 ou 11 dígitos recebem o código `55` automaticamente; os demais links precisam usar HTTPS. Se um link não estiver cadastrado, aparece como “Em breve”.

## Backup do banco

Na seção **Backup do banco de dados** do painel, exporte lojas, links, categorias e produtos para JSON (até 20 MB). A importação substitui esses dados e pede confirmação; as tentativas de login são limpas. O backup não contém as imagens do R2; as fotos só estarão disponíveis se os objetos continuarem no bucket de origem.

O link do cardápio gerado por cada loja informa seu identificador interno, sem exibir um seletor.

## Cadastro do catálogo

Categorias e produtos são cadastrados manualmente pelo painel. Todo produto precisa ter um preço; `R$ 0,00` é válido para itens gratuitos. Itens sem preço não são publicados no cardápio. Os preços são compartilhados entre as lojas, e o pedido exibe e envia o subtotal calculado.

## Cloudflare

O Worker `link-tree-cleia` serve o site e a API; D1 guarda o catálogo e as lojas, e R2 guarda as fotos. O push para `main` não publica automaticamente o Worker: após validar as mudanças, publique com `npm run deploy:worker`. A migration `0005` remove as lojas Hauer e Água Verde que existiam como dados iniciais. Os segredos `ADMIN_USERNAME`, `ADMIN_PASSWORD` e `SESSION_SECRET` devem existir nas configurações secretas do Worker; não os salve neste repositório.

Quando houver migrations novas, aplique-as ao D1 remoto antes de publicar:

```bash
npm run db:migrate:remote
```

Para publicar manualmente:

```bash
npm run deploy:worker
```

O painel aceita fotos JPG, PNG e WebP de até 5 MB. Configure as origens permitidas em `ALLOWED_ORIGINS` no `wrangler.toml`.

## Desenvolvimento

```bash
npm test
```

Estrutura principal:

```text
index.html                         # Redireciona para a raiz genérica
linktree.html                      # Layout reutilizável dos Linktrees
pages/cardapio.html                # Cardápio público
pages/admin.html                   # Painel administrativo
script/links.js                    # Links carregados para a unidade da página
script/cardapio.js                 # Interface, catálogo local de fallback e pedidos
script/admin.js                    # Login e operações administrativas
cloudflare/worker.mjs              # API do Worker
cloudflare/migrations/             # Esquema D1 e alterações incrementais, incluindo lojas vazias
tests/cloudflare-worker.test.mjs   # Testes da API
```
