@echo off
REM ============================================
REM Stop all HTT Girnari servers
REM ============================================

echo.
echo Stopping all servers...
echo.

REM Kill Python processes (backend)
tasklist | find /i "python.exe" >nul
if not errorlevel 1 (
    echo Stopping backend server...
    taskkill /F /IM python.exe >nul 2>&1
    echo ✓ Backend stopped
) else (
    echo No backend server running
)

REM Kill Node processes (frontend)
tasklist | find /i "node.exe" >nul
if not errorlevel 1 (
    echo Stopping frontend server...
    taskkill /F /IM node.exe >nul 2>&1
    echo ✓ Frontend stopped
) else (
    echo No frontend server running
)

echo.
echo All servers stopped!
echo.
pause
