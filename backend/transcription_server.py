"""
Whisper Transcription WebSocket + Video Storage Server
=====================================================
Combined server that handles:
1. WebSocket transcription on ws://localhost:8765/ws
2. HTTP video upload on http://localhost:8765/upload
3. Video review analysis using Groq API
4. Text-to-speech using Cartesia AI

Usage:
    python transcription_server.py
"""

import asyncio
import json
import os
import tempfile
import logging
import wave
import sys
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import numpy as np
from aiohttp import web
from dotenv import load_dotenv

# Import Cartesia TTS
from cartesia_tts import CartesiaTTS, VOICE_IDS

# Load environment variables
load_dotenv()

# Configure logging
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

# ── Recordings directory ─────────────────────────────────────────────────
RECORDINGS_DIR = Path(__file__).parent / "recordings"
RECORDINGS_DIR.mkdir(exist_ok=True)

# ── Model setup ──────────────────────────────────────────────────────────
MODEL_SIZE = os.environ.get("WHISPER_MODEL", "base")
LANGUAGE = os.environ.get("WHISPER_LANG", "en")
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
CARTESIA_API_KEY = os.getenv("CARTESIA_API_KEY")

model = None
groq_client = None
tts_client = None


def get_groq_client():
    """Lazy-load the Groq client for video review analysis."""
    global groq_client
    if groq_client is None and GROQ_API_KEY:
        try:
            from groq import Groq
            groq_client = Groq(api_key=GROQ_API_KEY)
            logger.info("Groq client initialized for video review")
        except Exception as e:
            logger.warning(f"Could not initialize Groq client: {e}")
    return groq_client


def get_tts_client():
    """Lazy-load the Cartesia TTS client."""
    global tts_client
    if tts_client is None:
        try:
            tts_client = CartesiaTTS()
            logger.info("Cartesia TTS client initialized")
        except Exception as e:
            logger.warning(f"Could not initialize Cartesia TTS: {e}")
    return tts_client


def get_model():
    """Lazy-load the Whisper model on first use."""
    global model
    if model is None:
        from faster_whisper import WhisperModel
        logger.info(f"Loading Whisper model '{MODEL_SIZE}' ...")
        model = WhisperModel(
            MODEL_SIZE,
            device="cpu",
            compute_type="int8",
        )
        logger.info("Model loaded successfully!")
    return model


def pcm_to_wav(pcm_bytes: bytes, sample_rate: int) -> str:
    """
    Write raw PCM bytes (16-bit signed, mono) as a WAV file.
    Uses Python's built-in wave module — NO ffmpeg dependency.
    """
    wav_path = tempfile.mktemp(suffix=".wav")
    with wave.open(wav_path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)           # 16-bit = 2 bytes per sample
        wf.setframerate(sample_rate)  # Use actual sample rate from browser
        wf.writeframes(pcm_bytes)
    return wav_path


def transcribe_audio(wav_path: str) -> str:
    """Transcribe a WAV file using faster-whisper."""
    whisper = get_model()

    segments, info = whisper.transcribe(
        wav_path,
        language=LANGUAGE,
        beam_size=5,
        vad_filter=True,
        vad_parameters=dict(
            min_silence_duration_ms=300,
        ),
    )

    text = " ".join(seg.text.strip() for seg in segments)
    return text.strip()


