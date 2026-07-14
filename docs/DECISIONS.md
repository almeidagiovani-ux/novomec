# DECISIONS — Novomec (Migração Full Stack Local)

Registro de decisões da migração (`SDD_fullstack.md`). Cada decisão tem status:
**ABERTA** (aguarda sign-off humano), **DECIDIDA** ou **ADIADA**.

---

## D-001 — Full stack rewrite vs. só frontend  ·  DECIDIDA → Opção C (híbrido full stack com Prisma)

**Contexto.** O backend (`server.js` + `src/*`, `node:sqlite`) acabou de passar pelas Fases 0–5 do `SDD.md` (proveniência, placa Mercosul, rate limit, circuit breaker, logging, contrato `API.md`, token de escrita). O `SDD_fullstack.md` define Prisma como única ORM e Server Actions/Route Handlers, o que implica reescrever esse backend.

**Opções.**
- **A — Full stack (Prisma + Next):** alinhado ao SDD_fullstack; porém reescreve pipeline de matching (SQL ranqueado), óleo 3-tier + override 4c, IA, rate limit, circuit breaker e logging.
- **B — Frontend-only:** Next.js consome a API Express atual (proxy `localhost:3000`); preserva o backend endurecido. Diverge da letra do SDD_fullstack (sem Prisma no fluxo).
- **C — Híbrido:** Next.js full stack, com Prisma como ORM oficial, reaproveitando a lógica endurecida portada por fase (matching via `$queryRaw` parametrizado), mantendo os bancos atuais como fonte de dados.

**Decisão (delegada pelo humano — "siga o caminho mais coerente").** Opção **C**. O SDD_fullstack é a fonte de verdade e exige (critérios de aceite) "Prisma é o único ORM" e "SQLite é o banco ativo"; portanto a Opção B está descartada. A Opção C preserva os dados curados e o comportamento endurecido enquanto adota Prisma, reduzindo risco vs. A pura. O MVP legado (`server.js`, `public/`, `src/`) permanece intacto até a Fase 5 (limpeza), conforme regra 2 e critério de aceite.

**Impacto:** define a arquitetura das Fases 1–5.

---

## D-002 — Acesso aos bancos: introspecção Prisma dos `.db` existentes  ·  DECIDIDA (executada)

Mapear os dados via Prisma **introspecção** (`prisma db pull`) a partir dos bancos reais, gerar migration inicial e importar os dados curados **sem recriar do zero** (script de migração legada). A query de ranking de `aplicacoes` (word_matches + proximidade de ano) fica em `$queryRaw` parametrizado — o ORM não expressa o ranking. **Consolidação:** `veiculos.db` e `catalogo.db` unificados em um único SQLite Prisma (`prisma/dev.db`), pois o SDD trata SQLite como banco local único e `catalogo.db` é recriável de `produtos.json`. Backup dos `.db` originais preservado até a validação final.

**Execução (Fase 4).** Introspecção sobre cópia de `veiculos.db` (a cópia perdeu dados do WAL → `oleo_capacidade` faltou; corrigido lendo os `CREATE TABLE` reais via `node:sqlite`). Schema final unificado em `prisma/schema.prisma` (8 modelos, nomes de tabela/coluna preservados para o SQL portado funcionar sem alteração). Migration `init` gerou `prisma/dev.db`. Importador `scripts/migrate-legacy-data.ts` (invocado por `prisma/seed.ts`) leu as fontes em modo somente-leitura e populou o destino com coerção de tipos numéricos (SQLite de origem guardava alguns INTs como TEXT). **Resultado: 18.755 registros — contagens idênticas à origem** (aplicacoes 13322, brand_aliases 77, cross_references 864, oleo_capacidade 1514, oleo_specs 2, veiculos_cache 6, veiculos_filtros 9, produtos 2961). Integridade validada via Prisma Client (`count` + `$queryRawUnsafe` de ranking).

---

## D-003 — Preservação de dados curados  ·  DECIDIDA

`veiculos_filtros`, `oleo_specs`, `oleo_capacidade`, `brand_aliases`, `aplicacoes` e `data/*.json` **devem ser preservados** na migração. `veiculos_cache` é volátil e pode ser descartado/recriado.

**Colunas vestigiais de `aplicacoes`.** As 50 colunas `ComplementoAplicacao3_1..50` (apenas `_1` é usada) foram **preservadas** no schema Prisma por ora, para evitar perda irreversível de dados durante o import. Remoção das vestigiais (`_2..50`) fica proposta para a **Fase 5** (limpeza), com backup das origens intacto.

---

## D-004 — Congelamento comportamental sem tooling de screenshot  ·  DECIDIDA

Não há navegador automatizado neste ambiente. O congelamento visual/behavioral é feito por: (a) descrição textual em `MIGRATION_MAP.md`, (b) `MANUAL_TEST_CASES.md` com casos reproduzíveis, (c) **screenshots capturadas manualmente pelo humano** do MVP em `docs/baseline/` antes da Fase 3. Placas de referência a definir com o humano.

---

## D-005 — Fonte visual  ·  DECIDIDA

`SDD_identidade.md` é a fonte de verdade visual (dark mode industrial quente) e será aplicada na Fase 2. Tokens/cores serão extraídos dele ao iniciar a Fase 2 (arquivo com mojibake — reencodar em UTF-8 ao consumir).

---

## D-006 — Versionamento das specs  ·  DECIDIDA

Mantém-se o `.gitignore` atual do usuário (specs `SDD_*.md` fora do versionamento) para respeitar a configuração vigente. Os artefatos de migração em `docs/` (MIGRATION_MAP, DECISIONS, MANUAL_TEST_CASES, e futuro relatório de equivalência) **são** versionados, garantindo rastreabilidade das decisões mesmo sem versionar as specs-fonte.

---

## D-007 — Escopo de UI a migrar  ·  DECIDIDA

Fase 3 migra **apenas** a feature existente (consulta por placa). Rotas API-only (`/filtros`, `/oleo-specs`, `/cache`, `/produtos`) **não** ganham UI nesta migração, salvo decisão posterior do humano.

---

## D-008 — Idioma da UI e formatação  ·  DECIDIDA

UI em pt-BR. Capacidade com 1 casa decimal e vírgula (ex.: `4,2 L`), como no MVP. Manter regras de proveniência (verificado = fabricante prevalece; IA sempre "não verificado").

---

## Próximo passo
Todas as decisões bloqueantes resolvidas (delegação do humano). Prosseguir para a Fase 1 — Fundação.
