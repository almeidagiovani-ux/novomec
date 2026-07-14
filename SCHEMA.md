# SCHEMA.md — Novomec (fonte de verdade do banco real)

> Gerado por introspecção direta de `veiculos.db` e `catalogo.db` (PRAGMA `table_info` /
> `index_list` / `foreign_key_list`), não de documentação. **Este arquivo é a referência
> única de schema** e substitui qualquer descrição anterior que sugerisse `oleo_specs` em
> banco separado.
>
> Bancos: SQLite local (Node `node:sqlite`, `DatabaseSync`). Sem FKs; integridade é por
> casamento de strings. Princípio SDD: *cache é otimização, não fonte de verdade*.

---

## Banco `veiculos.db`

### `aplicacoes` — tabela-mãe de filtros (13.322 linhas)
Catálogo de aplicações veiculares; é a fonte primária de códigos de filtro por
marca/modelo/motor/ano.

| Coluna | Tipo | Uso atual | Estado |
|--------|------|-----------|--------|
| `CodigoAplicacao` | INTEGER PK | id interno | usado |
| `DescricaoFabricante` | TEXT | fabricante exibido | usado |
| `DescricaoAplicacao` | TEXT | nome da aplicação | usado |
| `Versao` | TEXT | versão/exibição | usado |
| `Motor` | TEXT | motorização | usado |
| `AnoInicial` / `AnoFinal` | TEXT | faixa de ano | usado |
| `Combustivel` | TEXT | filtro de matching | usado |
| `FiltroArCabine` | TEXT | filtro ar cabine | usado |
| `LocalArCabine` | TEXT | **selecionado via `SELECT *` mas NUNCA exposto na resposta** | ⚠️ vestigial / revisar |
| `FiltroAr1` | TEXT | filtro ar motor | usado |
| `FiltroLub1` | TEXT | filtro óleo | usado |
| `FiltroComb1` / `FiltroComb2` | TEXT | filtros combustível | usado |
| `FiltroTransmissao` | TEXT | filtro transmissão | usado |
| `FiltroCambioAuto` | TEXT | filtro câmbio automático | usado |
| `search_text` | TEXT | índice de busca (`idx_search`) | usado |
| `ComplementoAplicacao3_1` | TEXT | exibido em `aplicacao_display` | usado |
| `ComplementoAplicacao3_2` … `_50` | TEXT (49 colunas) | **não referenciadas por nenhuma lógica** | ❌ vestigial |

**Decisão proposta (Fase 1):**
- `ComplementoAplicacao3_2.._50`: **remover** (49 colunas) — não há leitura no código. Se
  houver dado útil nelas, migrar o conteúdo para `ComplementoAplicacao3_1` (já usado) antes.
- `LocalArCabine`: **manter ou superfícies** — decidir se será exposto; hoje é morto.

### `veiculos_filtros` — base aprendida (PRIORIDADE de resolução)
Persistência manual/aprendida de filtros por marca/modelo/ano/motor. Consultada **antes**
do catálogo (server.js §3).

| Coluna | Tipo | Nota |
|--------|------|------|
| `id` | INTEGER PK | autoincrement |
| `marca` / `modelo` | TEXT NOT NULL | chave de match |
| `ano_inicio` / `ano_fim` | INTEGER | faixa |
| `motor` | TEXT | motorização |
| `codigo_filtro_oleo` / `_ar` / `_combustivel` / `_cabine` / `_oleo_cambio` | TEXT | códigos por categoria |
| `observacao` | TEXT | texto livre (usado em `aplicacao_display`) |
| `fonte` | TEXT DEFAULT 'manual' | origem |
| `atualizado_em` | TEXT | timestamp |

Unique: `(marca, modelo, ano_inicio, ano_fim, motor)`. **6 entradas** hoje (Gol, CrossFox,
Zafira, Meriva, Corsa, Fit). É fonte de verdade persistente — **não deve ser ignorada pelo
`.gitignore`** (ver Pendências).

### `oleo_specs` — especificações de óleo (FONTE ÚNICA)
**Resolução de ambiguidade SDD:** `oleo_specs` vive **dentro de `veiculos.db`** (não banco
próprio). É a única tabela de óleo do sistema. Alimenta o Tier 1 do pipeline de óleo
(curado `verificado=1` → nacional `oleo_brasil.json` → RapidAPI).

| Coluna | Tipo | Nota |
|--------|------|------|
| `id` | INTEGER PK | autoincrement |
| `veiculo_marca` / `veiculo_modelo` | TEXT | chave |
| `veiculo_motor` | TEXT | motorização |
| `veiculo_ano_inicio` / `veiculo_ano_fim` | INTEGER | faixa |
| `viscosidade` | TEXT | ex: 5W30 |
| `capacidade_litros` | REAL | capacidade |
| `certificacao` | TEXT | spec |
| `fonte` | TEXT DEFAULT 'manual' | origem |
| `verificado` | INTEGER DEFAULT 0 | **0 = não conferido / 1 = conferido manualmente** |

Unique: `(veiculo_marca, veiculo_modelo, veiculo_motor, veiculo_ano_inicio)`.

### `oleo_capacidade` — capacidade + viscosidade VERIFICADAS do fabricante
Fontes (ambas carregadas em runtime por `src/oleocapacidade.js`):
1. **GT Oil (capacidade):** `oleo/tabela-de-aplicacao-gt-oil-marco-2024.pdf` (mar/2024),
   extraído por `oleo/extrair_capacidades_gt.py` → `data/oleo_capacidade_gt.json`.
