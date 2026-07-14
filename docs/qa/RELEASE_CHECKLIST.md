# Checklist de release local

- [x] Prisma schema valido
- [x] lint sem erro
- [x] TypeScript sem erro
- [x] testes unitarios e de componente aprovados
- [x] banco SQLite isolado criado do zero
- [x] golden dataset sintetico aprovado
- [x] E2E principal aprovado
- [x] E2E de conflito aprovado
- [x] build de producao aprovado
- [x] erros HTTP sanitizados
- [x] proveniencia e estado de curadoria exibidos
- [ ] baseline de performance com volume calibrado
- [ ] revisao manual das fontes automotivas reais
- [ ] vigencia e responsavel estruturados em todas as fontes

Resultado atual: APROVADO COM RISCO para uso local. O risco residual esta nos dados automotivos reais,
nao no mecanismo de decisao: quando a evidencia e insuficiente, o sistema bloqueia a recomendacao.

