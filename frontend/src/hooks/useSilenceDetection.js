import { useRef, useCallback, useState, useEffect } from 'react';

/**
 * Hook to detect when the user stops speaking.
 * Uses the audio analyser volume level to determine silence.
 * Fires `onSpeechEnd` callback after `silenceThresholdMs` of silence.
 */
const useSilenceDetection = ({
    silenceThresholdMs = 2000,  // 2 seconds of silence
    volumeThreshold = 0.02,    // Volume below this = silence
    onSpeechEnd = () => {},
} = {}) => {
    const [isSpeaking, setIsSpeaking] = useState(false);
    const silenceTimerRef = useRef(null);
    const wasSpeakingRef = useRef(false);

    // Always keep the latest callback in a ref so setTimeout never calls stale closures
    const onSpeechEndRef = useRef(onSpeechEnd);
    useEffect(() => {
        onSpeechEndRef.current = onSpeechEnd;
    }, [onSpeechEnd]);

    const checkVolume = useCallback((volume) => {
        if (volume > volumeThreshold) {
            // User is speaking
            setIsSpeaking(true);
            wasSpeakingRef.current = true;

            // Clear any silence timer
            if (silenceTimerRef.current) {
                clearTimeout(silenceTimerRef.current);
                silenceTimerRef.current = null;
            }
        } else if (wasSpeakingRef.current && !silenceTimerRef.current) {
            // User was speaking but now silent — start silence timer
            console.log('[SilenceDetection] Silence detected, starting timer...');
            silenceTimerRef.current = setTimeout(() => {
                console.log('[SilenceDetection] Silence threshold reached, firing onSpeechEnd');
                setIsSpeaking(false);
                wasSpeakingRef.current = false;
                silenceTimerRef.current = null;
                // Call the LATEST callback via ref (avoids stale closure)
                onSpeechEndRef.current();
            }, silenceThresholdMs);
        }
    }, [silenceThresholdMs, volumeThreshold]); // No onSpeechEnd dep needed — we use the ref

    const reset = useCallback(() => {
        if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current);
            silenceTimerRef.current = null;
        }
        wasSpeakingRef.current = false;
        setIsSpeaking(false);
    }, []);

    return { isSpeaking, checkVolume, reset };
};

export default useSilenceDetection;
