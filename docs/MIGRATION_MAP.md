# MIGRATION_MAP — Novomec (MVP → Full Stack Local)

**Fase 0 (Descoberta) do `SDD_fullstack.md`.** Documento derivado da inspeção do
MVP real (`public/index.html`, `server.js`, `src/*`, bancos e `API.md`), não de suposições.
Stack-alvo: Next.js (App Router) + React + TypeScript + Tailwind + shadcn/ui + Prisma + SQLite + Zod + RHF + Vitest/Testing Library/Playwright.

## 1. Resumo do MVP atual

- **Frontend:** página única `public/index.html` (~293 linhas), HTML+CSS+JS puros, sem framework, sem build, sem rotas. Servida em `GET /` pelo `express.static`.
- **Backend:** Express (`server.js`, ~810 linhas) + `node:sqlite` (`DatabaseSync`), módulos em `src/`. Já endurecido nas Fases 0–5 do `SDD.md` (proveniência, placa Mercosul, rate limit, circuit breaker, logging, contrato `API.md`, token de escrita).
- **Feature de UI:** **uma só** — consulta de veículo por placa. As demais rotas do backend existem mas **não têm UI** no MVP (são API-only).

## 2. Telas / seções aparentes

| Tela | Origem | Existe no MVP? |
|------|--------|----------------|
| Consulta por placa (busca + resultado) | `index.html` | Sim (única) |
| Cadastro de filtros (`POST /filtros`) | — | Não (só API) |
| Cadastro de óleo (`POST /oleo-specs`) | — | Não (só API) |
| Gestão de cache (`/cache`) | — | Não (só API) |
| Catálogo de produtos (`/produtos`) | — | Não (só API) |

## 3. Mapa de migração (item a item)

| Item atual | Origem | Comportamento | Destino proposto | Dados envolvidos | Status |
|---|---|---|---|---|---|
| Página única | `index.html` | Shell + busca + resultado | `app/page.tsx` (Server) + `features/vehicle-search/` | — | Pendente |
| Cabeçalho "Novomec" | `.header` | Título + subtítulo estáticos | `components/layout/app-header.tsx` | — | Pendente |
| Campo de placa | `#placaInput` | Uppercase, strip não-alfanumérico, maxlength 7, autofocus | `SearchForm` (RHF + Zod), `Input` shadcn | placa | Pendente |
| Botão Consultar | `#btnConsultar` | Dispara consulta; disabled durante loading | `Button` shadcn com estado de envio | — | Pendente |
| Validação de placa (cliente) | `validarPlacaCliente` | Regex antiga `LLLNNNN` + Mercosul `LLLNLNN` | `schemas/placa.schema.ts` (Zod), reusa lógica de `src/placa.js` | placa | Pendente |
| Enter dispara busca | listener `keydown` | Atalho de teclado | `onSubmit` do form | — | Pendente |
| Estado loading | `mostrarStatus(..., true)` | Spinner + "Consultando placa X..." | `loading` state + `Skeleton`/spinner | — | Pendente |
| Estado erro | `mostrarStatus`/`.erro` | Timeout, servidor offline, erro genérico | `error` state + `Alert`/`Sonner` | mensagens | Pendente |
| Chamada `GET /consulta/:placa` | `consultar()` fetch, timeout 90s | Busca dados | Server Action/Route Handler → service | contrato `API.md` | Pendente |
| Card Veículo | template literal | placa, placa_mercosul (se difere), marca, modelo, motor, ano_modelo, ano_fabricacao, cor | `VehicleCard` (`Card`) | Veiculo | Pendente |
| Card Aplicação | `aplicacao_display` | Linha textual da aplicação | `ApplicationCard` | Filtros.aplicacao_display | Pendente |
| Card Óleo | `oleoHtml` | viscosidade/capacidade/especificação + badge verificado/sugerido + ✓ por campo + fonte | `OilCard` + `Badge` | Lubrificante.oleo | Pendente |
| Card Filtros | `filtrosHtml` + `provenienciaFiltros` | 7 categorias; badge origem + score; equivalentes por marca | `FiltersCard` + `FilterItem` + `Badge` | Filtros.filtros | Pendente |
| Card IA | bloco `data.ia` | mensagem_mecanico + badge "Não verificado" | `AiSuggestionCard` + `Badge` | ia | Pendente |
| Rodapé de fonte | `.fonte-badge` | Aviso "dados verificados prevalecem" | rodapé do resultado | — | Pendente |
| Mapa de marcas | `formatarMarca` | Normaliza exibição de 20 marcas | `lib/constants.ts` (BRAND_DISPLAY) | — | Pendente |
| Categorias de filtro | array `categorias` | 7 tipos + rótulos | `lib/constants.ts` (FILTER_CATEGORIES) | — | Pendente |
| Escape XSS | `esc()` | textContent | React já escapa por padrão | — | Substituído |
| Base da API | `const API` | `http://localhost:3000` hardcoded | mesma origem (Next.js) → remove hardcode | — | Pendente |

## 4. Funcionalidades (lista completa)

1. Validar placa (antiga + Mercosul) no cliente.
2. Consultar veículo/filtros/óleo por placa.
3. Exibir estados: inicial, loading, sucesso, erro (timeout / offline / genérico).
4. Renderizar cards: Veículo, Aplicação, Óleo, Filtros, IA, rodapé.
5. Sinalizar proveniência: verificado (fabricante) vs sugerido (IA/API) — badges e ✓.
6. Exibir equivalentes de filtro por marca (máx. 3 códigos/marca).
7. Formatação pt-BR: capacidade com 1 casa e vírgula decimal.
8. Atalho de teclado (Enter) e autofocus.

