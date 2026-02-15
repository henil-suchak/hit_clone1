import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../context/SessionContext';
import './ReviewPage.css';

const REEL_STYLES = [
    {
        id: 'professional',
        name: 'Professional',
        description: 'Clean, corporate look with subtle animations',
        icon: '💼',
        color: '#3a3a3a',
    },
    {
        id: 'energetic',
        name: 'Energetic',
        description: 'Dynamic zoom effects and bold transitions',
        icon: '⚡',
        color: '#e06050',
    },
    {
        id: 'minimal',
        name: 'Minimal',
        description: 'Simple and elegant with soft fades',
        icon: '✨',
        color: '#646cff',
    },
    {
        id: 'storyteller',
        name: 'Storyteller',
        description: 'Cinematic feel with contextual images',
        icon: '🎬',
        color: '#c8d4c3',
    },
];

const ReviewPage = () => {
    const navigate = useNavigate();
    const {
        recordingUrl,
        recordingBlob,
        recordingDuration,
        testimonialType,
        reelStyle,
        setReelStyle,
        fullTranscript,
        questions,
        answers,
    } = useSession();

    const videoRef = useRef(null);
    const [isPlaying, setIsPlaying] = useState(false);

    // Redirect if no recording
    useEffect(() => {
        if (!recordingUrl) {
            navigate('/');
        }
    }, [recordingUrl, navigate]);

    if (!recordingUrl) return null;

    const togglePlay = () => {
        if (!videoRef.current) return;
        if (isPlaying) {
            videoRef.current.pause();
        } else {
            videoRef.current.play();
        }
        setIsPlaying(!isPlaying);
    };

    const handleConvertToReel = () => {
        navigate('/reel-generation');
    };

    const handleReRecord = () => {
        navigate('/recording');
    };

    const formatDuration = (s) => {
        const m = Math.floor(s / 60);
        const sec = s % 60;
        return `${m}:${sec.toString().padStart(2, '0')}`;
    };

    return (
        <div className="review-wrapper">
            <div className="review-container">
                <div className="review-header">
                    <button className="review-back-btn" onClick={() => navigate('/select-type')}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M15 18l-6-6 6-6" />
                        </svg>
                        Back
                    </button>
                    <h1 className="review-title">Review Your Recording</h1>
                    <p className="review-subtitle">
                        Preview your testimonial and select a reel style before converting
                    </p>
                </div>

                <div className="review-content">
                    {/* Left: Video Preview */}
                    <div className="review-preview">
                        <div className="review-player" onClick={togglePlay}>
                            {testimonialType === 'video' ? (
                                <video
                                    ref={videoRef}
                                    src={recordingUrl}
                                    className="review-video"
                                    onEnded={() => setIsPlaying(false)}
                                    onPlay={() => setIsPlaying(true)}
                                    onPause={() => setIsPlaying(false)}
                                />
                            ) : (
                                <div className="review-audio-visual">
                                    <div className="review-audio-icon">🎙️</div>
                                    <audio
                                        ref={videoRef}
                                        src={recordingUrl}
                                        onEnded={() => setIsPlaying(false)}
                                        onPlay={() => setIsPlaying(true)}
                                        onPause={() => setIsPlaying(false)}
                                    />
                                </div>
                            )}

                            {!isPlaying && (
                                <div className="review-play-overlay">
                                    <div className="review-play-btn">
                                        <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor">
                                            <polygon points="5 3 19 12 5 21 5 3" />
                                        </svg>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="review-meta">
                            <span>Duration: {formatDuration(recordingDuration)}</span>
                            <span>{testimonialType === 'video' ? 'Video' : 'Audio'} Recording</span>
                            <span>{questions.length} Questions</span>
                        </div>

                        {/* Transcript Summary */}
                        {fullTranscript && (
                            <div className="review-transcript">
                                <h4>Transcript Preview</h4>
                                <p>{fullTranscript.slice(0, 300)}{fullTranscript.length > 300 ? '...' : ''}</p>
                            </div>
                        )}

                        {/* Q&A Summary */}
                        {answers.length > 0 && (
                            <div className="review-qa">
                                <h4>Q&A Summary</h4>
                                {questions.map((q, i) => (
                                    <div key={i} className="review-qa-item">
                                        <div className="review-qa-q">Q{i + 1}: {q}</div>
                                        <div className="review-qa-a">{answers[i] || '(No answer recorded)'}</div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Right: Reel Style Selection */}
                    <div className="review-styles">
                        <h3 className="review-styles-title">Select Reel Style</h3>
                        <div className="review-styles-grid">
                            {REEL_STYLES.map((style) => (
                                <div
                                    key={style.id}
                                    className={`review-style-card ${reelStyle === style.id ? 'review-style-active' : ''}`}
                                    onClick={() => setReelStyle(style.id)}
                                >
                                    <div className="review-style-icon" style={{ background: style.color + '20', color: style.color }}>
                                        {style.icon}
                                    </div>
                                    <div className="review-style-info">
                                        <h4>{style.name}</h4>
                                        <p>{style.description}</p>
                                    </div>
                                    {reelStyle === style.id && (
                                        <div className="review-style-check">
                                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                                <polyline points="20 6 9 17 4 12" />
                                            </svg>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>

                        <div className="review-actions">
                            <button className="review-btn-secondary" onClick={handleReRecord}>
                                Re-record
                            </button>
                            <button className="review-btn-primary" onClick={handleConvertToReel}>
                                Convert to Reel
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M5 12h14M12 5l7 7-7 7" />
                                </svg>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ReviewPage;
