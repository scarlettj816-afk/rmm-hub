@echo off
schtasks /delete /tn "RMM Platform Autostart" /f
echo.
echo Autostart removed. The platform will no longer start automatically
echo at login - use start.bat to run it manually from now on.
echo.
echo Note: this doesn't stop it if it's already running right now. To stop
echo it immediately, open Task Manager and end any "Node.js JavaScript
echo Runtime" processes, or just restart your computer.
pause
