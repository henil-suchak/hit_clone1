/**
 * Video Storage Utility
 * Saves recorded videos to browser IndexedDB (primary storage)
 * Optionally uploads to backend server (backend/recordings/{sessionId}/) if available
 * Videos are stored in Instagram Reel format (9:16 aspect ratio, 1080x1920)
 */

const DB_NAME = 'TestimonialVideoDB';
const DB_VERSION = 1;
const STORE_NAME = 'recordings';

/**
 * Open IndexedDB connection
 */
function openDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);

        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                const objectStore = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
                objectStore.createIndex('sessionId', 'sessionId', { unique: false });
                objectStore.createIndex('timestamp', 'timestamp', { unique: false });
            }
        };
    });
}

/**
 * Save a video blob to IndexedDB and optionally to backend server
 * Videos are always saved to IndexedDB immediately
 * If backend is running, also uploads to backend/recordings/{sessionId}/{filename}
 * @param {string} sessionId - Unique session identifier
 * @param {Blob} videoBlob - The recorded video blob
 * @param {Object} metadata - Additional metadata (businessName, productName, etc.)
 * @returns {Promise<string>} - Returns the recording ID
 */
export async function saveVideoToStorage(sessionId, videoBlob, metadata = {}) {
    try {
        const recordingId = `rec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const testimonialType = metadata.testimonialType || 'video';
        const extension = videoBlob.type.includes('video') ? 'webm' : 'webm';
        const filename = `${testimonialType}_${timestamp}_${recordingId}.${extension}`;
        
        // Save to IndexedDB first (primary storage)
        const db = await openDB();
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);
        
        const record = {
            id: recordingId,
            sessionId,
            videoBlob,
            timestamp: new Date().toISOString(),
            size: videoBlob.size,
            type: videoBlob.type,
            filename: filename,
            metadata: {
                businessName: metadata.businessName || '',
                productName: metadata.productName || '',
                duration: metadata.duration || 0,
                testimonialType: metadata.testimonialType || 'video',
                ...metadata
            }
        };
        
        await new Promise((resolve, reject) => {
            const request = store.add(record);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        
        db.close();
        console.log('[VideoStorage] ✅ Saved to IndexedDB:', recordingId, '(' + (videoBlob.size / 1024 / 1024).toFixed(2), 'MB)');
        
        // Try to upload to backend server with retry logic
        uploadToBackendWithRetry(sessionId, videoBlob, filename, recordingId);
        
        return recordingId;
    } catch (error) {
        console.error('[VideoStorage] Error saving video:', error);
        throw error;
    }
}

/**
 * Upload video to backend server with retry logic
 * This runs asynchronously and doesn't block the return
 */
async function uploadToBackendWithRetry(sessionId, videoBlob, filename, recordingId, retries = 3) {
    const maxRetries = retries;
    const baseDelay = 1000; // Start with 1 second delay
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            const uploadUrl = `http://localhost:8765/upload?sessionId=${encodeURIComponent(sessionId)}&filename=${encodeURIComponent(filename)}`;
            
            const response = await fetch(uploadUrl, {
                method: 'POST',
                body: videoBlob,
                headers: {
                    'Content-Type': videoBlob.type || 'video/webm'
                }
            });
            
            if (response.ok) {
                const result = await response.json();
                console.log('[VideoStorage] 🎉 Uploaded to backend:', result.path);
                return; // Success!
            } else {
                throw new Error(`HTTP ${response.status}`);
            }
        } catch (error) {
            console.warn(`[VideoStorage] Upload attempt ${attempt}/${maxRetries} failed: ${error.message}`);
            
            if (attempt < maxRetries) {
                // Calculate delay with exponential backoff
                const delay = baseDelay * Math.pow(2, attempt - 1);
                console.log(`[VideoStorage] ⏳ Retrying in ${delay}ms...`);
                await new Promise(resolve => setTimeout(resolve, delay));
            } else {
                console.log('[VideoStorage] ⚠️ Upload to backend failed after ' + maxRetries + ' attempts. Video is safely stored in browser.');
                // Store failed upload info for later manual upload
                recordFailedUpload(recordingId, sessionId, filename);
            }
        }
    }
}

/**
 * Record failed uploads for manual retry later
 */
function recordFailedUpload(recordingId, sessionId, filename) {
    const failedUploads = JSON.parse(localStorage.getItem('failedUploads') || '[]');
    failedUploads.push({
        recordingId,
        sessionId,
        filename,
        timestamp: new Date().toISOString()
    });
    localStorage.setItem('failedUploads', JSON.stringify(failedUploads));
    console.log('[VideoStorage] Recorded failed upload for retry: ' + recordingId);
}

/**
 * Retry all failed uploads
 */
