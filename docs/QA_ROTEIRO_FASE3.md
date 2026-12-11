# Roteiro manual — publicação, busca e interesse

Este roteiro é para o WALL-E revisar no navegador a jornada local da Fase 3. Não prova login Google/PKCE, não usa contas reais e não substitui o aceite visual do produto.

## Recuperação da prévia após `WE1210B`

- A vaga `QA fictício · Garçom · WE1210B` já foi persistida uma vez: diária fictícia para 18/12/2026, 18h–23h, R$ 180,00, endereço desmarcado. O banco local mostrou exatamente uma ocorrência aberta. Não a publique novamente; localize-a por `WE1210B` e use **Cancelar publicação** em `/vagas/minhas` ao concluir a revisão.
- A saída do servidor anterior terminou com um panic interno do Turbopack (“stale reference”) seguido de `Aborting`; em seguida, a porta 3000 recusou conexão. O PostgreSQL continuou saudável, o registro existia e o log do banco não mostrou erro SQL relacionado ao envio.
- Como mitigação para esta prévia local, `npm run dev` agora inicia `next dev --webpack --hostname 127.0.0.1`, opção suportada pelo Next.js 16.5.1. O processo de desenvolvimento ativo foi iniciado novamente e permanece atendendo em `http://127.0.0.1:3000`.
- Antes do teste HTTP regressivo, `/` respondeu 200 e o cartão da `WE1210B` apareceu em `/vagas?function=garcom&q=WE1210B` com horário e valor salvos. Depois da publicação/cancelamento de outro identificador fictício pelo script, `/` respondeu 200, a `WE1210B` continuou exatamente uma vez e o registro temporário do teste foi removido.
- O erro de rede do reteste ocorreu porque o processo caiu; não foi repetida a publicação com o mesmo título. A revisão visual continua com o WALL-E.

## Preparar a prévia

1. Confirme que `.env.local` aponta apenas para PostgreSQL em `127.0.0.1`, banco `novomec_demo`, e que `DEMO_MODE=true`. Não copie valores de segredo para o chat ou para capturas.
2. Com o ambiente local configurado, rode `npm run db:migrate` e `npm run db:seed`.
3. Inicie `npm run dev`. A aplicação atende em `http://127.0.0.1:3000`; use exatamente esse endereço para a demonstração local.
4. Abra **dois perfis/contextos de navegador isolados**. Não use duas abas do mesmo perfil, pois elas compartilham a sessão. O primeiro contexto será contratante; o segundo será profissional.

## Contexto A — contratante fictício

1. Abra `http://127.0.0.1:3000/dev/demo` e escolha **Entrar como contratante**. A conta e o estabelecimento são fictícios: Rui Nascimento e Bistrô Estação.
2. Em `/conta`, use **Publicar uma vaga** para criar e **Gerenciar publicações** para acompanhar e encerrar vagas. Os links ficam junto às ações da conta, sem depender de digitar a rota.
3. Em `/vagas/nova`, publique uma diária de exemplo:
   - título: `QA fictício · Garçom · [identificador curto]`;
   - função: Garçom;
   - data: uma sexta-feira futura, para coincidir com a disponibilidade de demonstração;
   - horário: 18:00–23:00;
   - valor: R$ 180,00;
   - prazo de candidatura: a mesma data do serviço;
   - descrição: texto fictício com pelo menos 20 caracteres;
   - deixe **Mostrar o endereço comercial nesta vaga** desmarcado.
4. Para testar um erro recuperável antes da publicação, tente um título com menos de quatro caracteres. Confirme que a mensagem aparece associada ao campo de título, que o valor continua no campo e que a página permanece utilizável. Depois corrija o título e envie novamente.
5. Confirme a mensagem **Vaga publicada.** e que o cartão aparece em `/vagas` e em `/vagas/minhas`, marcado como demonstração fictícia.
6. Mantenha este contexto aberto. Não encerre a vaga antes do teste do profissional.

## Contexto B — profissional fictícia

1. No segundo perfil/contexto, abra `http://127.0.0.1:3000/dev/demo` e escolha **Entrar como trabalhadora**. A conta é fictícia: Lia Monteiro, com Garçom e disponibilidade de sexta-feira, 18h–23h.
2. Abra `http://127.0.0.1:3000/vagas?function=garcom`, localize a vaga recém-publicada e confira que função, estabelecimento, bairro/cidade, data, horário e valor correspondem ao anúncio.
3. Abra os detalhes. Confirme que o endereço residencial não aparece e que, sem autorização do estabelecimento, o local é aproximado.
4. Selecione **Demonstrar interesse**. A página deve informar que o interesse foi registrado na conta e que a plataforma ainda não intermedeia conversa nem seleção.
5. Confirme o registro em `/vagas/interesses`. Volte aos detalhes e escolha **Retirar interesse**; a página deve confirmar a retirada e não deve apagar outras candidaturas.

