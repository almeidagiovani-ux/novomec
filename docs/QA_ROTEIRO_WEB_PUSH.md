# QA manual — Web Push por dispositivo

Estado em 11/12/2026: código local preparado; configuração e entrega real desativadas. WALL-E não deve ativar uma chave nem chamar um provedor nesta rodada. Este roteiro fica para quando Giovani aprovar e configurar, fora do repositório, ambiente de produção e VAPID.

## Prévia comum, sem configuração

1. Abra `http://127.0.0.1:3000/avisos` com uma sessão fictícia autorizada.
2. Confirme o aviso de que Push está desligado nesta prévia e que a caixa interna permanece utilizável.
3. Confira que carregar a página não chama `Notification.requestPermission()` e não tenta criar inscrição.
4. No HTTP, confirme que o POST sem sessão retorna 401 e uma origem diferente recebe 403.

## Quando houver configuração aprovada

Não cole nem envie chaves por chat, issue ou captura. O responsável configura no ambiente de produção `WEB_PUSH_ENABLED=true`, `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY`, `WEB_PUSH_SUBJECT` e `WEB_PUSH_SUBSCRIPTION_ENCRYPTION_KEY` como segredos apropriados. O serviço exige `NODE_ENV=production`; chaves VAPID e chave de cifragem não devem ser reutilizadas entre ambientes. O endpoint público VAPID só é entregue à sessão autenticada quando toda a configuração passa pelas validações.

1. Em navegador/dispositivo compatível, entre como uma conta fictícia isolada e abra `/avisos`. Observe suporte, estado ativo/desativado e foco visível.
2. Sem clicar em “Ativar neste dispositivo”, confirme que o navegador não pediu permissão. Clique e aceite; confirme que a preferência aparece ativa neste dispositivo.
3. Faça uma ação fictícia que gere aviso interno para a conta. O push recebido deve exibir somente “Freela Limeira” e “Você tem um novo aviso. Abra o app para conferir.”, sem texto/ID/dados da ação.
4. Clique na notificação. Deve abrir somente `/avisos`, exigindo a sessão normal para ver conteúdo.
5. Clique “Desativar neste dispositivo”; confirme revogação no navegador e no servidor. Entregas pendentes desse dispositivo são expiradas; a caixa interna continua intacta.
6. Repita com permissão recusada, sem suporte e em dois dispositivos. A recusa não deve ser substituída por nova solicitação automática. A revogação em um dispositivo não deve revogar os demais.
7. Revise logs: não podem conter URL/endpoint, chaves, payload, texto de aviso, e-mail, telefone, endereço ou IDs privados. Verifique Cache Storage; Push não muda a allowlist de ativos públicos.

## Limites desta implementação local

- Nenhuma configuração VAPID/encryption key foi criada ou instalada; a prévia comum permanece desativada.
- Nenhuma permissão, inscrição, entrega ou chamada real a provedor foi executada. O teste automatizado usa transporte fake, `push.test.invalid` e doubles do service worker.
- O dispatcher `npm run web-push:dispatch` é deliberado e só inicia com configuração completa em produção. Não o execute na revisão local.
- Eventos existentes de candidatura, conversa/mensagem e compromisso alimentam a fila quando ela está habilitada. Avaliações ainda não existem e não geram Push.
- Janela de entrega de 24 horas, três tentativas e atrasos de 1 e 5 minutos são limites técnicos iniciais para evitar aviso vencido e repetição ilimitada; precisam ser confirmados antes de um piloto real.
- Revogar cancela também itens ainda na fila. Se uma solicitação já estiver em trânsito para o provedor no instante da revogação, a aplicação não consegue recolhê-la; o dispatcher revalida inscrição e estado do aviso imediatamente antes do envio para reduzir essa janela.
