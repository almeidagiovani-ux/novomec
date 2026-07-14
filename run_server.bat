@echo off
setlocal
cd /d "%~dp0"

echo.
echo Novomec - servidor local
echo ------------------------
echo Iniciando em http://localhost:3000
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao encontrado. Instale o Node.js 22 ou superior.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules\next\dist\bin\next" (
  echo Dependencias nao encontradas. Rode npm install ou reinstale as dependencias do projeto.
  echo.
  pause
  exit /b 1
)

if not exist "prisma\dev.db" (
  if not exist "prisma\novomec.seed.db" (
    echo Banco local de distribuicao nao encontrado.
    echo.
    pause
    exit /b 1
  )
  echo Preparando o banco local pela primeira vez...
  copy /Y "prisma\novomec.seed.db" "prisma\dev.db" >nul
)

if not defined DATABASE_URL if not exist ".env" set "DATABASE_URL=file:./dev.db"

call ".\node_modules\.bin\prisma.cmd" migrate deploy || (
  echo.
  echo Nao foi possivel preparar o banco local.
  pause
  exit /b 1
)

node ".\node_modules\next\dist\bin\next" dev -p 3000

echo.
echo O servidor foi encerrado.
pause
