/**
 * Video Review Service
 * Sends transcription text to backend for intent analysis
 */

const REVIEW_API_URL = 'http://localhost:8765/review';

/**
 * Analyze video review based on transcription text
 * @param {string} transcriptionText - The transcribed text from the video
 * @param {string} sessionId - The session ID
 * @returns {Promise<Object>} Review analysis result
 */
export async function analyzeVideoReview(transcriptionText, sessionId = 'unknown') {
    try {
        const response = await fetch(REVIEW_API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                text: transcriptionText,
                sessionId: sessionId
            })
        });

        if (!response.ok) {
            throw new Error(`Review analysis failed: ${response.status}`);
        }

        const result = await response.json();
        
        if (result.status === 'success') {
            console.log('[VideoReview] Analysis result:', result.review);
            return result.review;
        } else {
            throw new Error(result.message || 'Unknown error');
        }
    } catch (error) {
        console.error('[VideoReview] Error analyzing video:', error);
        // Return default result if backend is not available
        return {
            primary_intent: 'unavailable',
            intent_score: 0,
            storyline_score: 0,
            confidence: 0,
            justification: 'Review service unavailable'
        };
    }
}

/**
 * Get intent category from score
 * @param {number} score - Intent score from -100 to +100
 * @returns {string} Intent category
 */
export function getIntentCategory(score) {
    if (score >= 70) return 'Strong Positive';
    if (score >= 30) return 'Mild Positive';
    if (score >= 0) return 'Neutral/Weak Positive';
    if (score >= -29) return 'Weak Negative';
    if (score >= -69) return 'Moderate Negative';
    return 'Strong Negative';
}

/**
 * Get storyline quality from score
 * @param {number} score - Storyline score from 0 to 100
 * @returns {string} Quality category
 */
export function getStorylineQuality(score) {
    if (score >= 80) return 'Excellent';
    if (score >= 50) return 'Good';
    return 'Needs Improvement';
}

/**
 * Format review result for display
 * @param {Object} review - Review analysis object
 * @returns {Object} Formatted review
 */
export function formatReviewResult(review) {
    return {
        intent: review.primary_intent.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
        intentScore: review.intent_score,
        intentCategory: getIntentCategory(review.intent_score),
        storylineScore: review.storyline_score,
        storylineQuality: getStorylineQuality(review.storyline_score),
        confidence: Math.round(review.confidence * 100) + '%',
        justification: review.justification
    };
}
