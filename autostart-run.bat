@echo off
for %%D in ("%ProgramFiles%\nodejs" "%ProgramFiles(x86)%\nodejs" "%LocalAppData%\Programs\nodejs") do (
    if exist "%%~D\node.exe" set "PATH=%%~D;%PATH%"
)

if not exist "%~dp0logs" mkdir "%~dp0logs"

cd /d "%~dp0backend"
start "" /b cmd /c "npm run start:dev >> "%~dp0logs\backend.log" 2>&1"

cd /d "%~dp0frontend"
start "" /b cmd /c "npm run dev >> "%~dp0logs\frontend.log" 2>&1"
