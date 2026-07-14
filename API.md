# Contrato de API — Novomec

Referência única e estável do contrato HTTP do backend (Fase 5 do `SDD.md`).
Base local: `http://localhost:3000` (porta configurável via `PORT`).

Princípios que o contrato reflete:
- **Proveniência explícita** — toda resposta de consulta distingue dado verificado de sugerido (Fase 3).
- **Resiliência não-silenciosa** — fallbacks entre fontes são registrados (Fase 4).
- **Escrita protegida** — rotas que alimentam a fonte de verdade exigem token quando configurado (Fase 5).

## Convenções gerais

- Formato: JSON em todas as rotas de dados. `Content-Type: application/json` nas rotas com corpo.
- Placa: aceita antiga `LLLNNNN` (`ABC1234`) e Mercosul `LLLNLNN` (`ABC1D23`). Normalizada (maiúsculas, sem separadores) no servidor.
- Erros: objeto `{ "erro": "<mensagem>" }` com o status HTTP correspondente.

### Códigos de status usados
| Status | Significado |
|--------|-------------|
| 200 | Sucesso |
| 400 | Entrada inválida (placa malformada, campos obrigatórios ausentes) |
| 401 | Escrita não autorizada (token ausente/ inválido) |
| 404 | Recurso não encontrado (placa/produto) |
| 429 | Rate limit de entrada excedido (header `Retry-After` em segundos) |
| 500 | Erro interno |
| 502 | Fonte externa de placa indisponível |
| 503 | Catálogo indisponível |

### Rate limiting
- Janela deslizante por IP: **200 req/min** (padrão). Excedente → `429` + `Retry-After` + `{ erro, retryAposMs }`.
- Isentos: `GET /` (HTML) e `GET /health`.

### Autenticação de escrita
- Rotas de escrita: `POST /filtros`, `POST /oleo-specs`, `DELETE /cache`, `DELETE /cache/:placa`.
- Se `NOVOMEC_WRITE_TOKEN` estiver definido no ambiente, exige header `X-Novomec-Token: <valor>`; caso contrário `401`.
- Se não estiver definido, escrita é liberada (modo oficina em rede confiada) e o servidor registra aviso.

---

## Rotas de leitura

### `GET /`
Ponto de entrada HTML único (`public/index.html`). Não é uma rota de dados.

### `GET /health`
Status do serviço.
```json
{
  "status": "ok",
  "cache": 123,
  "filtros": 9,
  "catalogo": 4210,
  "ia_configurada": true,
  "escrita_protegida": true
}
```

### `GET /consulta/:placa`
Consulta principal — resolve veículo, filtros e lubrificante por placa.

Parâmetros de caminho: `placa` (antiga ou Mercosul).

Respostas de erro: `400` (placa inválida), `404` (placa não encontrada), `502` (fonte de placa indisponível), `500`.

Resposta `200` (campo `fonte` = `"api"` quando resolvido ao vivo, `"cache"` quando servido do cache):
```json
{
  "fonte": "api",
  "placa": "ABC1D23",
  "placa_mercosul": "ABC1D23",
  "marca": "VOLKSWAGEN",
  "modelo": "GOL 1.6",
  "motor": "1.6",
  "ano_modelo": 2015,
  "ano_fabricacao": 2014,
  "cor": "PRATA",
  "chassi": "9BW...",
  "filtro_encontrado": true,
  "filtros": {
    "fabricante": "VOLKSWAGEN",
    "aplicacao": "Gol VI",
    "versao": "1.6",
    "motor": "1.6",
    "ano_inicio": "2012",
    "ano_fim": ">",
    "combustivel": "FLEX",
    "origem": "catalogo_local",
    "nivel_confianca": "alta",
    "match_score": 95,
    "aplicacao_display": "VOLKSWAGEN (VW) Gol VI 1.6 | Motor: 1.6 | 2012->",
    "similar": false,
    "base_aprendida": false,
    "filtros": {
      "ar_cabine":   { "codigo": "AKX...", "nome": "...", "tipo": "...", "dimensoes": "...", "equivalentes": { "MANN": ["CU..."] } },
      "ar_motor":    { "codigo": "...", "...": "..." },
      "oleo":        { "codigo": "...", "...": "..." },
      "combustivel": null,
      "combustivel2":null,
      "transmissao": null,
      "cambio_auto": null
    }
  },
  "lubrificantes": {
    "oleo": {
      "viscosity": "5W30",
      "capacityL": 3.5,
      "certification": "API SN",
      "verificado": true,
      "viscosidade_verificada": true,
      "capacidade_verificada": true,
      "fonte": "GT Oil mar/2024 | capacidade: ... | viscosidade: 5W30",
      "motorizacao": null
    }
  },
  "ia": {
    "mensagem_mecanico": "…",
    "...": "campos assistivos, NUNCA autoritativos"
  },
  "proveniencia": {
    "veiculo": "api_placa",
    "filtros": {
      "origem": "catalogo_local | base_aprendida",
      "nivel_confianca": "alta | media",
      "match_score": 95,
      "verificado": true
    },
    "oleo": { "verificado": true, "fonte": "GT Oil mar/2024 ..." },
    "ia": "ia_sugerido"
  }
}
```

