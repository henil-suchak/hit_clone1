/**
 * Video Converter Utility
 * Converts videos to Instagram Reel format (9:16 aspect ratio, 1080x1920)
 */

// Instagram Reel dimensions
const REEL_WIDTH = 1080;
const REEL_HEIGHT = 1920;
const REEL_ASPECT_RATIO = 9 / 16;

/**
 * Convert a video blob to Instagram Reel format (9:16 aspect ratio)
 * @param {Blob} videoBlob - The original video blob
 * @param {string} mimeType - The mime type of the video
 * @returns {Promise<Blob>} - Converted video blob
 */
export async function convertToReelFormat(videoBlob, mimeType = 'video/webm') {
    return new Promise((resolve, reject) => {
        const video = document.createElement('video');
        video.preload = 'auto';
        video.playsInline = true;
        
        const url = URL.createObjectURL(videoBlob);
        video.src = url;

        // We need the video to be unmuted for audio capture via MediaElementSource,
        // but we set volume to 0 so the user doesn't hear it during processing
        video.muted = false;
        video.volume = 0;

        video.onloadedmetadata = async () => {
            try {
                const sourceWidth = video.videoWidth;
                const sourceHeight = video.videoHeight;
                const sourceAspectRatio = sourceWidth / sourceHeight;

                console.log('[VideoConverter] Source dimensions:', sourceWidth, 'x', sourceHeight);
                console.log('[VideoConverter] Source aspect ratio:', sourceAspectRatio.toFixed(3));
                console.log('[VideoConverter] Target: 9:16 =', REEL_ASPECT_RATIO.toFixed(3));

                // Calculate crop dimensions to achieve 9:16 aspect ratio
                let cropWidth, cropHeight, offsetX, offsetY;

                if (sourceAspectRatio > REEL_ASPECT_RATIO) {
                    // Source is wider than 9:16 — crop the sides
                    cropHeight = sourceHeight;
                    cropWidth = Math.round(sourceHeight * REEL_ASPECT_RATIO);
                    offsetX = Math.round((sourceWidth - cropWidth) / 2);
                    offsetY = 0;
                } else {
                    // Source is taller or same — crop top/bottom
                    cropWidth = sourceWidth;
                    cropHeight = Math.round(sourceWidth / REEL_ASPECT_RATIO);
                    offsetX = 0;
                    offsetY = Math.round((sourceHeight - cropHeight) / 2);
                }

                console.log('[VideoConverter] Crop region:', { cropWidth, cropHeight, offsetX, offsetY });

                // Create canvas for processing
                const canvas = document.createElement('canvas');
                canvas.width = REEL_WIDTH;
                canvas.height = REEL_HEIGHT;
                const ctx = canvas.getContext('2d');

                // Create output video stream from canvas at 30fps
                const canvasStream = canvas.captureStream(30);

                // Extract audio from the video blob directly
                // Use AudioContext to capture audio from the video element
                let audioCtx, mediaSource, audioDest;
                try {
                    audioCtx = new AudioContext();
                    mediaSource = audioCtx.createMediaElementSource(video);
                    audioDest = audioCtx.createMediaStreamDestination();
                    mediaSource.connect(audioDest);
                    // Also connect to destination so the element can play (required for capture)
                    mediaSource.connect(audioCtx.destination);
                    
                    // Add captured audio tracks to canvas stream
                    audioDest.stream.getAudioTracks().forEach(track => {
                        canvasStream.addTrack(track);
                    });
                    console.log('[VideoConverter] Audio track attached');
                } catch (audioErr) {
                    console.warn('[VideoConverter] Could not capture audio:', audioErr);
                    // Continue without audio — still produce cropped video
                }

                // Set up MediaRecorder for final output
                const recorderMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
                    ? 'video/webm;codecs=vp9,opus'
                    : 'video/webm';

                const recorder = new MediaRecorder(canvasStream, {
                    mimeType: recorderMime,
                    videoBitsPerSecond: 5_000_000,
                });

                const chunks = [];
                recorder.ondataavailable = (e) => {
                    if (e.data.size > 0) chunks.push(e.data);
                };

                recorder.onstop = () => {
                    const convertedBlob = new Blob(chunks, { type: recorderMime });
                    URL.revokeObjectURL(url);
                    video.remove();
                    canvas.remove();
                    if (audioCtx) audioCtx.close().catch(() => {});
                    console.log('[VideoConverter] Conversion complete. Output size:', (convertedBlob.size / 1024 / 1024).toFixed(2), 'MB');
                    resolve(convertedBlob);
                };

                recorder.onerror = (e) => {
                    console.error('[VideoConverter] Recorder error:', e);
                    URL.revokeObjectURL(url);
                    reject(new Error('MediaRecorder failed'));
                };

                // Start recorder
                recorder.start(100);

                // Draw loop
                const drawFrame = () => {
                    if (video.paused || video.ended) {
                        // Small delay to ensure last frames are captured
                        setTimeout(() => recorder.stop(), 200);
                        return;
                    }

                    // Draw cropped and scaled frame onto 1080x1920 canvas
                    ctx.drawImage(
                        video,
                        offsetX, offsetY, cropWidth, cropHeight,  // source rectangle
                        0, 0, REEL_WIDTH, REEL_HEIGHT              // destination rectangle
                    );

                    requestAnimationFrame(drawFrame);
                };

                // Wait for video to be ready to play, then start
                video.onplay = () => {
                    console.log('[VideoConverter] Playback started, drawing frames...');
                    drawFrame();
                };

                video.onended = () => {
                    console.log('[VideoConverter] Video playback ended');
                };

                // Handle stalled/error
                video.onstalled = () => {
                    console.warn('[VideoConverter] Video stalled');
                };

                // Start playback
                video.currentTime = 0;
                video.play().catch(err => {
                    console.error('[VideoConverter] Play failed:', err);
                    reject(err);
                });

            } catch (error) {
                URL.revokeObjectURL(url);
                reject(error);
            }
        };

        video.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Failed to load video for conversion'));
        };
    });
}

