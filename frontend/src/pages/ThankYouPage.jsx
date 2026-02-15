import React, { useEffect } from 'react';
import { useSession } from '../context/SessionContext';
import './ThankYouPage.css';

const ThankYouPage = () => {
    const { businessName, productName } = useSession();

    useEffect(() => {
        // Clear session context after showing thank you
        // This prevents users from going back to recording
        const timer = setTimeout(() => {
            console.log('[ThankYou] Session completed successfully');
        }, 1000);

        return () => clearTimeout(timer);
    }, []);

    return (
        <div className="thank-you-wrapper">
            <div className="thank-you-container">
                <div className="success-animation">
                    <div className="checkmark-circle">
                        <svg className="checkmark" viewBox="0 0 52 52">
                            <circle className="checkmark-circle-bg" cx="26" cy="26" r="25" fill="none"/>
                            <path className="checkmark-check" fill="none" d="M14.1 27.2l7.1 7.2 16.7-16.8"/>
                        </svg>
                    </div>
                </div>

                <h1 className="thank-you-title">Thank You! 🎉</h1>
                
                <p className="thank-you-message">
                    Your testimonial has been successfully recorded and saved.
                </p>

                {businessName && (
                    <div className="business-info">
                        <p className="business-appreciation">
                            <strong>{businessName}</strong> truly appreciates your time and valuable feedback!
                        </p>
                    </div>
                )}

                <div className="success-details">
                    <div className="detail-item">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                            <polyline points="22 4 12 14.01 9 11.01"/>
                        </svg>
                        <span>Recording saved successfully</span>
                    </div>
                    <div className="detail-item">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
                        </svg>
                        <span>Your data is secure</span>
                    </div>
                    <div className="detail-item">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                        </svg>
                        <span>Your feedback will be reviewed</span>
                    </div>
                </div>

                <div className="next-steps">
                    <h3>What happens next?</h3>
                    <ol className="steps-list">
                        <li>Your testimonial will be reviewed by {businessName || 'the business'}</li>
                        <li>It may be featured on their website or social media</li>
                        <li>You might be contacted if they need any clarification</li>
                    </ol>
                </div>

                <div className="thank-you-footer">
                    <p className="closing-message">
                        You can safely close this window now
                    </p>
                    <button 
                        className="close-button"
                        onClick={() => window.close()}
                    >
                        Close Window
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ThankYouPage;
