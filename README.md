# La Bolaria · Linktree e cardápio

Nenhuma loja ou slug vem pré-cadastrado. A raiz (`/`) mostra botões grandes para as lojas cadastradas; crie cada loja pelo painel e escolha o endereço, por exemplo `/sao-jose`. Todas as páginas usam o mesmo template e compartilham o catálogo do cardápio.

## Funcionalidades

- Linktree com cardápio, localização, WhatsApp, Instagram, Facebook, 99, iFood e Yooga por loja.
- Botões personalizados por loja, com nome, endereço HTTPS, ícone e ordenação.
- Catálogo compartilhado de categorias e produtos, com preço, foto e disponibilidade.
- Busca, filtros e sacola de pedidos.
- Identificação da loja pelo link de entrada e envio do pedido ao WhatsApp correspondente, sem seletor.
- Página inicial com botões grandes que levam às lojas existentes; não exibe links de loja inexistentes.
- Painel administrativo com login em `pages/admin.html`, para criar lojas, gerenciar produtos e links, e exportar ou importar o banco.
- O painel aceita somente uma conta Google autorizada, vinculada permanentemente ao D1. A recuperação da conta é feita pela própria Conta Google.
- Cloudflare Worker para API/autenticação, D1 para os dados e R2 para fotos.

## Unidades e links

Todas as lojas compartilham produtos e preços. WhatsApp, localização, Instagram, Facebook, 99, iFood e Yooga são editados individualmente por loja no painel. Também é possível adicionar até 20 botões personalizados por loja, escolher um ícone, alterar a ordem e removê-los. Ao criar uma loja, o painel sugere um slug a partir do nome; ele pode ser ajustado e não pode duplicar outro endereço. Lojas ainda não criadas retornam 404. O rodapé permite acessar as outras lojas, mostra a assinatura Camutze e o acesso ao painel. Números locais de 10 ou 11 dígitos recebem o código `55` automaticamente; os demais links precisam usar HTTPS. Botões sem link cadastrado não são mostrados no Linktree.

## Backup do banco

Na seção **Backup do banco de dados** do painel, a exportação gera um ZIP com `backup.json` e as fotos do R2, limitado a 150 MB. A importação envia o ZIP em partes de 25 MB para respeitar o limite de requisição do Cloudflare, substitui lojas, links, categorias e produtos, restaura as fotos e pede confirmação; as tentativas de login são limpas. Partes temporárias são removidas ao concluir/cancelar e as abandonadas expiram em 24 horas, sendo removidas na próxima importação. JSONs antigos de até 20 MB continuam aceitos, mas não contêm fotos.

O link do cardápio gerado por cada loja informa seu identificador interno, sem exibir um seletor.

## Cadastro do catálogo

Categorias e produtos são cadastrados manualmente pelo painel. Todo produto precisa ter um preço; `R$ 0,00` é válido para itens gratuitos. Itens sem preço não são publicados no cardápio. Os preços são compartilhados entre as lojas, e o pedido exibe e envia o subtotal calculado.

## Login do administrador com Google

O painel não tem login por senha: somente uma Conta Google verificada e previamente autorizada pode entrar. O primeiro login dessa conta grava o identificador imutável `sub` em `admin_google_account`; qualquer outra conta é recusada, mesmo que tente usar o endereço de e-mail autorizado. A sessão do painel dura 12 horas.

1. No Google Cloud Console, crie um OAuth Client ID do tipo **Web application** e adicione as origens do painel em **Authorized JavaScript origins** (por exemplo, `https://cleia.camutze.com`; acrescente `http://127.0.0.1:8787` para desenvolvimento local).
2. Configure `GOOGLE_CLIENT_ID` e `ADMIN_GOOGLE_EMAIL` em `[vars]` no `wrangler.toml` e publique. Não use apenas o painel da Cloudflare: o próximo `wrangler deploy` apagaria as variáveis. `ADMIN_GOOGLE_EMAIL` deve ser o e-mail exato da única conta autorizada.
3. Configure `SESSION_SECRET` como secret forte de pelo menos 32 caracteres:

   ```bash
   npx wrangler secret put SESSION_SECRET
   ```

