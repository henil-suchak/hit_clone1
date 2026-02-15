import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import './MeetingPage.css';
import TopBar from '../components/Meeting/TopBar';
import VideoPanel from '../components/Meeting/VideoPanel';
import MeetingControls from '../components/Meeting/MeetingControls';
import Subtitles from '../components/Meeting/Subtitles';
import useAudioAnalyser from '../hooks/useAudioAnalyser';
import useSpeechTranscription from '../hooks/useSpeechTranscription';
import useRecording from '../hooks/useRecording';
import useAIQuestions from '../hooks/useAIQuestions';
import useSilenceDetection from '../hooks/useSilenceDetection';
import { useSession } from '../context/SessionContext';
import { createReelStream } from '../utils/videoConverter';

const MeetingPage = () => {
    const navigate = useNavigate();
    const {
        sessionId,
        businessName,
        productName,
        businessDescription,
        testimonialType,
        timeLimit,
        saveRecording,
        setFullTranscript,
        setQuestions: setSessionQuestions,
        addAnswer,
        setRecordingDuration,
    } = useSession();

    const selfVideoRef = useRef(null);
    const selfViewRef = useRef(null);
    const parentRef = useRef(null);

    const [stream, setStream] = useState(null);
    const [error, setError] = useState(null);
    const [sessionPhase, setSessionPhase] = useState('initializing'); // initializing | ai-asking | user-responding | processing | ended
    const [elapsedTime, setElapsedTime] = useState(0);
    const timerRef = useRef(null);
    const streamRef = useRef(null);
    
    // Accumulate full transcript across all questions (resetTranscript clears per-question text)
    const fullTranscriptRef = useRef('');

    // Audio analyser for lip-sync
    const { volume, startAnalyser, stopAnalyser } = useAudioAnalyser();

    // Speech transcription
    const {
        transcript,
        interimText,
        isListening,
        error: speechError,
        startListening,
        stopListening,
        resetTranscript,
    } = useSpeechTranscription();

    // Recording
    const {
        isRecording,
        duration: recordingDuration,
        recordingBlob,
        savedRecordingId,
        startRecording,
        stopRecording,
    } = useRecording(testimonialType, sessionId, {
        businessName,
        productName,
    });

    // AI Questions
    const {
        questions,
        currentQuestion,
        currentIndex: questionIndex,
        totalStages,
        isGenerating,
        aiSpeaking,
        generateFirstQuestion,
        generateNextQuestion,
        speakQuestion,
        stopSpeaking,
        getTTSStream,
    } = useAIQuestions();

    // Keep refs for values that callbacks need to read fresh
    const sessionPhaseRef = useRef(sessionPhase);
    const transcriptRef = useRef(transcript);
    const questionIndexRef = useRef(questionIndex);
    useEffect(() => { sessionPhaseRef.current = sessionPhase; }, [sessionPhase]);
    useEffect(() => { transcriptRef.current = transcript; }, [transcript]);
    useEffect(() => { questionIndexRef.current = questionIndex; }, [questionIndex]);

    // Ref for endSession so handleSpeechEnd can call it without stale closure
    const endSessionRef = useRef(null);

    // Guard to prevent handleSpeechEnd from firing twice concurrently
    const isProcessingSpeechEndRef = useRef(false);

    // Handle when user finishes speaking (silence detected)
    const handleSpeechEnd = useCallback(async () => {
        const phase = sessionPhaseRef.current;
        console.log('[MeetingPage] handleSpeechEnd fired, phase:', phase, 'isProcessing:', isProcessingSpeechEndRef.current);

        if (phase !== 'user-responding' || isProcessingSpeechEndRef.current) {
            console.log('[MeetingPage] Skipping — not user-responding or already processing');
            return;
        }

        // Lock immediately to prevent double-firing
        isProcessingSpeechEndRef.current = true;

        // Save the user's answer for this question
        const currentAnswer = transcriptRef.current.trim();
        const qIdx = questionIndexRef.current;
        console.log('[MeetingPage] User answer:', currentAnswer, 'for question:', qIdx);

        if (currentAnswer) {
            addAnswer(qIdx, currentAnswer);
            // Accumulate into the full transcript with question context
            const questionText = questions[qIdx] || `Question ${qIdx + 1}`;
            fullTranscriptRef.current += `Q: ${questionText}\nA: ${currentAnswer}\n\n`;
        }

        // Reset transcript for next question
        resetTranscript();
        stopListening();

        // Show a loading state while generating next question
        setSessionPhase('processing');

        try {
            // Generate next question from OpenRouter with context
            const result = await generateNextQuestion(currentAnswer);
            console.log('[MeetingPage] Next question result:', result);

            if (result.hasMore) {
                setSessionPhase('ai-asking');
            } else {
                // All questions done — end session
                if (endSessionRef.current) endSessionRef.current();
            }
        } catch (err) {
            console.error('[MeetingPage] Error generating next question:', err);
            if (endSessionRef.current) endSessionRef.current();
        } finally {
            isProcessingSpeechEndRef.current = false;
        }
    }, [addAnswer, resetTranscript, stopListening, generateNextQuestion]);

    // Keep handleSpeechEnd ref always current (for timers)
    const handleSpeechEndRef = useRef(handleSpeechEnd);
    useEffect(() => { handleSpeechEndRef.current = handleSpeechEnd; }, [handleSpeechEnd]);

    // ─── PRIMARY: Transcript-based silence detection ───
    // When transcript/interimText stop changing for 3s after the user has spoken, trigger next question.
    // This is more reliable than volume-based detection because it uses the browser's own speech engine.
    const speechEndTimerRef = useRef(null);
    const userHasSpokenRef = useRef(false);

    useEffect(() => {
        // Only active during user-responding phase
        if (sessionPhase !== 'user-responding') {
            clearTimeout(speechEndTimerRef.current);
            speechEndTimerRef.current = null;
            userHasSpokenRef.current = false;
            return;
        }

        // Check if user has started speaking (any transcript content)
        const hasContent = (transcript && transcript.trim().length > 0) || (interimText && interimText.trim().length > 0);
        if (hasContent) {
            userHasSpokenRef.current = true;
        }

        // If user has spoken, (re)set the silence timer on every transcript/interim change
        if (userHasSpokenRef.current) {
            clearTimeout(speechEndTimerRef.current);
            console.log('[MeetingPage] Transcript changed, resetting 3s silence timer');
            speechEndTimerRef.current = setTimeout(() => {
                console.log('[MeetingPage] 3s transcript silence — triggering next question');
                speechEndTimerRef.current = null;
                handleSpeechEndRef.current();
            }, 3000);
        }

        return () => {
            clearTimeout(speechEndTimerRef.current);
            speechEndTimerRef.current = null;
        };
    }, [transcript, interimText, sessionPhase]);

    // ─── SECONDARY: Volume-based silence detection (backup) ───
    const { checkVolume, reset: resetSilence } = useSilenceDetection({
        silenceThresholdMs: 4000, // Slightly longer than transcript-based, so transcript fires first
        volumeThreshold: 0.015,
        onSpeechEnd: handleSpeechEnd,
    });

    useEffect(() => {
        if (sessionPhase === 'user-responding') {
            checkVolume(volume);
        }
    }, [volume, sessionPhase, checkVolume]);

    // When phase changes to 'ai-asking', speak the current question
    useEffect(() => {
        if (sessionPhase === 'ai-asking' && currentQuestion) {
            stopListening(); // Pause transcription while AI speaks
            resetSilence();
            clearTimeout(speechEndTimerRef.current); // Clear any pending transcript timer
            userHasSpokenRef.current = false;

            speakQuestion(currentQuestion).then(() => {
                // AI done speaking — switch to user-responding
                setSessionPhase('user-responding');
                resetTranscript();
                startListening(); // Resume transcription
            });
        }
    }, [sessionPhase, currentQuestion, questionIndex]);

    // Timer countdown
    useEffect(() => {
        if (sessionPhase === 'initializing' || sessionPhase === 'ended') return;

        timerRef.current = setInterval(() => {
            setElapsedTime(prev => {
                const next = prev + 1;
                if (next >= timeLimit) {
                    endSession();
                }
                return next;
            });
        }, 1000);

        return () => clearInterval(timerRef.current);
    }, [sessionPhase === 'initializing', sessionPhase === 'ended', timeLimit]);

    // When recording finishes, save blob and navigate to thank you page
    useEffect(() => {
        if (recordingBlob && sessionPhase === 'ended') {
            saveRecording(recordingBlob);
            setRecordingDuration(recordingDuration);
            
            // Use accumulated transcript (not the per-question one which gets reset)
            setFullTranscript(fullTranscriptRef.current || transcript);

            // Stop all tracks
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(t => t.stop());
            }
            stopAnalyser();
            stopListening();
            stopSpeaking();

            // Navigate to thank you page for customers
            navigate('/thank-you');
        }
    }, [recordingBlob, sessionPhase]);

    const endSession = useCallback(() => {
        setSessionPhase('ended');
        clearInterval(timerRef.current);
        stopRecording();
    }, [stopRecording]);

    // Keep endSession ref current
    useEffect(() => { endSessionRef.current = endSession; }, [endSession]);

    // Initialize media and start session
    useEffect(() => {
        let mounted = true;

        // Redirect if no business description
        if (!businessDescription) {
            navigate('/');
            return;
        }

        const initSession = async () => {
            // Generate the first AI question via OpenRouter
            const firstQ = await generateFirstQuestion({
                businessName,
                productName,
                productDescription: businessDescription,
            });

            if (!mounted) return;
            setSessionQuestions([firstQ]);

            try {
                // Get media stream - request high quality video
                // CSS will handle the 9:16 aspect ratio display
                const constraints = {
                    audio: {
                        echoCancellation: true,
                        noiseSuppression: true,
                        autoGainControl: true,
                    },
                    video: testimonialType === 'video'
                        ? {
                            width: { ideal: 1920 },
                            height: { ideal: 1080 },
                            facingMode: 'user',
                        }
                        : false,
                };

                const localStream = await navigator.mediaDevices.getUserMedia(constraints);

                if (!mounted) {
                    localStream.getTracks().forEach(track => track.stop());
                    return;
                }

                // Log the actual video settings we got
                if (testimonialType === 'video') {
                    const videoTrack = localStream.getVideoTracks()[0];
                    const settings = videoTrack.getSettings();
                    console.log('[MeetingPage] Video stream settings:', 
                        `${settings.width}x${settings.height}`, 
                        `aspect ratio: ${(settings.width / settings.height).toFixed(3)}`
                    );
                }

                setStream(localStream);
                streamRef.current = localStream;

                if (selfVideoRef.current && testimonialType === 'video') {
                    selfVideoRef.current.srcObject = localStream;
                    selfVideoRef.current.play().catch(err => {
                        console.log('[MeetingPage] Video autoplay handled by browser:', err);
                    });
                }

                // Start audio analyser for lip-sync
                const audioOnly = new MediaStream(localStream.getAudioTracks());
                startAnalyser(audioOnly);

                // Build the recording stream:
                // 1. Convert camera stream to 9:16 via canvas (instant, no post-processing)
                // 2. Mix in TTS audio so avatar voice is captured
                let recordingStream = localStream;
                
                if (testimonialType === 'video') {
                    try {
                        // Create a 9:16 canvas stream from camera — records in portrait from the start
                        const reelStream = await createReelStream(localStream);
                        console.log('[MeetingPage] Recording in 9:16 format from start');
                        recordingStream = reelStream;
                    } catch (reelErr) {
                        console.warn('[MeetingPage] Could not create 9:16 stream, using raw camera:', reelErr);
                    }
                }

                // Mix in TTS audio so the avatar's voice is captured
                try {
                    const ttsStream = getTTSStream();
                    if (ttsStream && ttsStream.getAudioTracks().length > 0) {
                        const mixCtx = new AudioContext();
                        const mixDest = mixCtx.createMediaStreamDestination();
                        
                        // Add mic audio
                        const micSource = mixCtx.createMediaStreamSource(new MediaStream(localStream.getAudioTracks()));
                        micSource.connect(mixDest);
                        
                        // Add TTS audio  
                        const ttsSource = mixCtx.createMediaStreamSource(ttsStream);
                        ttsSource.connect(mixDest);
                        
                        // Replace audio tracks with mixed version
                        recordingStream = new MediaStream([
                            ...recordingStream.getVideoTracks(),
                            ...mixDest.stream.getAudioTracks(),
                        ]);
                        console.log('[MeetingPage] Recording stream includes TTS audio');
                    }
                } catch (mixErr) {
                    console.warn('[MeetingPage] Could not mix TTS audio, recording mic only:', mixErr);
                }

                // Start recording with the 9:16 + TTS-mixed stream
                startRecording(recordingStream);

                // Start AI asking the first question
                setSessionPhase('ai-asking');
            } catch (err) {
                if (!mounted) return;
                console.error('Error accessing media devices:', err);
                setError('Could not access camera/microphone.');
            }
        };

        initSession();

        return () => {
            mounted = false;
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(track => track.stop());
            }
            stopAnalyser();
            stopListening();
            stopSpeaking();
            clearInterval(timerRef.current);
        };
    }, []);

    // Draggable Logic
    useEffect(() => {
        const selfView = selfViewRef.current;
        const parent = parentRef.current;
        if (!selfView || !parent) return;

        let isDragging = false;
        let startX, startY, initialX, initialY;

        const onMouseDown = (e) => {
            isDragging = true;
            startX = e.clientX;
            startY = e.clientY;

            const rect = selfView.getBoundingClientRect();
            const parentRect = parent.getBoundingClientRect();

            initialX = rect.left - parentRect.left;
            initialY = rect.top - parentRect.top;

            selfView.style.transition = 'none';
            selfView.style.zIndex = '1000';
            e.preventDefault();
        };

        const onMouseMove = (e) => {
            if (!isDragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;

            selfView.style.left = `${initialX + dx}px`;
            selfView.style.top = `${initialY + dy}px`;
            selfView.style.right = 'auto';
            selfView.style.bottom = 'auto';
        };

        const onMouseUp = () => {
            if (isDragging) {
                isDragging = false;
                selfView.style.zIndex = '20';

                const rect = selfView.getBoundingClientRect();
                const parentRect = parent.getBoundingClientRect();

                const innerWidth = parentRect.width * 0.8;
                const innerHeight = parentRect.height * 0.8;

                const minX = (parentRect.width - innerWidth) / 2;
                const minY = (parentRect.height - innerHeight) / 2;
                const maxX = minX + innerWidth;
                const maxY = minY + innerHeight;

                const centerX = rect.left + rect.width / 2 - parentRect.left;
                const centerY = rect.top + rect.height / 2 - parentRect.top;

                if (centerX < minX || centerX > maxX || centerY < minY || centerY > maxY) {
                    selfView.style.transition = 'all 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
                    selfView.style.left = 'auto';
                    selfView.style.top = 'auto';
                    selfView.style.right = '24px';
                    selfView.style.bottom = '24px';
                } else {
                    selfView.style.transition = 'opacity 0.2s';
                }
            }
        };

        selfView.addEventListener('mousedown', onMouseDown);
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);

        return () => {
            selfView.removeEventListener('mousedown', onMouseDown);
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', onMouseUp);
        };
    }, []);

    const handleEndCall = () => {
        if (window.confirm('Are you sure you want to end the session?')) {
            endSession();
        }
    };

    // Format time as MM:SS
    const formatTime = (s) => {
        const m = Math.floor(s / 60);
        const sec = s % 60;
        return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
    };

    const remaining = Math.max(0, timeLimit - elapsedTime);

    return (
        <div className="meeting-page-wrapper">
            <div className="meeting-container">
                <TopBar
                    title="AI Testimonial Session"
                    roomName={businessDescription ? `About: ${businessDescription.slice(0, 40)}${businessDescription.length > 40 ? '...' : ''}` : ''}
                    timer={formatTime(remaining)}
                    questionProgress={`Q${questionIndex + 1}/${totalStages}`}
                />

                <main className="left-panel">
                    {/* AI Question Display */}
                    {isGenerating && (
                        <div className="ai-question-banner ai-generating">
                            <div className="ai-question-label">🤖 AI is thinking...</div>
                            <div className="ai-question-text">Generating next question...</div>
                        </div>
                    )}
                    {currentQuestion && !isGenerating && (
                        <div className={`ai-question-banner ${aiSpeaking ? 'ai-speaking' : ''}`}>
                            <div className="ai-question-label">
                                {aiSpeaking ? '🤖 AI is asking...' : sessionPhase === 'user-responding' ? '🎤 Your turn to answer' : ''}
                            </div>
                            <div className="ai-question-text">{currentQuestion}</div>
                        </div>
                    )}

                    <VideoPanel
                        parentRef={parentRef}
                        selfViewRef={selfViewRef}
                        selfVideoRef={selfVideoRef}
                        stream={stream}
                        initials="U"
                        volume={aiSpeaking ? 0.5 : volume}
                        isRecording={isRecording}
                        testimonialType={testimonialType}
                        interimText={interimText}
                        transcript={transcript}
                    />

                    <MeetingControls
                        onEndCall={handleEndCall}
                        sessionPhase={sessionPhase}
                    />

                    <Subtitles
                        transcript={transcript}
                        interimText={interimText}
                        isListening={isListening}
                        error={speechError}
                        aiText={aiSpeaking ? currentQuestion : ''}
                    />
                </main>
            </div>
        </div>
    );
};

export default MeetingPage;
