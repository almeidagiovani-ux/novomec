# Um modo por conta

A migração `0018_exclusive_account_mode` instala a restrição de exclusividade em `users`. Contas novas recebem o modo na criação pelo Google. As contas antigas ainda sem modo podem escolher no login ou no onboarding. O login de retorno preserva o modo salvo. A troca explícita pelo perfil mantém os dados dos dois perfis e apenas um modo ativo.

## Antes de migrar o primeiro acesso

Com o serviço dedicado parado e o backup concluído conforme [FIRST-ACCESS.md](FIRST-ACCESS.md), obtenha só as contagens na base prevista. O comando não lista contas nem endereços ou credenciais.

```bash
sudo -u postgres psql -X -d freelimeira_public -v ON_ERROR_STOP=1 -c '
  select count(*) filter (where worker and hirer) as dois_modos,
         count(*) filter (where not worker and not hirer) as pendentes
  from users;
'
```

Se `dois_modos` for maior que zero, a migração aborta a transação antes de gravar a restrição. Solicite decisão sobre cada caso e o destino dos registros em andamento. Preserve perfil, estabelecimento, funções, disponibilidade e histórico. Após a resolução aprovada e o backup, repita a contagem e migre. A release anterior é compatível com o rollback de aplicação somente se seus caminhos de escrita forem compatíveis com a restrição vigente. O instalador mantém o esquema em rollback.

## Aceite

- Com Google desligado, confirme 200 no health e na home, providers vazio na origem canônica e 404 nas rotas demo.
- No ensaio autorizado do OAuth, use sessões separadas para trabalhador e contratante. Confirme qual formulário de onboarding aparece, salve e recarregue. Trabalhador vê candidaturas e pode demonstrar interesse. Contratante vê publicações e pode criar vagas. Confira que nenhuma conta executa o fluxo novo da outra pelo endereço direto.
- No ambiente descartável, envie formulários com os dois valores ou sem valor, e repita com cookie antigo `11`. Confirme rejeição sem gravar modo ou sessão. No retorno com outro modo selecionado na entrada, confira que o modo salvo permanece.
- Ao editar o perfil, confirme que a troca exige um único modo, o perfil anterior fica guardado e os registros preexistentes não mudam automaticamente. Cancelamento, transferência ou reabertura de itens em andamento após troca aguardam decisão de produto.
