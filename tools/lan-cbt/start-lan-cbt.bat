@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20 or newer is required. Install the LTS version from https://nodejs.org/ and reopen this file.
  pause
  exit /b 1
)
if not exist ".env.lan" (
  copy ".env.lan.example" ".env.lan" >nul
  echo Created .env.lan from the template.
  echo Edit .env.lan and set LAN_CBT_ADMIN_PASSWORD, LAN_SYNC_SECRET, and LAN_CBT_DATA_KEY, then run this file again.
  notepad .env.lan
  pause
  exit /b 1
)
node --env-file=.env.lan lan-cbt-server.mjs
if errorlevel 1 pause
endlocal
