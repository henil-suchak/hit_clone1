import React, { useState, useEffect } from 'react';
import { useSession } from '../context/SessionContext';
import './SessionLinkPage.css';

const SessionLinkPage = () => {
    const {
        businessName,
        productName,
        businessDescription,
        testimonialType,
        setSessionId,
    } = useSession();

    const [localSessionId, setLocalSessionId] = useState('');
    const [sessionLink, setSessionLink] = useState('');
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        // Generate unique session ID
        const id = `sess_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        setSessionId(id);
        setLocalSessionId(id);

        // Create shareable link with encoded session data in URL
        const baseUrl = window.location.origin;
        const sessionData = {
            sessionId: id,
            businessName,
            productName,
            businessDescription,
            testimonialType,
            createdAt: new Date().toISOString(),
        };
        
        // Encode session data in URL
        const encodedData = btoa(JSON.stringify(sessionData));
        const link = `${baseUrl}/interview/${id}?data=${encodedData}`;
        setSessionLink(link);

        // Also store in localStorage as backup
        localStorage.setItem(`session_${id}`, JSON.stringify(sessionData));
    }, [businessName, productName, businessDescription, testimonialType, setSessionId]);

    const handleCopyLink = () => {
        navigator.clipboard.writeText(sessionLink).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 3000);
        });
    };

    const handleEmailShare = () => {
        const subject = encodeURIComponent(`${businessName} - Testimonial Recording Link`);
        const body = encodeURIComponent(
            `Hi,\n\n${businessName} would like to record a testimonial from you about ${productName}.\n\nPlease click the link below to start the recording session:\n\n${sessionLink}\n\nThe recording will take approximately 2 minutes.\n\nThank you!`
        );
        window.location.href = `mailto:?subject=${subject}&body=${body}`;
    };

    const handleWhatsAppShare = () => {
        const text = encodeURIComponent(
            `Hi! ${businessName} would like to record a testimonial from you. Click here to start: ${sessionLink}`
        );
        window.open(`https://wa.me/?text=${text}`, '_blank');
    };

    return (
        <div className="session-link-wrapper">
            <div className="session-link-container">
                <div className="session-link-bg-circle session-link-bg-circle-1" />
                <div className="session-link-bg-circle session-link-bg-circle-2" />

                <div className="session-link-content">
                    <div className="session-link-icon">
                        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                        </svg>
                    </div>

                    <h1 className="session-link-title">Session Link Ready!</h1>
                    <p className="session-link-subtitle">
                        Share this link with your customer to start the testimonial recording.
                        The interview will be conducted by our AI assistant.
                    </p>

                    <div className="session-info-box">
                        <div className="session-info-row">
                            <span className="session-info-label">Business:</span>
                            <span className="session-info-value">{businessName}</span>
                        </div>
                        <div className="session-info-row">
                            <span className="session-info-label">Product:</span>
                            <span className="session-info-value">{productName}</span>
                        </div>
                        <div className="session-info-row">
                            <span className="session-info-label">Type:</span>
                            <span className="session-info-value">
                                {testimonialType === 'video' ? '📹 Video (9:16 Reel)' : '🎤 Audio'}
                            </span>
                        </div>
                    </div>

                    <div className="link-display-box">
                        <input
                            type="text"
                            value={sessionLink}
                            readOnly
                            className="link-input"
                            onClick={(e) => e.target.select()}
                        />
                        <button onClick={handleCopyLink} className="copy-btn">
                            {copied ? (
                                <>
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <polyline points="20 6 9 17 4 12" />
                                    </svg>
                                    Copied!
                                </>
                            ) : (
                                <>
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                                    </svg>
                                    Copy
                                </>
                            )}
                        </button>
                    </div>

                    <div className="share-buttons">
                        <button onClick={handleEmailShare} className="share-btn email-btn">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                                <polyline points="22,6 12,13 2,6" />
                            </svg>
                            Share via Email
                        </button>

                        <button onClick={handleWhatsAppShare} className="share-btn whatsapp-btn">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                            </svg>
                            Share via WhatsApp
                        </button>
                    </div>

                    <div className="session-note">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="12" cy="12" r="10" />
                            <line x1="12" y1="16" x2="12" y2="12" />
                            <line x1="12" y1="8" x2="12.01" y2="8" />
                        </svg>
                        <span>
                            This link contains all the session information and can be used from any device or browser.
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SessionLinkPage;
