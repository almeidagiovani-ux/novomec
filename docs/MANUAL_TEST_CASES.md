# MANUAL_TEST_CASES — Novomec (Congelamento comportamental do MVP)

Casos de teste manuais reproduzíveis do MVP atual (`public/index.html` + backend Express).
Servem de **baseline**: a versão migrada deve reproduzir os mesmos resultados observáveis.

**Pré-condição geral:** `npm start`, backend em `http://localhost:3000`, abrir `http://localhost:3000/`.

> Antes da Fase 3, capturar screenshots de TC-02/TC-06/TC-07/TC-08 em `docs/baseline/` (ver DECISIONS D-004).

---

## Grupo A — Estados da tela

### TC-01 — Estado inicial
- **Passos:** abrir a página.
- **Esperado:** cabeçalho "Novomec"; campo de placa com autofocus; botão "Consultar"; sem cards de resultado; sem mensagem de erro.

### TC-02 — Loading
- **Passos:** digitar placa válida e clicar Consultar (ou Enter).
- **Esperado:** botão desabilita; aparece indicador de carregamento com texto "Consultando placa <PLACA>…"; resultado anterior some.

### TC-03 — Timeout
- **Passos:** simular resposta > 90s (ex.: backend lento/desconectar após enviar).
- **Esperado:** mensagem de timeout; nenhum card renderizado; botão reabilita.

### TC-04 — Servidor offline
- **Passos:** parar o backend e consultar.
- **Esperado:** mensagem de erro de conexão (não trava a UI); botão reabilita.

---

## Grupo B — Validação de placa (cliente)

### TC-05a — Placa antiga válida
- **Entrada:** `ABC1234` → **Esperado:** passa na validação, dispara consulta.

### TC-05b — Placa Mercosul válida
- **Entrada:** `ABC1D23` → **Esperado:** passa na validação, dispara consulta.

### TC-05c — Placa inválida
- **Entrada:** `AB12` / `12345AB` / vazio → **Esperado:** bloqueia consulta com aviso; sem chamada à API.

### TC-05d — Normalização de entrada
- **Entrada:** `abc-1234 ` (minúsculas, hífen, espaço) → **Esperado:** vira `ABC1234` no campo (uppercase, strip não-alfanumérico, maxlength 7).

### TC-05e — Atalho Enter
- **Passos:** digitar placa válida e pressionar Enter.
- **Esperado:** dispara consulta (igual ao botão).

---

## Grupo C — Renderização de resultado (placa válida com dados)

### TC-06 — Card Veículo
- **Esperado:** exibe placa; `placa_mercosul` **apenas se diferente** da placa; marca, modelo, motor, ano_modelo, ano_fabricacao, cor quando presentes.

### TC-07 — Card Óleo (verificado)
- **Pré:** placa cujo óleo vem de `oleo_specs`/`oleo_capacidade` (verificado).
- **Esperado:** viscosidade, capacidade formatada pt-BR (1 casa, vírgula, ex. `4,2 L`), especificação; badge "verificado"; ✓ nos campos verificados; fonte exibida.

### TC-07b — Card Óleo (sugerido)
- **Pré:** placa cujo óleo vem de baseline IA/RapidAPI (`verificado=false`).
- **Esperado:** dados exibidos como sugestão (sem ✓ de verificado); aviso para conferir manual.

### TC-08 — Card Filtros + proveniência
- **Esperado:** badge de origem (`base_aprendida` vs `catalogo_local`) + score; até 7 categorias de filtro; cada filtro com código, nome e equivalentes por marca (máx. 3 códigos/marca), usando o mapa de exibição de marcas.

### TC-08b — Fallback só código de óleo
- **Pré:** sem specs de óleo, mas há filtro de óleo.
- **Esperado:** card mostra somente o código do filtro de óleo (sem viscosidade/capacidade).

### TC-09 — Card IA
- **Pré:** resposta contém `ia.mensagem_mecanico`.
- **Esperado:** mensagem exibida com badge "Não verificado".

### TC-10 — Rodapé de fonte
- **Esperado:** aviso de que dados verificados do fabricante prevalecem sobre sugestões.

---

## Grupo D — Placa válida sem dados

### TC-11 — Sem correspondência
- **Pré:** placa válida sem veículo/aplicação encontrados.
- **Esperado:** mensagem informativa apropriada; sem cards quebrados; UI estável.

---

## Grupo E — Segurança/robustez de UI

### TC-12 — Escape de conteúdo
- **Pré:** campo de dado contendo `<`/`>`/aspas.
- **Esperado:** texto exibido literalmente, sem injeção de HTML (no MVP via `esc()`; na versão nova via React).

---

## Grupo F — Responsividade

### TC-13 — Mobile ≤ 600px
- **Esperado:** linha de busca empilha; botão ocupa largura total; cards legíveis; container respeita largura máx.

---

## Cobertura → destino de teste automatizado

| Caso | Automatizável em |
|------|------------------|
| TC-05* (validação) | Vitest (schema Zod) |
| TC-01/02/06–12 (render/estados) | Testing Library |
| TC-02→sucesso, TC-03/04 (fluxo E2E) | Playwright |
| TC-13 (responsivo) | Playwright (viewport) |

**Placas de referência:** a definir com o humano (uma verificada, uma sugerida, uma sem dados) para fixar baselines.