/**
 * Simpler approach: Apply 9:16 constraints to MediaStream before recording
 * This is more efficient than post-processing
 * @param {MediaStream} stream - The original media stream
 * @returns {Promise<MediaStream>} - Stream with 9:16 video constraints
 */
export async function applyReelConstraints(stream) {
    const videoTrack = stream.getVideoTracks()[0];
    
    if (!videoTrack) {
        console.warn('[VideoConverter] No video track found');
        return stream;
    }

    try {
        // Get current capabilities
        const capabilities = videoTrack.getCapabilities();
        const settings = videoTrack.getSettings();
        
        console.log('[VideoConverter] Current settings:', settings);
        console.log('[VideoConverter] Capabilities:', capabilities);

        // Calculate ideal 9:16 resolution based on capabilities
        let targetWidth = 1080;
        let targetHeight = 1920;

        // If device can't support 1080x1920, scale down proportionally
        if (capabilities.width && capabilities.width.max < 1080) {
            targetWidth = Math.min(capabilities.width.max, 1080);
            targetHeight = Math.round(targetWidth / REEL_ASPECT_RATIO);
        }

        if (capabilities.height && capabilities.height.max < 1920) {
            targetHeight = Math.min(capabilities.height.max, 1920);
            targetWidth = Math.round(targetHeight * REEL_ASPECT_RATIO);
        }

        // Apply constraints
        await videoTrack.applyConstraints({
            width: { ideal: targetWidth },
            height: { ideal: targetHeight },
            aspectRatio: { ideal: REEL_ASPECT_RATIO },
        });

        console.log('[VideoConverter] Applied 9:16 constraints:', targetWidth, 'x', targetHeight);
        
        return stream;
    } catch (error) {
        console.error('[VideoConverter] Failed to apply constraints:', error);
        // Return original stream if constraints fail
        return stream;
    }
}

/**
 * Create a canvas-based stream with 9:16 aspect ratio from source stream
 * This approach always works regardless of camera capabilities
 * @param {MediaStream} sourceStream - The original media stream
 * @returns {Promise<MediaStream>} - New stream with 9:16 aspect ratio
 */
export function createReelStream(sourceStream) {
    return new Promise((resolve, reject) => {
        const video = document.createElement('video');
        video.srcObject = sourceStream;
        video.autoplay = true;
        video.muted = true;
        video.playsInline = true;

        const canvas = document.createElement('canvas');
        canvas.width = REEL_WIDTH;
        canvas.height = REEL_HEIGHT;
        const ctx = canvas.getContext('2d', { willReadFrequently: false });

        let animationId = null;

        // Wait for video to be ready
        video.onloadedmetadata = async () => {
            try {
                console.log('[VideoConverter] Video metadata loaded');
                console.log('[VideoConverter] Video dimensions:', video.videoWidth, 'x', video.videoHeight);
                
                // Ensure video is playing
                await video.play();
                console.log('[VideoConverter] Video playing');

                console.log('[VideoConverter] Creating 9:16 stream from', video.videoWidth, 'x', video.videoHeight);

                // Start drawing loop
                const drawFrame = () => {
                    if (video.readyState >= video.HAVE_CURRENT_DATA && video.videoWidth > 0) {
                        const sourceWidth = video.videoWidth;
                        const sourceHeight = video.videoHeight;
                        const sourceAspectRatio = sourceWidth / sourceHeight;

                        // Calculate crop to maintain 9:16
                        let cropWidth, cropHeight, offsetX, offsetY;

                        if (sourceAspectRatio > REEL_ASPECT_RATIO) {
                            // Source is wider - crop width
                            cropHeight = sourceHeight;
                            cropWidth = sourceHeight * REEL_ASPECT_RATIO;
                            offsetX = (sourceWidth - cropWidth) / 2;
                            offsetY = 0;
                        } else {
                            // Source is taller - crop height
                            cropWidth = sourceWidth;
                            cropHeight = sourceWidth / REEL_ASPECT_RATIO;
                            offsetX = 0;
                            offsetY = (sourceHeight - cropHeight) / 2;
                        }

                        // Clear and draw cropped frame
                        ctx.clearRect(0, 0, REEL_WIDTH, REEL_HEIGHT);
                        ctx.drawImage(
                            video,
                            offsetX, offsetY, cropWidth, cropHeight,
                            0, 0, REEL_WIDTH, REEL_HEIGHT
                        );
                    }
                    animationId = requestAnimationFrame(drawFrame);
                };

                // Start the drawing loop
                drawFrame();

                // Create stream from canvas
                const canvasStream = canvas.captureStream(30); // 30 fps

                // Add audio tracks from original stream
                sourceStream.getAudioTracks().forEach(track => {
                    canvasStream.addTrack(track);
                });

                console.log('[VideoConverter] Canvas stream created successfully');
                resolve(canvasStream);
            } catch (error) {
                console.error('[VideoConverter] Error creating reel stream:', error);
                reject(error);
            }
        };

        video.onerror = (error) => {
            console.error('[VideoConverter] Video error:', error);
            reject(new Error('Failed to load video stream'));
        };

        // Timeout after 5 seconds
        setTimeout(() => {
            if (video.readyState < video.HAVE_CURRENT_DATA) {
                reject(new Error('Video stream timeout'));
            }
        }, 5000);
    });
}

export { REEL_WIDTH, REEL_HEIGHT, REEL_ASPECT_RATIO };