export async function retryFailedUploads() {
    const failedUploads = JSON.parse(localStorage.getItem('failedUploads') || '[]');
    
    if (failedUploads.length === 0) {
        console.log('[VideoStorage] No failed uploads to retry');
        return { success: 0, failed: 0 };
    }
    
    let successCount = 0;
    let failCount = 0;
    
    for (const upload of failedUploads) {
        try {
            const record = await getVideoFromStorage(upload.recordingId);
            if (record) {
                await uploadToBackendWithRetry(
                    upload.sessionId,
                    record.videoBlob,
                    upload.filename,
                    upload.recordingId,
                    2 // Retry 2 times only for retries
                );
                successCount++;
            }
        } catch (error) {
            console.error('[VideoStorage] Failed to retry upload:', error);
            failCount++;
        }
    }
    
    // Clear successful uploads from failed list
    const remaining = failedUploads.slice(successCount);
    if (remaining.length === 0) {
        localStorage.removeItem('failedUploads');
    } else {
        localStorage.setItem('failedUploads', JSON.stringify(remaining));
    }
    
    console.log(`[VideoStorage] Retry complete: ${successCount} succeeded, ${failCount} failed`);
    return { success: successCount, failed: failCount };
}

/**
 * Get a video from IndexedDB
 * @param {string} recordingId - The recording ID
 * @returns {Promise<Object>} - Returns the recording object with videoBlob
 */
export async function getVideoFromStorage(recordingId) {
    try {
        const db = await openDB();
        const transaction = db.transaction([STORE_NAME], 'readonly');
        const store = transaction.objectStore(STORE_NAME);

        const record = await new Promise((resolve, reject) => {
            const request = store.get(recordingId);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });

        db.close();
        return record;
    } catch (error) {
        console.error('[VideoStorage] Error retrieving video:', error);
        throw error;
    }
}

/**
 * Get all recordings for a session
 * @param {string} sessionId - The session ID
 * @returns {Promise<Array>} - Returns array of recordings
 */
export async function getSessionRecordings(sessionId) {
    try {
        const db = await openDB();
        const transaction = db.transaction([STORE_NAME], 'readonly');
        const store = transaction.objectStore(STORE_NAME);
        const index = store.index('sessionId');

        const recordings = await new Promise((resolve, reject) => {
            const request = index.getAll(sessionId);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });

        db.close();
        return recordings;
    } catch (error) {
        console.error('[VideoStorage] Error getting session recordings:', error);
        throw error;
    }
}

/**
 * List all recordings
 * @returns {Promise<Array>} - Returns array of all recordings (without blobs for performance)
 */
export async function listAllRecordings() {
    try {
        const db = await openDB();
        const transaction = db.transaction([STORE_NAME], 'readonly');
        const store = transaction.objectStore(STORE_NAME);

        const recordings = await new Promise((resolve, reject) => {
            const request = store.getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });

        db.close();
        
        // Return metadata only, not the blobs
        return recordings.map(rec => ({
            id: rec.id,
            sessionId: rec.sessionId,
            timestamp: rec.timestamp,
            size: rec.size,
            type: rec.type,
            metadata: rec.metadata
        }));
    } catch (error) {
        console.error('[VideoStorage] Error listing recordings:', error);
        throw error;
    }
}

/**
 * Delete a recording
 * @param {string} recordingId - The recording ID to delete
 */
export async function deleteRecording(recordingId) {
    try {
        const db = await openDB();
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);

        await new Promise((resolve, reject) => {
            const request = store.delete(recordingId);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });

        db.close();
        console.log('[VideoStorage] Deleted recording:', recordingId);
    } catch (error) {
        console.error('[VideoStorage] Error deleting recording:', error);
        throw error;
    }
}

/**
 * Clear all recordings (use with caution)
 */
export async function clearAllRecordings() {
    try {
        const db = await openDB();
        const transaction = db.transaction([STORE_NAME], 'readwrite');
        const store = transaction.objectStore(STORE_NAME);

        await new Promise((resolve, reject) => {
            const request = store.clear();
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });

        db.close();
        console.log('[VideoStorage] Cleared all recordings');
    } catch (error) {
        console.error('[VideoStorage] Error clearing recordings:', error);
        throw error;
    }
}

/**
 * Download a recording as a file
 * @param {string} recordingId - The recording ID
 * @param {string} filename - Optional custom filename
 */
export async function downloadRecording(recordingId, filename) {
    try {
        const record = await getVideoFromStorage(recordingId);
        if (!record) {
            throw new Error('Recording not found');
        }

        const url = URL.createObjectURL(record.videoBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename || record.filename || `recording_${recordingId}.${record.type.includes('video') ? 'webm' : 'webm'}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        console.log('[VideoStorage] Downloaded:', a.download);
    } catch (error) {
        console.error('[VideoStorage] Error downloading recording:', error);
        throw error;
    }
}

/**
 * Download all recordings for a session organized by session folder structure
 * Downloads files as: {sessionId}_{filename}
 * @param {string} sessionId - The session ID
 */
export async function downloadSessionRecordings(sessionId) {
    try {
        const recordings = await getSessionRecordings(sessionId);
        
        for (const record of recordings) {
            const url = URL.createObjectURL(record.videoBlob);
            const a = document.createElement('a');
            a.href = url;
            // Include session folder structure in filename
            const downloadFilename = `${sessionId}_${record.filename || record.id + '.webm'}`;
            a.download = downloadFilename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            
            // Small delay between downloads
            await new Promise(resolve => setTimeout(resolve, 500));
        }
        
        console.log(`[VideoStorage] Downloaded ${recordings.length} recordings for session ${sessionId}`);
    } catch (error) {
        console.error('[VideoStorage] Error downloading session recordings:', error);
        throw error;
    }
}
