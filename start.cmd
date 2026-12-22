@echo off
start "" http://localhost:5200/
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" -Port 5200
