import React, { useState, useEffect, useRef } from 'react';

/**
 * Animated avatar that syncs lip movements to text.
 * 
 * Props:
 * - interimText: The current sentence being spoken (real-time).
 * - transcript: The completed sentences (optional, for context).
 * - mimicText: Direct text input to mimic (for testing/demos).
 */
const LipSyncAvatar = ({ interimText = "", transcript = "", mimicText = "" }) => {
    // Default image is the "neutral" or "silence" mouth (e.g., m_b.png or e.png)
    const [currentImage, setCurrentImage] = useState("/mouths/m_b.png");
    const [isSpeaking, setIsSpeaking] = useState(false);

    // Using a ref to track the last processed character index for smooth animation
    const charIndexRef = useRef(0);
    const lastTextRef = useRef("");
    const timeoutRef = useRef(null);

    // Phoneme mapping based on our 13 images
    const mapping = {
        // Open
        a: "a_i.png", i: "a_i.png",
        // Mid
        e: "e.png",
        // Rounded
        o: "l_o.png", l: "l_o.png",
        // Puckered
        u: "q_u_w.png", w: "q_u_w.png", q: "q_u_w.png",
        // Labiodental
        f: "f_v.png", v: "f_v.png",
        // Dental/Teeth
        t: "t_s_z.png", s: "t_s_z.png", z: "t_s_z.png",
        // Bilabial/Closed
        m: "m_b.png", b: "m_b.png", p: "p.png",
        // Alveolar
        d: "d.png",
        // Nasal
        n: "n_h.png", h: "n_h.png",
        // Velar
        c: "c_g_j.png", g: "c_g_j.png", j: "c_g_j.png", k: "k_x.png", x: "k_x.png",
        // Semivowel
        y: "y_r.png", r: "y_r.png"
    };

    const getMouthForChar = (char) => {
        const lowerChar = char.toLowerCase();
        return mapping[lowerChar] || "m_b.png"; // Default to closed mouth if unknown
    };

    useEffect(() => {
        // Determine what text to animate (prioritize mimicText, then interimText)
        const textToAnimate = mimicText || interimText || "";

        // If text is cleared or empty, reset to neutral
        if (!textToAnimate) {
            setCurrentImage("/mouths/m_b.png");
            setIsSpeaking(false);
            charIndexRef.current = 0;
            lastTextRef.current = "";
            return;
        }

        // If new text is shorter (e.g., deleted), reset index
        if (textToAnimate.length < lastTextRef.current.length) {
            charIndexRef.current = 0;
        }

        lastTextRef.current = textToAnimate;
        setIsSpeaking(true);

        // Simple animation loop:
        // If we have new characters to process, animate them one by one.
        // If we are at the end of the text, just show the last character's mouth for a bit, then close.

        // NOTE: In a real "interim" stream, we get chunks. 
        // We'll just animate the *last few characters* to keep it looking alive.

        const animate = () => {
            // Pick a character near the end to represent current speech
            // Real-time text arrives fast, so we might skip some if we are too slow, 
            // but for visual sync, just taking the latest char is often enough.

            const len = textToAnimate.length;
            if (len === 0) return;

            // Get the last character (or process sequentially if we want strict sync)
            const char = textToAnimate[len - 1];
            const mouthFile = getMouthForChar(char);

            setCurrentImage(`/mouths/${mouthFile}`);

            // Reset to closed after a short delay if no more text comes in
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
            timeoutRef.current = setTimeout(() => {
                setCurrentImage("/mouths/m_b.png");
                setIsSpeaking(false);
            }, 400); // 400ms pause = silence
        };

        animate();

    }, [interimText, mimicText]);

    return (
        <div style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#1a1a1a', // Dark background to match video panel
            overflow: 'hidden'
        }}>
            <img
                src={currentImage}
                alt="Avatar"
                style={{
                    height: '80%', // Fill most of the height
                    width: 'auto',
                    objectFit: 'contain',
                    // Add a subtle bounce or scale if speaking for more life
                    transform: isSpeaking ? 'scale(1.02)' : 'scale(1)',
                    transition: 'transform 0.1s ease-out'
                }}
            />
        </div>
    );
};

export default LipSyncAvatar;
