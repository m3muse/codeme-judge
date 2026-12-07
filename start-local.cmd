@echo off
cd /d "%~dp0"
python start-local.py
if errorlevel 1 pause
