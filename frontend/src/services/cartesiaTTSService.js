/**
 * Cartesia TTS Service
 * Handles text-to-speech using Cartesia AI via backend API
 */

const TTS_ENDPOINT = 'http://localhost:8765/tts';

/**
 * Generate speech from text using Cartesia AI
 * @param {string} text - Text to convert to speech
 * @param {Object} options - TTS options
 * @param {string} options.voice - Voice preset (female_professional, male_conversational, etc.)
 * @param {number} options.speed - Speech speed (0.5 to 2.0)
 * @param {string} options.language - Language code (en, es, fr, etc.)
 * @returns {Promise<Blob>} Audio blob (MP3)
 */
export const generateSpeech = async (text, options = {}) => {
    const {
        voice = 'female_professional',
        speed = 0.95,
        language = 'en',
    } = options;

    try {
        const response = await fetch(TTS_ENDPOINT, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                text,
                voice,
                speed,
                language,
            }),
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'TTS request failed');
        }

        const audioBlob = await response.blob();
        return audioBlob;
    } catch (err) {
        console.error('[CartesiaTTS] Error generating speech:', err);
        throw err;
    }
};

/**
 * Speak text using Cartesia AI and return audio element
 * @param {string} text - Text to speak
 * @param {Object} options - TTS options
 * @returns {Promise<{audio: HTMLAudioElement, stop: Function}>}
 */
export const speak = async (text, options = {}) => {
    const audioBlob = await generateSpeech(text, options);
    const audioUrl = URL.createObjectURL(audioBlob);
    const audio = new Audio(audioUrl);

    return {
        audio,
        play: () => audio.play(),
        stop: () => {
            audio.pause();
            audio.currentTime = 0;
            URL.revokeObjectURL(audioUrl);
        },
        onEnd: (callback) => {
            audio.addEventListener('ended', callback);
        },
    };
};

/**
 * Get audio stream from Cartesia TTS for recording
 * @param {string} text - Text to speak
 * @param {Object} options - TTS options
 * @returns {Promise<MediaStream>} Audio stream that can be captured
 */
export const getTTSAudioStream = async (text, options = {}) => {
    const audioBlob = await generateSpeech(text, options);
    const audioUrl = URL.createObjectURL(audioBlob);
    
    // Create audio element
    const audio = new Audio(audioUrl);
    
    // Create audio context to capture the stream
    const audioContext = new AudioContext();
    const source = audioContext.createMediaElementSource(audio);
    const destination = audioContext.createMediaStreamDestination();
    
    // Connect audio to destination
    source.connect(destination);
    source.connect(audioContext.destination); // Also play through speakers
    
    // Play the audio
    audio.play();
    
    return {
        stream: destination.stream,
        audio,
        stop: () => {
            audio.pause();
            URL.revokeObjectURL(audioUrl);
        },
    };
};

/**
 * Available voice presets
 */
export const VOICES = {
    FEMALE_PROFESSIONAL: 'female_professional',
    MALE_PROFESSIONAL: 'male_professional',
    FEMALE_CONVERSATIONAL: 'female_conversational',
    MALE_CONVERSATIONAL: 'male_conversational',
    FEMALE_CALM: 'female_calm',
    MALE_ENERGETIC: 'male_energetic',
};

export default {
    generateSpeech,
    speak,
    getTTSAudioStream,
    VOICES,
};
