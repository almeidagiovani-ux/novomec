# Testes (Fase 2 — Base de Testes)

Suíte executável localmente: `npm test` (usa `node --test`).

## Cobertura atual
- `matching.test.js` — normalização (`normalize` já trata case/acentos), similaridade
  (`scoreSimilaridade`) e `buscarFiltro` (base aprendida / cache). Golden: Gol, CrossFox,
  Corsa, Fit (entradas humanas de `veiculos_filtros`).
- `oleo_capacidade.test.js` — capacidades **verificadas do fabricante** (GT Oil mar/2024),
  golden conferido contra o PDF. Também valida casamento de variações de marca
  (`MERCEDES-BENZ`↔`MERCEDES`, `KIA MOTORS`↔`KIA`).
- `oleo_brasil.test.js` — base nacional BR (IA, `verificado=false`). Golden: Argo, Onix, Corolla.
- `placa.test.js` — validação Mercosul (`ABC1D23`) e antiga (`ABC1234`).
- `ratelimit.test.js` (Fase 4) — limitador de entrada por janela deslizante e portão de
  provedor externo (espaçamento, cota por janela, circuit breaker por falhas consecutivas).
- `logger.test.js` (Fase 4) — logger estruturado (`fallback`/`api`) e `extcalls.chamar`.

## Golden dataset
O "conjunto dourado" de referência de acerto é: `veiculos_filtros` (curado pela oficina) +
`data/oleo_capacidade_gt.json` (fabricante) + `data/oleo_brasil.json` (baseline BR).
Para ampliar, adicione placas reais conhecidas e o filtro/óleo correto como novo caso de teste.

## GAP conhecido (Fase 2)
Os 3 fallbacks de **fonte de placa** (API-Brasil → FIPE → scraper) vivem dentro de
`server.js` e fazem HTTP real — não há injeção de dependência, então simular falha de cada
um exige um refactor de DI no servidor (fora do escopo desta fase "testes antes de refatorar").
Registrado para Fase 3/4: extrair a resolução de placa para um módulo com clientes
injetáveis e então cobrir os fallbacks silenciosos.

## Achado relevante (Fase 3)
`buscarFiltro` casa `marca` por igualdade exata normalizada, mas `veiculos_filtros` armazena
nomes completos (`VOLKSWAGEN`, `GENERAL MOTORS`) enquanto a API de placa pode devolver
formas curtas (`VW`, `CHEVROLET`). Pode haver miss salvo ponte via `brand_aliases`.
Verificar/incluir normalização de marca nos testes de fallback.

## Auditoria de SQL (Fase 4)
Todas as consultas dinâmicas foram auditadas: 100% dos **valores** externos passam por
parâmetros (`?`). As únicas partes montadas por concatenação são estruturais (contagem de
cláusulas `LIKE ?`, nomes de coluna conhecidos), nunca entrada externa. A ordenação por
proximidade de ano em `aplicacoes` (`anoSearch`) — antes interpolada — passou a ser
parametrizada (`server.js`). Critério de saída da Fase 4 atendido: nenhuma SQL é montada
por concatenação de entrada externa.

## Rate limiting / resiliência (Fase 4)
- Entrada: janela deslizante por IP (`src/ratelimit.js`), 200 req/min por padrão; `/` isento.
- Saída: cada provedor externo (placasbrasil, api-brasil, fipe, rapidapid) tem portão com
  espaçamento mínimo, cota por janela e circuit breaker (`src/extcalls.js`).
- Observabilidade: `GET /provedores` expõe o estado dos circuitos.
- Cache: invalidação seletiva `DELETE /cache/:placa` e total `DELETE /cache`.
- Logging estruturado (JSON lines) de fallbacks e chamadas externas em `src/logger.js`
  (console + `logs/novomec.log`, ignorado no git).
