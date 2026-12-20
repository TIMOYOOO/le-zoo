@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0updater.ps1"
if errorlevel 1 echo. & echo La mise a jour a echoue : envoie une capture de cette fenetre sur le Discord.
pause
