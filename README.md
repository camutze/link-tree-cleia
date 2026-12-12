# La Bolaria · Linktree e cardápio

## Produto

Cada loja é criada no painel e acessada pelo slug escolhido (`/<slug>`). A raiz lista somente lojas existentes; não há lojas padrão. Todas compartilham o catálogo, enquanto WhatsApp, localização, Instagram, Facebook, 99, iFood, Yooga e botões personalizados são configurados por loja. O Linktree usa um único template e passa a loja escolhida ao cardápio, sem seletor adicional.

O painel gerencia lojas, catálogo e disponibilidade. O cardápio é carregado somente do cadastro (`/api/menu`) e inclui busca, filtros, fotos, sacola e subtotal; produtos sem foto mostram o ícone e a cor da categoria. Produtos podem ter até 10 tamanhos (ex.: Baby, Médio, Grande), cada um com preço e disponibilidade; o cliente escolhe o tamanho no card antes de adicionar. Botões públicos sem URL ficam ocultos.

## Pedidos e entrega

- O cliente escolhe entre dois botões, Retirar na loja ou Entrega; Entrega mostra o campo de endereço (texto livre). As duas opções aparecem sempre. A origem da loja, cadastrada no painel, é opcional: sem ela, o link de rota parte da localização de quem abrir o link.
- O pedido é salvo como pendente e o subtotal é recalculado no Worker. A mensagem inicial para WhatsApp inclui endereço, frete “a combinar”, link de rota de carro no Google Maps e o link “Para a loja aprovar”, que só funciona com o login Google da loja.
- A referência de 7 km é apenas orientação para conferência humana: não há cálculo de distância nem rejeição automática. Maps URLs não precisam de API key.
- Telefone é opcional em pedidos imediatos. Agendamento e a obrigatoriedade condicional do telefone ainda não foram implementados.
- O cliente precisa revisar e enviar a mensagem inicial; o navegador não consegue confirmar o envio.
- A tela administrativa de pendentes/histórico permite aprovar, rejeitar ou cancelar por ação humana autenticada. Na aprovação de entrega, o painel exige registrar o frete combinado em reais (inclusive R$ 0,00); para retirada não há frete. A confirmação fica preparada para revisão e envio manual, nunca é enviada automaticamente.
- Pedido aprovado pode gerar um PDF térmico de 80 mm com link assinado válido por 7 dias (sem armazenamento extra). Cancelar o pedido invalida o link. Pedidos de entrega trazem um QR code que abre a rota no Google Maps a partir de onde o motoboy estiver.
- Agendamento e Google Agenda continuam como etapas futuras; pagamento online está fora do escopo por enquanto (veja [TAREFAS.md](./TAREFAS.md)).

**Não configure faturamento nem chaves de Maps.** Enquanto o projeto não estiver em uso real, publicações e migrations remotas não precisam de confirmação (faça backup do D1 antes de migrations); veja o [AGENTS.md](./AGENTS.md).

## Painel, login e segurança

O painel aceita uma única Conta Google verificada. `ADMIN_GOOGLE_EMAIL` autoriza o primeiro vínculo; o `sub` é salvo uma vez em `admin_google_account`. A sessão dura 12 horas; recuperação é feita pela Conta Google. Não há senha local.

Configure `GOOGLE_CLIENT_ID` e `ADMIN_GOOGLE_EMAIL` em `[vars]` no `wrangler.toml`, e `SESSION_SECRET` como secret forte do Worker (mínimo 32 caracteres). Não configure as variáveis apenas pelo painel Cloudflare: `wrangler deploy` substitui os valores pelos do arquivo. Nunca registre secrets no repositório. O Worker valida os tokens com as chaves públicas oficiais do Google.

## Banco, fotos e backups

D1 contém catálogo, lojas, configurações e pedidos; R2 guarda fotos. As migrations 0001–0013 estão aplicadas no banco remoto (0011: tamanhos de produto; 0012: remoção das colunas e tabelas legadas; 0013: fechamento de caixa). Fechar o caixa baixa um CSV e depois apaga do banco os pedidos fechados.

O painel converte fotos JPG/PNG/WebP de até 5 MB para WebP antes do envio; o Worker armazena somente WebP. O ZIP de backup inclui `backup.json` e imagens, com limite de 150 MB (JSON até 20 MB). Importar substitui os dados cobertos e restaura fotos; ZIPs são enviados em partes de 25 MB, removidas ao concluir/cancelar ou após 24 horas. Backups incluem dados pessoais de pedidos; mantenha-os protegidos. JSONs antigos sem imagens continuam aceitos.

## Desenvolvimento e publicação

```bash
npm test
npm run deploy:worker
```

Testes usam `node --test`. `npm run deploy:worker` só publica com a árvore git limpa: faça commit e push antes. `npm run db:migrate:remote` aplica migrations remotas: use somente quando houver migration pendente e após confirmar conta, banco e impacto. Um push para `main` não publica o Worker.

O Worker `link-tree-cleia` usa o domínio `https://cleia.camutze.com`, D1 e R2 `la-bolaria-cardapio`; confira IDs e bindings em [wrangler.toml](./wrangler.toml). Para outro domínio, adicione a zona e o Custom Domain na Cloudflare, atualize `ALLOWED_ORIGINS` no arquivo e no Worker, autorize a origem no OAuth e teste `/`, `/<slug>`, `/pages/admin` e `/api/menu`. Mantenha o domínio atual ativo durante a transição.

## Arquivos principais

Mapa completo em [AGENTS.md](./AGENTS.md#arquivos-principais). Resumo: a API está em [cloudflare/](./cloudflare/) (um módulo por assunto, entrada em `worker.mjs`), as páginas em [pages/](./pages/) e [linktree.html](./linktree.html), os scripts em [script/](./script/) e os testes em [tests/](./tests/).
