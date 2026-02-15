@echo off
REM ============================================
REM HTT Girnari - Complete Setup and Test Suite
REM ============================================

echo.
echo ================================================
echo HTT GIRNARI - SETUP AND TEST
echo ================================================
echo.

REM Navigate to project directory
cd /d "%~dp0"
echo [1/5] Project Directory: %CD%
echo.

REM Check Python installation
echo [2/5] Checking Python...
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python is not installed or not in PATH
    pause
    exit /b 1
)
python --version
echo.

REM Install/Update dependencies
echo [3/5] Installing dependencies...
cd backend
python -m pip install --upgrade pip >nul 2>&1
pip install -r requirements.txt
if errorlevel 1 (
    echo WARNING: Some dependencies may have failed to install
)
cd ..
echo Dependencies installed successfully!
echo.

REM Check API keys
echo [4/5] Checking API keys...
if not exist "backend\.env" (
    echo WARNING: backend\.env file not found!
    echo Please create it with your API keys
) else (
    findstr /C:"CARTESIA_API_KEY" backend\.env >nul
    if errorlevel 1 (
        echo WARNING: CARTESIA_API_KEY not found in .env
    ) else (
        echo ✓ Cartesia API key found
    )
    
    findstr /C:"GROQ_API_KEY" backend\.env >nul
    if errorlevel 1 (
        echo WARNING: GROQ_API_KEY not found in .env
    ) else (
        echo ✓ Groq API key found
    )
)
echo.

REM Run tests
echo [5/5] Running TTS Test...
echo.
echo ================================================
python test.py
echo ================================================
echo.

REM Display menu
:MENU
echo.
echo ================================================
echo What would you like to do next?
echo ================================================
echo 1. Run TTS test again
echo 2. Test TTS integration (with server)
echo 3. Start transcription server
echo 4. Process videos (full pipeline)
echo 5. Exit
echo.
set /p choice="Enter choice (1-5): "

if "%choice%"=="1" goto TEST
if "%choice%"=="2" goto TTS_INTEGRATION
if "%choice%"=="3" goto SERVER
if "%choice%"=="4" goto PIPELINE
if "%choice%"=="5" goto END

echo Invalid choice, please try again.
goto MENU

:TEST
echo.
echo Running TTS test...
python test.py
goto MENU

:TTS_INTEGRATION
echo.
echo Testing TTS Integration...
echo Make sure the server is running first!
echo.
set /p continue="Press Enter to start test (or Ctrl+C to cancel)..."
python test_tts_integration.py
goto MENU

:SERVER
echo.
echo Starting transcription server...
echo Press Ctrl+C to stop the server
echo.
python backend\transcription_server.py
goto MENU

:PIPELINE
echo.
echo Running full video processing pipeline...
python backend\full_pipeline.py
goto MENU

:END
echo.
echo ================================================
echo Thank you for using HTT Girnari!
echo ================================================
pause
