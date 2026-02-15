import React, { createContext, useContext, useState, useRef, useCallback } from 'react';

const SessionContext = createContext(null);

export const useSession = () => {
    const ctx = useContext(SessionContext);
    if (!ctx) throw new Error('useSession must be used within SessionProvider');
    return ctx;
};

/**
 * Global session state shared across all pages in the flow.
 * Stores business description, testimonial type, recording blob,
 * transcript data, AI questions/answers, and reel settings.
 */
export const SessionProvider = ({ children }) => {
    // ── Session ID ──
    const [sessionId, setSessionId] = useState('');
    
    // ── Onboarding ──
    const [businessName, setBusinessName] = useState('');
    const [productName, setProductName] = useState('');
    const [businessDescription, setBusinessDescription] = useState('');

    // ── Testimonial Type ──
    const [testimonialType, setTestimonialType] = useState('video'); // 'video' | 'audio'

    // ── Recording Session ──
    const [recordingBlob, setRecordingBlob] = useState(null);
    const [recordingUrl, setRecordingUrl] = useState(null);
    const [recordingDuration, setRecordingDuration] = useState(0);

    // ── AI Interview ──
    const [questions, setQuestions] = useState([]);
    const [answers, setAnswers] = useState([]);
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);

    // ── Transcript ──
    const [fullTranscript, setFullTranscript] = useState('');

    // ── Reel ──
    const [reelStyle, setReelStyle] = useState('professional');
    const [reelBlob, setReelBlob] = useState(null);
    const [reelUrl, setReelUrl] = useState(null);

    // ── Time limit (seconds) ──
    const [timeLimit] = useState(120); // 2 minutes default

    // Save recording
    const saveRecording = useCallback((blob) => {
        setRecordingBlob(blob);
        const url = URL.createObjectURL(blob);
        setRecordingUrl(url);
    }, []);

    // Add an answer for the current question
    const addAnswer = useCallback((questionIdx, answerText) => {
        setAnswers(prev => {
            const updated = [...prev];
            updated[questionIdx] = answerText;
            return updated;
        });
    }, []);

    // Reset session for a new recording
    const resetSession = useCallback(() => {
        if (recordingUrl) URL.revokeObjectURL(recordingUrl);
        if (reelUrl) URL.revokeObjectURL(reelUrl);
        setRecordingBlob(null);
        setRecordingUrl(null);
        setRecordingDuration(0);
        setQuestions([]);
        setAnswers([]);
        setCurrentQuestionIndex(0);
        setFullTranscript('');
        setReelBlob(null);
        setReelUrl(null);
    }, [recordingUrl, reelUrl]);

    const value = {
        // Session
        sessionId, setSessionId,
        // Onboarding
        businessName, setBusinessName,
        productName, setProductName,
        businessDescription, setBusinessDescription,
        // Type
        testimonialType, setTestimonialType,
        // Recording
        recordingBlob, recordingUrl, recordingDuration,
        setRecordingDuration, saveRecording,
        // AI Interview
        questions, setQuestions,
        answers, addAnswer,
        currentQuestionIndex, setCurrentQuestionIndex,
        // Transcript
        fullTranscript, setFullTranscript,
        // Reel
        reelStyle, setReelStyle,
        reelBlob, setReelBlob,
        reelUrl, setReelUrl,
        // Time
        timeLimit,
        // Actions
        resetSession,
    };

    return (
        <SessionContext.Provider value={value}>
            {children}
        </SessionContext.Provider>
    );
};

export default SessionContext;
