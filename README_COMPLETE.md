# 🎬 HTT Girnari - Customer Testimonial System

## Quick Start Guide

### For Testing the Business Portal:

1. **Start Everything:**
   ```bash
   start_business_portal.bat
   ```

2. **Login to Business Portal:**
   - Navigate to: http://localhost:5173/business/login
   - Enter any code (e.g., "demo123")
   - Click "Access Dashboard"

3. **View Testimonials:**
   - See all customer recordings
   - Click "View" to watch videos
   - Click "Generate Instagram Reel" to create social media content

### For Testing Customer Flow:

1. **Start Servers:**
   ```bash
   test_full_flow.bat
   ```

2. **Create Testimonial Request:**
   - Go to: http://localhost:5173
   - Follow onboarding (describe business, select video type)
   - Get shareable link

3. **Customer Records Testimonial:**
   - Open the generated link
   - AI interviewer asks questions
   - Customer responds via video
   - Recording auto-saves to backend

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     HTT Girnari System                      │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌──────────────┐              ┌──────────────┐            │
│  │   Business   │              │   Customer   │            │
│  │    Owner     │              │              │            │
│  └──────┬───────┘              └──────┬───────┘            │
│         │                              │                    │
│         │ 1. Create Link              │ 3. Record          │
│         ▼                              ▼                    │
│  ┌──────────────┐              ┌──────────────┐            │
│  │   Business   │              │   Customer   │            │
│  │    Portal    │◄─────────────┤  Interview   │            │
│  │  Dashboard   │ 2. Share Link│     Page     │            │
│  └──────┬───────┘              └──────┬───────┘            │
│         │                              │                    │
│         │ 4. View/Process             │ Auto-Save          │
│         ▼                              ▼                    │
│  ┌──────────────────────────────────────────┐              │
│  │           Backend Server                 │              │
│  │  • WebSocket (Transcription)            │              │
│  │  • Video Upload/Storage                 │              │
│  │  • Reel Generation                      │              │
│  │  • Cartesia AI TTS                      │              │
│  └──────────────────────────────────────────┘              │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

## Features

### 🎯 For Business Owners

#### 1. Testimonial Link Generation
- AI-powered question generation based on business description
- Customizable video/audio format
- Shareable link for customers
- No account required for customers

#### 2. Business Portal
- **Login:** Dummy auth (any code works in demo)
- **Dashboard:** View all customer testimonials
- **Video Player:** Preview recordings with metadata
- **Download:** Export individual recordings
- **Reel Generator:** Create Instagram-ready content

#### 3. Instagram Reel Generation
- One-click conversion to 9:16 format
- AI-powered highlight extraction
- Optimized for social media
- Automatic processing pipeline

### 📹 For Customers

#### 1. No-Friction Recording
- Click testimonial link → Start immediately
- No account needed
- No downloads required
- Works in browser (Chrome/Edge recommended)

#### 2. AI Interview Experience
- Natural conversation flow
- Cartesia AI voice (6 professional voices available)
- Follow-up questions based on responses
- Automatic silence detection

#### 3. Auto-Save
- Videos saved to backend automatically
- IndexedDB backup in browser
- Retry logic for network issues
- Session-based organization

## Technology Stack

### Frontend (Port 5173)
- **Framework:** React 18 + Vite
- **Routing:** React Router v6
- **Styling:** CSS Modules
- **Recording:** MediaRecorder API
- **Storage:** IndexedDB + Backend upload
- **TTS:** Cartesia AI API

### Backend (Port 8765)
- **Server:** Python aiohttp (async)
- **Transcription:** faster-whisper
- **Speech-to-Text:** Groq API (Whisper large-v3)
- **Text-to-Speech:** Cartesia AI
- **Video Processing:** FFmpeg
- **WebSocket:** aiohttp WebSocketResponse

## Directory Structure

```
htt_Girnari/
├── backend/
│   ├── transcription_server.py    # Main unified server
│   ├── cartesia_tts.py            # TTS service
│   ├── video_processor.py         # Reel generation
│   ├── requirements.txt           # Python dependencies
│   └── recordings/                # Customer videos
│       └── sess_{id}/             # Session folders
│
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── BusinessLoginPage.jsx       # Business auth
│   │   │   ├── BusinessDashboard.jsx       # Business portal
│   │   │   ├── OnboardingPage.jsx          # Business setup
│   │   │   ├── CustomerInterviewPage.jsx   # Customer entry
│   │   │   └── MeetingPage.jsx             # Recording UI
│   │   ├── services/
│   │   │   ├── cartesiaTTSService.js       # TTS client
│   │   │   └── autoSaveManager.js          # Upload logic
│   │   └── hooks/
│   │       └── useAIQuestions.js           # AI interviewer
│   └── package.json
│
├── finalize/                      # Processed finals
├── reel/                          # Instagram reels
├── transcribes/                   # Transcription JSONs
│
└── Batch Files:
    ├── start_business_portal.bat  # Launch business portal
    ├── test_full_flow.bat        # Test customer flow
    ├── quick_test.bat            # Quick TTS test
    └── stop_servers.bat          # Kill all servers
```

## API Endpoints

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/ws` | WebSocket | Real-time transcription |
| `/upload` | POST | Save customer video |
| `/list` | GET | List all recordings |
| `/review` | POST | Generate Instagram reel |
| `/tts` | POST | Text-to-speech via Cartesia |
| `/recordings/{session}/{file}` | GET | Stream video file |

## Configuration

### Environment Variables (.env)

```env
# Required
CARTESIA_API_KEY=your_cartesia_key_here
GROQ_API_KEY=your_groq_key_here