def analyze_video_review(transcription_text: str) -> dict:
    """
    Analyze video transcription for intent and quality scoring.
    Returns a dict with primary_intent, intent_score, storyline_score, confidence, and justification.
    """
    client = get_groq_client()
    if not client:
        logger.warning("Groq client not available, skipping review analysis")
        return {
            "primary_intent": "unknown",
            "intent_score": 0,
            "storyline_score": 0,
            "confidence": 0,
            "justification": "Review analysis unavailable (no API key)"
        }
    
    SYSTEM_PROMPT = """
You are an intent analysis engine.

Your task:
- Identify the primary user intent
- Assign a single intent_score from -100 to +100
- Use negative values for negative intent
- Use positive values for positive intent
- Assign a storyline_score from 0 to 100 based on clarity and coherence
- Estimate confidence from 0 to 1
- Provide a short justification

Scoring Rules:

Intent Score:
+70 to +100 → strong positive intent
+30 to +69 → mild positive intent
-1 to -29 → weak negative intent
-30 to -69 → moderate negative intent
-70 to -100 → strong negative intent

Storyline Score:
80 to 100 → very clear and consistent
50 to 79 → moderately clear
Below 50 → confusing or inconsistent

Allowed intents:
strong_marketing_intent
positive_product_review
impressed_customer
purchase_intent
trust_in_brand
profit_potential
feature_interest
comparison_shopping
neutral_response
low_interest
negative_feedback

Rules:
- Return ONLY valid JSON
- No markdown
- No explanation
- No extra text
- No conversational tone

Output format:

{
  "primary_intent": "intent_name",
  "intent_score": number,
  "storyline_score": number,
  "confidence": number,
  "justification": "brief explanation"
}
"""
    
    try:
        response = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": transcription_text}
            ],
            temperature=0,
            max_completion_tokens=300,
            top_p=1
        )
        
        raw = response.choices[0].message.content.strip()
        # Clean markdown
        raw = raw.replace("```json", "").replace("```", "").strip()
        
        result = json.loads(raw)
        logger.info(f"Video review analysis: {result['primary_intent']} (score: {result['intent_score']})")
        return result
        
    except Exception as e:
        logger.error(f"Error analyzing video review: {e}")
        return {
            "primary_intent": "error",
            "intent_score": 0,
            "storyline_score": 0,
            "confidence": 0,
            "justification": f"Analysis failed: {str(e)}"
        }


# ── WebSocket handler ────────────────────────────────────────────────────
async def handle_websocket(request):
    """Handle WebSocket connections for transcription."""
    ws = web.WebSocketResponse()
    await ws.prepare(request)
    
    logger.info(f"WebSocket client connected from {request.remote}")

    # Default sample rate; client should send a config message to override
    client_sample_rate = 48000

    try:
        async for msg in ws:
            if msg.type == web.WSMsgType.TEXT:
                # ── JSON text messages (config, commands) ─────────────
                try:
                    data = json.loads(msg.data)

                    if data.get("type") == "config":
                        client_sample_rate = int(data.get("sampleRate", 48000))
                        logger.info(f"Client sample rate set to {client_sample_rate} Hz")
                        continue

                    if data.get("command") == "ping":
                        await ws.send_str(json.dumps({"type": "pong"}))
                        continue

                except json.JSONDecodeError:
                    pass
                continue

            elif msg.type == web.WSMsgType.BINARY:
                # ── Binary messages (raw PCM) ─────────────────────────
                message = msg.data
                n_samples = len(message) // 2
                duration_s = n_samples / client_sample_rate

                if n_samples < 1600:  # Less than ~33ms at 48kHz — skip
                    continue

                logger.info(
                    f"Received PCM chunk: {len(message)} bytes "
                    f"({n_samples} samples, {duration_s:.1f}s @ {client_sample_rate}Hz)"
                )

                try:
                    wav_path = pcm_to_wav(message, client_sample_rate)

                    try:
                        text = transcribe_audio(wav_path)
                    finally:
                        if os.path.exists(wav_path):
                            os.unlink(wav_path)

                    if text:
                        logger.info(f"Transcription: \"{text}\"")
                        await ws.send_str(json.dumps({
                            "type": "final",
                            "text": text,
                        }))
                    else:
                        logger.info("No speech detected in chunk")
                        await ws.send_str(json.dumps({
                            "type": "partial",
                            "text": "",
                        }))

                except Exception as e:
                    logger.error(f"Transcription error: {e}")
                    await ws.send_str(json.dumps({
                        "type": "error",
                        "text": str(e),
                    }))
            
            elif msg.type == web.WSMsgType.ERROR:
                logger.error(f'WebSocket error: {ws.exception()}')

    except Exception as e:
        logger.error(f"WebSocket connection error: {e}")
    finally:
        logger.info(f"WebSocket client disconnected")
    
    return ws


# ── Main ─────────────────────────────────────────────────────────────────

