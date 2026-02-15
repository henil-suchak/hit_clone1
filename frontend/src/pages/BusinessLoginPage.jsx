import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './BusinessLoginPage.css';

const BusinessLoginPage = () => {
    const navigate = useNavigate();
    const [businessCode, setBusinessCode] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    // Dummy login - in production, this would verify against a real backend
    const handleLogin = (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        // Simulate API delay
        setTimeout(() => {
            if (businessCode.trim()) {
                // Store business session
                sessionStorage.setItem('businessCode', businessCode);
                sessionStorage.setItem('businessLoggedIn', 'true');
                
                // Navigate to dashboard
                navigate('/business/dashboard');
            } else {
                setError('Please enter your business code');
                setLoading(false);
            }
        }, 500);
    };

    return (
        <div className="business-login-wrapper">
            <div className="business-login-container">
                <div className="login-header">
                    <div className="logo-section">
                        <div className="logo-icon">🎬</div>
                        <h1>Business Portal</h1>
                    </div>
                    <p className="login-subtitle">
                        View and manage your customer testimonials
                    </p>
                </div>

                <form className="login-form" onSubmit={handleLogin}>
                    <div className="form-group">
                        <label htmlFor="businessCode">Business Code</label>
                        <input
                            type="text"
                            id="businessCode"
                            className="form-input"
                            placeholder="Enter your business code"
                            value={businessCode}
                            onChange={(e) => setBusinessCode(e.target.value)}
                            autoFocus
                        />
                        <p className="input-hint">
                            Use any code to access demo (e.g., "demo123")
                        </p>
                    </div>

                    {error && (
                        <div className="error-message">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <circle cx="12" cy="12" r="10" />
                                <line x1="12" y1="8" x2="12" y2="12" />
                                <line x1="12" y1="16" x2="12.01" y2="16" />
                            </svg>
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        className="login-button"
                        disabled={loading}
                    >
                        {loading ? (
                            <span className="button-loading">
                                <span className="spinner"></span>
                                Logging in...
                            </span>
                        ) : (
                            'Access Dashboard'
                        )}
                    </button>
                </form>

                <div className="login-footer">
                    <div className="feature-list">
                        <div className="feature-item">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                                <polyline points="22 4 12 14.01 9 11.01" />
                            </svg>
                            View customer testimonials
                        </div>
                        <div className="feature-item">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18" />
                                <line x1="7" y1="2" x2="7" y2="22" />
                                <line x1="17" y1="2" x2="17" y2="22" />
                                <line x1="2" y1="12" x2="22" y2="12" />
                                <line x1="2" y1="7" x2="7" y2="7" />
                                <line x1="2" y1="17" x2="7" y2="17" />
                                <line x1="17" y1="17" x2="22" y2="17" />
                                <line x1="17" y1="7" x2="22" y2="7" />
                            </svg>
                            Generate Instagram reels
                        </div>
                        <div className="feature-item">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                <polyline points="14 2 14 8 20 8" />
                                <line x1="16" y1="13" x2="8" y2="13" />
                                <line x1="16" y1="17" x2="8" y2="17" />
                                <polyline points="10 9 9 9 8 9" />
                            </svg>
                            AI-powered review analysis
                        </div>
                    </div>

                    <p className="demo-note">
                        <strong>Demo Mode:</strong> Enter any code to try the dashboard
                    </p>
                </div>
            </div>
        </div>
    );
};

export default BusinessLoginPage;
