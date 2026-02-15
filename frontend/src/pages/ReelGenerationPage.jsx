import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../context/SessionContext';
import './ReelGenerationPage.css';

const PIPELINE_STEPS = [
    {
        id: 'remove-pauses',
        label: 'Remove Pauses',
        description: 'Trimming silence and dead air from recording',
        icon: '✂️',
        duration: 3000,
    },
    {
        id: 'zoom-effects',
        label: 'Add Zoom Effects',
        description: 'Adding dynamic zoom and pan animations',
        icon: '🔍',
        duration: 2500,
    },
    {
        id: 'generate-captions',
        label: 'Generate Captions',
        description: 'Creating synchronized subtitles from transcript',
        icon: '💬',
        duration: 3500,
    },
    {
        id: 'contextual-images',
        label: 'Add Contextual Images',
        description: 'Overlaying relevant images and graphics',
        icon: '🖼️',
        duration: 3000,
    },
    {
        id: 'compile-reel',
        label: 'Compile Final Reel',
        description: 'Rendering the final Instagram-ready reel',
        icon: '🎬',
        duration: 4000,
    },
];

const ReelGenerationPage = () => {
    const navigate = useNavigate();
    const {
        recordingUrl,
        recordingBlob,
        reelStyle,
        reelUrl,
        setReelUrl,
        setReelBlob,
        fullTranscript,
    } = useSession();

    const [currentStep, setCurrentStep] = useState(0);
    const [isComplete, setIsComplete] = useState(false);
    const [stepProgress, setStepProgress] = useState(0);
    const processedRef = useRef(false);

    // Redirect if no recording
    useEffect(() => {
        if (!recordingUrl) {
            navigate('/');
        }
    }, [recordingUrl, navigate]);

    // Simulate the reel generation pipeline
    useEffect(() => {
        if (processedRef.current || !recordingUrl) return;
        processedRef.current = true;

        const runPipeline = async () => {
            for (let i = 0; i < PIPELINE_STEPS.length; i++) {
                setCurrentStep(i);
                setStepProgress(0);

                const step = PIPELINE_STEPS[i];
                const stepDuration = step.duration;
                const progressInterval = 50;
                const increments = stepDuration / progressInterval;

                // Animate progress for this step
                await new Promise((resolve) => {
                    let count = 0;
                    const timer = setInterval(() => {
                        count++;
                        setStepProgress(Math.min((count / increments) * 100, 100));
                        if (count >= increments) {
                            clearInterval(timer);
                            resolve();
                        }
                    }, progressInterval);
                });
            }

            // Pipeline complete — in production, this would be the actual processed reel
            // For now, we use the original recording as the "reel"
            setReelUrl(recordingUrl);
            setReelBlob(recordingBlob);
            setIsComplete(true);
        };

        runPipeline();
    }, [recordingUrl]);

    const handleDownload = () => {
        if (!reelUrl) return;
        const a = document.createElement('a');
        a.href = reelUrl;
        a.download = `testimonial-reel.${recordingBlob?.type?.includes('video') ? 'webm' : 'webm'}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    };

    const handleStartOver = () => {
        navigate('/');
    };

    if (!recordingUrl) return null;

    return (
        <div className="reel-wrapper">
            <div className="reel-container">
                {!isComplete ? (
                    /* Processing View */
                    <div className="reel-processing">
                        <div className="reel-processing-header">
                            <div className="reel-processing-spinner" />
                            <h1 className="reel-processing-title">Generating Your Reel</h1>
                            <p className="reel-processing-subtitle">
                                Applying <strong>{reelStyle}</strong> style to your testimonial...
                            </p>
                        </div>

                        <div className="reel-pipeline">
                            {PIPELINE_STEPS.map((step, index) => {
                                const isActive = index === currentStep;
                                const isDone = index < currentStep;
                                const isPending = index > currentStep;

                                return (
                                    <div
                                        key={step.id}
                                        className={`reel-step ${isActive ? 'reel-step-active' : ''} ${isDone ? 'reel-step-done' : ''} ${isPending ? 'reel-step-pending' : ''}`}
                                    >
                                        <div className="reel-step-icon">
                                            {isDone ? (
                                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                                    <polyline points="20 6 9 17 4 12" />
                                                </svg>
                                            ) : (
                                                <span>{step.icon}</span>
                                            )}
                                        </div>
                                        <div className="reel-step-content">
                                            <div className="reel-step-label">{step.label}</div>
                                            <div className="reel-step-desc">{step.description}</div>
                                            {isActive && (
                                                <div className="reel-step-progress">
                                                    <div
                                                        className="reel-step-progress-bar"
                                                        style={{ width: `${stepProgress}%` }}
                                                    />
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="reel-overall-progress">
                            <div className="reel-overall-label">
                                Overall Progress: {Math.round(((currentStep + stepProgress / 100) / PIPELINE_STEPS.length) * 100)}%
                            </div>
                            <div className="reel-overall-bar">
                                <div
                                    className="reel-overall-bar-fill"
                                    style={{ width: `${((currentStep + stepProgress / 100) / PIPELINE_STEPS.length) * 100}%` }}
                                />
                            </div>
                        </div>
                    </div>
                ) : (
                    /* Complete View */
                    <div className="reel-complete">
                        <div className="reel-complete-header">
                            <div className="reel-complete-check">
                                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                                    <polyline points="22 4 12 14.01 9 11.01" />
                                </svg>
                            </div>
                            <h1 className="reel-complete-title">Your Reel is Ready!</h1>
                            <p className="reel-complete-subtitle">
                                Your Instagram-ready testimonial reel has been generated
                            </p>
                        </div>

                        <div className="reel-preview-container">
                            <div className="reel-preview">
                                {recordingBlob?.type?.includes('video') ? (
                                    <video
                                        src={reelUrl}
                                        className="reel-preview-video"
                                        controls
                                        autoPlay
                                        loop
                                    />
                                ) : (
                                    <div className="reel-preview-audio">
                                        <div className="reel-preview-audio-icon">📱</div>
                                        <p>Instagram Reel Preview</p>
                                        <audio src={reelUrl} controls autoPlay />
                                    </div>
                                )}

                                {/* Instagram frame overlay */}
                                <div className="reel-instagram-badge">
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                        <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                                        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                                        <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                                    </svg>
                                    Instagram Ready
                                </div>
                            </div>
                        </div>

                        <div className="reel-complete-actions">
                            <button className="reel-btn-download" onClick={handleDownload}>
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                    <polyline points="7 10 12 15 17 10" />
                                    <line x1="12" y1="15" x2="12" y2="3" />
                                </svg>
                                Download Reel
                            </button>
                            <button className="reel-btn-new" onClick={handleStartOver}>
                                Create Another Testimonial
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ReelGenerationPage;
