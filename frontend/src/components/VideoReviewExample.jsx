/**
 * Example: Video Review Analysis Component
 * 
 * This example shows how to use the video review service
 * to analyze recorded testimonials
 */

import React, { useState } from 'react';
import { analyzeVideoReview, formatReviewResult } from '../services/videoReviewService';

const VideoReviewExample = () => {
    const [transcription, setTranscription] = useState('');
    const [reviewResult, setReviewResult] = useState(null);
    const [loading, setLoading] = useState(false);

    const handleAnalyze = async () => {
        if (!transcription.trim()) {
            alert('Please enter some transcription text');
            return;
        }

        setLoading(true);
        try {
            // Call review analysis API
            const review = await analyzeVideoReview(transcription, 'demo_session');
            const formatted = formatReviewResult(review);
            setReviewResult(formatted);
        } catch (error) {
            console.error('Analysis failed:', error);
            alert('Review analysis failed. Make sure backend is running.');
        } finally {
            setLoading(false);
        }
    };

    const getScoreColor = (score) => {
        if (score >= 70) return '#10b981'; // green
        if (score >= 30) return '#6ee7b7'; // light green
        if (score >= 0) return '#fbbf24'; // yellow
        if (score >= -29) return '#fb923c'; // orange
        return '#ef4444'; // red
    };

    return (
        <div style={{ padding: '20px', maxWidth: '800px', margin: '0 auto' }}>
            <h2>Video Review Analysis Demo</h2>
            
            <div style={{ marginBottom: '20px' }}>
                <label>
                    <strong>Transcription Text:</strong>
                    <textarea
                        value={transcription}
                        onChange={(e) => setTranscription(e.target.value)}
                        placeholder="Enter transcribed video text here..."
                        rows={6}
                        style={{ 
                            width: '100%', 
                            padding: '10px', 
                            marginTop: '10px',
                            fontFamily: 'monospace'
                        }}
                    />
                </label>
            </div>

            <button 
                onClick={handleAnalyze}
                disabled={loading}
                style={{
                    padding: '10px 20px',
                    backgroundColor: loading ? '#9ca3af' : '#3b82f6',
                    color: 'white',
                    border: 'none',
                    borderRadius: '5px',
                    cursor: loading ? 'not-allowed' : 'pointer'
                }}
            >
                {loading ? 'Analyzing...' : 'Analyze Review'}
            </button>

            {reviewResult && (
                <div style={{ 
                    marginTop: '30px', 
                    padding: '20px', 
                    backgroundColor: '#f3f4f6',
                    borderRadius: '8px'
                }}>
                    <h3>Analysis Result</h3>
                    
                    <div style={{ marginBottom: '15px' }}>
                        <strong>Intent:</strong> {reviewResult.intent}
                    </div>

                    <div style={{ marginBottom: '15px' }}>
                        <strong>Intent Score:</strong>{' '}
                        <span style={{ 
                            color: getScoreColor(reviewResult.intentScore),
                            fontSize: '24px',
                            fontWeight: 'bold'
                        }}>
                            {reviewResult.intentScore}
                        </span>
                        {' '}/{' '}100
                        <div style={{ fontSize: '12px', color: '#6b7280' }}>
                            {reviewResult.intentCategory}
                        </div>
                    </div>

                    <div style={{ marginBottom: '15px' }}>
                        <strong>Storyline Score:</strong>{' '}
                        <span style={{ fontSize: '20px' }}>
                            {reviewResult.storylineScore}
                        </span>
                        {' '}/{' '}100
                        <div style={{ fontSize: '12px', color: '#6b7280' }}>
                            {reviewResult.storylineQuality}
                        </div>
                    </div>

                    <div style={{ marginBottom: '15px' }}>
                        <strong>Confidence:</strong> {reviewResult.confidence}
                    </div>

                    <div style={{ 
                        marginTop: '20px',
                        padding: '15px',
                        backgroundColor: '#e5e7eb',
                        borderRadius: '5px',
                        fontStyle: 'italic'
                    }}>
                        <strong>Justification:</strong><br />
                        {reviewResult.justification}
                    </div>

                    {/* Recommendation based on score */}
                    <div style={{
                        marginTop: '20px',
                        padding: '15px',
                        backgroundColor: reviewResult.intentScore >= 30 ? '#d1fae5' : '#fee2e2',
                        borderRadius: '5px',
                        borderLeft: `4px solid ${reviewResult.intentScore >= 30 ? '#10b981' : '#ef4444'}`
                    }}>
                        <strong>Recommendation:</strong>{' '}
                        {reviewResult.intentScore >= 70 ? '✅ Excellent testimonial! Use for marketing.' :
                         reviewResult.intentScore >= 30 ? '👍 Good testimonial, usable with minor edits.' :
                         reviewResult.intentScore >= 0 ? '⚠️ Neutral response, may need follow-up.' :
                         '❌ Poor testimonial, not recommended for marketing.'}
                    </div>
                </div>
            )}

            <div style={{ marginTop: '30px', fontSize: '12px', color: '#6b7280' }}>
                <strong>Note:</strong> Backend server must be running on port 8765 for analysis to work.
                <br />
                Without backend, the service returns default values gracefully.
            </div>
        </div>
    );
};

export default VideoReviewExample;
