@echo off
REM ============================================
REM HTT Girnari - Full Flow Test
REM Starts both backend and frontend servers
REM ============================================

cd /d "%~dp0"

echo.
echo ================================================
echo HTT GIRNARI - FULL FLOW TEST
echo ================================================
echo.
echo This will start:
echo 1. Backend server (transcription + TTS)
echo 2. Frontend development server
echo.
echo Press Ctrl+C in each terminal window to stop
echo ================================================
echo.

REM Check if Python is installed
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python is not installed or not in PATH
    pause
    exit /b 1
)

REM Check if Node.js is installed
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js is not installed or not in PATH
    echo Please install Node.js from https://nodejs.org
    pause
    exit /b 1
)

echo [1/4] Checking backend dependencies...
cd backend
pip list | findstr /I "cartesia aiohttp" >nul
if errorlevel 1 (
    echo Installing backend dependencies...
    pip install -r requirements.txt
)
cd ..
echo ✓ Backend dependencies OK
echo.

echo [2/4] Checking frontend dependencies...
cd frontend
if not exist "node_modules\" (
    echo Installing frontend dependencies...
    call npm install
) else (
    echo ✓ Frontend dependencies already installed
)
cd ..
echo.

echo [3/4] Starting Backend Server...
echo Opening backend in new window...
start "HTT Backend Server" cmd /k "cd /d %CD% && python backend\transcription_server.py"

echo Waiting for backend to initialize...
timeout /t 5 /nobreak >nul
echo ✓ Backend server started
echo.

echo [4/4] Starting Frontend Server...
echo Opening frontend in new window...
start "HTT Frontend Server" cmd /k "cd /d %CD%\frontend && npm run dev"

echo Waiting for frontend to start...
timeout /t 5 /nobreak >nul
echo.

echo ================================================
echo ✅ FULL FLOW TEST STARTED
echo ================================================
echo.
echo Backend Server: http://localhost:8765
echo   - WebSocket: ws://localhost:8765/ws
echo   - Upload: http://localhost:8765/upload
echo   - List: http://localhost:8765/list
echo   - Review: http://localhost:8765/review
echo   - TTS: http://localhost:8765/tts
echo.
echo Frontend Server: http://localhost:5173
echo   (Will open automatically in browser)
echo.
echo ================================================
echo TESTING THE FLOW:
echo ================================================
echo.
echo 1. Open: http://localhost:5173
echo 2. Navigate through the testimonial setup
echo 3. Test the customer interview with AI voice
echo 4. Record a testimonial
echo 5. Verify video uploads and processing
echo.
echo ================================================
echo.
echo To stop servers:
echo - Close both terminal windows
echo - Or press Ctrl+C in each window
echo.
echo This window can be closed safely.
echo ================================================
echo.

REM Try to open the browser automatically
timeout /t 3 /nobreak >nul
start http://localhost:5173

pause
