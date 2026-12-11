# QA local — conversas e mensagens internas

O recorte cobre solicitação/aceite/recusa/encerramento da conversa e texto simples depois do aceite. A conversa não substitui candidatura ou compromisso. Nenhum login Google real, telefone, WhatsApp, push, anexo, rich text ou serviço externo é usado.

## Prévia e fixture

- Prévia local persistente: [`http://127.0.0.1:3000`](http://127.0.0.1:3000), banco fictício `novomec_demo`, sem chave do Maps.
- Prepare uma diária, candidatura e conversa já aceita com `npm run fixture:conversations -- seed`. O comando imprime ID da candidatura, publicação e conversa.
- Use duas sessões demo independentes em `/dev/demo`: **Entrar como contratante** (Rui/Bistrô Estação) e **Entrar como trabalhador** (Lia). Nas duas, abra `/conversas/{ID-DA-CONVERSA}`; a lista geral fica em `/conversas`.
- A vaga e o perfil são fictícios, Garçom, Centro · Limeira, data futura, 18h–23h, R$ 180,00. Nenhum endereço preciso é configurado.
- Limpeza estrita da fixture: `npm run fixture:conversations -- clean`. Remove só a vaga de teste e registros dependentes, inclusive mensagens e bloqueio vinculados; não remove outras contas ou vagas.

## Revisão manual por WALL-E

1. Em 360 px e 1440 px, abra o mesmo ID nas duas sessões. Confirme que estado, candidatura e contraparte estão identificados; não há e-mail, telefone, endereço residencial ou WhatsApp. O detalhe tem um único landmark `main` vindo do layout.
2. Em Rui, envie uma frase fictícia curta. O feedback de sucesso deve ser anunciado e o foco volta ao campo vazio. Em Lia, atualize a conversa e confira autor, texto puro e data/hora. Após erro recuperável, o foco volta ao campo sem apagar o rascunho; atualizações externas não devem roubar foco.
3. Pelo teclado, tabule para o campo, digite e envie. Nenhum trecho como `<script>` deve executar ou virar formatação; o conteúdo é texto simples.
4. Encerre a conversa. O histórico continua visível e o formulário de envio desaparece. A candidatura e qualquer compromisso continuam nos mesmos estados.
5. O rótulo inteiro da confirmação de bloqueio deve alternar o checkbox ao toque/clique, e Espaço deve alterná-lo com foco visível. Em uma fixture nova, se quiser conferir o bloqueio, use o botão **Bloquear novas mensagens**, marque a confirmação explícita e envie. Ambas as partes passam a ver aviso de bloqueio e histórico anterior; nenhum novo envio é aceito. O bloqueio vale entre a dupla em conversas atuais/futuras. Não existe opção de desfazer nesta versão.
6. Use `/conversas` na conta autorizada: cartões ordenados por atividade, estado, candidatura, função, outra parte e acesso direto. A caixa de entrada vazia explica como uma conversa passa a existir.
7. A fixture inicia já aceita para revisão do chat. O teste automatizado continua cobrindo pedido, contraparte respondente, recusa, encerramento, duplicatas e concorrência.

## Evidência automatizada sem navegador

`npm run verify:conversations` usa sessões fictícias no `novomec_demo`, GETs e POSTs HTTP das rotas/Server Actions tradicionais da prévia e integração direta ao serviço de mensagens com PostgreSQL. Verifica: autorização e rejeição de terceiros; envio somente após aceite; mensagem vazia e >2.000 caracteres; texto com sinais de HTML escapado; histórico por cursor sem sobreposição e página máxima de 30; cursor malformado; teto de 20 envios por participante/conversa/60 segundos; bloqueio com confirmação via Server Action e sem persistir tentativa negada; sem envio após bloqueio, recusa ou encerramento; inbox limitada e privada; preservação da candidatura/compromisso e limpeza no `finally`. O envio pela ação hidratada do cliente ainda depende de reteste manual pelo WALL-E; esta rodada não abre browser. O script e a aplicação não escrevem conteúdo da mensagem em `console` ou em eventos de auditoria.

Esta automação não valida aparência, teclado real, foco do browser, responsividade visual ou estabilidade da prévia enquanto o WALL-E a usa. Faça essa revisão no navegador; não é executada pelo agente nesta rodada.