## Busca de profissionais — contexto contratante

1. No contexto A, volte a `/conta` e escolha **Ver profissionais indicados**. O atalho aparece apenas no modo contratante. Uma conta sem esse modo recebe encaminhamento para configurar o perfil; visitante precisa entrar.
2. Em `/profissionais`, filtre por **Garçom**, **Limeira**, **Centro**, data `11/12/2026`, `18:00` a `23:00`. A conta fictícia Lia Monteiro tem disponibilidade recorrente compatível na sexta-feira.
3. Confira os motivos exibidos: função solicitada, cidade, bairro e disponibilidade. Sem filtro de um desses itens, o sistema não deve alegar que ele foi usado na indicação.
4. O resultado deve dizer que ainda não há histórico confirmado na plataforma. Não há nota, ranking por avaliação nem texto de prova social.
5. Endereço residencial, CEP, e-mail, telefone, complemento e apresentação livre não podem aparecer na indicação. São exibidos nome de perfil, funções/níveis, cidade/bairro e horários que a própria pessoa cadastrou; a apresentação livre fica de fora para não permitir que alguém burle o consentimento de contato escrevendo dados privados nela.
6. Para conferir paginação e reserva de exposição sem contaminar o seed, rode `npm run verify:discovery`. O teste cria 15 profissionais e 13 vagas fictícias isoladas, valida 12 + 1 resultados, exceção de indisponibilidade, sinal de posição reservada, filtros, privacidade e permissões, e remove os dados ao final. Os perfis antigos com timestamp nulo não recebem rótulo de “novo”.

## Filtros da busca de vagas

- Em `/vagas`, tipo, função, cidade, bairro e data do trabalho combinam entre si; a lista mostra 12 resultados por página e conserva filtros ao avançar/voltar.
- A pessoa autenticada no modo de trabalho vê **Minhas candidaturas** e pode demonstrar interesse em vagas compatíveis.
- A conta no modo de contratação vê **Publicar uma vaga** e **Minhas publicações**. Teste o acesso direto às rotas da outra jornada com cada conta.
- Em nenhum cenário esses atalhos concedem interesse, seleção, conversa ou compromisso além do que já está implementado.

## Fechar o ciclo

1. Volte ao contexto A. Em `/conta`, use **Gerenciar publicações** (ou abra `/vagas/minhas`) e escolha **Cancelar publicação** na vaga fictícia.
2. Confirme a mensagem de cancelamento e que a vaga não aparece mais na lista de vagas abertas após recarregar `/vagas`.

## Resultado esperado e limites atuais

- Contratante publica, vê e cancela sua vaga; profissional busca por função, abre os detalhes, demonstra e retira interesse.
- Use exclusivamente os registros fictícios do banco local e não marque o endereço comercial para publicação.
- `npm run verify:vacancy-form` percorre a ação real do formulário por HTTP (sem navegador), verifica os atalhos da conta, erro associado ao campo, preservação do rascunho, gravação, confirmação e cancelamento pelo próprio contratante; remove seu registro temporário ao terminar.
- A candidatura aparece para a profissional; o contratante agora pode abrir candidaturas e selecionar uma pessoa. Continue em [`QA_ROTEIRO_FASE4.md`](QA_ROTEIRO_FASE4.md) para revisar o aceite bilateral local.
- O fluxo local de demonstração não testa autenticação Google nem callback/PKCE. A aparência em 390 px e 1440 px, navegação por teclado e movimento reduzido dependem da revisão manual do WALL-E.
- A rota nova `/profissionais` e os filtros da lista foram exercitados por HTTP/SQL sem abrir navegador. Essa verificação comprova o servidor, permissões e conteúdo emitido, mas não substitui a conferência visual, por toque/teclado e responsividade do WALL-E.
- Revisão manual do WALL-E, informada em 10/12/2026: em 360 px e por teclado, a busca de profissionais com Garçom + Limeira + Centro + 11/12/2026 das 18h às 23h retornou Lia com as quatro justificativas, reputação neutra e sem endereço privado. Estender o fim do turno até 23h30 excluiu o perfil e mostrou estado vazio. Isto comprova apenas esse filtro e estado vazio; paginação e outros cenários permanecem sem revisão visual.

## Google Maps — fallback da prévia normal e reteste demonstrativo

