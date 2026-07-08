@echo off
setlocal enabledelayedexpansion

echo ========================================
echo   RMM Platform - Starting (no Docker)
echo ========================================
echo.

where node >nul 2>nul
if %errorlevel% equ 0 goto :node_found

echo Node.js not found on PATH - checking common install locations...

for %%D in ("%ProgramFiles%\nodejs" "%ProgramFiles(x86)%\nodejs" "%LocalAppData%\Programs\nodejs") do (
    if exist "%%~D\node.exe" (
        echo Found Node.js at: %%~D
        set "PATH=%%~D;%PATH%"
        goto :node_found
    )
)

echo.
echo ERROR: Node.js is genuinely not installed (or installed somewhere
echo this script doesn't know to check).
echo.
echo 1. Download it from https://nodejs.org (the LTS / green button)
echo 2. Run the installer, make sure "Add to PATH" stays checked
echo 3. RESTART YOUR COMPUTER (this step is required, not optional -
echo    Windows won't recognize the new PATH until you do)
echo 4. Run start.bat again
pause
exit /b 1

:node_found
echo Using Node.js:
node -v
echo.

if not exist "backend\.env" (
    echo No backend\.env found yet.
    echo Copy backend\.env.example to backend\.env and fill it in first
    echo ^(see README.md for exactly what to fill in^), then run this again.
    pause
    exit /b 1
)

if not exist "frontend\.env.local" (
    echo No frontend\.env.local found yet.
    echo Copy frontend\.env.local.example to frontend\.env.local first,
    echo then run this again.
    pause
    exit /b 1
)

echo [1/4] Installing backend dependencies (first run only, may take a minute)...
cd backend
call npm install
if %errorlevel% neq 0 goto :error

echo [2/4] Setting up the database...
call npx prisma generate
call npx prisma db push
if %errorlevel% neq 0 goto :error

echo [3/4] Starting backend on http://localhost:4000 ...
start "RMM Backend" cmd /k "npm run start:dev"
cd ..

echo [4/4] Starting dashboard on http://localhost:3000 ...
cd frontend
call npm install
start "RMM Dashboard" cmd /k "npm run dev"
cd ..

echo.
echo ========================================
echo Both services are starting in their own windows.
echo Give them ~15 seconds, then open: http://localhost:3000
echo Close those two windows (or Ctrl+C in each) to stop everything.
echo ========================================
pause
exit /b 0

:error
echo.
echo Something failed above - scroll up to see the error message.
pause
exit /b 1
