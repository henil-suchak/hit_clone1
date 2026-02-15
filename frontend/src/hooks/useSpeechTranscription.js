import { useState, useRef, useCallback, useEffect } from 'react';

/**
 * Hook that wraps the browser's built-in SpeechRecognition API
 * for real-time speech-to-text. No backend, no API keys.
 *
 * Same interface as useWhisperTranscription for drop-in replacement.
 */
const useSpeechTranscription = () => {
    const [transcript, setTranscript] = useState('');
    const [interimText, setInterimText] = useState('');
    const [isListening, setIsListening] = useState(false);
    const [error, setError] = useState(null);

    const recognitionRef = useRef(null);
    const shouldBeListeningRef = useRef(false);

    const startListening = useCallback(() => {
        const SpeechRecognition =
            window.SpeechRecognition || window.webkitSpeechRecognition;

        if (!SpeechRecognition) {
            setError('Speech recognition is not supported in this browser. Use Chrome or Edge.');
            return;
        }

        shouldBeListeningRef.current = true;

        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;
        recognition.lang = 'en-US';

        recognition.onresult = (event) => {
            let interim = '';
            let final = '';

            // Optimization: Only process the latest results
            // The API returns the whole list, but we only care about the new stuff
            for (let i = event.resultIndex; i < event.results.length; i++) {
                const result = event.results[i];
                if (result.isFinal) {
                    final += result[0].transcript;
                } else {
                    interim += result[0].transcript;
                }
            }

            if (final) {
                setTranscript((prev) => {
                    const updated = prev + final + ' ';
                    // Buffer management (~300 chars)
                    if (updated.length > 300) {
                        return updated.slice(-300);
                    }
                    return updated;
                });
                // Clear interim immediately when final is received
                setInterimText('');
            }

            // Always update interim if it exists, otherwise leave it empty 
            // (unless we just cleared it due to final)
            if (interim) {
                setInterimText(interim);
            } else if (!final) {
                // If no final and no interim (rare), safe to clear
                setInterimText('');
            }
        };

        recognition.onerror = (event) => {
            console.error('[SpeechRecognition] Error:', event.error);
            if (event.error === 'not-allowed') {
                setError('Microphone access denied.');
            } else if (event.error === 'no-speech') {
                // This is normal — just means silence was detected
            } else {
                setError(`Speech recognition error: ${event.error}`);
            }
        };

        recognition.onend = () => {
            // Auto-restart if we should still be listening
            if (shouldBeListeningRef.current) {
                try {
                    recognition.start();
                } catch (e) {
                    // Already started — ignore
                }
            } else {
                setIsListening(false);
            }
        };

        try {
            recognition.start();
            recognitionRef.current = recognition;
            setIsListening(true);
            setError(null);
            console.log('[SpeechRecognition] Started listening');
        } catch (e) {
            console.error('[SpeechRecognition] Start error:', e);
            setError(`Could not start speech recognition: ${e.message}`);
        }
    }, []);

    const stopListening = useCallback(() => {
        shouldBeListeningRef.current = false;
        if (recognitionRef.current) {
            try {
                recognitionRef.current.stop();
            } catch { }
            recognitionRef.current = null;
        }
        setIsListening(false);
        setInterimText('');
        console.log('[SpeechRecognition] Stopped listening');
    }, []);

    const resetTranscript = useCallback(() => {
        setTranscript('');
        setInterimText('');
    }, []);

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            shouldBeListeningRef.current = false;
            if (recognitionRef.current) {
                try { recognitionRef.current.stop(); } catch { }
            }
        };
    }, []);

    return {
        transcript,
        interimText,
        isListening,
        isConnected: isListening, // Compat with old interface
        error,
        startListening,
        stopListening,
        resetTranscript,
    };
};

export default useSpeechTranscription;
