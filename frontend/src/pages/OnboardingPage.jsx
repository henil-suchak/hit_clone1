import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../context/SessionContext';
import './OnboardingPage.css';

const OnboardingPage = () => {
    const navigate = useNavigate();
    const {
        businessName, setBusinessName,
        productName, setProductName,
        businessDescription, setBusinessDescription,
    } = useSession();

    const [localBizName, setLocalBizName] = useState(businessName);
    const [localProdName, setLocalProdName] = useState(productName);
    const [localDesc, setLocalDesc] = useState(businessDescription);
    const [error, setError] = useState('');

    const handleContinue = () => {
        if (!localBizName.trim()) {
            setError('Please enter your business name.');
            return;
        }
        if (!localProdName.trim()) {
            setError('Please enter your product or service name.');
            return;
        }
        const trimmedDesc = localDesc.trim();
        if (!trimmedDesc || trimmedDesc.length < 10) {
            setError('Please provide a description (at least 10 characters).');
            return;
        }
        setBusinessName(localBizName.trim());
        setProductName(localProdName.trim());
        setBusinessDescription(trimmedDesc);
        navigate('/select-type');
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleContinue();
        }
    };

    return (
        <div className="onboarding-wrapper">
            <div className="onboarding-container">
                {/* Decorative background */}
                <div className="onboarding-bg-circle onboarding-bg-circle-1" />
                <div className="onboarding-bg-circle onboarding-bg-circle-2" />

                <div className="onboarding-content">
                    <div className="onboarding-icon">
                        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 2L2 7l10 5 10-5-10-5z" />
                            <path d="M2 17l10 5 10-5" />
                            <path d="M2 12l10 5 10-5" />
                        </svg>
                    </div>

                    <h1 className="onboarding-title">Create Your Testimonial</h1>
                    <p className="onboarding-subtitle">
                        Tell us about your business and we'll guide you through an AI-powered
                        testimonial recording session.
                    </p>

                    <div className="onboarding-form">
                        <label className="onboarding-label" htmlFor="bizName">
                            Business Name
                        </label>
                        <input
                            id="bizName"
                            className="onboarding-input"
                            placeholder="e.g., Acme Marketing Co."
                            value={localBizName}
                            onChange={(e) => {
                                setLocalBizName(e.target.value);
                                if (error) setError('');
                            }}
                            maxLength={100}
                        />

                        <label className="onboarding-label" htmlFor="prodName" style={{ marginTop: 16 }}>
                            Product / Service Name
                        </label>
                        <input
                            id="prodName"
                            className="onboarding-input"
                            placeholder="e.g., Social Media Growth Package"
                            value={localProdName}
                            onChange={(e) => {
                                setLocalProdName(e.target.value);
                                if (error) setError('');
                            }}
                            maxLength={100}
                        />

                        <label className="onboarding-label" htmlFor="businessDesc" style={{ marginTop: 16 }}>
                            Product / Service Description
                        </label>
                        <textarea
                            id="businessDesc"
                            className="onboarding-textarea"
                            placeholder="e.g., A done-for-you social media management service that helps small businesses grow their Instagram and TikTok presence..."
                            value={localDesc}
                            onChange={(e) => {
                                setLocalDesc(e.target.value);
                                if (error) setError('');
                            }}
                            onKeyDown={handleKeyDown}
                            rows={4}
                            maxLength={500}
                        />
                        <div className="onboarding-textarea-footer">
                            {error && <span className="onboarding-error">{error}</span>}
                            <span className="onboarding-char-count">
                                {localDesc.length}/500
                            </span>
                        </div>
                    </div>

                    <button className="onboarding-btn" onClick={handleContinue}>
                        Continue
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M5 12h14M12 5l7 7-7 7" />
                        </svg>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default OnboardingPage;
