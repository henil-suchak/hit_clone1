import { useState, useRef, useCallback } from 'react';
import { saveVideoToStorage } from '../utils/videoStorage';

/**
 * Hook to manage MediaRecorder for recording the session.
 * Supports both video+audio and audio-only modes.
 * Automatically saves recordings to IndexedDB on stop.
 */
const useRecording = (testimonialType = 'video', sessionId = null, metadata = {}) => {
    const [isRecording, setIsRecording] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const [duration, setDuration] = useState(0);
    const [recordingBlob, setRecordingBlob] = useState(null);
    const [savedRecordingId, setSavedRecordingId] = useState(null);

    const mediaRecorderRef = useRef(null);
    const chunksRef = useRef([]);
    const timerRef = useRef(null);
    const startTimeRef = useRef(null);
    const pausedDurationRef = useRef(0);
    const pauseStartRef = useRef(null);

    const startRecording = useCallback((stream) => {
        if (!stream) return;

        chunksRef.current = [];
        pausedDurationRef.current = 0;

        const mimeType = testimonialType === 'video'
            ? (MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
                ? 'video/webm;codecs=vp9,opus'
                : 'video/webm')
            : (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
                ? 'audio/webm;codecs=opus'
                : 'audio/webm');

        const recorder = new MediaRecorder(stream, { mimeType });

        recorder.ondataavailable = (e) => {
            if (e.data.size > 0) {
                chunksRef.current.push(e.data);
            }
        };

        recorder.onstop = async () => {
            const blob = new Blob(chunksRef.current, { type: mimeType });
            setRecordingBlob(blob);
            clearInterval(timerRef.current);
            
            // Auto-save to IndexedDB
            if (sessionId) {
                try {
                    const recordingId = await saveVideoToStorage(sessionId, blob, {
                        ...metadata,
                        duration: Math.floor((Date.now() - startTimeRef.current - pausedDurationRef.current) / 1000),
                        testimonialType,
                    });
                    setSavedRecordingId(recordingId);
                    console.log('[useRecording] Video saved to storage:', recordingId);
                } catch (error) {
                    console.error('[useRecording] Failed to save video:', error);
                }
            }
        };

        recorder.start(1000); // Collect data every second
        mediaRecorderRef.current = recorder;
        startTimeRef.current = Date.now();
        setIsRecording(true);
        setIsPaused(false);

        // Duration timer
        timerRef.current = setInterval(() => {
            const elapsed = Date.now() - startTimeRef.current - pausedDurationRef.current;
            setDuration(Math.floor(elapsed / 1000));
        }, 500);
    }, [testimonialType]);

    const stopRecording = useCallback(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
        }
        clearInterval(timerRef.current);
        setIsRecording(false);
        setIsPaused(false);
    }, []);

    const pauseRecording = useCallback(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
            mediaRecorderRef.current.pause();
            pauseStartRef.current = Date.now();
            setIsPaused(true);
        }
    }, []);

    const resumeRecording = useCallback(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'paused') {
            pausedDurationRef.current += Date.now() - pauseStartRef.current;
            mediaRecorderRef.current.resume();
            setIsPaused(false);
        }
    }, []);

    return {
        isRecording,
        isPaused,
        duration,
        recordingBlob,
        startRecording,
        stopRecording,
        pauseRecording,
        resumeRecording,
    };
};

export default useRecording;
