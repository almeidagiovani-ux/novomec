# Primeiro teste Google com uma conta autorizada

A lista é uma proteção do login no servidor. Mantenha separada a aprovação do piloto e a restrição de acesso na borda. O modo Testing do Google pode dispensar a lista de testadores para os escopos básicos de login. [Google Auth Platform — público do app](https://support.google.com/cloud/answer/15549945?hl=pt-BR)

## Ambiente do serviço dedicado

| Variável | Valor nesta etapa |
| --- | --- |
| `AUTH_URL` | `https://novomec.com.br`. Callback cadastrado no cliente Web em `https://novomec.com.br/api/auth/callback/google`. |
| `AUTH_SECRET` | Chave própria do serviço, estável entre reinícios. |
| `AUTH_GOOGLE_ID` e `AUTH_GOOGLE_SECRET` | Credenciais do cliente Web já aprovado, no arquivo protegido do serviço. |
| `AUTH_GOOGLE_ALLOWED_EMAILS` | Apenas o endereço exato da conta aprovada para este teste. O formato suporta entradas separadas por vírgula. |

O servidor remove espaços externos e compara sem distinguir maiúsculas. Pontos e sufixos com `+` continuam fazendo parte do endereço. Curingas, domínios sem endereço, itens vazios ou malformados desligam o Google em produção. O callback exige `email_verified` booleano verdadeiro e compara o endereço do perfil devolvido pelo Google, vinculado ao identificador da conta OAuth. A decisão acontece antes de gravar usuário, vínculo ou sessão. O login de desenvolvimento continua disponível com a configuração antiga quando a lista está vazia. Uma lista explícita válida restringe também o desenvolvimento. [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)

## Ordem de operação

1. Instale e valide a release com Google ainda desligado pelo [roteiro privado](FIRST-ACCESS.md). O primeiro `prepare` grava a configuração Google vazia; depois que os três valores forem preenchidos para uma origem HTTPS aprovada, o instalador continua aceitando atualizações e rollback (o preenchimento parcial é recusado). Depois desse aceite e da autorização do operador, configure o cliente e um único endereço no ambiente protegido do serviço dedicado. Guarde valores fora do pacote, da linha de comando e do chat. Reinicie apenas essa unidade.
2. Em sessão limpa de uma conta Google autorizada, selecione o modo, entre e confira retorno a `/conta` ou ao onboarding. Clique em **Sair** e reabra `/conta`. A rota deve redirecionar para `/entrar`.
3. Confira a negativa para identidade não autorizada no ensaio descartável com OIDC simulado. Registre somente status e resultado. O teste local verifica que a negativa deixa as tabelas `users`, `accounts` e `sessions` intactas. Preserve as regras de cache e de logs do callback descritas no [roteiro do túnel](FIRST-ACCESS-TUNNEL.md).
4. Para suspender novos logins Google, esvazie a lista e reinicie somente a unidade dedicada. Sessões existentes usam o mecanismo de revogação separado da aplicação.
