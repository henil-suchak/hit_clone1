@echo off
REM ============================================================================
REM Business Portal Launcher
REM ============================================================================
REM Starts backend and frontend servers, then opens business portal login
REM ============================================================================

echo.
echo ========================================
echo   Business Portal Launcher
echo ========================================
echo.

REM Check if Python is installed
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python not found! Please install Python first.
    pause
    exit /b 1
)

REM Check if Node.js is installed
node --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js not found! Please install Node.js first.
    pause
    exit /b 1
)

echo [1/4] Checking dependencies...

REM Install backend dependencies if needed
if not exist "backend\recordings" (
    echo [INFO] Creating recordings directory...
    mkdir backend\recordings
)

REM Install frontend dependencies if needed
if not exist "frontend\node_modules" (
    echo [INFO] Installing frontend dependencies...
    cd frontend
    call npm install
    cd ..
)

echo [2/4] Starting backend server...
start "Backend Server" cmd /k "cd backend && python transcription_server.py"

REM Wait for backend to start
timeout /t 3 /nobreak >nul

echo [3/4] Starting frontend server...
start "Frontend Server" cmd /k "cd frontend && npm run dev"

REM Wait for frontend to start
timeout /t 5 /nobreak >nul

echo [4/4] Opening business portal...
timeout /t 2 /nobreak >nul

REM Open business login page in default browser
start http://localhost:5173/business/login

echo.
echo ========================================
echo   Business Portal Started!
echo ========================================
echo.
echo Backend:  http://localhost:8765
echo Frontend: http://localhost:5173
echo Portal:   http://localhost:5173/business/login
echo.
echo Two command windows opened:
echo - Backend Server (Python)
echo - Frontend Server (Node.js)
echo.
echo Close those windows to stop the servers
echo.
pause
