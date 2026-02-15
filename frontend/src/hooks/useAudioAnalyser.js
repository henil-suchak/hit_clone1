import { useState, useRef, useCallback, useEffect } from 'react';

/**
 * Hook that uses Web Audio API AnalyserNode to extract real-time
 * audio volume from a media stream. Used for lip-sync animation.
 *
 * @returns {{ volume: number, startAnalyser: (stream) => void, stopAnalyser: () => void }}
 */
const useAudioAnalyser = () => {
    const [volume, setVolume] = useState(0);
    const audioCtxRef = useRef(null);
    const analyserRef = useRef(null);
    const sourceRef = useRef(null);
    const rafRef = useRef(null);

    const startAnalyser = useCallback((mediaStream) => {
        if (!mediaStream) return;

        try {
            const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            analyser.smoothingTimeConstant = 0.8;

            const source = audioCtx.createMediaStreamSource(mediaStream);
            source.connect(analyser);
            // Don't connect to destination — we only want to analyse, not play back

            audioCtxRef.current = audioCtx;
            analyserRef.current = analyser;
            sourceRef.current = source;

            const dataArray = new Uint8Array(analyser.frequencyBinCount);

            const tick = () => {
                analyser.getByteFrequencyData(dataArray);

                // Calculate average volume (0–255) and normalise to 0–1
                let sum = 0;
                for (let i = 0; i < dataArray.length; i++) {
                    sum += dataArray[i];
                }
                const avg = sum / dataArray.length;
                setVolume(avg / 255);

                rafRef.current = requestAnimationFrame(tick);
            };

            tick();
        } catch (e) {
            console.error('[AudioAnalyser] Setup error:', e);
        }
    }, []);

    const stopAnalyser = useCallback(() => {
        if (rafRef.current) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }
        if (sourceRef.current) {
            sourceRef.current.disconnect();
            sourceRef.current = null;
        }
        if (audioCtxRef.current) {
            audioCtxRef.current.close().catch(() => { });
            audioCtxRef.current = null;
        }
        analyserRef.current = null;
        setVolume(0);
    }, []);

    useEffect(() => {
        return () => {
            if (rafRef.current) cancelAnimationFrame(rafRef.current);
            if (sourceRef.current) try { sourceRef.current.disconnect(); } catch { }
            if (audioCtxRef.current) try { audioCtxRef.current.close(); } catch { }
        };
    }, []);

    return { volume, startAnalyser, stopAnalyser };
};

export default useAudioAnalyser;
