@echo off
echo ========================================
echo   RMM Platform - Enable Autostart
echo ========================================
echo.
echo This makes the backend + dashboard start automatically every time
echo you log into Windows, silently in the background - no more manually
echo running start.bat.
echo.
echo Prerequisite: you should have already run start.bat successfully at
echo least once (so dependencies are installed). If you haven't, cancel
echo this (Ctrl+C) and run start.bat first.
echo.
pause

set "SCRIPT_DIR=%~dp0"

schtasks /create /tn "RMM Platform Autostart" /tr "wscript.exe \"%SCRIPT_DIR%run-hidden.vbs\"" /sc onlogon /f

if %errorlevel% neq 0 (
    echo.
    echo Failed to create the scheduled task. Try right-clicking this file
    echo and choosing "Run as administrator", then try again.
    pause
    exit /b 1
)

echo.
echo Autostart configured. Starting it right now for this session too...
wscript.exe "%SCRIPT_DIR%run-hidden.vbs"

echo.
echo ========================================
echo Done. From now on, the platform starts automatically whenever you
echo log into Windows - nothing to run manually.
echo.
echo Give it ~20-30 seconds after login, then open http://localhost:3000
echo.
echo Logs (if something looks wrong): logs\backend.log and logs\frontend.log
echo To turn this off later: run autostart-uninstall.bat
echo ========================================
pause
