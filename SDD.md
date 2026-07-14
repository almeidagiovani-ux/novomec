# SDD — Novomec
### Backend: Consolidação e Evolução Guiada

## Propósito

Este documento estabelece os princípios, fases e fronteiras para a evolução do backend do Novomec. Não contém sugestões de código — define o que deve ser verdadeiro ao final de cada fase, e cabe ao agente decidir como chegar lá dentro das fronteiras estabelecidas.

Este SDD é a fonte de verdade comportamental do projeto nesta etapa. Qualquer decisão de implementação que conflite com os princípios ou fronteiras abaixo é escalada para aprovação humana antes de prosseguir.

## Contexto e Diagnóstico (resumo)

Novomec resolve um problema real: consulta de filtros e especificações de lubrificante por placa, com cache local e fallback entre três fontes externas (API-Brasil, FIPE via API não-oficial, scraper de placasbrasil.com). O conceito é sólido. Os riscos atuais concentram-se em **confiança nos dados**, não em arquitetura: sugestões de IA sem sinalização de origem, matching por similaridade sem exposição de confiança, ausência total de testes, e uma inconsistência de documentação não resolvida sobre onde `oleo_specs` realmente vive (tabela ou banco próprio). Este documento prioriza fechar essas lacunas antes de qualquer expansão — incluindo o frontend.

## Princípios Norteadores

1. **Verificabilidade antes de conveniência.** Nenhum dado é apresentado com mais confiança do que sua origem justifica. Dado de IA, dado de match fuzzy e dado de fonte oficial nunca têm o mesmo peso na resposta.
2. **Local-first é inegociável nesta fase.** Processamento e persistência continuam na máquina local. Nenhuma mudança desta evolução move dados ou lógica para infraestrutura externa.
3. **Cache é otimização, não fonte de verdade.** Deve sempre ser possível invalidar e re-verificar um registro específico — não apenas limpar tudo.
4. **Toda mudança de comportamento de matching vem acompanhada de teste que comprova o comportamento antes e depois.**
5. **Nenhuma credencial real em documentação, commits ou logs — apenas placeholders.**
6. **Resiliência em camadas se mantém, mas deixa de ser silenciosa.** O fallback entre fontes continua existindo, mas o sistema passa a registrar e expor quando foi acionado.

## Fases e Portões

Cada fase tem um critério de saída objetivo. O portão é aprovado por revisão humana antes de iniciar a fase seguinte — sem reabrir validação de fases já aprovadas.

### Fase 0 — Higiene e Segurança (bloqueante, primeira ação, sem exceção)
- Tratar `OPENROUTER_API_KEY` e `X_RAPIDAPI_KEY` como comprometidas: revogar e gerar novas nos respectivos painéis.
- Confirmar `.env` e `.env.local` no `.gitignore`; se já foram commitados em algum momento, avaliar necessidade de reescrever histórico do repositório.
- Adotar como regra permanente: nenhuma documentação técnica do projeto carrega valor real de credencial — apenas placeholder (`sk-or-v1-xxxxxxxx`).
- **Critério de saída:** nenhuma credencial real em qualquer arquivo versionado ou documentado; chaves antigas revogadas e confirmadas inativas.

### Fase 1 — Verdade sobre o Banco de Dados
- Levantar o schema real de `veiculos.db` e `catalogo.db` direto do banco (não da documentação existente): tabelas, colunas, tipos, constraints, índices, chaves estrangeiras existentes ou ausentes.
- Resolver definitivamente a ambiguidade de `oleo_specs`: tabela dentro de `veiculos.db` ou banco próprio? A resposta vira a única fonte de verdade documentada, substituindo a descrição antiga que sugeria as duas coisas.
- Identificar colunas vestigiais (não usadas por nenhuma lógica atual) e propor decisão explícita: manter, migrar ou remover.
- **Critério de saída:** documento de schema gerado a partir do banco real, aprovado como referência única.

### Fase 2 — Base de Testes (antes de qualquer refatoração)
- Cobrir o comportamento atual com testes antes de mudar qualquer lógica — rede de segurança de regressão.
- Construir um dataset de referência ("golden dataset") com casos reais de placa → filtro/óleo corretos, validados manualmente por quem conhece o domínio — para medir *acerto*, não apenas ausência de erro.
- Testar a lógica de ranking/matching isoladamente: empates de `word_matches`, anos ausentes, aliases de marca não cobertos, variação de maiúsculas/minúsculas.
- Testar cada caminho de fallback simulando falha de API-Brasil, falha da API de FIPE e falha do scraper — confirmar que o sistema degrada como projetado, não silenciosamente.
- **Critério de saída:** suíte de testes executável localmente cobrindo matching, cache e os três fallbacks, com o golden dataset como referência de acerto.

