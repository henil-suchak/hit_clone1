import React from 'react';

const Subtitles = ({ transcript, interimText, isListening, error, aiText }) => {
    // Show the last portion of the transcript to keep it readable
    const displayText = (() => {
        if (aiText) return `AI: ${aiText}`;
        const full = (transcript + (interimText ? interimText : '')).trim();
        if (!full && !error) {
            return isListening
                ? 'Listening…'
                : 'Transcription paused';
        }
        return full;
    })();

    return (
        <div className="cc-subtitle-bar">
            <div className={`cc-waveform ${!isListening && !aiText ? 'paused' : ''}`}>
                <span></span><span></span><span></span><span></span><span></span>
            </div>
            <span className="cc-label">CC/Subtitles</span>
            {error ? (
                <span className="cc-text cc-text-error">{error}</span>
            ) : (
                <span className="cc-text">
                    {aiText ? (
                        <span className="cc-text-ai">AI: {aiText}</span>
                    ) : (
                        <>
                            {transcript && (
                                <span className="cc-text-final">
                                    You: {transcript.length > 200 ? '…' + transcript.slice(-200) : transcript}
                                </span>
                            )}
                            {interimText && (
                                <span className="cc-text-interim">
                                    {!transcript && "You: "}{interimText}
                                </span>
                            )}
                        </>
                    )}
                    {!transcript && !interimText && !aiText && (
                        <span className="cc-text-placeholder">
                            {isListening ? 'Listening…' : 'Transcription paused'}
                        </span>
                    )}
                </span>
            )}
        </div>
    );
};

export default Subtitles;
