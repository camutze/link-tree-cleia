# Handoff: login administrativo exclusivo com Google

## Objetivo

Permitir que somente uma conta Google autorizada acesse o painel. No primeiro login válido, o Worker grava o `sub` imutável dessa conta no D1 e rejeita qualquer outra conta. Não há login local por senha nem redefinição de senha pelo aplicativo; a recuperação da conta é feita pela Conta Google.

## Estado atual

- Implementação local concluída; `npm test` passou (27 testes) e `npm run deploy:worker -- --dry-run` compilou sem publicar.
- Migration `0008_single_google_admin.sql` aplicada ao D1 remoto. A tabela `admin_google_account` contém a conta Google vinculada; migrations 0001–0008 estão aplicadas.
- A limpeza de produção autorizada anteriormente foi concluída sem backup: lojas, catálogo e a única imagem de produto foram removidos. `SESSION_SECRET` foi preservado; os secrets legados de usuário e senha foram removidos após validar o login Google.
- O código de login Google foi enviado para `main`; o handoff e o estado operacional foram atualizados após validar a produção.
- O OAuth Client ID Web e a origem `https://cleia.camutze.com` foram configurados no Google Cloud. As variáveis de produção `GOOGLE_CLIENT_ID` e `ADMIN_GOOGLE_EMAIL` estão configuradas no Worker.
- `/api/auth/google/config` retorna 200; o login Google foi testado e o painel abriu em `https://cleia.camutze.com/pages/admin`. A conta autorizada já está vinculada no D1 por seu `sub`.
- Os secrets legados `ADMIN_PASSWORD` e `ADMIN_USERNAME` foram removidos após o teste bem-sucedido. `SESSION_SECRET` permanece configurado.
- A limpeza anterior deixou a lista pública sem lojas e o catálogo sem produtos. Acessar `/` abre a lista vazia; crie a primeira loja pelo painel.

## Arquivos envolvidos

- [cloudflare/worker.mjs](./cloudflare/worker.mjs) — valida tokens Google assinados, verifica emissor, audiência, expiração e e-mail, vincula uma conta e protege as rotas administrativas com sessão.
- [cloudflare/migrations/0008_single_google_admin.sql](./cloudflare/migrations/0008_single_google_admin.sql) — cria a tabela de vínculo único `admin_google_account`.
- [pages/admin.html](./pages/admin.html) — substitui os formulários de senha por “Entrar com Google”.
- [script/admin.js](./script/admin.js) — carrega Google Identity Services, envia o token ao Worker e administra a sessão.
- [tests/cloudflare-worker.test.mjs](./tests/cloudflare-worker.test.mjs) — cobre vínculo da primeira conta, rejeição de outra conta e validação de token.
- [tests/admin-ui.test.mjs](./tests/admin-ui.test.mjs) — confirma que a interface não expõe login nem recuperação por senha.
- [README.md](./README.md) e [AGENTS.md](./AGENTS.md) — documentam configuração e estado operacional.

## O que mudou

- A API valida a assinatura RS256 do ID token usando as chaves públicas oficiais do Google; não confia apenas no e-mail enviado pelo navegador.
- O login exige o e-mail configurado em `ADMIN_GOOGLE_EMAIL` e o Client ID configurado em `GOOGLE_CLIENT_ID`. O identificador Google (`sub`) é persistido uma única vez no D1.
- Sessões administrativas duram 12 horas e só são aceitas enquanto o `sub` da sessão coincide com o vínculo no D1.
- O painel apresenta somente o botão do Google. Rotas antigas de senha deixam de autenticar; rotas `/api/` desconhecidas respondem 404.
- O vínculo pode ser redefinido sem apagar o catálogo: atualize a conta autorizada e remova somente a linha de `admin_google_account`.

## O que deu errado e por quê

- A primeira abordagem tentou usar Gmail API para enviar e-mails, porque o pedido inicial era recuperação de senha por e-mail. A decisão foi esclarecida depois: o Google deve ser o método exclusivo de login administrativo. A implementação de envio foi descartada; nenhuma senha de app ou credencial Gmail foi usada pelo código.
- No primeiro teste da remoção do login antigo, `/api/auth/login` respondeu 200 porque uma rota desconhecida caía no binding de arquivos estáticos. O Worker agora devolve 404 JSON para rotas `/api/` não reconhecidas; os testes passaram depois da correção.
- A validação visual no navegador local não foi possível porque `127.0.0.1:8787` recusou conexão (servidor local não estava rodando). Na primeira visita à produção, o endpoint de configuração retornou 503 porque faltavam as variáveis do Worker; depois de configurá-las, o endpoint passou a retornar 200 e o login foi validado.
- A primeira tentativa de login logo após criar o cliente OAuth informou que a origem ainda não estava autorizada. Após recarregar a página, o login foi concluído com sucesso.

- Um deploy feito após configurar as variáveis pelo painel apagou `GOOGLE_CLIENT_ID` e `ADMIN_GOOGLE_EMAIL` (o `wrangler deploy` usa apenas `[vars]` do `wrangler.toml`), e o painel passou a mostrar “O login Google ainda não foi configurado”. As duas variáveis foram movidas para o `wrangler.toml` e o Worker foi republicado; `/api/auth/google/config` voltou a responder 200.

## Próximos passos

1. Acessar `https://cleia.camutze.com/pages/admin` e criar a primeira loja; a lista pública em `/` está vazia até haver uma loja cadastrada.
2. A sessão do painel dura 12 horas; depois, entrar novamente com a mesma conta Google autorizada.
3. A migration 0008 já está aplicada; não reaplicá-la.
4. Se a conta Google vinculada for perdida, não apague o D1 inteiro: atualize `ADMIN_GOOGLE_EMAIL`, execute `DELETE FROM admin_google_account;` no D1 remoto e faça login com a conta substituta. Isso preserva lojas e produtos; publique novamente apenas se a alteração das variáveis não atualizar o Worker.
