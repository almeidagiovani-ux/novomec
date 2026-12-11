# Novomec — entrega da Fase 1

## Fundação

- Next.js 16.5.1, React, TypeScript e Tailwind com página pública, entrada e área protegida. A demonstração oferece dois perfis fictícios com modos distintos.
- PostgreSQL portátil 17.12, build EDB 17.12-3, sem serviço do Windows. Listener em `127.0.0.1:55432`, autenticação SCRAM e bancos separados. Binários e dados ficam em `%LOCALAPPDATA%\Novomec`, fora do OneDrive. SHA-256 verificado antes da extração.
- Drizzle ORM 0.45.4 com migrações de contas, identidades e sessões. Auth.js 5.0.0-beta.32, adaptador Drizzle 1.11.3 e sessão revogável no PostgreSQL. O login Google usa escopos básicos e preserva só o identificador do provedor, sem retenção intencional de tokens OAuth.
- Git local inicializado sem remoto nem commit. `.env.local` ignorado. O brainstorm original conserva o mesmo hash.
- Blueprint, decisões e roadmap atualizados após a revisão do Muse. Nenhuma funcionalidade das fases seguintes foi implementada.

## Execução no Windows

Ambiente observado: Node 24.20.0, npm 11.19.0 e Git 2.56.0.windows.4. Docker fora do PATH.

```powershell
npm ci
npm run db:setup
npm run db:migrate
npm run db:seed
npm run dev
```

Abra `http://localhost:3000`. Leia o [README](../README.md) para parar o banco, configurar Google e repetir o teste HTTP.

## Evidência

- Banco inicializado, iniciado, parado e reiniciado. Migrações aplicadas em banco vazio e em banco de teste isolado.
- Duas execuções do seed produziram exatamente duas contas fictícias.
- Teste HTTP confirmou redirecionamento do visitante, os modos trabalhador e contratante e a revogação da sessão após logout.
- A rota demo retornou HTTP 404 no servidor de produção mesmo com configuração demo ativa. A ausência de credenciais Google exibiu a mensagem prevista.
- Lint, TypeScript, teste de política demo e build passaram.
- Login Google real ainda não testado por falta de credenciais locais. Auditoria npm sem dependências de desenvolvimento retornou zero alertas. A auditoria completa sinalizou quatro entradas moderadas na cadeia de ferramentas de migração Drizzle Kit/esbuild.

## Revisão

A entrega está pronta para revisão técnica do Muse. O próximo escopo previsto é o cadastro mínimo dos dois modos, funções e disponibilidade.
