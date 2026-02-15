import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import './BusinessDashboard.css';

const BACKEND = 'http://localhost:8765';

const BusinessDashboard = () => {
    const navigate = useNavigate();
    const [recordings, setRecordings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedVideo, setSelectedVideo] = useState(null);
    const [processingSession, setProcessingSession] = useState(null);
    const [pipelineLog, setPipelineLog] = useState([]);
    const [pipelineStatus, setPipelineStatus] = useState(null); // null | 'running' | 'done' | 'error'
    const [businessCode, setBusinessCode] = useState('');
    const logRef = useRef(null);

    useEffect(() => {
        const loggedIn = sessionStorage.getItem('businessLoggedIn');
        const code = sessionStorage.getItem('businessCode');
        if (!loggedIn) { navigate('/business/login'); return; }
        setBusinessCode(code);
        fetchRecordings();
    }, [navigate]);

    // Auto-scroll log panel
    useEffect(() => {
        if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
    }, [pipelineLog]);

    const fetchRecordings = async () => {
        try {
            const res = await fetch(`${BACKEND}/list`);
            const data = await res.json();

            const grouped = {};
            (data.recordings || []).forEach(rec => {
                if (!grouped[rec.session_id]) {
                    grouped[rec.session_id] = {
                        session_id: rec.session_id,
                        videos: [],
                        created_at: rec.created_at
                    };
                }
                grouped[rec.session_id].videos.push(rec);
            });

            setRecordings(Object.values(grouped));
        } catch (err) {
            console.error('Error fetching recordings:', err);
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = () => {
        sessionStorage.clear();
        navigate('/business/login');
    };

    /* ── Review Whole Project ──────────────────────────────────── */
    const handleReviewProject = async (session) => {
        setProcessingSession(session.session_id);
        setPipelineLog([]);
        setPipelineStatus('running');

        try {
            const res = await fetch(`${BACKEND}/pipeline`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ session_id: session.session_id })
            });

            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
                const { value, done } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop(); // keep partial

                for (const line of lines) {
                    if (!line.startsWith('data: ')) continue;
                    const payload = line.slice(6);

                    if (payload === '[DONE]') {
                        setPipelineStatus('done');
                        fetchRecordings();
                        continue;
                    }

                    try {
                        const evt = JSON.parse(payload);
                        setPipelineLog(prev => [...prev, evt]);

                        if (evt.status === 'error') {
                            setPipelineStatus('error');
                        }
                    } catch {}
                }
            }

            if (pipelineStatus !== 'error') setPipelineStatus('done');
        } catch (err) {
            console.error('Pipeline error:', err);
            setPipelineLog(prev => [...prev, { stage: 'ERROR', message: err.message, icon: '❌' }]);
            setPipelineStatus('error');
        } finally {
            setProcessingSession(null);
        }
    };

    const closePipelineModal = () => {
        setPipelineLog([]);
        setPipelineStatus(null);
    };

    /* ── Helpers ───────────────────────────────────────────────── */
    const fmt = (ts) => {
        try { return new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
        catch { return '—'; }
    };
    const fmtSize = (b) => b ? (b / (1024*1024)).toFixed(2) + ' MB' : '—';
    const totalSize = (vids) => fmtSize(vids.reduce((s,v) => s + (v.size||0), 0));

    /* ── Render ─────────────────────────────────────────────────── */
    if (loading) return (
        <div className="business-dashboard loading">
            <div className="spinner-large" />
            <p>Loading testimonials...</p>
        </div>
    );

    return (
        <div className="business-dashboard">
            {/* Header */}
            <header className="dashboard-header">
                <div className="header-content">
                    <div className="header-left">
                        <h1>🎬 Business Dashboard</h1>
                        <p className="business-code-display">Code: {businessCode}</p>
                    </div>
                    <div className="header-right">
                        <button className="refresh-button" onClick={fetchRecordings}>🔄 Refresh</button>
                        <button className="logout-button" onClick={handleLogout}>Logout</button>
                    </div>
                </div>
            </header>

            {/* Content */}
            <div className="dashboard-content">
                {recordings.length === 0 ? (
                    <div className="empty-state">
                        <div className="empty-icon">📹</div>
                        <h2>No testimonials yet</h2>
                        <p>Share your testimonial link with customers to start collecting videos</p>
                    </div>
                ) : (
                    <div className="sessions-list">
                        {recordings.map((session, idx) => {
                            const isActive = processingSession === session.session_id;
                            return (
                                <div key={session.session_id} className={`session-card ${isActive ? 'active' : ''}`}>
                                    {/* Session top bar */}
                                    <div className="session-top">
                                        <div className="session-top-left">
                                            <h2 className="session-title">Project {idx + 1}</h2>
                                            <span className="session-meta">{session.videos.length} video{session.videos.length > 1 ? 's' : ''} · {totalSize(session.videos)} · {fmt(session.created_at)}</span>
                                        </div>
                                        <button
                                            className="review-project-btn"
                                            onClick={() => handleReviewProject(session)}
                                            disabled={!!processingSession}
                                        >
                                            {isActive ? (
                                                <><span className="spinner-small" /> Processing...</>
                                            ) : (
                                                <>
                                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                        <polygon points="5 3 19 12 5 21 5 3"/>
                                                    </svg>
                                                    Review &amp; Generate Reel
                                                </>
                                            )}
                                        </button>
                                    </div>

                                    {/* Pipeline stages visual */}
                                    <div className="pipeline-stages">
                                        {['Transcribe', 'Filter', 'Trim', 'Denoise', 'Finalize', 'Re-Transcribe', 'LLM Select', 'Captions', 'Reel'].map((s,i) => (
                                            <div key={s} className="stage-dot-wrap">
                                                <div className={`stage-dot ${isActive ? 'pulse' : ''}`}>{i+1}</div>
                                                <span className="stage-label">{s}</span>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Video list */}
                                    <div className="video-grid">
                                        {session.videos.map((video, i) => (
                                            <div key={video.filename} className="video-thumb" onClick={() => setSelectedVideo(video)}>
                                                <div className="thumb-overlay">
                                                    <svg width="32" height="32" viewBox="0 0 24 24" fill="white"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                                                </div>
                                                <div className="thumb-info">
                                                    <span className="thumb-num">#{i+1}</span>
                                                    <span className="thumb-size">{fmtSize(video.size)}</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Pipeline log modal */}
            {pipelineLog.length > 0 && (
                <div className="pipeline-modal-overlay" onClick={pipelineStatus !== 'running' ? closePipelineModal : undefined}>
                    <div className="pipeline-modal" onClick={e => e.stopPropagation()}>
                        <div className="pipeline-modal-header">
                            <h3>
                                {pipelineStatus === 'running' && '⏳ Processing Pipeline...'}
                                {pipelineStatus === 'done' && '✅ Pipeline Complete!'}
                                {pipelineStatus === 'error' && '❌ Pipeline Error'}
                            </h3>
                            {pipelineStatus !== 'running' && (
                                <button className="modal-close" onClick={closePipelineModal}>✕</button>
                            )}
                        </div>
                        <div className="pipeline-log" ref={logRef}>
                            {pipelineLog.map((entry, i) => (
                                <div key={i} className={`log-entry ${entry.status === 'error' ? 'log-error' : entry.status === 'complete' ? 'log-success' : ''}`}>
                                    <span className="log-icon">{entry.icon || '▸'}</span>
                                    <span className="log-stage">[{entry.stage}]</span>
                                    <span className="log-msg">{entry.message}</span>
                                </div>
                            ))}
                        </div>
                        {pipelineStatus === 'done' && (
                            <div className="pipeline-result">
                                <p>🎬 Your Instagram-ready reel has been generated!</p>
                                <p className="result-hint">Check the <strong>reel/</strong> folder for the output.</p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Video preview modal */}
            {selectedVideo && (
                <div className="video-modal" onClick={() => setSelectedVideo(null)}>
                    <div className="modal-content" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3>Video Preview</h3>
                            <button className="modal-close" onClick={() => setSelectedVideo(null)}>✕</button>
                        </div>
                        <div className="modal-body">
                            <video
                                src={`${BACKEND}/recordings/${selectedVideo.session_id}/${selectedVideo.filename}`}
                                controls autoPlay className="modal-video"
                            />
                            <div className="video-metadata">
                                <div className="metadata-item"><strong>Size:</strong> {fmtSize(selectedVideo.size)}</div>
                                <div className="metadata-item"><strong>Created:</strong> {fmt(selectedVideo.created_at)}</div>
                                <div className="metadata-item"><strong>Session:</strong> {selectedVideo.session_id}</div>
                            </div>
                        </div>
                        <div className="modal-footer">
                            <a href={`${BACKEND}/recordings/${selectedVideo.session_id}/${selectedVideo.filename}`}
                               download className="download-button">💾 Download</a>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default BusinessDashboard;