async def handle_upload(request):
    """Handle video upload via HTTP POST."""
    try:
        params = request.query
        session_id = params.get('sessionId', 'unknown')
        filename = params.get('filename', 'recording.webm')
        
        # Sanitize
        session_id = "".join(c for c in session_id if c.isalnum() or c in ('_', '-'))
        filename = "".join(c for c in filename if c.isalnum() or c in ('_', '-', '.'))
        
        # Create session directory
        session_dir = RECORDINGS_DIR / session_id
        session_dir.mkdir(exist_ok=True)
        
        # Read and save video data
        video_data = await request.read()
        file_path = session_dir / filename
        with open(file_path, 'wb') as f:
            f.write(video_data)
        
        file_size_mb = len(video_data) / (1024 * 1024)
        logger.info(f"Saved video: {file_path} ({file_size_mb:.2f} MB)")
        
        # TODO: Extract audio from video and transcribe
        # For now, we'll skip transcription for video files
        # In future: use ffmpeg to extract audio, then transcribe
        
        review_analysis = {
            "status": "pending",
            "message": "Transcription and review analysis will be added in future update"
        }
        
        # Save metadata
        metadata_path = session_dir / f"{filename}.meta.json"
        metadata = {
            "filename": filename,
            "session_id": session_id,
            "size_bytes": len(video_data),
            "size_mb": file_size_mb,
            "upload_timestamp": asyncio.get_event_loop().time(),
            "review": review_analysis
        }
        
        with open(metadata_path, 'w') as f:
            json.dump(metadata, f, indent=2)
        
        return web.json_response({
            'status': 'success',
            'message': 'Video saved successfully',
            'path': str(file_path.relative_to(RECORDINGS_DIR)),
            'size': len(video_data),
            'review': review_analysis
        }, headers={'Access-Control-Allow-Origin': '*'})
    except Exception as e:
        logger.error(f"Error saving video: {e}")
        return web.json_response(
            {'status': 'error', 'message': str(e)},
            status=500,
            headers={'Access-Control-Allow-Origin': '*'}
        )


async def handle_options(request):
    """Handle CORS preflight."""
    return web.Response(
        status=200,
        headers={
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
        }
    )


async def handle_review_analysis(request):
    """Handle video review analysis and reel generation request."""
    try:
        data = await request.json()
        
        # Check if this is a reel generation request
        if data.get('generate_reel'):
            session_id = data.get('session_id')
            filename = data.get('filename')
            
            if not session_id:
                return web.json_response({
                    'success': False,
                    'error': 'No session_id provided'
                }, status=400, headers={'Access-Control-Allow-Origin': '*'})
            
            # Find the video file
            session_dir = RECORDINGS_DIR / session_id
            
            if not session_dir.exists():
                return web.json_response({
                    'success': False,
                    'error': f'Session directory not found: {session_id}'
                }, status=404, headers={'Access-Control-Allow-Origin': '*'})
            
            # If filename specified, use that specific video
            if filename:
                video_path = session_dir / filename
                if not video_path.exists():
                    return web.json_response({
                        'success': False,
                        'error': f'Video file not found: {filename}'
                    }, status=404, headers={'Access-Control-Allow-Origin': '*'})
            else:
                # Use first video in session if no filename specified
                video_files = list(session_dir.glob('*.webm'))
                if not video_files:
                    return web.json_response({
                        'success': False,
                        'error': 'No video files found in session'
                    }, status=404, headers={'Access-Control-Allow-Origin': '*'})
                video_path = video_files[0]
            
            logger.info(f"🎬 Generating Instagram reel from: {video_path.name}")
            
            # For now, just copy the video to reel folder as placeholder
            # In production, this would process the video (crop to 9:16, add effects, etc.)
            reel_dir = Path(__file__).parent.parent / "reel"
            reel_dir.mkdir(exist_ok=True)
            
            from datetime import datetime
            timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
            reel_filename = f"reel_{timestamp}_{video_path.stem}.mp4"
            reel_path = reel_dir / reel_filename
            
            # Copy video file (in production, use FFmpeg to process)
            import shutil
            shutil.copy(video_path, reel_path)
            
            # Create metadata
            meta_path = reel_path.with_suffix(reel_path.suffix + '.meta.json')
            with open(meta_path, 'w') as f:
                json.dump({
                    'source_video': str(video_path),
                    'session_id': session_id,
                    'created_at': timestamp,
                    'format': '9:16 Instagram Reel',
                    'status': 'generated'
                }, f, indent=2)
            
            logger.info(f"✅ Reel generated: {reel_filename}")
            
            return web.json_response({
                'success': True,
                'reel_path': str(reel_path.relative_to(reel_dir.parent)),
                'filename': reel_filename
            }, headers={'Access-Control-Allow-Origin': '*'})
        
        # Original review analysis functionality
        transcription_text = data.get('text', '')
        session_id = data.get('sessionId', 'unknown')
        
        if not transcription_text:
            return web.json_response({
                'status': 'error',
                'message': 'No transcription text provided'
            }, status=400, headers={'Access-Control-Allow-Origin': '*'})
        
        # Analyze the transcription
        review_result = analyze_video_review(transcription_text)
        
        # Optionally save to session directory
        if session_id != 'unknown':
            session_dir = RECORDINGS_DIR / session_id
            session_dir.mkdir(exist_ok=True)
            
            review_path = session_dir / f"review_{int(asyncio.get_event_loop().time())}.json"
            with open(review_path, 'w') as f:
                json.dump({
                    'transcription': transcription_text,
                    'analysis': review_result,
                    'timestamp': asyncio.get_event_loop().time()
                }, f, indent=2)
            
            logger.info(f"Saved review analysis: {review_path}")
        
        return web.json_response({
            'status': 'success',
            'review': review_result
        }, headers={'Access-Control-Allow-Origin': '*'})
        
    except Exception as e:
        logger.error(f"Error in review analysis: {e}")
        return web.json_response({
            'status': 'error',
            'message': str(e)
        }, status=500, headers={'Access-Control-Allow-Origin': '*'})


