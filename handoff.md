# Handoff: login administrativo exclusivo com Google

## Objetivo

Permitir que somente uma conta Google autorizada acesse o painel. No primeiro login válido, o Worker grava o `sub` imutável dessa conta no D1 e rejeita qualquer outra conta. Não há login local por senha nem redefinição de senha pelo aplicativo; a recuperação da conta é feita pela Conta Google.

## Estado atual

- Implementação local concluída; `npm test` passou (27 testes) e `npm run deploy:worker -- --dry-run` compilou sem publicar.
- Migration `0008_single_google_admin.sql` aplicada ao D1 remoto. A tabela `admin_google_account` existe e está vazia; migrations 0001–0008 estão aplicadas.
- A limpeza de produção autorizada anteriormente foi concluída sem backup: lojas, catálogo e a única imagem de produto foram removidos. Os secrets administrativos existentes foram preservados.
- O código de login Google ainda precisa ser commitado/enviado e publicado. O Worker de produção continua na versão anterior até o deploy.
- O Client ID Google e o e-mail único autorizado ainda não estão configurados como variáveis do Worker. Sem eles, o novo Worker não habilita o botão de login.
- `SESSION_SECRET` precisa permanecer configurado. `ADMIN_PASSWORD` e `ADMIN_USERNAME` existem no ambiente antigo, mas não são usados pelo novo código; remova-os depois que o novo Worker estiver publicado.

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
- A validação visual no navegador local não foi possível porque `127.0.0.1:8787` recusou conexão (servidor local não estava rodando). A interface foi verificada por teste automatizado, mas ainda precisa de validação visual após configurar o Google.

## Próximos passos

1. Criar no Google Cloud Console um OAuth Client ID do tipo **Web application** e incluir as origens JavaScript usadas pelo painel, especialmente `https://cleia.camutze.com` e, para desenvolvimento local, `http://127.0.0.1:8787`.
2. No Cloudflare, configurar `GOOGLE_CLIENT_ID` e `ADMIN_GOOGLE_EMAIL` como variáveis do Worker. Não enviar credenciais privadas pelo chat. Manter `SESSION_SECRET` como secret forte.
3. Commitar e enviar as alterações locais para `main`. A migration 0008 já está aplicada; não reaplicá-la.
4. Publicar com `npm run deploy:worker` somente depois de configurar as duas variáveis e validar o botão de login. Confirmar que o D1 registra exatamente uma conta após o primeiro login e que outra conta é recusada.
5. Depois do deploy, remover os secrets antigos `ADMIN_PASSWORD` e `ADMIN_USERNAME`, que não são mais necessários.
6. Se a conta Google vinculada for perdida, não apague o D1 inteiro: atualize `ADMIN_GOOGLE_EMAIL`, execute `DELETE FROM admin_google_account;` no D1 remoto e faça login com a conta substituta. Isso preserva lojas e produtos; redeploy apenas se a alteração das variáveis não publicar uma nova versão do Worker.
