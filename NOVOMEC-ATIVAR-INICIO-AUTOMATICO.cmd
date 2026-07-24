@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\novomec-autostart.ps1" -Action Install
echo.
pause
