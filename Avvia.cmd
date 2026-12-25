@echo off
cd /d "%~dp0"
node.exe -e "require('node:sqlite')" >nul 2>nul
if errorlevel 1 (
  echo Installa Node.js 24 o successivo per avviare LamaDesk.
  pause
  exit /b 1
)
node server.mjs --open
if errorlevel 1 pause
