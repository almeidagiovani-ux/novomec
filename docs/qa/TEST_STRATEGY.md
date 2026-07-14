# Estrategia local de QA

Esta implementacao cobre o nucleo de maior risco do `SDD_QA.md`: consulta por placa, curadoria
automotiva, contrato HTTP, persistencia SQLite, interface do resultado e build.

## Gates locais

| Gate | Comando | Evidencia |
|---|---|---|
| Estatico | `eslint .` e `tsc --noEmit` | zero erro |
| Dominio | `vitest run` | regras, contrato, componente e golden dataset |
| Banco | `vitest run tests/integration` | SQLite temporario criado do zero |
| Jornada | `playwright test` | resultado confirmado, conflito bloqueado e evidencia de ano proximo |
| Release | `next build` | build de producao local |

O arquivo `run_qa.bat` executa os gates em sequencia usando os binarios instalados no projeto.
Testes de banco usam arquivo temporario em `.tmp`; nunca usam `prisma/dev.db`.

Ferramentas condicionais do SDD, como DAST, k6, mutation testing e CI remoto, nao foram adicionadas
sem uma baseline ou ambiente que justifique sua operacao.
