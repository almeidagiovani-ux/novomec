# Novomec

Consulta veicular, filtros e oleo com catalogos tecnicos consolidados em SQLite.

## Base local

O arquivo `prisma/novomec.seed.db` e o snapshot limpo usado em novas instalacoes. Ele contem:

- 5.133 recomendacoes de oleo;
- 3.439 aplicacoes de filtros;
- 7.802 correspondencias de filtros;
- 182.476 registros consolidados da frota nacional;
- 7 evidencias tecnicas curadas.

O uso normal consulta o banco. PDFs e OCR nao sao necessarios no servidor. Placas novas ainda usam
o provedor de identificacao configurado e, apos uma resposta valida, ficam gravadas no SQLite para
as consultas seguintes.

## Rodar localmente

Na primeira execucao, `run_server.bat` cria o banco de trabalho a partir do snapshot, aplica as
migracoes e inicia a aplicacao:

```powershell
.\run_server.bat
```

Para configurar manualmente, crie `.env` com:

```env
DATABASE_URL="file:./dev.db"
```

Depois execute:

```powershell
.\node_modules\.bin\prisma.cmd generate
.\node_modules\.bin\prisma.cmd migrate deploy
.\node_modules\.bin\next.cmd dev
```

Abra `http://localhost:3000`.

## Atualizar os catalogos de oleo

O OCR e executado localmente e possui cache por tabela. Instale as dependencias de manutencao com
`pip install -r requirements-ocr.txt` e execute:

```powershell
$tmp=(Resolve-Path .tmp).Path; $env:TEMP=$tmp; $env:TMP=$tmp
python scripts/extract-image-oil-catalogs.py
python scripts/extract-oil-catalogs.py
.\node_modules\.bin\tsx.cmd scripts\import-oil-catalogs.ts
node scripts\build-local-database.mjs
```

O importador valida estrutura, marcas, capacidades e confianca antes de substituir os dados.

## Publicar com Docker

O container copia o snapshot para um volume persistente na primeira inicializacao. Consultas novas
continuam armazenadas entre reinicios e atualizacoes.

```powershell
docker compose up --build -d
```

Variaveis sensiveis devem ser configuradas no ambiente do servidor, nunca no repositorio. Para
SQLite, use uma unica instancia da aplicacao com volume persistente. Plataformas serverless com
sistema de arquivos efemero nao sao adequadas para esta configuracao.

## Recriar o banco

O seed importa, em ordem, a base legada, evidencias tecnicas, oleos e filtros. A frota nacional e
reimportada quando o TXT local estiver presente.

```powershell
.\node_modules\.bin\prisma.cmd migrate reset
```

## Qualidade

```powershell
run_qa.bat
```

O gate executa lint, TypeScript, testes unitarios/integracao, testes de navegador e build de
producao. A arquitetura de curadoria esta em `docs/CURATION_ARCHITECTURE.md`.
