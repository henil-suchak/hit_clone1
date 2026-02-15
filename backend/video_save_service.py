"""
Simple Video Auto-Save Service
Saves videos to local recordings folder
Runs independently from transcription service
"""

import os
import json
from pathlib import Path
from datetime import datetime
from aiohttp import web
import asyncio
import logging

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s"
)
logger = logging.getLogger(__name__)

# ── Recordings directory ─────────────────────────────────────────────────
RECORDINGS_DIR = Path(__file__).parent / "recordings"
RECORDINGS_DIR.mkdir(exist_ok=True)
logger.info(f"Recordings directory: {RECORDINGS_DIR.absolute()}")


# ── Video Upload Handler ─────────────────────────────────────────────────
async def handle_video_upload(request):
    """Simple video upload handler that saves directly to recordings folder"""
    try:
        # Get parameters from query string
        params = request.query
        session_id = params.get('sessionId', 'default')
        filename = params.get('filename', 'recording.webm')
        
        # Sanitize inputs
        session_id = "".join(c for c in session_id if c.isalnum() or c in ('_', '-'))
        if not session_id:
            session_id = 'default'
            
        filename = "".join(c for c in filename if c.isalnum() or c in ('_', '-', '.'))
        if not filename.endswith('.webm'):
            filename = filename.split('.')[0] + '.webm'
        
        # Create session directory
        session_dir = RECORDINGS_DIR / session_id
        session_dir.mkdir(exist_ok=True)
        
        # Read video data
        video_data = await request.read()
        
        if not video_data:
            return web.json_response({
                'status': 'error',
                'message': 'No video data received'
            }, status=400)
        
        # Save video file
        file_path = session_dir / filename
        with open(file_path, 'wb') as f:
            f.write(video_data)
        
        file_size_mb = len(video_data) / (1024 * 1024)
        logger.info(f"✅ Video saved: {file_path.relative_to(RECORDINGS_DIR)} ({file_size_mb:.2f} MB)")
        
        # Save metadata
        metadata = {
            "filename": filename,
            "session_id": session_id,
            "size_bytes": len(video_data),
            "size_mb": round(file_size_mb, 2),
            "saved_at": datetime.now().isoformat(),
            "path": str(file_path.relative_to(RECORDINGS_DIR))
        }
        
        meta_path = session_dir / f"{filename}.meta.json"
        with open(meta_path, 'w') as f:
            json.dump(metadata, f, indent=2)
        
        logger.info(f"📋 Metadata saved: {meta_path.relative_to(RECORDINGS_DIR)}")
        
        return web.json_response({
            'status': 'success',
            'message': 'Video saved successfully',
            'path': str(file_path.relative_to(RECORDINGS_DIR)),
            'size_mb': round(file_size_mb, 2),
            'session_id': session_id,
            'timestamp': metadata['saved_at']
        }, headers={'Access-Control-Allow-Origin': '*'})
        
    except Exception as e:
        logger.error(f"❌ Error saving video: {e}")
        return web.json_response({
            'status': 'error',
            'message': str(e)
        }, status=500, headers={'Access-Control-Allow-Origin': '*'})


async def handle_list_recordings(request):
    """List all recordings organized by session"""
    try:
        recordings = {}
        
        # Scan all session directories
        for session_dir in RECORDINGS_DIR.iterdir():
            if not session_dir.is_dir():
                continue
                
            session_id = session_dir.name
            recordings[session_id] = []
            
            # List all webm files in this session
            for video_file in session_dir.glob('*.webm'):
                meta_file = session_dir / f"{video_file.name}.meta.json"
                
                file_info = {
                    'filename': video_file.name,
                    'size_mb': round(video_file.stat().st_size / (1024 * 1024), 2),
                    'path': str(video_file.relative_to(RECORDINGS_DIR))
                }
                
                # Add metadata if available
                if meta_file.exists():
                    try:
                        with open(meta_file, 'r') as f:
                            metadata = json.load(f)
                            file_info.update(metadata)
                    except:
                        pass
                
                recordings[session_id].append(file_info)
        
        total_videos = sum(len(v) for v in recordings.values())
        logger.info(f"📊 Listed {total_videos} videos from {len(recordings)} sessions")
        
        return web.json_response({
            'status': 'success',
            'recordings': recordings,
            'total_videos': total_videos,
            'total_sessions': len(recordings)
        }, headers={'Access-Control-Allow-Origin': '*'})
        
    except Exception as e:
        logger.error(f"Error listing recordings: {e}")
        return web.json_response({
            'status': 'error',
            'message': str(e)
        }, status=500, headers={'Access-Control-Allow-Origin': '*'})


async def handle_options(request):
    """Handle CORS preflight requests"""
    return web.Response(
        status=200,
        headers={
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
        }
    )


async def main():
    """Start the video auto-save service"""
    
    # Create web application
    app = web.Application(client_max_size=500 * 1024 * 1024)  # 500MB max upload
    
    # Add routes
    app.router.add_route('OPTIONS', '/upload', handle_options)
    app.router.add_post('/upload', handle_video_upload)
    app.router.add_route('OPTIONS', '/list', handle_options)
    app.router.add_get('/list', handle_list_recordings)
    
    # Setup and start server
    runner = web.AppRunner(app)
    await runner.setup()
    
    site = web.TCPSite(runner, '0.0.0.0', 8766)
    await site.start()
    
    logger.info("=" * 60)
    logger.info("🎥 VIDEO AUTO-SAVE SERVICE STARTED")
    logger.info("=" * 60)
    logger.info(f"Upload endpoint:  http://localhost:8766/upload")
    logger.info(f"List endpoint:    http://localhost:8766/list")
    logger.info(f"Save location:    {RECORDINGS_DIR.absolute()}")
    logger.info("=" * 60)
    logger.info("✅ Ready to receive and save videos!")
    logger.info("=" * 60)
    
    # Keep running
    await asyncio.Future()


if __name__ == "__main__":
    asyncio.run(main())
