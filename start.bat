@echo off
setlocal
pushd "%~dp0"
set "NODE=node.exe"
if exist "runtime\node.exe" set "NODE=runtime\node.exe"
"%NODE%" -e "process.exit(+process.versions.node.split('.')[0] >= 24 ? 0 : 1)" >nul 2>&1
if errorlevel 1 (
  echo Please use the portable package or install Node.js 24.
  pause
  exit /b 1
)
set "OPEN=--open"
if /i "%~1"=="--no-open" set "OPEN="
"%NODE%" server.cjs %OPEN%
if errorlevel 1 pause
popd
