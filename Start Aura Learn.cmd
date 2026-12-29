@echo off
setlocal
pushd "%~dp0" || exit /b 1
where node >nul 2>&1 || goto :setup
where npm >nul 2>&1 || goto :setup
if not exist "node_modules\jszip\dist\jszip.min.js" (
  call npm ci
  if errorlevel 1 goto :failed
)
call npm start -- --open
if errorlevel 1 goto :failed
popd
exit /b 0
:setup
echo Install Node.js 22.13 or newer with npm, then try again.
:failed
popd
pause
exit /b 1
