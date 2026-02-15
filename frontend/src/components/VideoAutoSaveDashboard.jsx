/**
 * Video Auto-Save Status Dashboard
 * Shows upload status and allows management of recordings
 */

import React, { useState, useEffect } from 'react';
import { autoSaveManager } from '../services/autoSaveManager';

const VideoAutoSaveDashboard = () => {
    const [status, setStatus] = useState(null);
    const [recordings, setRecordings] = useState({});
    const [loading, setLoading] = useState(true);
    const [retrying, setRetrying] = useState(false);

    useEffect(() => {
        loadStatus();
        // Refresh status every 5 seconds
        const interval = setInterval(loadStatus, 5000);
        return () => clearInterval(interval);
    }, []);

    const loadStatus = async () => {
        try {
            const formattedStatus = await autoSaveManager.getFormattedStatus();
            setStatus(formattedStatus);

            if (formattedStatus.canRetry) {
                const backendRecordings = await autoSaveManager.getBackendRecordings();
                setRecordings(backendRecordings);
            }
        } catch (error) {
            console.error('Error loading status:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleRetry = async () => {
        setRetrying(true);
        try {
            const result = await autoSaveManager.retryFailedUploads();
            alert(`✅ Retry complete!\n${result.success} succeeded, ${result.failed} failed`);
            await loadStatus();
        } catch (error) {
            console.error('Retry error:', error);
            alert('❌ Retry failed: ' + error.message);
        } finally {
            setRetrying(false);
        }
    };

    if (loading) {
        return (
            <div style={{ padding: '20px', textAlign: 'center' }}>
                Loading status...
            </div>
        );
    }

    return (
        <div style={{
            padding: '20px',
            backgroundColor: '#f3f4f6',
            borderRadius: '8px',
            marginBottom: '20px'
        }}>
            <h3 style={{ marginTop: 0, marginBottom: '15px' }}>📹 Video Auto-Save Status</h3>

            {/* Status Card */}
            <div style={{
                padding: '15px',
                backgroundColor: 'white',
                borderRadius: '6px',
                marginBottom: '15px',
                borderLeft: `4px solid ${status.canRetry ? '#f97316' : '#10b981'}`
            }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                        <div style={{ fontSize: '14px', color: '#6b7280', marginBottom: '5px' }}>
                            Backend Status
                        </div>
                        <div style={{ fontSize: '16px', fontWeight: 'bold', marginBottom: '10px' }}>
                            {status.status}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280' }}>
                            {status.message}
                        </div>
                    </div>
                    {status.canRetry && (
                        <button
                            onClick={handleRetry}
                            disabled={retrying}
                            style={{
                                padding: '10px 20px',
                                backgroundColor: '#f97316',
                                color: 'white',
                                border: 'none',
                                borderRadius: '6px',
                                cursor: retrying ? 'not-allowed' : 'pointer',
                                opacity: retrying ? 0.7 : 1
                            }}
                        >
                            {retrying ? '⏳ Retrying...' : status.retryAction}
                        </button>
                    )}
                </div>
            </div>

            {/* Failed Uploads Count */}
            {status.failedUploads > 0 && (
                <div style={{
                    padding: '12px',
                    backgroundColor: '#fee2e2',
                    borderRadius: '6px',
                    marginBottom: '15px',
                    fontSize: '13px'
                }}>
                    📦 <strong>{status.failedUploads} video(s)</strong> waiting in local storage for backend connection
                </div>
            )}

            {/* Recordings List */}
            {Object.keys(recordings).length > 0 && (
                <div>
                    <h4 style={{ marginTop: '15px', marginBottom: '10px' }}>📂 Recordings on Backend</h4>
                    {Object.entries(recordings).map(([sessionId, videos]) => (
                        <div key={sessionId} style={{
                            marginBottom: '15px',
                            padding: '10px',
                            backgroundColor: 'white',
                            borderRadius: '6px'
                        }}>
                            <div style={{ fontWeight: 'bold', marginBottom: '8px' }}>
                                Session: {sessionId}
                            </div>
                            {videos.map((video, idx) => (
                                <div key={idx} style={{
                                    padding: '8px',
                                    backgroundColor: '#f9fafb',
                                    marginBottom: '6px',
                                    borderRadius: '4px',
                                    fontSize: '12px'
                                }}>
                                    <div>📄 {video.filename}</div>
                                    <div style={{ color: '#6b7280', marginTop: '4px' }}>
                                        Size: {video.size_mb || (video.size_bytes / 1024 / 1024).toFixed(2)} MB
                                        {video.saved_at && ` | Saved: ${new Date(video.saved_at).toLocaleString()}`}
                                    </div>
                                </div>
                            ))}
                        </div>
                    ))}
                </div>
            )}

            {/* Info Box */}
            <div style={{
                marginTop: '15px',
                padding: '12px',
                backgroundColor: '#dbeafe',
                borderRadius: '6px',
                fontSize: '12px',
                lineHeight: '1.6'
            }}>
                <strong>ℹ️ How it works:</strong><br />
                ✅ Videos always save to your browser<br />
                📤 Auto-uploads to backend when available<br />
                🔄 Failed uploads retry automatically online<br />
                💾 All videos safe in local storage
            </div>
        </div>
    );
};

export default VideoAutoSaveDashboard;
