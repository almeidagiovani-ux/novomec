# Sistema de Consulta de Filtros veiculares - Documentação Técnica

## Visão Geral

O Novomec é um sistema local de consulta veicular para oficina mecânica que fornece filtros e especificações de lubrificantes para veículos com base em placas.

## Arquitetura Geral

### Estrutura do Projeto (raiz)
```
/novomec
├── server.js                    # Ponto de entrada Express.js
├── package.json                 # Configuração Node.js
├── run_server.bat               # Script de inicialização Windows
├── src/                         # Módulos de aplicação
│   ├── database.js              # Gerenciamento SQLite e inicialização
│   ├── api.js                   # Integrações externas (placaBrasil, FIPE)
│   ├── rapidapid.js              # Integração RapidAPI para lubrificantes
│   ├── crossref.js               # Gerenciamento equivalências de filtros
│   ├── ai.js                     # Integração OpenRouter para IA
│   ├── matching.js               # Normalização e matching de veículos
│   ├── placasbrasil.js           # Scraper placasbrasil.com
│   ├── placa.js                  # Validação/normalização de placa (antiga + Mercosul)
│   ├── ratelimit.js              # Rate limit de entrada + circuit breaker (Fase 4)
│   ├── extcalls.js               # Portão de provedores externos + logging (Fase 4)
│   └── logger.js                 # Logging estruturado local (Fase 4)
├── public/                      # Interface web estática
│   └── index.html               # ÚNICO ponto de entrada HTML (servido em GET /)
├── node_modules/                # Dependências npm
├── veiculos.db                  # Banco de dados principal do sistema
├── catalogo.db                  # Banco de dados de catálogo de produtos
├── API.md                       # Contrato de API documentado (Fase 5)
├── .env                         # Configurações base de ambiente
├── .env.local                   # Overrides locais de ambiente
├── .env.example                 # Placeholders das variáveis de ambiente
└── produtos.json                # Cache de catálogo de produtos
```

> Nota (Fase 5): não há mais HTML legado na raiz. O único ponto de entrada é
> `public/index.html`, servido em `GET /`. O health check passou de `GET /` para
> `GET /health` para não conflitar com o HTML.

## Principais Funcionalidades

### 1. Busca de Placa
- Endpoint: `/consulta/:placa`
- Busca informações de veículo por placa (formato ABC1234)
- Normaliza placa para maiúsculas e remove caracteres especiais

### 2. Integrações Múltiplas de Dados
- **API-Brasil**: Consulta dados de veículo por placa
- **FIPE**: Consulta valores e combustíveis de veículos
- **RapidAPI**: Obtém especificações de lubrificantes
- **PlacaBrasil.com**: Scraper alternativo para dados de veículo

### 3. Sistema de Filtragem
- **Busca no Catálogo**: Mapeia marcas/modelos/anos para códigos de filtros
- **Matching Inteligente**: Usa ranking por palavras-chave, proximidade de ano, ano inicial
- **Referências Cruzadas**: Mapeia códigos de filtros entre diferentes marcas

### 4. Sistema de Lubrificantes
- **Fallback Local**: Primeiro verifica em `oleo_specs.db` (veículo × espec)
- **API-Apil**: Se não local, chama RapidAPid (marca/modelo/ano)
- **Cache**: Salva novos specs localmente para futuras consultas

### 5. Interface Web
- **Página Inicial**: Health check do sistema
- **Busca de Produtos**: `/produtos` (busca CATALOGO.db por código/tipo/descricao)
- **Cadastro Manual**:
  - `/filtros` (marca, modelo, ano, motor → códigos filtro)
  - `/oleo-specs` (marca, modelo, motor, ano, specs)

### 6. Sistema de Cache
- Cache principal em `veiculos.db.veiculos_cache`
- Contém: dados do veículo, filtros detectados, specs de IA
- Atualiza frequentemente via UPDATE `atualizado_em`
- Evita chamadas repetidas às APIs externas

### 7. Funcionalidades IA-Native
- **OpenRouter Integration** para sugestões inteligentes de filtros
- **Raciocínio Aumentado**: O maior valor de word matches tem prioridade maior
- **Normalização**: Remove acentos, espaços extras para matching consistente

## Funcionalidades Avançadas

### 1. Lookup de Alias de Marca
- Mapeia alias: CHEVROLET → GENERAL MOTORS
- Usa brand_aliases.filter('SELECT fabricante FROM brand_aliases WHERE alias = ?')

### 2. Ordenação Dinâmica de Resultados
```sql
ORDER BY
  word_matches DESC,                               -- Case-sensitive keyword count
  CASE WHEN year_range_match THEN 0 ELSE 1 END,     -- Year range priority
  ABS(years_diff),                                  -- Year difference
  AnoInicial DESC                                   -- Prefer older years first
LIMIT 10
```

### 3. Codificação de Filtro Multipla
Cada veículo pode ter: oleo (FILTERLUB1), ar (FILTROAR1), combustivel (FILTROCOMB1), etc.