2. **Maxon Oil (viscosidade + capacidade):** `oleo/TABELA-LUBRIFICACAO-MAXON-OIL-DIGITAL-1.pdf`,
   extraído por `oleo/_maxon_parse.py` → `data/oleo_maxon.json` (**660 modelos / 26 marcas**,
   com `viscosidade` decodificada da legenda de códigos de produto e cabeçalhos de marca
   revertidos, ex. `IDUA`→AUDI).

| Coluna | Tipo | Nota |
|--------|------|------|
| `id` | INTEGER PK | |
| `marca` | TEXT NOT NULL | ~30 marcas (GT: AUDI/CHEVROLET/FORD/KIA/MERCEDES/PORSCHE/TOYOTA; Maxon: +FIAT/VW/RENAULT/PEUGEOT/BMW/CITROËN/HONDA/HYUNDAI/NISSAN/VOLVO/CHERY/LAND ROVER/JEEP/JAC/SUBARU/etc.) |
| `modelo` | TEXT NOT NULL | |
| `motor` | TEXT | despacho/arranjo, ex: `1.4 L4 TFSI/TB 16V (G)` |
| `ano_inicio` / `ano_fim` | INTEGER | faixa (Maxon: `-1` = sem ano) |
| `viscosidade` | TEXT | ex: 5W40 (presente na Maxon; NULL na GT Oil) |
| `capacidade_litros` | REAL NOT NULL | **capacidade do cárter (L)** — dado de segurança |
| `certificacao` | TEXT | linha do fabricante, ex: PERFORMA/ULTRA/PREMIUM/RHINO/LONG LIFE |
| `tipo_veiculo` | TEXT DEFAULT 'leve' | leve |
| `fonte` | TEXT | `GT Oil tabela aplicacao mar/2024` / `Maxon Oil tabela lubrificacao digital` |
| `verificado` | INTEGER DEFAULT 1 | sempre 1 (fabricante) |

Unique: `(marca, modelo, motor, ano_inicio)`. **~1514 veículos** (GT + Maxon).
Uso: em `server.js` §4c a capacidade **e a viscosidade** aqui prevalecem sobre estimativas
de IA/API (override), pois são dados verificados do fabricante. `validarOleo` não se aplica.
`consultarCapacidade` faz **merge**: capacidade vem da melhor linha (ex.: GT Oil com ano
exato) e viscosidade de QUALQUER linha verificada casada (ex.: Maxon), de modo que um
carro presente em ambas as fontes recebe capacidade + viscosidade sem depender de API.
Pendência: GT Oil (FORD, MERCEDES-BENZ) ainda só tem capacidade; visa-se mapear
viscosidade da linha de produtos (`catalogo-digital-gtoil.pdf`) ou de outras tabelas.

### `brand_aliases` — normalização de marca
`alias` (PK) → `fabricante` (NOT NULL). Usada em matching (server.js §3).

### `cross_references` — equivalência de códigos entre marcas
`(codigo_original, marca, codigo_marca)` PK; `consultado_em` timestamp. Alimenta
equivalências de filtro exibidas no frontend.

### `veiculos_cache` — cache volátil de consulta por placa
| Coluna | Tipo | Nota |
|--------|------|------|
| `placa` | TEXT PK | |
| `marca`, `modelo`, `ano_modelo`, `ano_fabricacao`, `cor`, `chassi` | — | dados do veículo |
| `codigo_fipe`, `valor_fipe`, `mes_referencia` | TEXT | FIPE — **armazenados, uso limitado na resposta** |
| `filtro_encontrado` | INTEGER | flag |
| `codigo_filtro_oleo/_ar/_combustivel/_cabine` | TEXT | **escritos, raramente relidos** (filtros vêm de `aplicacao_display`/`dados_ia`) |
| `dados_brutos` | TEXT | JSON bruto da placa API |
| `dados_ia` | TEXT | JSON de sugestão IA (nunca cacheado como verificado) |
| `motor` | TEXT | motorização |
| `consultado_em` / `atualizado_em` | TEXT | timestamps |

**Nota:** volátil por design (`clear-cache` zera). Não é fonte de verdade.

---

## Banco `catalogo.db`

### `produtos` — catálogo de peças (enriquecimento)
| Coluna | Tipo | Uso |
|--------|------|------|
| `id` | INTEGER PK | |
| `codigo` | TEXT UNIQUE | chave de produto |
| `tipo` | TEXT | tipo de filtro |
| `imagem` | TEXT | path imagem |
| `dimensoes` | TEXT | dims |
| `descricao_es` / `descricao_en` | TEXT | descrição (usada em match/enriquecimento) |
| `ean` | TEXT | EAN |

Usada para enriquecer resposta com nomes de produto e busca `/produtos`.

---

## Integridade / Índices
- **Nenhuma foreign key** em nenhum banco. Relacionamentos são por string (marca/código).
- Índices existentes: `idx_search` em `aplicacoes.search_text`; auto-índices de PK/UNIQUE.
- Sem índice em `veiculos_filtros.marca/modelo` além do UNIQUE composto — suficiente p/
  volume atual.

## Pendências — DECISÕES REGISTRADAS (portão Fase 1 aprovado)
1. **`.gitignore`**: `veiculos.db` **VERSIONADO** (fonte de verdade: `veiculos_filtros` +
   `oleo_specs`). `catalogo.db` permanece ignorado (recriável). Arquivos `-shm`/`-wal`
   seguem ignorados. → commit: `b1a6386`+seguintes.
2. **Colunas vestigiais MANTIDAS por ora** (apenas documentadas): `ComplementoAplicacao3_2.._50`
   (49 colunas) e `LocalArCabine` (selecionada, não exposta). Remoção futura via migração
   numerada e reversível, se decidida.
3. `codigo_fipe/valor_fipe/mes_referencia` e `codigo_filtro_*` em `veiculos_cache`: mantidos
   como metadata; cache segue volátil por design.
