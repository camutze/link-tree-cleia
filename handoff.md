# Handoff · 12/12/2026

## Produção

- Worker `link-tree-cleia` publicado em `https://cleia.camutze.com`.
- Migrations 0001–0010 aplicadas ao D1 remoto. O fluxo público e o painel administrativo de pedidos estão publicados.
- Não crie lojas de teste em produção. Não aplique migrations nem publique sem autorização explícita.

## Implementado e publicado nesta etapa

- Lista autenticada limitada a 100 pedidos por vez; pendentes aparecem do mais antigo para o mais novo e o histórico do mais recente para o mais antigo.
- Aprovação, rejeição e cancelamento com confirmação humana, transições atômicas e sem reabrir pedidos encerrados.
- Aprovação de entrega exige registrar o frete combinado; R$ 0,00 é válido. Pedidos para retirada não aceitam frete.
- A mensagem de aprovação fica pronta no histórico para copiar ou revisar no WhatsApp. Nada é enviado automaticamente; o telefone do cliente continua opcional.
- Migration `0010_order_decisions.sql` persiste frete e horário da última mudança de status. Importação de backups antigos preenche esse horário com a criação do pedido.

## Validação

- `npm test`: 49 testes passaram.
- `node --check cloudflare/worker.mjs` e `node --check script/admin.js` passaram.
- Migrations 0001–0010 aplicadas em SQLite em memória.
- Migration 0010 aplicada e Worker/painel publicados.

## Próximas etapas

1. Gerar PDF térmico compacto de 80 mm para pedido aprovado, com link protegido que expira em 7 dias.
2. Definir regras de agendamento; telefone obrigatório nesse fluxo. Pagamento não aprova pedidos automaticamente.
3. Google Agenda apenas para pedidos agendados e aprovados manualmente; exige OAuth separado e refresh token protegido.
4. Domínio próprio permanece bloqueado até a compra do domínio.

Arquivos principais: [cloudflare/worker.mjs](./cloudflare/worker.mjs), [cloudflare/migrations/0010_order_decisions.sql](./cloudflare/migrations/0010_order_decisions.sql), [pages/admin.html](./pages/admin.html), [script/admin.js](./script/admin.js), [tests/cloudflare-worker.test.mjs](./tests/cloudflare-worker.test.mjs), [tests/admin-ui.test.mjs](./tests/admin-ui.test.mjs).
