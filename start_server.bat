@echo off
REM Start the transcription server

cd /d "%~dp0"

echo.
echo ================================================
echo STARTING TRANSCRIPTION SERVER
echo ================================================
echo.
echo Server will run on:
echo - WebSocket: ws://localhost:8765/ws
echo - HTTP Upload: http://localhost:8765/upload
echo.
echo Press Ctrl+C to stop the server
echo.

python backend\transcription_server.py

pause
