@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js is needed to host a LAN room.
  echo Opening the standalone edition for local and internet play.
  start "" "%~dp0dist\index.html"
  exit /b
)
node.exe serve.cjs --port 0 --open
if errorlevel 1 pause
