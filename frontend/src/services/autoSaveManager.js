/**
 * Video Auto-Save Manager
 * Manages automatic saving and retry of failed uploads
 */

export class VideoAutoSaveManager {
    constructor() {
        this.isOnline = navigator.onLine;
        this.setupEventListeners();
    }

    setupEventListeners() {
        // Listen for online/offline events
        window.addEventListener('online', () => {
            this.isOnline = true;
            console.log('[AutoSaveManager] 🌐 Back online - attempting to upload failed videos');
            this.retryFailedUploads();
        });

        window.addEventListener('offline', () => {
            this.isOnline = false;
            console.log('[AutoSaveManager] 📡 Offline - videos saved locally');
        });
    }

    /**
     * Check if backend is available
     */
    async isBackendAvailable() {
        try {
            const response = await fetch('http://localhost:8765/list', {
                method: 'GET',
                signal: AbortSignal.timeout(3000)
            });
            return response.ok;
        } catch (error) {
            return false;
        }
    }

    /**
     * Get status of all recordings
     */
    async getRecordingStatus() {
        try {
            const backendAvailable = await this.isBackendAvailable();
            const backendStatus = backendAvailable ? '✅ Connected' : '❌ Offline';

            // Get recordings from IndexedDB
            const { getSessionRecordings } = await import('./videoStorage.js');
            const sessions = new Set();
            
            // Get all recordings (from localStorage failed uploads)
            const failedUploads = JSON.parse(localStorage.getItem('failedUploads') || '[]');

            return {
                backend: backendStatus,
                isBackendAvailable,
                failedUploadsCount: failedUploads.length,
                failedUploads,
                canRetry: backendAvailable && failedUploads.length > 0
            };
        } catch (error) {
            console.error('[AutoSaveManager] Error getting status:', error);
            return {
                backend: '⚠️ Error',
                isBackendAvailable: false,
                failedUploadsCount: 0,
                canRetry: false
            };
        }
    }

    /**
     * Retry all failed uploads
     */
    async retryFailedUploads() {
        const { retryFailedUploads } = await import('./videoStorage.js');
        return await retryFailedUploads();
    }

    /**
     * Get list of saved videos from backend
     */
    async getBackendRecordings() {
        try {
            const response = await fetch('http://localhost:8765/list');
            if (!response.ok) throw new Error('Failed to fetch recordings');
            const data = await response.json();
            return data.recordings || {};
        } catch (error) {
            console.error('[AutoSaveManager] Error fetching backend recordings:', error);
            return {};
        }
    }

    /**
     * Format recording status for display
     */
    async getFormattedStatus() {
        const status = await this.getRecordingStatus();
        
        return {
            status: status.backend,
            failedUploads: status.failedUploadsCount,
            message: status.failedUploadsCount > 0 
                ? `📦 ${status.failedUploadsCount} video(s) waiting to upload`
                : '✅ All videos uploaded',
            canRetry: status.canRetry,
            retryAction: status.canRetry ? '🔄 Retry Now' : null
        };
    }
}

// Create singleton instance
export const autoSaveManager = new VideoAutoSaveManager();
