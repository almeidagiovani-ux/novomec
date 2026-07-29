@echo off
setlocal
cd /d "%~dp0"

if not exist ".tmp" mkdir ".tmp"
set "TEMP=%CD%\.tmp"
set "TMP=%CD%\.tmp"
set "VITEST_TEMP_DIR=%CD%\.tmp"

echo Novomec - validacao local
echo --------------------------

call npm.cmd run local:prepare || exit /b 1
call npm.cmd run tenant:verify-all || exit /b 1
call ".\node_modules\.bin\eslint.cmd" . || exit /b 1
call ".\node_modules\.bin\tsc.cmd" --noEmit || exit /b 1
call ".\node_modules\.bin\vitest.cmd" run --pool=threads || exit /b 1
call ".\node_modules\.bin\playwright.cmd" test || exit /b 1
call ".\node_modules\.bin\next.cmd" build || exit /b 1

echo.
echo QA concluido com sucesso.
