# QA local — consentimento contextual de telefone

O roteiro usa exclusivamente PostgreSQL fictício local `novomec_demo`, as contas Rui/Bistrô Estação e Lia, e o sentinela impossível com DDD 00. Esse valor nunca é um número de telefone real ou roteável. Não use telefone pessoal nem credenciais reais.

## Prévia e fixture

- Prévia local: [`http://127.0.0.1:3000`](http://127.0.0.1:3000), sem chave do Maps.
- Confirme apenas a presença de `CONTACT_PHONE_ENCRYPTION_KEY` e `PHONE_CONSENT_TEST_MODE=true` no `.env.local`; nunca mostre nem copie o valor da chave. `.env.local` está ignorado pelo Git.
- Rode `npm run fixture:contact-phone -- seed`. O comando imprime a rota e IDs fictícios de uma conversa aceita e um compromisso confirmado. Não há telefone previamente autorizado e a vaga não possui endereço preciso.
- Abra duas sessões demo independentes em `/dev/demo`: uma como contratante e outra como trabalhador. Use `/conversas/{ID-DA-CONVERSA}` e `/compromissos`.

## Revisão manual WALL-E

1. Em cada contexto, confira que a pessoa titular vê somente a própria máscara e que o checkbox começa desligado se ainda não autorizou naquele contexto. A conversa aceita e o compromisso confirmado são controles separados.
2. Informe apenas o sentinela fictício `00000000000`, marque o consentimento e salve. O titular deve receber estado de sucesso; a contraparte vê o valor sintético só no mesmo contexto autenticado. Nenhum número deve aparecer em busca, lista, página pública, URL, aviso ou histórico de mensagem.
3. Repita com o checkbox desmarcado. A contraparte deixa de ver o contato em novas consultas. Faça também no outro contexto para verificar que consentimento não “vaza” de conversa para compromisso ou vice-versa.
4. Use ponteiro/toque em toda a superfície do rótulo do checkbox; tabule até ele e alterne com Espaço. Confirme foco visível. A autorização explícita não pode ser ativada por padrão.
5. Se possível, altere para o segundo sentinela local `00000000001`. O consentimento anterior deve ser revogado; compartilhe novamente em um único contexto para confirmar que o outro contexto continua oculto.
6. Para bloqueio, use uma fixture separada: o bloqueio remove a exibição e a conversa deixa de enviar mensagens. Não há ação para desbloquear nesta etapa.
7. Não espere código de verificação, ligação, envio de WhatsApp ou regra automática quando o compromisso atingir o horário final. O número é uma declaração não verificada nesta versão; regra pós-início e disputa ainda não foram decididas.

## Limpeza estrita

Após a revisão, rode `npm run fixture:contact-phone -- clean`. O comando remove somente a vaga marcada com o título desta fixture, seus registros dependentes e eventual bloqueio QA cuja origem seja a conversa exata da fixture e cuja dupla sejam Rui/Lia. Só remove o contato cifrado se ele for um dos sentinelas impossíveis e não restar qualquer histórico de consentimento para aquele titular. Contas demo, outras vagas, outros contatos, outros bloqueios e dados alheios são preservados.

## Evidência sem navegador

`npm run verify:contact-phone` executa GETs e POSTs das rotas/Server Actions reais no loopback e consulta PostgreSQL local fictício. Verifica autorização do titular, contraparte e terceiros; contexto elegível versus solicitação/proposta pendente; armazenamento cifrado; exibição após consentir; revogação, alteração do contato, bloqueio e cancelamento; ausência em páginas públicas/listagens e URLs. Testes de unidade cobrem cifra aleatória, máscara, sentinela de demo e política de foco/rascunho. Interação de ponteiro/toque, visual e teclado real ficam para o WALL-E; esta rodada não abre navegador.