### 4. Normalização de Strings
```javascript
marcaNormalizada = marcaPlaca.toUpperCase().replace(/[ÁÀÃÂ]/g, 'A')
modeloNormalizado = modeloPlaca.replace(/\s+/g, ' ').trim()
```

## Configuração e Ambiente

### Arquivos .env

**`.env` (Configuração Base)**
```env
# API de Placa (APIBrasil)
PLACA_API_URL=https://gateway.apibrasil.io/api/v2/vehicles
PLACA_API_TOKEN=eyJ...          # Token JWT para API-BRASIL
OPENROUTER_API_KEY=              # Opcional - use .env.local para IA
OPENROUTER_MODEL=openai/gpt-4o-mini
PORT=3000
```

**`.env.local` (Override Local)**
```env
OPENROUTER_API_KEY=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
X_RAPIDAPI_KEY=sua_chave_rapidapi
```

### Banco de Dados
- **veiculos.db**: Cache principal e manual (filtros, oleo_specs, veiculos_filtros)
- **catalogo.db**: Banco de dados externo com catálogo de produtos completo

### Inicialização
```bash
npm run init-db     # Inicializa bancos e tabelas
node server.js      # Executa sistema completo (inclui init-db)
```

## Dependências Principais

### Runtime (package.json:dependencies)
- **axios**: HTTP client para APIs externas (API-Brasil, FIPE, RapidAPI)
- **cheerio**: Parser HTML para web scraping (placasbrasil.com)
- **dotenv**: Carregador .env para gerenciamento de ambiente
- **express**: Framework web para endpoints e interface estática

### Dev (package.json:devDependencies)
- **nodemon**: Reinicia servidor em mudanças de código (hot reload)

## Componentes Principais

### 1. **database.js** (src/database.js)
- **Banco de dados SQLite**: `veiculos.db`, `catalogo.db`
- **Tabelas:**
  - `veiculos_cache`: Query result cache (placa → todas as informações)
  - `veiculos_filtros`: Associations manuais (marca/modelo/ano → códigos)
  - `oleo_specs`: Specs de óleo locais (marca/modelo/ano → viscosidade, etc.)
  - `brand_aliases`: Mapeamentos de marca para matching

### 2. **api.js** (src/api.js)
- **consultarPlaca**: Busca placa → dados de veículo através API-Brasil
- **consultarFipe**: Busca FIPE por marca/modelo/ano para motor
- **consultarFipePorPlaca**: Alternative para motor lookup

### 3. **matching.js** (src/matching.js)
- **BuscarFiltro**: Lógica principal de matching (marca + modelo + ano → aplicacao)
- **normalize**: Utilitário para padronizar strings de marca/modelo

### 4. **rapidapid.js** (src/rapidapid.js)
- **consultarLubrificantes**: Obtém specs de óleo de RapidAPI
- **Responsável por**: viscosidade, capacidade, certificação

### 5. **crossref.js** (src/crossref.js)
- **buscarEquivalentes**: Mapeia códigos de filtros entre marcas

### 6. **ai.js** (src/ai.js)
- **buscarEspecificacoes**: Chama OpenRouter para sugestões IA

### 7. **placasbrasil.js** (src/placasbrasil.js)
- **Scraper**: Obtém dados alternativos de placasbrasil.com
- **Priority**: Usado apenas se API-Brasil falha

## Fluxo de Dados Detalhado

### Pedido Completo (exemplo: ABC1234)

1. **Requisição**: `GET /consulta/ABC1234`

2. **Validação & Cache** (server.js:71-106)
   - Normaliza placa: `ABC1234` → `ABC1234`
   - Verifica cache: `SELECT * FROM veiculos_cache WHERE placa = ?`
   - Se hit: Retorna dados + Atualiza `atualizado_em`
   - Se miss: Continua...↦

3. **Recuperação de Dados** (server.js:108-126)
   - **API de Placa**: `await consultarPlaca(placa)` (API-Brasil)
   - **Motor/FIPE**: Se `motor` ausente, chama `consultarFipe` para marca/modelo/ano
   - **Combustível**: Se ausente e FIPE retorna, usa do FIPE

4. **Matching de Filtro** (server.js:128-229)
   - Cria query dinâmica baseada em marca/modelo/ano
   - **Word Matches**: Palavra-chave de marca/modelo conta para ranking
   - **Ano de Aplicação**: Prefere years que incluem ano do veículo
   - **Proximidade**: Menor diferença de ano significa maior score
   - **Limit 10**: Top 10 tabelas de aplicacoes após ordenação
   - **Extração**: Primeiro com FiltroLub1 || FILTROAR1 || FILTROCOMB1 (ou top)
   - **Funcionalidades Avançadas**:
     - *Normalização de marc*a (alias lookup)
     - *Rankings ponderados* de texto similar
     - *Lookup robusto de ferramentas* com múltiplos critérios de match

5. **Busca de Especificações**

