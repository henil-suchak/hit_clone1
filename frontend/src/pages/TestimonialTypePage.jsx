import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../context/SessionContext';
import './TestimonialTypePage.css';

const TestimonialTypePage = () => {
    const navigate = useNavigate();
    const { testimonialType, setTestimonialType, businessDescription } = useSession();

    // Redirect back if no business description
    if (!businessDescription) {
        navigate('/');
        return null;
    }

    const handleSelect = (type) => {
        setTestimonialType(type);
    };

    const handleContinue = () => {
        navigate('/session-link');
    };

    return (
        <div className="type-wrapper">
            <div className="type-container">
                <button className="type-back-btn" onClick={() => navigate('/')}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M15 18l-6-6 6-6" />
                    </svg>
                    Back
                </button>

                <h1 className="type-title">Select Testimonial Type</h1>
                <p className="type-subtitle">
                    Choose how you'd like to record your testimonial
                </p>

                <div className="type-options">
                    {/* Video Option */}
                    <div
                        className={`type-card ${testimonialType === 'video' ? 'type-card-active' : ''}`}
                        onClick={() => handleSelect('video')}
                    >
                        <div className="type-card-icon type-card-icon-video">
                            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                <polygon points="23 7 16 12 23 17 23 7" />
                                <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                            </svg>
                        </div>
                        <h3 className="type-card-title">Video</h3>
                        <p className="type-card-desc">
                            Record with camera and microphone. Best for engaging, personal testimonials.
                        </p>
                        <div className="type-card-features">
                            <span>Camera + Audio</span>
                            <span>AI Avatar Interview</span>
                            <span>Instagram Reel Ready</span>
                        </div>
                        {testimonialType === 'video' && (
                            <div className="type-card-check">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="20 6 9 17 4 12" />
                                </svg>
                            </div>
                        )}
                    </div>

                    {/* Audio Option */}
                    <div
                        className={`type-card ${testimonialType === 'audio' ? 'type-card-active' : ''}`}
                        onClick={() => handleSelect('audio')}
                    >
                        <div className="type-card-icon type-card-icon-audio">
                            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                                <line x1="12" y1="19" x2="12" y2="23" />
                                <line x1="8" y1="23" x2="16" y2="23" />
                            </svg>
                        </div>
                        <h3 className="type-card-title">Audio Only</h3>
                        <p className="type-card-desc">
                            Record with microphone only. Great for voice-over style testimonials.
                        </p>
                        <div className="type-card-features">
                            <span>Microphone Only</span>
                            <span>AI Avatar Interview</span>
                            <span>Auto-generated Visuals</span>
                        </div>
                        {testimonialType === 'audio' && (
                            <div className="type-card-check">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="20 6 9 17 4 12" />
                                </svg>
                            </div>
                        )}
                    </div>
                </div>

                <button className="type-continue-btn" onClick={handleContinue}>
                    Start Recording Session
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12h14M12 5l7 7-7 7" />
                    </svg>
                </button>
            </div>
        </div>
    );
};

export default TestimonialTypePage;
