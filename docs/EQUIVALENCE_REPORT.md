# Relatorio de equivalencia - SDD_fullstack

## Migrado

- Pagina principal Next.js com App Router em `app/page.tsx`.
- Formulario React com React Hook Form, Zod e normalizacao de placa.
- Rota local `GET /api/consulta/[placa]`.
- Service server-only com Prisma/SQLite para cache local, matching de catalogo, base aprendida, produtos, equivalentes e oleo verificado.
- Cards de veiculo, aplicacao, oleo, filtros, IA e rodape de fonte.
- Estados inicial, loading, sucesso e erro recuperavel.
- README local com comandos de execucao e validacao.

## Preservado

- MVP legado em `public/`, `server.js` e `src/`.
- Banco legado `veiculos.db`.
- Contrato observavel da consulta por placa: placa, veiculo, filtros, oleo, proveniencia e sugestao de IA quando existente.
- Validacao de placa antiga e Mercosul.
- Aviso de que dados verificados prevalecem sobre sugestoes.

## Mudou

- A UI deixou de manipular DOM diretamente e passou a usar componentes React.
- A chamada da tela usa a mesma origem em `/api/consulta/[placa]`.
- O fluxo local novo prioriza dados ja importados para Prisma e nao chama provedores externos durante o uso normal.

## Nao reproduzido nesta etapa

- Consulta ao vivo em provedores externos quando a placa nao existe no cache local.
- Playwright E2E dedicado.
- Limpeza do legado, que deve ocorrer somente depois da validacao final.

## Validacao executada

- TypeScript: `tsc --noEmit`.
- Lint: `eslint`.
- Unit tests: 14 testes Vitest passaram.
- Build: `next build`.
- Smoke local: `/` retornou 200 e `/api/consulta/ERR5156` retornou `VOLKSWAGEN` com filtros.
