# Implementacao visual - SDD_identidade

## Implementado

- Tokens oficiais em `app/globals.css`, incluindo neutros quentes, mostarda, laranja tecnico, burgundy, sucesso e info.
- Superficie global com textura sutil, sem glow e sem preto puro.
- Variantes shadcn ajustadas:
  - `Button`: default, secondary, outline, ghost, destructive e technical.
  - `Badge`: default, technical, recommended, critical, success e neutral.
  - `Card`, `Input` e `Alert` alinhados aos tokens e densidade do SDD.
- Header com presenca de marca moderada e indicador de uso local.
- Busca por placa com input maior, tipografia mono e CTA mostarda dominante.
- Resultado principal reorganizado para priorizar oleo:
  - viscosidade em destaque mostarda;
  - capacidade em bloco tecnico laranja;
  - especificacao em superficie neutra;
  - status verificado/sugerido com texto e cor semantica.
- Filtros, equivalentes e proveniencia convertidos para superficies neutras e badges semanticos.
- Pagina interna de referencia visual em `/dev/design-system`.

## Validacao

- Typecheck passou.
- Lint passou.
- Vitest passou: 14 testes.
- Build Next passou.
- Smoke HTTP:
  - `/` retornou 200.
  - `/dev/design-system` retornou 200.
  - `/api/consulta/ERR5156` retornou filtros.

## Pendencias visuais futuras

- Validacao visual manual em notebook/celular real.
- Teste Playwright com screenshot responsivo.
- Componentes ainda nao existentes no projeto, como Dialog e Table, devem seguir os tokens quando forem adicionados.