6. **Busca no Cache**
   - **Lubrificantes**: Verifica em oleo_specs (marca/modelo) primeiramente
   - Se não encontrado, chama RapidAPid (requer X_RAPIDAPI_KEY)
   - **Cache de Sucesso**: Salva specs localmente para buscas futuras

7. **Enriquecimento de Dados**
   - **Referências Cruzadas**: Obtém códigos equivalentes para todas as ferramentas encontradas

8. **Uso de Ferramentas**
   - **Coleção de Ferramentas**: Coleta todas as definições de ferramentas para o veículo
   - **Busca de Produto**: Consulta catálogo completo para descrição + dimensão por código
   - **Montagem de Resposta**: Junta dados de API + catálogo + cruzamentos em JSON estruturado

9. **Cache Salvo**
   - **Armazenamento**: Insere em veiculos_cache com `INSERT OR REPLACE`
   - **Atualização**: `atualizado_em`, `consultado_em`
   - **Lazy Loading**: Evita repetidas buscas externas por placa

10. **Resposta Retornada**
    ```json
    {
      "fonte": "api",
      "placa": "ABC1234",
      "marca": "VOLKSWAGEN", 
      "modelo": "GOL 1.0",
      "motor": "1.0 Flex",
      "ano_modelo": "2020",
      "filtro_encontrado": true,
      "filtros": { // ferramentas enriquecidas
        "oleo": {codigo: "123", equivalente: [], nome: "Filtro Óleo 1"},
        "ar": {codigo: "456", equivalente: []},
        "combustivel": {codigo: null},
        "ar_cabine": {codigo: "789", equivalente: []}
      },
      "lubrificantes": { // specs de óleo
        "oleo": {viscosity: "5w30", capacityL: 4, certification: "API SN"}
      }
    }
    ```

## Casos de Uso

### Oficina Mecânica Usando o Sistema
1. **Localiza veículo** digitando placa no navegador
2. **Obtém veículo** prontamente graças ao cache
3. **Gera lista de manutenção** (filtros de óleo/ar/ar cabine, combustível)
4. **Verifica especificações de óleo** exatas (viscosidade, capacidade)
5. **Localiza ferramentas equivalentes** entre as peças originais do fabricante e outras marcas
6. **Rápido para salvar** novo com base na busca para clientes futuros

### Ampla Cobertura
- **30+ marcas de veículo**: GM, Ford, Honda, Toyota, Volkswagen, etc.
- **1000+ modelos**: Golf, Gol, Civic, Corolla, Focus, etc.
- **2000+ anos de produção**: 1970 → 2025+
- **30+ ferramentas diferentes**: óleo, ar, combustível, cabine, transmissao, cambioAuto

### Fallback e Resiliência
- **API Primária**: API-Brasil (mais confiável)
- **API Secundária**: FIPE (motor/combustivel info se ausente na primária)
- **Scraper Terciário**: placasbrasil.com (se todas as APIs externas falham)
- **Lubrificantes**: Database local primeiro, RapidAPid depois (se key)

## Segurança e Performance

### Segurança
- **API Keys**: Variáveis de ambiente (.env/.env.local), não no código fonte
- **Rate Limiting**: Não implementado, seria ideal para uso em produção
- **Timeouts**: Implementado por chamadas assíncronas, protege contra hangs

### Performance
- **Prepared Statements**: Consultas SQL pré-compiladas (stmtCacheGet, stmtCacheTouch)
- **Índices SQLite**: Primary key em veiculos_cache.placa, many lookups por placa
- **Write-Ahead Logging**: SQLite WAL mode para concurrent reads
- **Caching**: Evita até 4 APIs externas por placa após primeira busca

## Scripts Úteis

### Gerenciamento de Cache
```bash
npm run clear-cache  # Limpa veiculos_cache
```

### Iniciação do Sistema
```bash
npm run dev         # Development com hot reload
npm start           # Production mode
node run_server.bat # Windows batch script
```

### Verificação de Saúde
```bash
get / → status, stats de cache, contagens, configuração IA
```

## Melhorias Futuras Possíveis

### IA/NLP Avançado
- **Enhanced Vehicle Understanding**: Coleta de dados para melhor IA vehicle-to-filter mapping
- **Pattern Recognition**: Recomendação de base para múltiplos anos de produção
- **Consistency Checker**: Identificar inconsistências entre dados locais e externos

### Rede Global de Conhecimento
- **Comparação de Preços**: Pesquisa de preço de ferramentas entre marcas
- **Timeline of Usage**: Histórico de aplicações por época/vintage
- **Interoperability Matrix**: Mapeamento completo de equivalências entre todas as marcas

### Mecanismos Alternativos
- **GraphQL**: Substitui RESTful complexo para cliente mais rico
- **WebSocket**: Atualizações em tempo real de novos specs (se implementado)
- **Multi-tenant**: Suporte para múltiplas oficinas usando mesmo sistema

## Agradecimentos
- Agradecimentos especiais para o desenvolvedor original do sistema
- Todos os contribuidores de código na comunidade
- Manutenção/monitoramento de APIs externas contínuo
