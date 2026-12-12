# La Bolaria · Linktree e cardápio

## Produto

Cada loja é criada no painel e acessada pelo slug escolhido (`/<slug>`). A raiz lista somente lojas existentes; não há lojas padrão. Todas compartilham o catálogo, enquanto WhatsApp, localização, Instagram, Facebook, 99, iFood, Yooga e botões personalizados são configurados por loja. O Linktree usa um único template e passa a loja escolhida ao cardápio, sem seletor adicional.

O painel gerencia lojas, catálogo e disponibilidade. O cardápio é carregado somente do cadastro (`/api/menu`) e inclui busca, filtros, fotos, sacola e subtotal; produtos sem foto mostram o ícone e a cor da categoria. Produtos podem ter até 10 tamanhos (ex.: Baby, Médio, Grande), cada um com preço e disponibilidade; o cliente escolhe o tamanho no card antes de adicionar. Botões públicos sem URL ficam ocultos.

## Pedidos e entrega

- O cliente escolhe retirada ou entrega. Para entrega, informa o endereço em texto livre; a loja cadastra manualmente a origem no painel.
- O pedido é salvo como pendente e o subtotal é recalculado no Worker. A mensagem inicial para WhatsApp inclui endereço, frete “a combinar” e link de rota de carro no Google Maps.
- A referência de 7 km é apenas orientação para conferência humana: não há cálculo de distância nem rejeição automática. Maps URLs não precisam de API key.
- Telefone é opcional em pedidos imediatos. Agendamento e a obrigatoriedade condicional do telefone ainda não foram implementados.
- O cliente precisa revisar e enviar a mensagem inicial; o navegador não consegue confirmar o envio.
- A tela administrativa de pendentes/histórico permite aprovar, rejeitar ou cancelar por ação humana autenticada. Na aprovação de entrega, o painel exige registrar o frete combinado em reais (inclusive R$ 0,00); para retirada não há frete. A confirmação fica preparada para revisão e envio manual, nunca é enviada automaticamente.
- Pedido aprovado pode gerar um PDF térmico de 80 mm com link assinado válido por 7 dias (sem armazenamento extra). Cancelar o pedido invalida o link.
- Agendamento, pagamento e Google Agenda continuam como etapas futuras (veja o plano em [AGENTS.md](./AGENTS.md)).

**Não configure faturamento nem chaves de Maps.** As migrations `0009_orders_and_delivery.sql` e `0010_order_decisions.sql` foram aplicadas ao D1 remoto; o fluxo público e o painel administrativo de pedidos estão publicados. Novas migrations remotas e publicações exigem confirmação explícita do banco e do impacto.

## Painel, login e segurança

O painel aceita uma única Conta Google verificada. `ADMIN_GOOGLE_EMAIL` autoriza o primeiro vínculo; o `sub` é salvo uma vez em `admin_google_account`. A sessão dura 12 horas; recuperação é feita pela Conta Google. Não há senha local.

Configure `GOOGLE_CLIENT_ID` e `ADMIN_GOOGLE_EMAIL` em `[vars]` no `wrangler.toml`, e `SESSION_SECRET` como secret forte do Worker (mínimo 32 caracteres). Não configure as variáveis apenas pelo painel Cloudflare: `wrangler deploy` substitui os valores pelos do arquivo. Nunca registre secrets no repositório. O Worker valida os tokens com as chaves públicas oficiais do Google.

## Banco, fotos e backups

D1 contém catálogo, lojas, configurações e pedidos; R2 guarda fotos. As migrations 0001–0011 estão aplicadas no banco remoto (0011: tamanhos de produto). A 0007 é legado e suas tabelas devem permanecer.

O painel converte fotos JPG/PNG/WebP de até 5 MB para WebP antes do envio; o Worker armazena somente WebP. O ZIP de backup inclui `backup.json` e imagens, com limite de 150 MB (JSON até 20 MB). Importar substitui os dados cobertos e restaura fotos; ZIPs são enviados em partes de 25 MB, removidas ao concluir/cancelar ou após 24 horas. Backups incluem dados pessoais de pedidos; mantenha-os protegidos. JSONs antigos sem imagens continuam aceitos.

## Desenvolvimento e publicação

```bash
npm test
npm run deploy:worker
```

Testes usam `node --test`. `npm run deploy:worker` só publica com a árvore git limpa: faça commit e push antes. `npm run db:migrate:remote` aplica migrations remotas: use somente quando houver migration pendente e após confirmar conta, banco e impacto. Um push para `main` não publica o Worker.

O Worker `link-tree-cleia` usa o domínio `https://cleia.camutze.com`, D1 e R2 `la-bolaria-cardapio`; confira IDs e bindings em [wrangler.toml](./wrangler.toml). Para outro domínio, adicione a zona e o Custom Domain na Cloudflare, atualize `ALLOWED_ORIGINS` no arquivo e no Worker, autorize a origem no OAuth e teste `/`, `/<slug>`, `/pages/admin` e `/api/menu`. Mantenha o domínio atual ativo durante a transição.

## Arquivos principais

- [cloudflare/worker.mjs](./cloudflare/worker.mjs) — API, autenticação e backups.
- [cloudflare/order-receipt.mjs](./cloudflare/order-receipt.mjs) — PDF térmico dos pedidos aprovados.
- [cloudflare/migrations/](./cloudflare/migrations/) — schema D1.
- [pages/stores.html](./pages/stores.html), [script/stores.js](./script/stores.js) — raiz e seletor de lojas.
- [linktree.html](./linktree.html), [script/links.js](./script/links.js) — template público e links.
- [pages/cardapio.html](./pages/cardapio.html), [script/cardapio.js](./script/cardapio.js) — cardápio e pedidos.
- [pages/admin.html](./pages/admin.html), [script/admin.js](./script/admin.js) — painel.
- [tests/cloudflare-worker.test.mjs](./tests/cloudflare-worker.test.mjs) — testes do Worker.