# Optional
WHISPER_MODEL=base          # tiny, base, small, medium, large
WHISPER_LANG=en            # Language code
```

### Get API Keys

1. **Cartesia AI (TTS):**
   - Sign up: https://cartesia.ai
   - Get API key from dashboard
   - Add to `backend/.env`

2. **Groq (Transcription):**
   - Sign up: https://console.groq.com
   - Create API key
   - Add to `backend/.env`

## Workflows

### Complete Business Workflow

```
1. Business Owner Setup
   ├─ Run: start_business_portal.bat
   ├─ Go to: http://localhost:5173
   ├─ Enter business description
   ├─ Select video testimonial type
   └─ Get shareable link
   
2. Share with Customer
   ├─ Send link via email/SMS
   └─ Customer clicks link
   
3. Customer Records
   ├─ AI asks questions
   ├─ Customer responds via video
   ├─ Auto-saves to backend
   └─ Session ends
   
4. Business Reviews
   ├─ Go to: http://localhost:5173/business/login
   ├─ Enter business code
   ├─ View all testimonials
   ├─ Generate Instagram reel
   └─ Download/share
```

### Reel Generation Pipeline

```
1. Customer records testimonial → backend/recordings/sess_{id}/
2. Business clicks "Generate Reel" in dashboard
3. Backend calls /review endpoint:
   ├─ Loads video file
   ├─ Transcribes audio (Groq Whisper)
   ├─ Analyzes sentiment/highlights
   ├─ Cuts best segments
   ├─ Converts to 9:16 format
   ├─ Optimizes for Instagram
   └─ Saves to reel/ folder
4. Dashboard shows success
5. Business downloads from reel/ folder
```

## Testing Scenarios

### Test 1: TTS Integration
```bash
quick_test.bat
```
Expected: Plays sample speech using Cartesia AI

### Test 2: Full Customer Flow
```bash
test_full_flow.bat
```
Then:
1. Go to http://localhost:5173
2. Complete onboarding
3. Open interview link
4. Record test video
5. Check `backend/recordings/` for saved file

### Test 3: Business Portal
```bash
start_business_portal.bat
```
Then:
1. Login with any code (e.g., "test123")
2. View existing recordings
3. Click "View" to watch
4. Click "Generate Reel" to process

## Troubleshooting

### Backend Won't Start
```bash
# Install dependencies
cd backend
pip install -r requirements.txt

# Check port availability
netstat -ano | findstr :8765

# Kill blocking process
taskkill /PID <process_id> /F
```

### Frontend Won't Start
```bash
# Install dependencies
cd frontend
npm install

# Clear cache
npm cache clean --force
```

### Videos Won't Upload
- Check backend is running: http://localhost:8765/list
- Verify CORS headers in transcription_server.py
- Check browser console for errors
- Ensure recordings/ folder exists

### Reel Generation Fails
- Verify FFmpeg is installed: `ffmpeg -version`
- Check video_processor.py exists
- See backend logs for error details
- Verify input video format (WebM)

## Performance

### Cartesia AI TTS
- **Latency:** ~200-500ms
- **Quality:** Natural, human-like
- **Voices:** 6 professional options
- **Fallback:** Web Speech API if Cartesia fails

### Video Processing
- **Upload:** Chunks for large files (500MB max)
- **Transcription:** Real-time via WebSocket
- **Reel Generation:** ~30s for 5min video
- **Storage:** Session-based folders

## Security Notes

⚠️ **Current Status:** Demo/Development Mode

**Not Production-Ready:**
- Dummy authentication (any code works)
- No password protection
- Session in localStorage (not secure)
- CORS open to all origins
- No rate limiting

**Before Production:**
1. Add real authentication (JWT, OAuth)
2. Implement HTTPS
3. Add password hashing (bcrypt)
4. Restrict CORS
5. Add rate limiting
6. Validate all uploads
7. Add user permissions
8. Enable logging/monitoring

## Future Enhancements

### Phase 1: Core Features
- [ ] Real authentication system
- [ ] Email invitations for customers
- [ ] Automated reel posting to Instagram
- [ ] Analytics dashboard
- [ ] Multi-language support

### Phase 2: Advanced
- [ ] Custom branding/themes
- [ ] Team collaboration (multi-user)
- [ ] Webhook notifications
- [ ] API for third-party integrations
- [ ] White-label solution

### Phase 3: Enterprise
- [ ] SSO integration
- [ ] Custom domains
- [ ] Advanced analytics
- [ ] A/B testing for questions
- [ ] CRM integrations

## Support & Documentation

- **Business Portal Guide:** BUSINESS_PORTAL_GUIDE.md
- **TTS Integration:** CARTESIA_TTS_GUIDE.md
- **Batch Files:** BATCH_FILES_GUIDE.md
- **Video Review:** VIDEO_REVIEW_SETUP.md
- **Auto-Save:** AUTOSAVE_GUIDE.md

## Version Info

- **Version:** 2.0
- **Last Updated:** February 15, 2026
- **Python:** 3.8+
- **Node.js:** 16+
- **Browser:** Chrome 90+, Edge 90+

---

**Ready to start?** Run `start_business_portal.bat` and visit http://localhost:5173/business/login 🚀