1. Abra `http://127.0.0.1:3000/vagas/mapa`. Sem configuração, a página informa que o Google Maps não está configurado e mostra uma lista categorizada, sem mapa/tiles/markers simulados.
2. As caixas **Vagas abertas agora** e **Costumam contratar** continuam operáveis sem chave e funcionam como grupos da lista. Elas são independentes; com ambas desmarcadas aparece um estado vazio explícito. Tipo, função, cidade, bairro e texto também se aplicam aos resultados.
3. `npm run verify:map` faz somente requisições HTTP à aplicação local e confere os dois grupos, cada combinação de camadas e a fixture in-memory, além de garantir que o HTML não contém o script do Maps. Não abre navegador/headless e não chama Google.
4. Vagas sem coordenadas comerciais autorizadas continuam visíveis em **Vagas abertas sem marcador no mapa**, em um grupo próprio. Exemplos fictícios são separados nesse mesmo espaço e nunca usados como sinal do mapa. Endereços residenciais não são consultados.
5. Para revisar separadamente os estados sem tocar o banco, abra `http://127.0.0.1:3000/dev/mapa-fixture` quando a demonstração local estiver habilitada (`DEMO_MODE=true` e origem/banco demo localhost). A página cria em memória três casos fictícios (aberto, recorrente, ambos) e uma vaga sem ponto autorizado. Submeter os filtros ou atualizar a página não grava nada; links para detalhes ficam inativos porque os IDs são ilustrativos. Ela só prepara o mapa real se chave e Map ID locais estiverem presentes, e o componente aguarda clique explícito antes de carregar o serviço. O verificador HTTP reporta apenas `presente`/`ausente`; não imprime valores nem acessa o Google.
6. Reteste manual do WALL-E em 10/12/2026: em prévia temporária de loopback com Demo Key autorizada e dados fictícios em memória, confirmou cartografia Google, marcadores aberto/recorrente/sobrepostos, seleção por teclado e clique sincronizada com a lista e recorrentes em 360 px sem overflow. A prévia temporária foi encerrada; a rota normal permanece no fallback sem chave. Isso valida somente a configuração local demonstrativa, não credenciais de produção nem cobrança.

## Build de produção QA isolado

`npm run build:qa` concluiu com sucesso em 10/12/2026, sem substituir a saída `.next` usada pela prévia. O script `scripts/build-qa.mjs` fornece ambiente filtrado e placeholders fictícios; `next.config.mjs` direciona apenas essa execução a `.next-qa`. O build passou por compilação, TypeScript, geração estática e otimização. Não inicie `next start` para este aceite: a revisão da aplicação continua na prévia de desenvolvimento em `http://127.0.0.1:3000`.

O trace reportou acesso dinâmico ao filesystem em `src/server/profile-photo.ts`; por isso, a configuração também exclui `.env*` e `client_secret_*.json` dos traces do servidor. A inspeção dos caminhos em `.next-qa` encontrou zero arquivos `.env.local` e zero `client_secret_*.json`; `oauth4webapi.js` é uma dependência. Há nomes de variáveis OAuth em código compilado/metadados, não valores. O aviso de trace amplo segue pendente de investigação, mas não impediu o build.

O carregador do Maps usa callback global, em conformidade com o parâmetro `callback` documentado para `loading=async`; não trata `script.onload` como prontidão. `npm test` valida callback, falha, `gm_authFailure`, timeout e retry com doubles. O reteste real de demonstração foi concluído pelo WALL-E em ambiente temporário; o processo foi encerrado e a prévia comum permanece sem configuração Maps.

A cópia temporária usada na primeira tentativa não conseguiu instalar dependências (`ENOSPC`). O caminho validado foi o `distDir` condicional, que reiniciou a prévia durante a mudança de configuração; o processo Webpack voltou a ficar disponível. Para repetir o gate depois, execute `npm run build:qa`; não use `npm run build` na mesma pasta enquanto a prévia estiver ativa, pois esse comando usa `.next`. A mudança no `next.config.mjs` pode provocar reinício da prévia. O script passa apenas variáveis de sistema necessárias e placeholders para os valores de aplicação (`DATABASE_URL`, Auth, fotos, Maps e demo); as novas variáveis usadas pela aplicação precisam ser acrescentadas a esse conjunto. O build QA atual não usa chaves Maps, não chama Google, não usa credenciais reais, não faz migração e não publica.

### Cenários de regressão dos dados do mapa

- Duas publicações distintas nos 90 dias não tornam o estabelecimento recorrente; três tornam, inclusive o limite exato de 90 dias e excluindo data futura.
- Publicações canceladas/expiradas contam na recorrência, mas não na camada de vagas abertas.
- Vaga aberta com prazo vigente aparece somente na camada aberta se o estabelecimento ainda não atingiu o limiar de recorrência; local recorrente sem vaga aberta fica somente na camada frequente; ambos podem aparecer juntos.
- Duplicata da mesma vaga conta uma vez. Conta demonstrativa, endereço residencial, endereço não autorizado, coordenadas ausentes/parciais ou fora de faixa não produzem marcador.
- Busca/função/tipo/localização filtram estabelecimentos e vagas no mesmo conjunto de dados usado pelos marcadores e pela lista. A lista sempre mostra rótulos textuais além da cor.
