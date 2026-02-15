import React from 'react';
import SelfView from './SelfView';
import LipSyncAvatar from './LipSyncAvatar';

const VideoPanel = ({ parentRef, selfViewRef, selfVideoRef, stream, initials, volume, interimText, transcript }) => {
    return (
        <div className="video-main" ref={parentRef}>
            {/* Animated avatar with lip-sync */}
            <LipSyncAvatar interimText={interimText} transcript={transcript} />

            {/* Floating Self View */}
            <SelfView
                selfViewRef={selfViewRef}
                selfVideoRef={selfVideoRef}
                stream={stream}
                initials={initials}
            />

            {/* Overlay: top */}
            <div className="video-overlay-top">
                <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                    <div className="you-badge">
                        <div className="avatar-sm">{initials}</div>
                        You
                    </div>
                </div>

                <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    <div className="recording-pill">
                        <div className="recording-dot"></div>
                        Recording in Progress…
                    </div>
                </div>
            </div>
        </div>
    );
};

export default VideoPanel;