### Fase 3 — Veracidade e Confiança dos Dados
- Definir e implementar um modelo de proveniência: toda resposta carrega a origem de cada campo (catálogo local / API externa / IA) e se foi validada por humano.
- Redefinir o papel da IA (OpenRouter): assistiva e sugestiva, nunca autoritativa. Sugestão de IA nunca é cacheada como dado verificado sem sinalização clara e persistente dessa origem.
- Resolver a comparação case-sensitive em `word_matches`: confirmar normalização consistente de ambos os lados antes da comparação.
- Confirmar e testar suporte ao formato de placa Mercosul (`LLLNLNN`, ex. `ABC1D23`) junto ao formato antigo (`LLLNNNN`) — os dois convivem oficialmente e ambos aparecem em consultas reais.
- Expor algum sinal de confiança na resposta de matching (equivalente a um "score"), em vez de devolver silenciosamente o primeiro colocado do ranking como se fosse certeza.
- **Critério de saída:** qualquer resposta da API distingue claramente dado verificado de dado sugerido/incerto, e nenhum formato de placa válido é rejeitado.

### Fase 4 — Robustez Operacional
- Rate limiting nas chamadas recebidas e nas chamadas às APIs externas — relevante porque tanto API-Brasil quanto a API não-oficial de FIPE operam com cota diária; sem controle interno, o sistema pode estourar a cota sozinho e cascatear para os fallbacks sem necessidade real.
- Logging estruturado de quando e por que cada fallback é acionado — também serve como sinal antecipado de problema numa API externa.
- Estratégia de invalidação de cache além do `clear-cache` total: invalidação seletiva por placa/registro.
- Auditoria completa das queries dinâmicas de matching: confirmar parametrização em 100% dos pontos, sem concatenação de string em nenhuma consulta, incluindo a construção dinâmica de `ORDER BY`/filtros.
- **Critério de saída:** o sistema tolera falha de qualquer fonte externa isolada sem degradar silenciosamente a qualidade dos dados retornados, e nenhuma consulta SQL é montada por concatenação de entrada externa.

### Fase 5 — Contrato Estável para o Frontend
- Formalizar o contrato de resposta de cada rota como schema documentado (não apenas o exemplo solto que existe hoje).
- Consolidar os dois pontos de entrada HTML (o legado na raiz e `public/index.html`) em um único.
- Decidir explicitamente o modelo de acesso das rotas de escrita (`/filtros`, `/oleo-specs`): uso confiado em rede local da oficina vs. necessidade de alguma proteção — essas rotas alimentam a fonte de verdade que todo o matching futuro vai consultar, então um erro de cadastro aqui se propaga silenciosamente.
- **Critério de saída:** contrato de API estável e documentado, um único ponto de entrada HTML, decisão de acesso às rotas de escrita registrada — só então o frontend começa.

## Fronteiras (não alterar sem aprovação humana explícita)

- Não trocar SQLite por outro motor de banco de dados.
- Não remover a filosofia de fallback em camadas (API-Brasil → FIPE → scraper) — pode ser reimplementada internamente, mas a resiliência de múltiplas fontes permanece.
- Não introduzir GraphQL, WebSocket ou suporte multi-tenant nesta evolução — ideias legítimas para o futuro, mas prematuras frente às lacunas das Fases 0–4.
- Não cachear como definitivo nenhum dado gerado por IA sem sinalização explícita e persistente de origem.
- Toda mudança de schema vem acompanhada de migração numerada e reversível — nunca alteração direta e não documentada do banco em produção.

## Protocolo de Validação e Governança

- Validação manual via `curl` / `Invoke-RestClient` contra o servidor rodando. Exceção: inspeção de arquivos HTML estáticos diretamente do disco.
- Aprovação de portão é objetiva e concisa: o que foi validado, o que passou, o que falhou. Trabalho já validado em sessão paralela não é reauditado.
- Cada fase só começa após o critério de saída da anterior ser aprovado explicitamente.

## Liberdade Criativa do Agente

Dentro dos princípios e fronteiras acima, o agente decide livremente:
- Estrutura interna dos testes e organização de módulos.
- Padrões específicos de tratamento de erro e nomenclatura de funções/arquivos internos.
- Ordem de execução das tarefas dentro de uma mesma fase (não entre fases).
- Escolha de biblioteca para logging, desde que local e sem dependência de serviço externo.
