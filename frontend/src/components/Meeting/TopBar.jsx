import React from 'react';

const TopBar = ({ title, roomName, timer, questionProgress }) => {
    return (
        <header className="top-bar">
            <div className="top-bar-left">
                <div className="meeting-title">
                    <h1>{title}</h1>
                    <p>{roomName}</p>
                </div>
            </div>
            <div className="top-bar-right">
                {questionProgress && (
                    <div className="top-bar-pill question-pill">
                        {questionProgress}
                    </div>
                )}
                {timer && (
                    <div className={`top-bar-pill timer-pill ${timer && timer.startsWith('00:') && parseInt(timer.split(':')[1]) <= 30 ? 'timer-warning' : ''}`}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="12" r="10" />
                            <polyline points="12 6 12 12 16 14" />
                        </svg>
                        {timer}
                    </div>
                )}
            </div>
        </header>
    );
};

export default TopBar;