async def handle_tts(request):
    """
    Handle TTS request using Cartesia AI.
    Expects JSON: { text, voice?, speed?, language? }
    Returns: MP3 audio file
    """
    try:
        data = await request.json()
        text = data.get('text', '')
        
        if not text:
            return web.json_response({
                'status': 'error',
                'error': 'No text provided'
            }, status=400, headers={'Access-Control-Allow-Origin': '*'})
        
        # Get TTS parameters
        voice = data.get('voice', 'female_professional')
        speed = data.get('speed', 1.0)
        language = data.get('language', 'en')
        
        # Get voice ID
        voice_id = VOICE_IDS.get(voice, VOICE_IDS['female_professional'])
        
        logger.info(f"TTS request: text='{text[:50]}...', voice={voice}, speed={speed}")
        
        # Get TTS client
        tts = get_tts_client()
        if not tts:
            return web.json_response({
                'status': 'error',
                'error': 'TTS service not available'
            }, status=503, headers={'Access-Control-Allow-Origin': '*'})
        
        # Generate speech
        audio_bytes = await tts.generate_speech(
            text=text,
            voice_id=voice_id,
            speed=speed,
            language=language,
            output_format='mp3'
        )
        
        logger.info(f"TTS generated: {len(audio_bytes)} bytes")
        
        # Return audio file
        return web.Response(
            body=audio_bytes,
            content_type='audio/mpeg',
            headers={
                'Access-Control-Allow-Origin': '*',
                'Content-Disposition': 'inline; filename="speech.mp3"'
            }
        )
        
    except Exception as e:
        logger.error(f"Error in TTS: {e}")
        return web.json_response({
            'status': 'error',
            'error': str(e)
        }, status=500, headers={'Access-Control-Allow-Origin': '*'})


async def handle_list_recordings(request):
    """List all recordings organized by session"""
    try:
        recordings_list = []
        
        # Scan all session directories
        for session_dir in RECORDINGS_DIR.iterdir():
            if not session_dir.is_dir():
                continue
                
            session_id = session_dir.name
            
            # List all webm files in this session
            for video_file in session_dir.glob('*.webm'):
                meta_file = session_dir / f"{video_file.name}.meta.json"
                
                file_info = {
                    'session_id': session_id,
                    'filename': video_file.name,
                    'size': video_file.stat().st_size,
                    'created_at': video_file.stat().st_mtime
                }
                
                # Add metadata if available
                if meta_file.exists():
                    try:
                        with open(meta_file, 'r') as f:
                            metadata = json.load(f)
                            # Get timestamp from metadata if available
                            if 'saved_at' in metadata:
                                file_info['created_at'] = metadata['saved_at']
                            elif 'upload_timestamp' in metadata:
                                file_info['created_at'] = metadata['upload_timestamp']
                    except:
                        pass
                
                recordings_list.append(file_info)
        
        total_videos = len(recordings_list)
        logger.info(f"📊 Listed {total_videos} videos")
        
        return web.json_response({
            'status': 'success',
            'recordings': recordings_list,
            'total_videos': total_videos
        }, headers={'Access-Control-Allow-Origin': '*'})
        
    except Exception as e:
        logger.error(f"Error listing recordings: {e}")
        return web.json_response({
            'status': 'error',
            'message': str(e)
        }, status=500, headers={'Access-Control-Allow-Origin': '*'})


