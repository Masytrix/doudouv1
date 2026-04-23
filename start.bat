@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"
set "ROOT=%~dp0"
set "PORT=8765"

REM Already listening?
for /f "tokens=*" %%a in ('powershell -NoProfile -Command "(Get-NetTCPConnection -LocalPort %PORT% -ErrorAction SilentlyContinue ^| Select-Object -First 1 -ExpandProperty OwningProcess)"') do set "EXIST=%%a"
if defined EXIST (
  echo Port %PORT% is already in use ^(PID !EXIST!^).
  echo Knowledge Manager: http://127.0.0.1:%PORT%/
  exit /b 0
)

where python >nul 2>&1
if errorlevel 1 (
  echo Python was not found in PATH. Install Python or add it to PATH.
  exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ws = Join-Path '%ROOT%' 'knowledge-site';" ^
  "$p = Start-Process python -ArgumentList '-m','http.server','%PORT%' -WorkingDirectory $ws -PassThru -WindowStyle Hidden;" ^
  "[System.IO.File]::WriteAllText((Join-Path '%ROOT%' '.dou-http.pid'), $p.Id.ToString());" ^
  "Write-Host ('Started HTTP server, PID ' + $p.Id)"

echo.
echo Knowledge Manager: http://127.0.0.1:%PORT%/
echo Stop with stop.bat
exit /b 0
