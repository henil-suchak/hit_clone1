# PowerShell script to restart backend and frontend

Write-Host "Stopping any running Python and Node processes..."
Stop-Process -Name "python" -ErrorAction SilentlyContinue
Stop-Process -Name "node" -ErrorAction SilentlyContinue

$CurrentDir = Get-Location

Write-Host "Starting Backend (Whisper + Video Storage)..."
Start-Process -FilePath "python" -ArgumentList "backend/transcription_server.py" -WorkingDirectory $CurrentDir -WindowStyle Minimized

Write-Host "Starting Frontend (Port 5173)..."
Start-Process -FilePath "npm" -ArgumentList "run", "dev" -WorkingDirectory "$CurrentDir\frontend"

Write-Host "All services restarted!" -ForegroundColor Green
Write-Host "  - Whisper Transcription: ws://localhost:8765/ws" -ForegroundColor Cyan
Write-Host "  - Video Upload: http://localhost:8765/upload" -ForegroundColor Cyan
Write-Host "  - TTS Service: http://localhost:8765/tts" -ForegroundColor Cyan
Write-Host "  - Frontend: http://localhost:5173" -ForegroundColor Cyan
