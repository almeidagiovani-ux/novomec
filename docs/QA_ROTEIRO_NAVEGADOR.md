# QA local em Chromium

O teste usa contas e endereços sintéticos, o servidor standalone em `127.0.0.1:3189` e um PostgreSQL descartável em `127.0.0.1:55439`. O Chromium executa a jornada em contextos novos. A instalação usa um perfil persistente temporário, com remoção do app ao terminar. A consulta de CEP é simulada no servidor exclusivamente nas duas entradas sintéticas. A sessão se inicia por cookie vinculado a uma conta de teste criada diretamente no banco. Google real, consulta de CEP real, Maps e entrega Push ficam fora do exercício.

## Reproduzir no Windows

No checkout, tenha o Playwright disponível fora do runtime do produto e um executável Chromium compatível. Nesta execução foram usados o Playwright `1.66.0-alpha-2026-12-10` no cache do npm e o Chromium `158.0.8127.18` do cache do Playwright. Indique os caminhos locais da ferramenta no ambiente.

```powershell
$env:VISUAL_QA_PLAYWRIGHT = 'CAMINHO_PARA_A_PASTA_PLAYWRIGHT'
$env:VISUAL_QA_CHROMIUM = 'CAMINHO_PARA_O_CHROMIUM_EXE'
$env:VISUAL_QA_HEADED_INSTALL = '1'
$pg = Join-Path $env:LOCALAPPDATA 'Novomec\tools\postgresql-17.12-3\pgsql\bin'
$data = Join-Path $env:TEMP ('freelimeira-visual-db-' + [guid]::NewGuid().ToString('N'))
if (Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object LocalPort -in @(55439,3189)) { throw 'Uma porta do QA está ocupada' }
& (Join-Path $pg 'initdb.exe') -D $data -U visual_qa --encoding=UTF8 --locale=C --auth=trust
if ($LASTEXITCODE -ne 0) { throw 'initdb falhou' }
& (Join-Path $pg 'pg_ctl.exe') start -w -D $data -l (Join-Path $data 'server.log') -o '-h 127.0.0.1 -p 55439'
if ($LASTEXITCODE -ne 0) { throw 'pg_ctl falhou' }
try {
    & (Join-Path $pg 'createdb.exe') -h 127.0.0.1 -p 55439 -U visual_qa freelimeira_visual_qa
    if ($LASTEXITCODE -ne 0) { throw 'createdb falhou' }
    @'
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
const sql = postgres("postgres://visual_qa@127.0.0.1:55439/freelimeira_visual_qa");
try { await migrate(drizzle(sql), { migrationsFolder: "drizzle" }); } finally { await sql.end(); }
'@ | node --input-type=module
    if ($LASTEXITCODE -ne 0) { throw 'migração falhou' }
    npm run build:release
    if ($LASTEXITCODE -ne 0) { throw 'build falhou' }
    $standalone = Join-Path (Get-Location) '.next-release\standalone'
    $static = Join-Path $standalone '.next-release\static'
    New-Item -ItemType Directory -Force -Path $static | Out-Null
    Copy-Item '.next-release\static\*' -Destination $static -Recurse -Force
    Copy-Item 'public' -Destination $standalone -Recurse -Force
    node scripts/verify-browser-qa.mjs (Join-Path $standalone 'server.js')
    if ($LASTEXITCODE -ne 0) { throw 'QA falhou, consulte resultado.json' }
} finally {
    & (Join-Path $pg 'pg_ctl.exe') stop -w -D $data -m fast
}
```

O verificador imprime a pasta das capturas e de `resultado.json`. O desktop usa 1440×900 e a janela estreita usa 360×844. A janela estreita representa uma largura de telefone no Chromium desktop.

## Resultado de 11/12/2026

- A jornada incluiu entrada com Google indisponível, cadastro das duas contas, seleção de Garçom e Cumim com níveis separados, publicação, busca, detalhe, interesse, seleção e confirmação pelos dois lados. Os controles principais receberam foco visível por teclado sem sobreposição. Em 26 telas capturadas, a largura do documento permaneceu dentro da janela. O endereço residencial sintético ficou ausente do detalhe e do compromisso.
- No cabeçalho claro, o contraste de “Limeira” subiu de 2,28:1 para 5,06:1. A revisão de contraste é pontual. O símbolo e o destaque do cabeçalho escuro mantiveram a cor anterior.
- Em ambas as larguras, desligar a rede mostrou o aviso na tela aberta. A navegação seguinte exibiu somente a tela offline neutra. Ao religar e navegar novamente, o compromisso confirmado apareceu. Cache Storage continha somente os cinco recursos públicos esperados.
- O Chromium desktop aceitou a instalação pelo CDP, iniciou o app e confirmou `display-mode: standalone`. O teste desinstalou o app do perfil descartável. A instalação nativa em Android ou iOS, o splash em dispositivo físico e o fluxo de confirmação pelo menu do navegador ainda precisam de revisão manual.
- O comando terminou com código 0. O relatório registrou 34 verificações, sem erros de página, falhas de layout ou solicitações externas iniciadas pelas páginas. As capturas e as contas sintéticas ficam fora do pacote Linux.