4. Aplique a migration 0008 antes de publicar:

   ```bash
   npm run db:migrate:remote
   ```

O Worker valida a assinatura do token Google, o público (client ID), o emissor, a expiração e o e-mail verificado antes de vincular a conta. Não é necessário Gmail API, senha de app, senha temporária de administrador nem envio de e-mail de recuperação.

Se a conta Google for perdida e substituída, atualize `ADMIN_GOOGLE_EMAIL` e limpe **somente o vínculo** no D1 remoto:

```bash
npx wrangler d1 execute la-bolaria-cardapio --remote --command "DELETE FROM admin_google_account;"
```

Depois, a nova conta autorizada pode fazer o primeiro login e será vinculada. Isso não apaga lojas, produtos nem fotos e não exige redeploy. Proteja o acesso à conta Cloudflare, pois quem pode limpar essa linha pode transferir o vínculo.

## Usar outro domínio

O Worker serve tanto o site quanto a API. Para usar um domínio próprio:

1. Adicione o domínio à zona DNS da sua conta Cloudflare.
2. No Cloudflare, abra **Workers & Pages → link-tree-cleia → Settings → Domains & Routes → Add Custom Domain** e associe o domínio ao Worker. Aguarde o DNS e o HTTPS ficarem ativos.
3. Atualize `ALLOWED_ORIGINS` em `wrangler.toml` e nas variáveis do Worker publicado para conter a origem exata do site, com `https://` e sem barra final. Se o painel/cardápio for hospedado em outro domínio, inclua também essa origem.
4. `script/config.js` usa automaticamente a origem atual, então não precisa ser alterado quando site e Worker usam o mesmo domínio personalizado.
5. Publique o Worker e teste `/`, uma loja (`/<slug>`), `/pages/admin.html` e `/api/menu`. Se houver migration pendente, aplique-a ao banco correto antes da publicação.

Mantenha o domínio associado ao Worker, não apenas a uma hospedagem estática: a API, o login e o roteamento dos slugs precisam continuar sendo servidos pelo Worker. Inclua a origem do painel nas origens JavaScript autorizadas no OAuth Client do Google.

## Cloudflare

O Worker `link-tree-cleia` serve o site e a API; D1 guarda o catálogo, lojas e vínculo da conta Google; R2 guarda as fotos. O push para `main` não publica automaticamente o Worker: após validar as mudanças, publique com `npm run deploy:worker`. A migration `0005` remove as lojas iniciais; `0006` adiciona os botões personalizados por loja; `0007` é legado de autenticação por senha; `0008` adiciona o vínculo de administrador Google único.

Quando houver migrations novas, aplique-as ao D1 remoto antes de publicar:

```bash
npm run db:migrate:remote
```

Para publicar manualmente:

```bash
npm run deploy:worker
```

O painel aceita fotos JPG, PNG e WebP de até 5 MB e converte-as para WebP no navegador antes do envio; o arquivo original não é armazenado. Configure as origens permitidas em `ALLOWED_ORIGINS` no `wrangler.toml`. `SESSION_SECRET` deve ser configurado como secret no Cloudflare; `GOOGLE_CLIENT_ID` e `ADMIN_GOOGLE_EMAIL` são variáveis do Worker.

## Desenvolvimento

```bash
npm test
```

Estrutura principal:

```text
index.html                         # Redireciona para a seleção de lojas
linktree.html                      # Layout reutilizável dos Linktrees
pages/cardapio.html                # Cardápio público
pages/admin.html                   # Painel administrativo
pages/stores.html                  # Seletor de lojas da página inicial
script/links.js                    # Links carregados para a unidade da página
script/cardapio.js                 # Interface, catálogo local de fallback e pedidos
script/stores.js                   # Carrega e renderiza as lojas cadastradas
script/admin.js                    # Login, segurança de conta e operações administrativas
cloudflare/worker.mjs              # API do Worker
cloudflare/migrations/             # Esquema D1 e alterações incrementais, incluindo lojas vazias
tests/cloudflare-worker.test.mjs   # Testes da API
```
