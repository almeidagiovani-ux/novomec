# Fase 2 — Perfis, funções e disponibilidade

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir que uma conta local complete e edite os modos de trabalho e contratação, dados do perfil, funções e níveis, disponibilidade, estabelecimento e foto.

**Architecture:** Manter Next.js como monólito. Persistir perfil, catálogo, competências e horários no PostgreSQL via Drizzle. Validar mutações no servidor; guardar fotos processadas fora de `public` e servir somente ao titular autenticado nesta fase.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript, Auth.js, Drizzle ORM, PostgreSQL, Node.js test runner e Sharp para normalizar imagens locais.

**Spec:** Instrução executável do Muse para a Fase 2 (resumo recuperado em 2026-12-09), [roadmap](../../ROADMAP.md), [blueprint](../../PRODUCT_BLUEPRINT.md), [AGENTS.md](../../../AGENTS.md). A conversa do Muse expôs o resumo e parte do anexo; o escopo recuperado inclui onboarding, modos editáveis, perfil comum, funções e níveis, disponibilidade com exceções, estabelecimento e foto local.

## Global Constraints

- Execução local, sem custos, contas externas, deploy, domínio, DNS ou dados reais.
- Não avançar para vagas, busca, interesses, compromissos, telefone/códigos, avaliações, chat, push, administração, Pix ou SEO.
- Não solicitar nem armazenar telefone/WhatsApp nesta fase.
- Limeira é o valor inicial editável da cidade.
- Modos podem ser alternados sem excluir funções, disponibilidade ou estabelecimento.
- Não limitar artificialmente o número de funções selecionadas.
- Níveis permitidos: iniciante, intermediário e experiente.
- Foto é opcional; validar tipo e tamanho, reprocessar antes de armazenar e manter fora da pasta pública.

## Review Focus

- Conta sem modo/perfil mínimo: redirecionar ao onboarding e explicar itens faltantes; cobrir com teste de elegibilidade e fluxo HTTP.
- Desativar e reativar modo: preservar relações existentes; cobrir em teste de integração PostgreSQL.
- Catálogo inativo: impedir nova seleção sem apagar competência antiga; cobrir serviço de catálogo e teste de integração.
- Horários ou exceções malformados/duplicados: rejeitar sem persistência parcial; cobrir com testes de validação e integração.
- Foto inválida, grande, poliglota ou acesso por outra conta: rejeitar ou negar; cobrir com testes de rota e autorização.

---

### Task 1: Modelo de dados e catálogo

**Files:**
- Modify: `src/db/schema.ts`
- Create: Drizzle-generated migration in `drizzle/`
- Modify: `scripts/seed.ts`
- Test: `tests/profile-schema.test.ts`

**Interfaces:**
- Produces: tabelas de perfil, catálogo de funções, competências, disponibilidade recorrente, exceções e estabelecimento; catálogo fictício com slugs estáveis.

- [ ] Escrever testes de validação para slugs únicos, níveis permitidos e unicidade de competência por conta/função; observar falha antes da implementação.
- [ ] Modelar perfil comum, estabelecimento primário, catálogo de funções, competências, janelas recorrentes e exceções datadas com FK/índices e sem cascata que apague dados ao alternar modos.
- [ ] Gerar migração Drizzle e conferir que ela parte do esquema atual sem alterar migração existente.
- [ ] Tornar o seed local idempotente e incluir funções: barman, garçom, atendente, auxiliar de cozinha, cozinheiro, caixa, segurança, limpeza, churrasqueiro e apoio de eventos.
- [ ] Executar testes da tarefa e aplicar migração/semente em banco de teste isolado.

### Task 2: Regras e mutações de perfil

**Files:**
- Create: `src/server/profile.ts`
- Create: `src/app/conta/perfil/actions.ts`
- Test: `scripts/verify-profile.ts` (PostgreSQL local isolado com contas temporárias)

**Interfaces:**
- Consumes: tabelas e catálogo da Task 1; sessão de `auth()`.
- Produces: leitura do resumo de conclusão e mutação transacional que atualiza modos, perfil, competências, disponibilidade e estabelecimento do usuário autenticado.

- [ ] Escrever testes para modo trabalhador, contratante e ambos; preservar funções, horários e estabelecimento ao desativar/reativar modo.
- [ ] Escrever testes para campos comuns, cidade inicial Limeira, bio até 160 caracteres, níveis e função inativa.
- [ ] Validar disponibilidade por dia/horário e exceções ISO; rejeitar duplicidade, intervalo invertido e dados fora do escopo sem gravar parcialmente.
- [ ] Implementar validação independente no servidor e autorização por `session.user.id`; nunca aceitar ID do titular vindo do formulário.
- [ ] Rodar testes de serviço e TypeScript.

### Task 3: Onboarding e edição de conta

**Files:**
- Create: `src/app/conta/perfil/page.tsx`
- Modify: `src/app/conta/page.tsx`
- Modify: `src/app/globals.css`
- Test: `scripts/verify-local.ps1` e `tests/profile-rules.test.ts`

**Interfaces:**
- Consumes: consultas e mutações da Task 2.
- Produces: formulário acessível para escolher/alterar modos e editar perfil, catálogo sem limite artificial de seleções, horários e estabelecimento; área da conta com modos ativos e pendências.

- [ ] Adicionar testes para conta sem modo/perfil mínimo, redirecionamento ao onboarding e lista determinística de itens faltantes.
- [ ] Implementar formulário mobile-first com rótulos, erros junto aos campos, campos condicionais por modo e função/nível editável.
- [ ] Exibir linha estruturada do trabalhador com nome da função, nível e disponibilidade, sem confiar em texto livre como fonte dos dados.
- [ ] Garantir que alternar modo não exclua dados do outro modo; oferecer retorno à conta após salvar.
- [ ] Rodar lint, testes e typecheck.

### Task 4: Foto local protegida

**Files:**
- Modify: `package.json` e `package-lock.json` (adicionar Sharp, se ausente)
- Create: `src/server/profile-photo.ts`
- Create: `src/app/api/conta/foto/route.ts`
- Test: `tests/profile-photo.test.ts` e cenário HTTP em `scripts/verify-profile.ts`

**Interfaces:**
- Consumes: sessão Auth.js e perfil da Task 1.
- Produces: upload autenticado limitado e leitura autenticada da foto própria; arquivos normalizados fora de `public` e referência opaca no perfil.

- [ ] Testar formatos permitidos, MIME falso, imagem inválida, limite de bytes, sessão ausente e tentativa de acesso a outro usuário.
- [ ] Normalizar conteúdo decodificado para formato raster permitido, remover metadados e gravar arquivo com nome aleatório em diretório local configurável fora de `public`.
- [ ] Fazer substituição atômica e remover somente arquivo anterior pertencente ao mesmo usuário, preservando falhas sem quebrar o perfil.
- [ ] Exigir sessão e derivar titular da sessão em todos os métodos; não expor caminho físico nem servir upload arbitrário.
- [ ] Rodar testes de foto e inspeção estática.

### Task 5: Documentação e aceite técnico

**Files:**
- Modify: `README.md`
- Create: `docs/FASE_2_ENTREGA.md`

- [ ] Documentar migração, seed, onboarding, limites locais da foto e passos de verificação no Windows.
- [ ] Verificar requisitos da Fase 2 contra o código e registrar verificações executadas, pendências e credenciais não necessárias.
- [ ] Rodar `npm run db:migrate`, `npm run db:seed`, `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` em ambiente local.
- [ ] Preparar entrega dos arquivos da Fase 2 ao Muse e pedir revisão técnica sem capturas nem validação visual.