Notas de proveniência (contrato de confiança):
- `filtros.origem`: `catalogo_local` (score 95), aplicação `similar` (score 70), `base_aprendida` (score 90).
- `lubrificantes.oleo.verificado === true` ⇒ dado de fabricante (prevalece). `false` ⇒ baseline IA/BR ou API externa — **conferir manual**.
- `viscosidade_verificada` / `capacidade_verificada`: sinalizam quais campos do óleo vêm de fonte verificada.
- `ia`: sempre sugestivo; nunca cacheado como verificado.

### `GET /produtos/:codigo`
Produto do catálogo por código. `404` se não existe; `503` se catálogo indisponível.
```json
{ "codigo": "AKX...", "tipo": "...", "dimensoes": "...", "descricao_es": "...", "descricao_en": "...", "ean": "..." }
```

### `GET /produtos?q=<termo>`
Busca no catálogo (código/tipo/descrição), até 50 resultados. `503` se catálogo indisponível.
```json
[ { "codigo": "...", "tipo": "...", "dimensoes": "...", "descricao_es": "...", "descricao_en": "...", "ean": "..." } ]
```

### `GET /cache`
Últimas 100 consultas em cache.
```json
[ { "placa": "ABC1D23", "marca": "...", "modelo": "...", "ano_modelo": 2015, "filtro_encontrado": 1, "consultado_em": "2026-07-14 10:00:00" } ]
```

### `GET /provedores`
Estado dos portões de provedores externos (rate limit / circuit breaker).
```json
[ { "nome": "fipe", "circuito_aberto": false, "falhas_consecutivas": 0, "chamadas_na_janela": 3 } ]
```

### `GET /oleo-specs`
Especificações de óleo cadastradas (até 200), ordenadas por marca/modelo.
```json
[ { "id": 1, "veiculo_marca": "...", "veiculo_modelo": "...", "veiculo_motor": "...", "veiculo_ano_inicio": 2012, "veiculo_ano_fim": 2018, "viscosidade": "5W30", "capacidade_litros": 3.5, "certificacao": "API SN", "verificado": 1, "fonte": "manual" } ]
```

### `GET /filtros`
Associações veículo→filtro da base aprendida (até 200).
```json
[ { "id": 1, "marca": "...", "modelo": "...", "ano_inicio": 2012, "ano_fim": 2018, "motor": "1.6", "codigo_filtro_oleo": "...", "codigo_filtro_ar": "...", "codigo_filtro_combustivel": "...", "codigo_filtro_cabine": "...", "codigo_filtro_oleo_cambio": "...", "observacao": "...", "fonte": "manual" } ]
```

---

## Rotas de escrita (exigem `X-Novomec-Token` quando configurado)

### `POST /filtros`
Cadastra associação veículo→filtro (marca/modelo normalizados no servidor).

Corpo:
```json
{
  "marca": "VOLKSWAGEN",            // obrigatório
  "modelo": "GOL",                  // obrigatório
  "ano_inicio": 2012,               // opcional
  "ano_fim": 2018,                  // opcional
  "motor": "1.6",                   // opcional
  "codigo_filtro_oleo": "...",      // opcional
  "codigo_filtro_ar": "...",        // opcional
  "codigo_filtro_combustivel": "...",
  "codigo_filtro_cabine": "...",
  "codigo_filtro_oleo_cambio": "...",
  "observacao": "...",
  "fonte": "manual"                 // opcional, padrão "manual"
}
```
Respostas: `200 { "ok": true }`; `400` (marca/modelo ausentes ou erro de inserção); `401`.

### `POST /oleo-specs`
Cadastra especificação de óleo (INSERT OR REPLACE).

Corpo:
```json
{
  "marca": "VOLKSWAGEN",            // obrigatório
  "modelo": "GOL",                  // opcional
  "motor": "1.6",                   // opcional
  "ano_inicio": 2012,               // opcional
  "ano_fim": 2018,                  // opcional
  "viscosidade": "5W30",            // opcional
  "capacidade_litros": 3.5,         // opcional
  "certificacao": "API SN"          // opcional
}
```
Respostas: `200 { "ok": true }`; `400` (marca ausente ou erro); `401`.

### `DELETE /cache/:placa`
Invalidação seletiva de cache por placa (Fase 4). `400` se placa inválida; `401`.
```json
{ "ok": true, "placa": "ABC1D23", "removidos": 1 }
```

### `DELETE /cache`
Limpeza total do cache. `401`.
```json
{ "ok": true, "removidos": 123 }
```

---

## Estabilidade do contrato
Este documento é o contrato de referência para o frontend. Alterações de forma
(campos removidos/renomeados, mudança de semântica de proveniência) são mudanças de
contrato e seguem o mesmo protocolo de portão do `SDD.md`. Novos campos aditivos são
permitidos sem quebra.
