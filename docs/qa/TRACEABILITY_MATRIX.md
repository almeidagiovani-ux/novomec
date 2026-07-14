# Matriz de rastreabilidade

| ID | Origem | Risco | Criterio de aceite | Testes | Status |
|---|---|---:|---|---|---|
| VEH-001 | SDD full stack | 100 | placa valida retorna identidade correta | schema de placa, E2E principal | Coberto |
| VEH-002 | requisito do usuario | 100 | placa ausente aciona API e e persistida por `upsert` | integracao SQLite, revisao do service | Coberto |
| CUR-001 | SDD QA 4.6 | 125 | ano fora da aplicacao nao produz filtro | `curation-engine.test.ts` | Coberto |
| CUR-002 | SDD QA 4.6 | 125 | motor contraditorio nao produz recomendacao | `curation-engine.test.ts` | Coberto |
| CUR-003 | SDD QA 8.4 | 125 | fontes equivalentes divergentes geram conflito | unitario, componente, E2E | Coberto |
| CUR-004 | SDD QA 6.5 | 125 | fonte nao verificada requer validacao | `curation-engine.test.ts` | Coberto |
| CUR-005 | requisito do usuario | 125 | IA nao cria dado tecnico | barreira em `src/ai.js`, componente, E2E | Coberto |
| CUR-006 | requisito do usuario | 125 | manual de ano proximo aparece como evidencia, nao recomendacao | motor de evidencia, componente, E2E | Coberto |
| CUR-007 | requisito do usuario | 125 | aplicacoes ambiguas exibem apenas filtros comuns e omitem divergencias | consenso por categoria, unitario, E2E | Coberto |
| VEH-003 | requisito do usuario | 60 | campo motor nao repete marca e modelo | `vehicle-identity.test.ts`, E2E Zafira | Coberto |
| DATA-001 | SDD QA 4.5 | 100 | migration cria banco isolado do zero | `sqlite-migration.test.ts` | Coberto |
| DATA-002 | SDD QA 4.10 | 80 | gravacao repetida nao duplica placa | `sqlite-migration.test.ts` | Coberto |
| DATA-004 | requisito do usuario | 100 | fonte oficial guarda URL, paginas e hash do PDF | importador e migration isolada | Coberto |
| DATA-005 | privacidade | 80 | fila tecnica nao armazena placa ou chassi | schema e service | Coberto |
| DATA-006 | requisito do usuario | 125 | equivalentes sem categoria e revisao nao sao apresentados como compativeis | migration, service e integracao SQLite | Coberto |
| API-001 | SDD QA 4.2 | 80 | sucesso e erro respeitam contrato | schemas e testes de contrato | Coberto |
| API-002 | SDD QA 4.14 | 60 | erro e sanitizado e correlacionavel | route handler e logs estruturados | Coberto |
| UI-001 | SDD identidade | 80 | valor confirmado, conflito e evidencia pendente sao claros | componente e E2E | Coberto |
| QA-001 | SDD QA 1.5 | 60 | gates locais sao reproduziveis | `run_qa.bat` | Coberto |
| PERF-001 | SDD QA 4.8 | 60 | baseline p95 da consulta local | k6 futuro apos fixture de volume | Pendente |
| DATA-003 | SDD QA 6.4 | 100 | fontes possuem revisao e vigencia estruturadas | exige evolucao do catalogo | Pendente |
