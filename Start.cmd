@echo off
powershell.exe -NoProfile -File "%~dp0bin\start-wamp.ps1"
if not errorlevel 1 start "" "http://127.0.0.42:8086/"
