@echo off
setlocal
powershell.exe -NoLogo -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0scripts\start-local.ps1"
if errorlevel 1 (
    if /i not "%~1"=="--no-pause" pause
    exit /b 1
)
exit /b 0