async def handle_pipeline(request):
    """
    Run the full video pipeline (full_pipeline.py) on all videos in a session.
    Streams progress via Server-Sent Events (SSE).
    POST /pipeline  { "session_id": "sess_..." }
    """
    # ── CORS headers for SSE ──
    cors = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
    }

    try:
        body = await request.json()
        session_id = body.get('session_id')
        if not session_id:
            return web.json_response({'error': 'session_id required'}, status=400, headers=cors)

        session_dir = RECORDINGS_DIR / session_id
        if not session_dir.is_dir():
            return web.json_response({'error': f'Session not found: {session_id}'}, status=404, headers=cors)

        # Gather video files
        video_files = sorted(session_dir.glob('*.webm'))
        if not video_files:
            return web.json_response({'error': 'No video files in session'}, status=404, headers=cors)

        logger.info(f"🚀 Pipeline requested for session {session_id} ({len(video_files)} videos)")

        # ── Prepare SSE response ──
        response = web.StreamResponse(
            status=200,
            reason='OK',
            headers={
                **cors,
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache',
                'Connection': 'keep-alive',
            }
        )
        await response.prepare(request)

        async def send_event(stage, message, icon='▸', status='progress'):
            evt = json.dumps({'stage': stage, 'message': message, 'icon': icon, 'status': status})
            await response.write(f"data: {evt}\n\n".encode())

        await send_event('INIT', f'Starting pipeline for {len(video_files)} video(s)...', '🚀')

        # ── Build command ──
        pipeline_script = Path(__file__).parent / 'full_pipeline.py'
        project_dir = Path(__file__).parent.parent  # htt_Girnari root

        # Use whisper_env Python so whisper + all deps are available
        whisper_python = project_dir / 'whisper_env' / 'Scripts' / 'python.exe'
        if not whisper_python.exists():
            whisper_python = sys.executable  # fallback

        cmd = [
            str(whisper_python), str(pipeline_script),
            *[str(v) for v in video_files],
            '--project-dir', str(project_dir),
        ]

        logger.info(f"Pipeline cmd: {' '.join(cmd)}")
        await send_event('INIT', f'Launching pipeline subprocess...', '⚙️')

        # ── Run subprocess, stream stdout ──
        # Force UTF-8 output so emoji chars don't crash on Windows cp1252
        env = {**os.environ, 'PYTHONUTF8': '1', 'PYTHONIOENCODING': 'utf-8'}

        process = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.STDOUT,
            cwd=str(Path(__file__).parent),
            env=env,
        )

        # Map output lines to pipeline stage names
        def detect_stage(line):
            """Parse the pipeline's console output to detect which stage we're in."""
            ll = line.lower()
            if 'stage 1' in ll or ('store' in ll and 'inbox' in ll) or 'storing' in ll:
                return 'STORE', '📥'
            if 'stage 2' in ll or ('transcrib' in ll and 'whisper' in ll):
                return 'TRANSCRIBE', '🎙️'
            if 'stage 3' in ll or 'intent' in ll or ('filter' in ll and 'groq' in ll):
                return 'FILTER', '🧠'
            if 'stage 4' in ll or 'analyz' in ll or 'speech region' in ll:
                return 'ANALYZE', '📊'
            if 'stage 5' in ll or ('split' in ll and 'segment' in ll):
                return 'SPLIT', '✂️'
            if 'stage 6' in ll or 'trim' in ll or 'silence removal' in ll:
                return 'TRIM', '🔇'
            if 'stage 7' in ll or 'denois' in ll:
                return 'DENOISE', '🔉'
            if 'stage 8' in ll or 'finaliz' in ll:
                return 'FINALIZE', '📦'
            if 'stage 9' in ll or 're-transcri' in ll or 'retranscri' in ll:
                return 'RE-TRANSCRIBE', '🎙️'
            if 'stage 10' in ll or 'master' in ll or 'llm select' in ll:
                return 'LLM SELECT', '🏆'
            if 'stage 11' in ll or 'move to reel' in ll or 'burn sub' in ll:
                return 'REEL', '🎬'
            if 'pipeline complete' in ll:
                return 'DONE', '🎉'
            return None, None

        current_stage = 'INIT'
        while True:
            line_bytes = await process.stdout.readline()
            if not line_bytes:
                break
            line = line_bytes.decode('utf-8', errors='replace').rstrip()
            if not line or line.startswith('═') or line.startswith('='):
                continue

            detected, icon = detect_stage(line)
            if detected:
                current_stage = detected
                stage_icon = icon
            else:
                stage_icon = '▸'

            # Clean up decorative chars
            clean = line.strip().lstrip('│├└─ ')
            if clean:
                await send_event(current_stage, clean, stage_icon)

        await process.wait()
        rc = process.returncode

        if rc == 0:
            await send_event('DONE', 'Pipeline finished successfully!', '✅', 'complete')
        else:
            await send_event('ERROR', f'Pipeline exited with code {rc}', '❌', 'error')

        await response.write(b"data: [DONE]\n\n")
        return response

    except Exception as e:
        logger.error(f"Pipeline endpoint error: {e}", exc_info=True)
        # If we haven't started streaming yet, return JSON error
        try:
            return web.json_response({'error': str(e)}, status=500, headers=cors)
        except Exception:
            # Stream was already started, send error event
            try:
                err_evt = json.dumps({'stage': 'ERROR', 'message': str(e), 'icon': '❌', 'status': 'error'})
                await response.write(f"data: {err_evt}\n\n".encode())
                await response.write(b"data: [DONE]\n\n")
            except Exception:
                pass
            return response


