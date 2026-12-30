@echo off
setlocal
cd /d "%~dp0"
if "%~1"=="" (
  python -X utf8 scripts\seo-studio\audit.py --open
) else (
  python -X utf8 scripts\seo-studio\audit.py --open --gsc "%~f1"
)
if errorlevel 1 pause
