import React from 'react';

const SelfView = ({ selfViewRef, selfVideoRef, stream, initials }) => {
    return (
        <div className="self-view" id="selfView" ref={selfViewRef}>
            <video
                id="selfVideo"
                ref={selfVideoRef}
                autoPlay
                muted
                playsInline
                className={!stream ? 'hidden' : ''}
            ></video>
            <div className={`self-view-placeholder ${stream ? 'hidden' : ''}`} id="selfPlaceholder">
                <div className="avatar-sm">{initials}</div>
            </div>
        </div>
    );
};

export default SelfView;
