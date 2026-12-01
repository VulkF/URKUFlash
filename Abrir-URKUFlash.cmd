@echo off
setlocal
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\open-emulator.ps1"
set "URKUFLASH_EXIT=%ERRORLEVEL%"
if not "%URKUFLASH_EXIT%"=="0" pause
exit /b %URKUFLASH_EXIT%
