# Handoff · 11/12/2026

## Concluído nesta sessão

O fluxo local de pedidos foi adaptado para não depender de APIs pagas do Google Maps:

- Origem da loja configurada manualmente no painel; endereço de entrega digitado pelo cliente.
- Endereço exigido somente para entrega; telefone opcional em pedidos imediatos.
- Worker valida e salva o pedido pendente, recalcula o subtotal e gera link de rota de carro no Google Maps.
- Mensagem WhatsApp informa frete “a combinar” e pede conferência humana para rotas acima de 7 km. Não mede distância nem rejeita pedidos automaticamente.
- Revisados migration 0009, backup/importação, versões dos scripts e documentação.

Validação local: `npm test` (44 testes), `node --check`, migrations 0001–0009 em SQLite em memória e `git diff --check` passaram.

## Não feito

- Migration 0009 não foi aplicada ao D1 remoto e o Worker não foi publicado. Aguardar confirmação explícita do usuário antes de executar qualquer um.
- Sem faturamento/chaves pagas de Maps. O atendimento administrativo de pedidos pendentes, aprovação humana no painel, PDF térmico, agendamento, pagamento e Google Agenda ainda são etapas futuras.
- Nenhuma mensagem do WhatsApp é enviada automaticamente; o cliente deve revisar e enviar a mensagem preparada.

## Próximo passo

Após confirmação, revisar conta/banco alvo, aplicar somente a migration 0009 e publicar/verificar o Worker. Em seguida, implementar a aba de pedidos pendentes e as ações autenticadas de aprovação/rejeição; consultar [AGENTS.md](./AGENTS.md) e [README.md](./README.md).

Arquivos principais: [cloudflare/worker.mjs](./cloudflare/worker.mjs), [cloudflare/migrations/0009_orders_and_delivery.sql](./cloudflare/migrations/0009_orders_and_delivery.sql), [script/cardapio.js](./script/cardapio.js), [script/admin.js](./script/admin.js).
