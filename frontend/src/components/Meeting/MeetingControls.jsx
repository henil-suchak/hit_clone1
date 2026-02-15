import React from 'react';

const MeetingControls = ({ onEndCall }) => {
    return (
        <div className="video-controls">
            <button
                className="ctrl-btn end-call"
                id="endCallBtn"
                aria-label="End call"
                onClick={onEndCall}
            >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path
                        d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 4 .64 2 2 0 0 1 2 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-6-6A19.79 19.79 0 0 1 3.59 4.18 2 2 0 0 1 5.57 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .64 4 2 2 0 0 1-.45 2.11z"
                        transform="rotate(135 12 12)"
                    />
                </svg>
            </button>
        </div>
    );
};

export default MeetingControls;
