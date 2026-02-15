import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useSession } from '../context/SessionContext';
import './CustomerInterviewPage.css';

const CustomerInterviewPage = () => {
    const { sessionId } = useParams();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const {
        setSessionId,
        setBusinessName,
        setProductName,
        setBusinessDescription,
        setTestimonialType,
    } = useSession();

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [sessionData, setSessionData] = useState(null);

    useEffect(() => {
        let data = null;

        // Try to get session data from URL parameter first
        const encodedData = searchParams.get('data');
        if (encodedData) {
            try {
                const decodedData = atob(encodedData);
                data = JSON.parse(decodedData);
                console.log('[CustomerInterview] Loaded session from URL');
            } catch (err) {
                console.error('[CustomerInterview] Error decoding URL data:', err);
            }
        }

        // If not in URL, try localStorage
        if (!data) {
            const storedData = localStorage.getItem(`session_${sessionId}`);
            if (storedData) {
                try {
                    data = JSON.parse(storedData);
                    console.log('[CustomerInterview] Loaded session from localStorage');
                } catch (err) {
                    console.error('[CustomerInterview] Error parsing localStorage data:', err);
                }
            }
        }

        // If still no data, show error
        if (!data) {
            setError('Session not found or has expired. Please request a new link from the business.');
            setLoading(false);
            return;
        }

        // Set session context
        setSessionData(data);
        setSessionId(sessionId);
        setBusinessName(data.businessName);
        setProductName(data.productName);
        setBusinessDescription(data.businessDescription);
        setTestimonialType(data.testimonialType);
        
        setLoading(false);
    }, [sessionId, searchParams, setSessionId, setBusinessName, setProductName, setBusinessDescription, setTestimonialType]);

    const handleStartInterview = () => {
        // Navigate to the recording page
        navigate('/recording');
    };

    if (loading) {
        return (
            <div className="customer-interview-wrapper">
                <div className="customer-interview-container">
                    <div className="loading-spinner"></div>
                    <p className="loading-text">Loading session...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="customer-interview-wrapper">
                <div className="customer-interview-container">
                    <div className="error-icon">
                        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="12" cy="12" r="10" />
                            <line x1="12" y1="8" x2="12" y2="12" />
                            <line x1="12" y1="16" x2="12.01" y2="16" />
                        </svg>
                    </div>
                    <h1 className="error-title">Session Not Found</h1>
                    <p className="error-message">{error}</p>
                </div>
            </div>
        );
    }

    return (
        <div className="customer-interview-wrapper">
            <div className="customer-interview-container">
                <div className="customer-interview-bg-circle customer-interview-bg-circle-1" />
                <div className="customer-interview-bg-circle customer-interview-bg-circle-2" />

                <div className="customer-interview-content">
                    <div className="customer-interview-icon">
                        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                            <path d="M23 7l-7 5 7 5V7z" />
                            <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                        </svg>
                    </div>

                    <h1 className="customer-interview-title">
                        Welcome! 👋
                    </h1>
                    <p className="customer-interview-subtitle">
                        {sessionData?.businessName} has invited you to record a testimonial
                        about {sessionData?.productName}.
                    </p>

                    <div className="interview-info-box">
                        <div className="interview-info-item">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <circle cx="12" cy="12" r="10" />
                                <polyline points="12 6 12 12 16 14" />
                            </svg>
                            <div>
                                <h3>Duration</h3>
                                <p>About 2 minutes</p>
                            </div>
                        </div>

                        <div className="interview-info-item">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                            </svg>
                            <div>
                                <h3>AI Interview</h3>
                                <p>Our AI will ask you questions</p>
                            </div>
                        </div>

                        <div className="interview-info-item">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                {sessionData?.testimonialType === 'video' ? (
                                    <>
                                        <path d="M23 7l-7 5 7 5V7z" />
                                        <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                                    </>
                                ) : (
                                    <>
                                        <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                                        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                                        <line x1="12" y1="19" x2="12" y2="23" />
                                        <line x1="8" y1="23" x2="16" y2="23" />
                                    </>
                                )}
                            </svg>
                            <div>
                                <h3>Recording Type</h3>
                                <p>{sessionData?.testimonialType === 'video' ? 'Video (Instagram Reel 9:16)' : 'Audio only'}</p>
                            </div>
                        </div>
                    </div>

                    <div className="quick-tips">
                        <h3 className="tips-title">Quick Tips:</h3>
                        <ul className="tips-list">
                            <li>Find a quiet place with good lighting (if video)</li>
                            <li>Hold your phone vertically for best results</li>
                            <li>Answer naturally - just be yourself</li>
                            <li>The AI will guide you through the questions</li>
                        </ul>
                    </div>

                    <button onClick={handleStartInterview} className="start-interview-btn">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                            <circle cx="12" cy="12" r="10" />
                            <polygon points="10 8 16 12 10 16 10 8" fill="white" />
                        </svg>
                        Start Interview
                    </button>

                    <p className="privacy-note">
                        🔒 Your recording is private and will only be shared with {sessionData?.businessName}
                    </p>
                </div>
            </div>
        </div>
    );
};

export default CustomerInterviewPage;