def _kill_port(port):
    """Kill any process listening on the given port (Windows)."""
    try:
        import subprocess as _sp
        result = _sp.run(
            f'netstat -ano | findstr ":{port}" | findstr "LISTEN"',
            shell=True, capture_output=True, text=True
        )
        pids = set()
        for line in result.stdout.strip().splitlines():
            parts = line.split()
            if parts:
                pids.add(parts[-1])
        for pid in pids:
            if pid.isdigit() and int(pid) != os.getpid():
                logger.info(f"Killing existing process on port {port} (PID {pid})")
                _sp.run(f'taskkill /F /PID {pid}', shell=True, capture_output=True)
        if pids:
            import time; time.sleep(1)
    except Exception as e:
        logger.warning(f"Could not auto-kill port {port}: {e}")


async def main():
    # Kill any existing process on port 8765 before starting
    _kill_port(8765)

    # Try to pre-load model but don't block server start if it fails
    try:
        get_model()
    except Exception as e:
        logger.warning(f"Could not pre-load Whisper model: {e}")
        logger.warning("Transcription will fail until faster-whisper is installed, but video upload will still work.")

    # Create unified HTTP + WebSocket server
    app = web.Application(client_max_size=500 * 1024 * 1024)  # 500MB max upload
    
    # Add routes
    app.router.add_get('/ws', handle_websocket)  # WebSocket for transcription
    app.router.add_route('OPTIONS', '/upload', handle_options)
    app.router.add_post('/upload', handle_upload)
    app.router.add_route('OPTIONS', '/review', handle_options)
    app.router.add_post('/review', handle_review_analysis)
    app.router.add_route('OPTIONS', '/tts', handle_options)
    app.router.add_post('/tts', handle_tts)
    app.router.add_route('OPTIONS', '/list', handle_options)
    app.router.add_get('/list', handle_list_recordings)
    app.router.add_route('OPTIONS', '/pipeline', handle_options)
    app.router.add_post('/pipeline', handle_pipeline)
    
    # Serve recordings directory as static files
    app.router.add_static('/recordings', RECORDINGS_DIR, show_index=False)
    
    runner = web.AppRunner(app)
    await runner.setup()
    site = web.TCPSite(runner, 'localhost', 8765)
    await site.start()
    
    logger.info("=" * 60)
    logger.info("🚀 HTT Girnari Server Started")
    logger.info("=" * 60)
    logger.info("WebSocket transcription: ws://localhost:8765/ws")
    logger.info("HTTP video upload: http://localhost:8765/upload")
    logger.info("HTTP list recordings: http://localhost:8765/list")
    logger.info("HTTP review analysis: http://localhost:8765/review")
    logger.info("HTTP TTS service: http://localhost:8765/tts")
    logger.info("HTTP pipeline (SSE): http://localhost:8765/pipeline")
    logger.info(f"Recordings directory: {RECORDINGS_DIR.absolute()}")
    logger.info("=" * 60)
    logger.info("Server ready! All services active on port 8765")
    logger.info("Press Ctrl+C to stop")
    logger.info("=" * 60)
    
    await asyncio.Future()  # Run forever


if __name__ == "__main__":
    asyncio.run(main())
