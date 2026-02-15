import { useState, useCallback, useRef } from 'react';
import { generateQuestion, QUESTION_STAGES } from '../services/openRouterService';
import { speak as cartesiaSpeak, getTTSAudioStream as getCartesiaTTSStream, VOICES } from '../services/cartesiaTTSService';

/**
 * AI Question generation hook using OpenRouter API with Cartesia TTS.
 * Generates questions one at a time following the testimonial interview stages:
 * opening → problem → solution → results → recommendation
 *
 * Each question is generated live via the LLM with context from previous Q&A.
 * Questions are spoken using Cartesia AI for natural, high-quality voice.
 */
const useAIQuestions = () => {
    const [questions, setQuestions] = useState([]);
    const [followUps, setFollowUps] = useState([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isGenerating, setIsGenerating] = useState(false);
    const [aiSpeaking, setAiSpeaking] = useState(false);
    const audioRef = useRef(null);
    
    // Audio destination for capturing TTS into the recording stream
    const ttsAudioDestRef = useRef(null);
    const ttsAudioCtxRef = useRef(null);

    // Store business info for subsequent calls
    const businessInfoRef = useRef({
        businessName: '',
        productName: '',
        productDescription: '',
    });

    // Store Q&A history for context
    const qaHistoryRef = useRef([]);

    /**
     * Initialize the hook with business info and generate the first question.
     * Returns the first question text.
     */
    const generateFirstQuestion = useCallback(async ({ businessName, productName, productDescription }) => {
        businessInfoRef.current = { businessName, productName, productDescription };
        qaHistoryRef.current = [];
        setQuestions([]);
        setFollowUps([]);
        setCurrentIndex(0);
        setIsGenerating(true);

        try {
            const result = await generateQuestion({
                businessName,
                productName,
                productDescription,
                questionType: QUESTION_STAGES[0], // 'opening'
                previousAnswers: [],
            });

            const q = result.next_question;
            setQuestions([q]);
            setFollowUps([result.follow_up_if_needed]);
            setIsGenerating(false);
            return q;
        } catch (err) {
            console.error('[useAIQuestions] Error generating first question:', err);
            const fallback = `What made you choose ${productName || businessName}?`;
            setQuestions([fallback]);
            setFollowUps([null]);
            setIsGenerating(false);
            return fallback;
        }
    }, []);

    /**
     * Generate the next question based on the user's answer.
     * Returns { hasMore: boolean, question: string }
     */
    const generateNextQuestion = useCallback(async (userAnswer) => {
        const nextIdx = currentIndex + 1;

        // Record the Q&A for context
        qaHistoryRef.current.push({
            question: questions[currentIndex],
            answer: userAnswer || '',
        });

        // Check if we've exhausted all stages
        if (nextIdx >= QUESTION_STAGES.length) {
            return { hasMore: false, question: '' };
        }

        setIsGenerating(true);

        try {
            const result = await generateQuestion({
                ...businessInfoRef.current,
                questionType: QUESTION_STAGES[nextIdx],
                previousAnswers: qaHistoryRef.current,
            });

            const q = result.next_question;
            setQuestions(prev => [...prev, q]);
            setFollowUps(prev => [...prev, result.follow_up_if_needed]);
            setCurrentIndex(nextIdx);
            setIsGenerating(false);

            return { hasMore: true, question: q };
        } catch (err) {
            console.error('[useAIQuestions] Error generating next question:', err);
            setIsGenerating(false);
            return { hasMore: false, question: '' };
        }
    }, [currentIndex, questions]);

    /**
     * Get the current question text.
     */
    const currentQuestion = questions[currentIndex] || '';

    /**
     * Get the current follow-up question (if any).
     */
    const currentFollowUp = followUps[currentIndex] || null;

    /**
     * Total number of stages (for progress display).
     */
    const totalStages = QUESTION_STAGES.length;

    /**
     * Fallback to browser's Web Speech API if Cartesia fails
     */
    const fallbackWebSpeech = useCallback((text) => {
        return new Promise((resolve) => {
            if (!window.speechSynthesis) {
                resolve();
                return;
            }

            window.speechSynthesis.cancel();

            const utterance = new SpeechSynthesisUtterance(text);
            utterance.rate = 0.95;
            utterance.pitch = 1.0;
            utterance.volume = 1.0;

            const voices = window.speechSynthesis.getVoices();
            const preferred = voices.find(v =>
                v.name.includes('Google') || v.name.includes('Natural') || v.name.includes('Samantha')
            );
            if (preferred) utterance.voice = preferred;

            utterance.onstart = () => setAiSpeaking(true);
            utterance.onend = () => {
                setAiSpeaking(false);
                resolve();
            };
            utterance.onerror = (e) => {
                console.warn('[useAIQuestions] Fallback speech error:', e);
                setAiSpeaking(false);
                resolve();
            };

            window.speechSynthesis.speak(utterance);
        });
    }, []);

    /**
     * Speak the current question using Cartesia AI TTS.
     * Audio is routed through an AudioContext so it can be captured
     * into the recording stream via getTTSStream().
     * Returns a promise that resolves when speech ends.
     */
    const speakQuestion = useCallback(async (text) => {
        try {
            // Stop any previous audio
            if (audioRef.current) {
                audioRef.current.stop();
            }

            setAiSpeaking(true);

            // Use Cartesia TTS
            const ttsResult = await cartesiaSpeak(text || currentQuestion, {
                voice: VOICES.FEMALE_PROFESSIONAL,
                speed: 0.95,
                language: 'en',
            });

            audioRef.current = ttsResult;

            // Play the audio
            await ttsResult.play();

            // Wait for audio to end
            return new Promise((resolve) => {
                ttsResult.onEnd(() => {
                    setAiSpeaking(false);
                    resolve();
                });
            });
        } catch (err) {
            console.error('[useAIQuestions] TTS error:', err);
            setAiSpeaking(false);
            
            // Fallback to Web Speech API if Cartesia fails
            return fallbackWebSpeech(text || currentQuestion);
        }
    }, [currentQuestion, fallbackWebSpeech]);

    /**
     * Get a MediaStream of the TTS audio output.
     * This stream can be mixed into the recording to capture the avatar's voice.
     * Uses Cartesia TTS audio stream.
     */
    const getTTSStream = useCallback(async (text) => {
        try {
            const result = await getCartesiaTTSStream(text || currentQuestion, {
                voice: VOICES.FEMALE_PROFESSIONAL,
                speed: 0.95,
                language: 'en',
            });
            
            return result.stream;
        } catch (err) {
            console.warn('[useAIQuestions] Could not create Cartesia TTS stream:', err);
            
            // Fallback to basic AudioContext stream
            if (!ttsAudioCtxRef.current) {
                ttsAudioCtxRef.current = new AudioContext();
                ttsAudioDestRef.current = ttsAudioCtxRef.current.createMediaStreamDestination();
            }
            return ttsAudioDestRef.current.stream;
        }
    }, [currentQuestion]);

    /**
     * Stop any ongoing AI speech.
     */
    const stopSpeaking = useCallback(() => {
        // Stop Cartesia audio
        if (audioRef.current) {
            audioRef.current.stop();
            audioRef.current = null;
        }
        
        // Stop fallback Web Speech
        if (window.speechSynthesis) {
            window.speechSynthesis.cancel();
        }
        
        setAiSpeaking(false);
    }, []);

    return {
        questions,
        currentQuestion,
        currentFollowUp,
        currentIndex,
        totalStages,
        isGenerating,
        aiSpeaking,
        generateFirstQuestion,
        generateNextQuestion,
        speakQuestion,
        stopSpeaking,
        getTTSStream,
        setCurrentIndex,
    };
};

export default useAIQuestions;
