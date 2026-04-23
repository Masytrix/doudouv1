@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"
set "ROOT=%~dp0"
set "PORT=8765"

if exist "%ROOT%.dou-http.pid" (
  for /f "usebackq tokens=*" %%p in ("%ROOT%.dou-http.pid") do (
    taskkill /PID %%p /F >nul 2>&1
    if errorlevel 1 (
      echo PID %%p was not running or could not be stopped.
    ) else (
      echo Stopped HTTP server ^(PID %%p^).
    )
  )
  del "%ROOT%.dou-http.pid" 2>nul
)

REM Fallback: anything still bound to PORT (e.g. orphan after crash)
for /f "tokens=*" %%a in ('powershell -NoProfile -Command "(Get-NetTCPConnection -LocalPort %PORT% -ErrorAction SilentlyContinue ^| Select-Object -First 1 -ExpandProperty OwningProcess)"') do (
  if not "%%a"=="" (
    taskkill /PID %%a /F >nul 2>&1
    if not errorlevel 1 echo Stopped process on port %PORT% ^(PID %%a^).
  )
)

echo Done.
exit /b 0