## 5. Entidades de domínio (derivadas do contrato)

- **Veiculo:** placa, placa_mercosul, marca, modelo, motor, ano_modelo, ano_fabricacao, cor, chassi.
- **Filtros/Aplicacao:** fabricante, aplicacao, versao, motor, ano_inicio, ano_fim, combustivel, origem (`catalogo_local`|`base_aprendida`), nivel_confianca, match_score, aplicacao_display, similar, base_aprendida, `filtros` (7 categorias, cada uma: codigo, nome, tipo, dimensoes, equivalentes).
- **Lubrificante/Oleo:** viscosity, capacityL, certification, verificado, viscosidade_verificada, capacidade_verificada, fonte, motorizacao.
- **Proveniencia:** veiculo, filtros{origem, nivel_confianca, match_score, verificado}, oleo{verificado, fonte}, ia.
- **IA sugestão:** mensagem_mecanico (+ campos assistivos).
- **Produto (catálogo):** codigo, tipo, dimensoes, descricao_es, descricao_en, ean.

> Persistência real hoje: `veiculos.db` (`aplicacoes` ~13.322, `oleo_specs`, `veiculos_filtros` 9, `oleo_capacidade` 1.514, `brand_aliases`, `veiculos_cache` volátil) e `catalogo.db` (`produtos`, ignorado no git). Baselines em `data/*.json`.

## 6. Dependências externas

- **UI:** nenhuma (sem CDN, sem libs, sem assets).
- **Backend:** OpenRouter (IA), placasbrasil.com (scraper), FIPE (parallelum), RapidAPI (lubrificantes), conversordefiltros.com (equivalentes). Todos com fallback/rate limit já implementados.
- **Runtime:** Node 24 (`node:sqlite` experimental), Express 4, axios, cheerio, dotenv.

## 7. Dados a preservar (críticos)

- `veiculos_filtros` (base aprendida curada — fonte de verdade do matching).
- `oleo_specs` (curado, `verificado=1`).
- `oleo_capacidade` (1.514 linhas verificadas do fabricante).
- `brand_aliases`.
- `aplicacoes` (catálogo).
- `data/*.json` (baselines).
- `catalogo.db/produtos` (não versionado, recriável de `produtos.json`).
- `veiculos_cache` é volátil — **não** precisa preservar.

## 8. Riscos de migração

1. **Rewrite do backend endurecido (alto).** `server.js` acabou de passar por Fases 0–5. Reimplementar o pipeline de matching (SQL ranqueado complexo), pipeline de óleo 3-tier + override 4c, IA, rate limit, circuit breaker e logging em Next.js é grande e arriscado.
2. **`node:sqlite` → Prisma (alto).** A query de ranking de `aplicacoes` (word_matches + proximidade de ano) não se expressa bem em Prisma ORM; exigirá `$queryRaw` parametrizado. Prisma precisará introspectar/mapear bancos existentes sem perder dados.
3. **Preservação de dados (alto).** Migração deve manter `veiculos_filtros`/`oleo_specs`/`oleo_capacidade` intactos.
4. **Congelamento comportamental sem tooling de screenshot (médio).** Sem navegador automatizado aqui; o congelamento visual fica como passo manual do humano (ver DECISIONS).
5. **Specs governantes não versionadas (médio).** `SDD_*.md` estão no `.gitignore`; `SDD_identidade.md` é a fonte visual da Fase 2.
6. **Encoding Windows (baixo).** Arquivos com mojibake; garantir UTF-8 nos novos.
7. **Contrato de API (baixo/positivo).** `API.md` já formaliza o contrato — reduz ambiguidade.

## 9. Ordem recomendada de implementação

Segue as fases do `SDD_fullstack.md`:
0. **Descoberta** (este documento + DECISIONS + MANUAL_TEST_CASES) — ✅ concluída.
1. **Fundação:** Next.js + TS estrito + Tailwind + shadcn + Prisma + Vitest/Playwright; app vazio com checks verdes. — ✅ concluída (checks verdes).
2. **Shell visual:** layout dark industrial (`SDD_identidade.md`), tipografia, superfícies, componentes base, responsividade. — ✅ concluída (smoke HTTP 200).
3. **Feature `vehicle-search`:** UI → validação (Zod) → chamada → estados → render dos cards → testes → comparação com legado. — 🔄 em andamento (tipos do domínio + validação de placa portada + 14 testes verdes; falta service, UI dos cards, testes de componente/E2E).
4. **Dados:** schema Prisma final a partir dos bancos reais, migrations, seed, importação legada, testes de integridade. — 🔄 camada de dados concluída (schema unificado, migration `init`, `prisma/dev.db` com 18.755 registros = origem, integridade validada); falta suíte automatizada de testes de integridade.
5. **Estabilização:** E2E (fluxo de consulta), acessibilidade (WCAG 2.2 AA), limpeza do legado, README, validação final. — ⬜ pendente.

## 10. Diferenças conhecidas legado × nova versão

- `esc()` manual → escape nativo do React.
- API base hardcoded → mesma origem (sem hardcode).
- Manipulação de DOM/innerHTML → componentes React controlados.
- Estados implícitos (status div) → estados explícitos por área assíncrona.
- Sem alteração de produto: mesma feature, mesmos campos, mesmas regras de proveniência.

## 11. Decisão estratégica pendente (bloqueia gate)

O `SDD_fullstack.md` implica **migração full stack** (Prisma como única ORM, Server Actions/Route Handlers). Isso reescreve o backend recém-endurecido. Alternativa: **migrar só o frontend** para Next.js consumindo a API Express atual via proxy local. Ver `DECISIONS.md` → D-001. **Requer sign-off humano antes da Fase 1.**
