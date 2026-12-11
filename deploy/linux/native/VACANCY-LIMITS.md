# Limites de publicação e interesse

O PostgreSQL guarda uma linha por conta e ação em `vacancy_action_limits`. A identidade vem da sessão da Server Action. Na mesma transação, um `INSERT … ON CONFLICT DO UPDATE` reserva a cota antes da gravação. Quando a publicação, o interesse ou o aviso da candidatura falha, o banco reverte a reserva. Uma falha na tabela de controle impede a gravação e o formulário informa como tentar de novo.

| Ação | Limite provisório | Janela | Variáveis de ambiente |
| --- | ---: | ---: | --- |
| Publicar vaga | 5 | 600 segundos | `VACANCY_PUBLISH_RATE_LIMIT`, `VACANCY_PUBLISH_WINDOW_SECONDS` |
| Demonstrar interesse | 20 | 60 segundos | `VACANCY_INTEREST_RATE_LIMIT`, `VACANCY_INTEREST_WINDOW_SECONDS` |

A primeira gravação inicia a janela pelo relógio do banco. A expiração é inclusiva, e a próxima gravação abre outra janela com contador 1. Duas janelas consecutivas admitem uma rajada na virada. Contas e ações têm cotas independentes. Validações recusadas, duplicata de interesse ativo e transações revertidas ficam fora da contagem. Retirar interesse ou cancelar vaga não devolve cota, e reenviar um interesse retirado conta como nova gravação. Há no máximo duas linhas por conta, removidas em cascata quando a conta é apagada. O controle guarda só o identificador interno, a ação, a expiração e o contador. Os erros exibidos omitem esses dados.

Configure os parâmetros no arquivo de ambiente do serviço. Valor ausente ou vazio usa o padrão acima. Os valores aceitos são inteiros positivos até 1.000 ações e 86.400 segundos. Configuração inválida impede a gravação e apresenta a mensagem de indisponibilidade. Reinicie o serviço ao ajustar o ambiente. A nova duração começa a valer em janelas novas. Revise os números e o comportamento de rajada antes da abertura ao público. São valores técnicos para verificação e piloto.

## Aplicação e rollback

1. Faça o backup conforme o runbook. Com o serviço antigo parado, aplique `npm run db:migrate` pela unidade de migração, confira a entrada `0017` e a tabela `vacancy_action_limits`, e suba o pacote novo no ambiente escolhido.
2. Em base isolada e com contas fictícias, configure cotas de teste 2 e 3. Confira publicação e interesse dentro do limite, mensagem de excesso, isolamento por conta e retomada após expirar. Valide a versão PostgreSQL 16 no AL2023. Os verificadores do checkout estão fora do pacote.
3. Para voltar ao pacote anterior, mantenha a tabela aditiva e o registro da migração. A aplicação anterior ignora a tabela. Em caso de rollback, restrinja publicação e interesse no ingresso até voltar a uma versão com os limites. Evite usar a versão anterior para piloto de escrita aberto.
4. Se for indispensável voltar também o esquema, restaure o backup prévio em base isolada, confira e planeje a troca conforme o runbook. Excluir a tabela com a versão nova em execução bloqueia as duas gravações. Deixar a tabela facilita subir de novo sem perder contadores em vigor.
