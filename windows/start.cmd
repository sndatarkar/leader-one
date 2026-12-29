@echo off
rem Starts the app and keeps it running. Close this window to stop the app.
cd /d "%~dp0.."
:run
node server.mjs
if errorlevel 3 if not errorlevel 4 goto already
echo.
echo The app stopped. Starting it again in 10 seconds. Close this window to stop it.
timeout /t 10 /nobreak >nul
goto run
:already
timeout /t 10 >nul
