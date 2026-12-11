# Novomec

Fundação local para a plataforma de trabalho em Limeira e região. Consulte o [blueprint](docs/PRODUCT_BLUEPRINT.md) e o [roadmap](docs/ROADMAP.md).

## Rodar no Windows

Use Node.js 24 e PowerShell. A configuração testável usa PostgreSQL 17.12, build EDB 17.12-3. O setup verifica o SHA-256 publicado antes da extração. Binários, cluster, logs e credenciais ficam em `%LOCALAPPDATA%\Novomec`. O servidor escuta apenas em `127.0.0.1:55432`. [Pacotes oficiais da EDB](https://www.enterprisedb.com/download-postgresql-binaries)

```powershell
npm ci
npm run db:setup
npm run db:status
npm run db:migrate
npm run db:seed
npm run dev
```

Abra [a aplicação local](http://localhost:3000) e escolha uma conta fictícia em **Entrar**. O setup cria `.env.local` caso o arquivo esteja ausente. Para encerrar, pressione Control+C no servidor Next.js e execute `npm run db:stop`. Para retomar o banco, use `npm run db:start`.

## Configuração

| Variável | Origem |
| --- | --- |
| `DATABASE_URL` | Setup local. O modo de demonstração exige `novomec_demo`. Use `novomec_dev` para OAuth e `novomec_test` para testes de banco. Migração e seed atuam no banco selecionado; o seed cria contas fictícias apenas quando `novomec_demo` está selecionado. |
| `AUTH_SECRET` | Gerado localmente no setup. Guarde em `.env.local`. |
| `AUTH_URL` | Origem local, por padrão `http://localhost:3000`. |
| `AUTH_GOOGLE_ID` e `AUTH_GOOGLE_SECRET` | Cliente OAuth do tipo aplicação Web no Google Cloud, quando disponível. Cadastre a URI `http://localhost:3000/api/auth/callback/google`. |
| `DEMO_MODE` | Use `true` apenas para a demonstração local com o seed fictício. |
| `PHOTO_STORAGE_DIR` | Opcional. Por padrão, fotos ficam em `%LOCALAPPDATA%\Novomec\photos`, fora da pasta pública. Um caminho personalizado também precisa ficar fora de `public/`. |

Sem credenciais Google, a página de entrada informa a configuração pendente. Guarde valores reais localmente.

## Perfil local

No primeiro acesso, a área da conta encaminha para `/conta/perfil` quando faltam dados mínimos. Cada conta usa “Quero trabalhar” ou “Quero contratar”. Uma edição explícita no perfil pode substituir o modo e preservar os dados já salvos.

O catálogo fictício local contém barman, garçom, atendente, auxiliar de cozinha, cozinheiro, caixa, segurança, limpeza, churrasqueiro e apoio de eventos. Quem trabalha escolhe uma ou mais funções, nível por função e pelo menos um horário semanal; pode cadastrar vários intervalos por dia e turnos que atravessam a meia-noite. Exceções são registradas por data. Quem contrata informa o estabelecimento. Cidade começa em Limeira e pode ser alterada; apresentação curta e foto são opcionais. Esta etapa não solicita telefone ou WhatsApp.

Após salvar o perfil uma vez, a foto pode ser enviada em JPG, PNG ou WebP de até 2 MB. O servidor confere o conteúdo, reprocessa em JPEG de até 512×512, remove metadados e grava fora de `public/`. A foto só é servida à sessão autenticada da própria conta.

## Verificar

`npm run verify:profiles` e `scripts/verify-local.ps1` exigem o servidor iniciado por `npm run dev` em outro terminal.

```powershell
npm run lint
npm run typecheck
npm test
npm run verify:profiles
npm run build
```

Na demonstração, abra `/conta` antes de entrar e confira o redirecionamento. Entre com cada conta fictícia e complete o formulário de perfil. Edite os modos, funções, níveis, horários e estabelecimento. Confira que horários invertidos sem a opção “no dia seguinte” são rejeitados. Envie uma foto permitida e tente novamente com conteúdo inválido. Com `npm run dev` rodando, `npm run verify:profiles` exercita persistência no PostgreSQL fictício, reativação, preservação de dados ao alternar modos e privacidade do endpoint de foto entre duas sessões temporárias. `powershell -NoProfile -File scripts/verify-local.ps1` verifica os redirects das contas de demonstração e a revogação após logout. Nenhum desses passos abre ou valida visualmente o navegador.

Com o servidor de desenvolvimento em execução, rode `powershell -NoProfile -File scripts/verify-local.ps1` em outro terminal para verificar redirecionamento, login fictício e revogação da sessão após logout.
