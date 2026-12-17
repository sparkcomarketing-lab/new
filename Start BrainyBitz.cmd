@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 goto node_missing
where npm >nul 2>&1
if errorlevel 1 goto node_missing
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a==22&&b>=12)?0:1)"
if errorlevel 1 goto node_missing
if not exist "node_modules\electron\cli.js" (
  echo Installing the desktop browser on first run...
  call npm ci --omit=dev --no-audit --no-fund
  if errorlevel 1 goto fail
)
call npm start
if errorlevel 1 goto fail
exit /b 0
:node_missing
echo Install current Node.js LTS for Windows from https://nodejs.org/ then reopen this file.
pause
exit /b 1
:fail
echo BrainyBitz could not start. Copy the error text above, without passwords or keys.
pause
exit /b 1
