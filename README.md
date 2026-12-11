# La Bolaria · Cardápio

O endereço principal abre o cardápio em `pages/cardapio.html`. A página antiga de links não é mais exibida. O cardápio e o banco de dados são compartilhados pelas unidades **Hauer** e **Água Verde**. O link de cada Linktree informa a unidade na URL; o cardápio seleciona automaticamente o WhatsApp correspondente.

## Funcionalidades

- Catálogo compartilhado de categorias e produtos, com preço, foto, disponibilidade e link do iFood.
- Busca, filtros e sacola de pedidos.
- Identificação da unidade pelo link de entrada e envio do pedido ao WhatsApp correspondente.
- Painel administrativo com login em `pages/admin.html`, para gerenciar produtos, categorias e os telefones das duas unidades.
- Cloudflare Worker para API/autenticação, D1 para os dados e R2 para fotos.

## Unidades e telefones

Hauer e Água Verde compartilham todos os produtos e preços. Os telefones são independentes e editados no painel, na seção **Unidades e WhatsApp**. Digitar um número local de 10 ou 11 dígitos acrescenta o código `55` automaticamente. A migração cadastra o WhatsApp já conhecido do Hauer; o WhatsApp de Água Verde fica vazio até ser informado no painel. Enquanto estiver vazio, pedidos dessa unidade não podem ser enviados.

Configure o link de cardápio no Linktree de cada unidade assim:

- Hauer: `https://cleia.camutze.com/pages/cardapio.html?unidade=hauer`
- Água Verde: `https://cleia.camutze.com/pages/cardapio.html?unidade=agua-verde`

O parâmetro identifica somente uma das unidades configuradas; o número vem da configuração do painel, não de um número arbitrário na URL.

## Importação do catálogo inicial

No primeiro login, o painel importa os produtos e categorias padrão do site uma única vez. A importação é aditiva e ignora categorias/produtos já existentes, sem substituir dados editados. A migração `0002` remove somente o produto de teste “BOLO DA CLEIDE” e a categoria de teste “pamonha”, cria as duas unidades e prepara o marcador de importação.

## Cloudflare

O Worker `link-tree-cleia` serve o site e a API; o deploy acompanha `main`. D1 guarda o catálogo e as unidades, e R2 guarda as fotos. Os segredos `ADMIN_USERNAME`, `ADMIN_PASSWORD` e `SESSION_SECRET` devem existir nas configurações secretas do Worker; não os salve neste repositório.

Antes de publicar as mudanças do Worker, aplique as migrations no D1 remoto:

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
index.html                         # Redireciona para o cardápio
pages/cardapio.html                # Cardápio público
pages/admin.html                   # Painel administrativo
script/cardapio.js                 # Interface, catálogo local de fallback e pedidos
script/admin.js                    # Login e operações administrativas
cloudflare/worker.mjs              # API do Worker
cloudflare/migrations/             # Esquema D1 e alterações incrementais
tests/cloudflare-worker.test.mjs   # Testes da API
```
