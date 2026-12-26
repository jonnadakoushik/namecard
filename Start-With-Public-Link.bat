@echo off
title BGMI Broadcast HUD Studio (Public Remote Link)
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed. Please install Node.js LTS from https://nodejs.org/
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies for first run...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed. Check your internet connection.
    pause
    exit /b 1
  )
)

echo Starting BGMI Broadcast HUD Server + Public Remote Link...
start "" cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:3000/admin"
node server.js --tunnel
pause
