/**
 * Simple Video Aspect Ratio Helper
 * Applies 9:16 aspect ratio using CSS for preview and constraints for recording
 */

export const REEL_ASPECT_RATIO = 9 / 16; // 0.5625
export const REEL_WIDTH = 1080;
export const REEL_HEIGHT = 1920;

/**
 * Get optimal media constraints for 9:16 recording
 * @returns {MediaStreamConstraints}
 */
export function getReelConstraints() {
    return {
        audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
        },
        video: {
            width: { ideal: 1080, max: 1920 },
            height: { ideal: 1920, max: 1920 },
            aspectRatio: { ideal: REEL_ASPECT_RATIO, exact: REEL_ASPECT_RATIO },
            facingMode: 'user',
        }
    };
}

/**
 * Get audio-only constraints
 * @returns {MediaStreamConstraints}
 */
export function getAudioConstraints() {
    return {
        audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
        },
        video: false,
    };
}
