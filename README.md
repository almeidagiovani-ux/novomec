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

## Dados e oficinas

O Novomec usa dois níveis de SQLite:

- `data/control/control.db`: usuários, sessões, oficinas, cobrança e auditoria;
- `data/tenants/<storageKey>/tenant.db`: consultas, checklists e ordens de serviço de uma única oficina.

O banco de uma oficina é resolvido pelo registro central e pela membership autenticada. O navegador
não escolhe arquivo, caminho, slug ou tenant. Inadimplência bloqueia as rotas operacionais sem apagar
dados.

## Rodar localmente

Instale as dependências e prepare os bancos:

```powershell
npm install
npm run local:prepare
npm run tenant:migrate-all
npm run tenant:verify-all
npm run build
```

Para uso diário, os atalhos cuidam do servidor, da ponte do WhatsApp e do Cloudflare Tunnel:

```powershell
.\NOVOMEC-LIGAR.cmd
.\NOVOMEC-STATUS.cmd
.\NOVOMEC-PARAR.cmd
```

O acesso local fica em `http://localhost:3000`. O endereço temporário da Cloudflare é gravado em
`NOVOMEC-ACESSO.txt` enquanto o sistema estiver ligado.

## Cadastro e e-mail

Com `EMAIL_PROVIDER=local`, ativações e recuperações ficam em `data/dev-mail`. Durante `npm run dev`,
podem ser abertas somente neste computador em `http://localhost:3000/dev/mailbox`. A compilação de
produção sempre responde 404 nessa rota. Para entrega real, configure `EMAIL_PROVIDER=smtp` e as
variáveis `SMTP_*` descritas em `.env.example`.

## Stripe Billing

O plano esperado é **Novomec Essencial**, mensal, por **R$ 127,00**. O backend escolhe Product e
Price; o navegador nunca envia esses identificadores. O ambiente local aceita somente recursos e
chaves de teste:

```powershell
npm run billing:validate-catalog
npm run billing:reconcile
```

Configure `sk_test_...`, um Product de teste, um Price recorrente de teste e o `whsec_...` gerado
pelo Stripe CLI. Chaves live nunca devem ser colocadas no notebook ou no repositório.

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

## Executar em servidor

O container precisa de volume persistente para todo o diretório `data`. Consultas, tenants, sessões
e auditoria devem sobreviver a reinícios e atualizações.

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
