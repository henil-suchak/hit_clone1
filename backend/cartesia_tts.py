"""
Cartesia AI TTS Service
Optimized Text-to-Speech using Cartesia AI API
"""

import os
import aiohttp
import asyncio
from dotenv import load_dotenv
from pathlib import Path

# Load environment variables
load_dotenv()

CARTESIA_API_KEY = os.getenv("CARTESIA_API_KEY")
CARTESIA_API_URL = "https://api.cartesia.ai/tts/bytes"

# Voice IDs for different speakers (Cartesia AI voices)
VOICE_IDS = {
    "male_professional": "694f9389-aac1-45b6-b726-9d9369183238",  # British Narrator - Male
    "female_professional": "79a125e8-cd45-4c13-8a67-188112f4dd22",  # Friendly Reading - Female
    "male_conversational": "87748186-23bb-4158-a1eb-332911b0b708",  # Conversational - Male
    "female_conversational": "e00d0e4c-a5c8-443f-a8a3-473eb9a62355",  # Conversational - Female
    "male_energetic": "5619d38c-cf51-4d8e-9575-48f61a280413",  # Confident British - Male
    "female_calm": "4d2fd738-3b3d-4368-957a-bb4805275bd9",  # Calm - Female
}

# Model options
CARTESIA_MODELS = {
    "sonic-english": "sonic-english",  # Fastest, English only
    "sonic-multilingual": "sonic-multilingual",  # Supports multiple languages
}


class CartesiaTTS:
    """Cartesia AI TTS client for optimized text-to-speech generation"""
    
    def __init__(self, api_key=None):
        self.api_key = api_key or CARTESIA_API_KEY
        if not self.api_key:
            raise ValueError("Cartesia API key not found. Set CARTESIA_API_KEY in .env file")
    
    async def generate_speech(
        self,
        text: str,
        voice_id: str = None,
        model: str = "sonic-english",
        output_format: str = "mp3",
        language: str = "en",
        speed: float = 1.0,
        emotion: list = None
    ):
        """
        Generate speech from text using Cartesia AI
        
        Args:
            text: Text to convert to speech
            voice_id: Voice ID (use VOICE_IDS dict or custom ID)
            model: Model to use (sonic-english or sonic-multilingual)
            output_format: Output format (mp3, wav, pcm)
            language: Language code (en, es, fr, de, etc.)
            speed: Speech speed (0.5 to 2.0)
            emotion: List of emotion controls [anger, positivity, surprise, sadness, curiosity]
        
        Returns:
            bytes: Audio data
        """
        if voice_id is None:
            voice_id = VOICE_IDS["female_professional"]
        
        headers = {
            "X-API-Key": self.api_key,
            "Cartesia-Version": "2024-06-10",
            "Content-Type": "application/json"
        }
        
        payload = {
            "model_id": model,
            "transcript": text,
            "voice": {
                "mode": "id",
                "id": voice_id
            },
            "output_format": {
                "container": output_format,
                "encoding": "pcm_f32le" if output_format == "wav" else "mp3",
                "sample_rate": 44100
            },
            "language": language,
            "speed": speed
        }
        
        # Add emotion controls if specified
        if emotion:
            payload["voice"]["__experimental_controls"] = {
                "emotion": emotion
            }
        
        async with aiohttp.ClientSession() as session:
            async with session.post(
                CARTESIA_API_URL,
                headers=headers,
                json=payload
            ) as response:
                if response.status == 200:
                    return await response.read()
                else:
                    error_text = await response.text()
                    raise Exception(f"Cartesia API error ({response.status}): {error_text}")
    
    async def generate_speech_to_file(
        self,
        text: str,
        output_path: str,
        voice_id: str = None,
        model: str = "sonic-english",
        output_format: str = "mp3",
        **kwargs
    ):
        """
        Generate speech and save to file
        
        Args:
            text: Text to convert to speech
            output_path: Path to save audio file
            voice_id: Voice ID
            model: Model to use
            output_format: Output format (mp3, wav)
            **kwargs: Additional arguments for generate_speech
        
        Returns:
            str: Path to saved file
        """
        audio_data = await self.generate_speech(
            text=text,
            voice_id=voice_id,
            model=model,
            output_format=output_format,
            **kwargs
        )
        
        output_path = Path(output_path)
        output_path.parent.mkdir(parents=True, exist_ok=True)
        
        with open(output_path, "wb") as f:
            f.write(audio_data)
        
        print(f"✅ Speech generated: {output_path} ({len(audio_data)} bytes)")
        return str(output_path)
    
    def generate_speech_sync(self, text: str, **kwargs):
        """Synchronous version of generate_speech"""
        return asyncio.run(self.generate_speech(text, **kwargs))
    
    def generate_speech_to_file_sync(self, text: str, output_path: str, **kwargs):
        """Synchronous version of generate_speech_to_file"""
        return asyncio.run(self.generate_speech_to_file(text, output_path, **kwargs))


# Convenience function for quick TTS
async def text_to_speech(
    text: str,
    output_path: str = None,
    voice: str = "female_professional",
    **kwargs
):
    """
    Quick text-to-speech conversion
    
    Args:
        text: Text to convert
        output_path: Optional output file path
        voice: Voice preset name (from VOICE_IDS) or voice ID
        **kwargs: Additional TTS parameters
    
    Returns:
        bytes or str: Audio data (if no output_path) or file path
    """
    tts = CartesiaTTS()
    
    # Convert voice preset to ID if needed
    voice_id = VOICE_IDS.get(voice, voice)
    
    if output_path:
        return await tts.generate_speech_to_file(
            text=text,
            output_path=output_path,
            voice_id=voice_id,
            **kwargs
        )
    else:
        return await tts.generate_speech(
            text=text,
            voice_id=voice_id,
            **kwargs
        )


# Example usage
if __name__ == "__main__":
    async def main():
        tts = CartesiaTTS()
        
        # Example 1: Generate speech to file
        await tts.generate_speech_to_file(
            text="Hello! This is Cartesia AI text-to-speech. It's fast, natural, and highly optimized.",
            output_path="output/test_speech.mp3",
            voice_id=VOICE_IDS["female_professional"],
            speed=1.0
        )
        
        # Example 2: Try different voices
        for voice_name, voice_id in VOICE_IDS.items():
            print(f"\n🎙️ Testing voice: {voice_name}")
            await tts.generate_speech_to_file(
                text=f"This is the {voice_name.replace('_', ' ')} voice.",
                output_path=f"output/{voice_name}.mp3",
                voice_id=voice_id
            )
        
        print("\n✅ All voices generated successfully!")
    
    asyncio.run(main())
