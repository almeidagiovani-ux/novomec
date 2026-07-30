@echo off
cd /d "%~dp0"
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "scripts\configure-cloudflare-tunnel.ps1"
if errorlevel 1 (
  echo.
  echo Nao foi possivel salvar a configuracao.
  pause
)
