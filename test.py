"""
Test Cartesia AI TTS - Optimized Text-to-Speech
Fast and natural voice synthesis using Cartesia AI
"""

import asyncio
import os
from backend.cartesia_tts import CartesiaTTS, VOICE_IDS

async def test_cartesia_voices():
    """Test all available Cartesia voices"""
    
    tts = CartesiaTTS()
    
    text = "Hello! This is a sample voice for testing. Cartesia AI provides fast and natural text-to-speech."
    
    print("🎙️ Testing Cartesia AI TTS Voices\n" + "="*50)
    
    for voice_name, voice_id in VOICE_IDS.items():
        print(f"\n▶️  Testing: {voice_name}")
        print(f"   Voice ID: {voice_id}")
        
        try:
            # Generate speech
            output_file = f"output/test_{voice_name}.mp3"
            await tts.generate_speech_to_file(
                text=f"This is the {voice_name.replace('_', ' ')} voice. {text}",
                output_path=output_file,
                voice_id=voice_id,
                speed=1.0
            )
            
            print(f"   ✅ Saved to: {output_file}")
            
        except Exception as e:
            print(f"   ❌ Error: {e}")
        
        # Pause between tests
        await asyncio.sleep(0.5)
    
    print("\n" + "="*50)
    print("✅ All voice tests completed!")


async def test_single_voice():
    """Quick test with a single voice"""
    
    tts = CartesiaTTS()
    
    await tts.generate_speech_to_file(
        text="Welcome to Cartesia AI! This is an optimized text-to-speech service with natural voices.",
        output_path="output/demo.mp3",
        voice_id=VOICE_IDS["female_professional"],
        speed=1.0
    )
    
    print("✅ Demo generated: output/demo.mp3")


async def test_multilingual():
    """Test multilingual support"""
    
    tts = CartesiaTTS()
    
    tests = [
        ("en", "Hello, this is English."),
        ("es", "Hola, esto es español."),
        ("fr", "Bonjour, c'est français."),
        ("de", "Hallo, das ist Deutsch."),
    ]
    
    print("\n🌍 Testing Multilingual Support\n" + "="*50)
    
    for lang, text in tests:
        print(f"\n▶️  Language: {lang}")
        try:
            await tts.generate_speech_to_file(
                text=text,
                output_path=f"output/test_{lang}.mp3",
                voice_id=VOICE_IDS["female_conversational"],
                model="sonic-multilingual",  # Use multilingual model
                language=lang
            )
            print(f"   ✅ Generated: output/test_{lang}.mp3")
        except Exception as e:
            print(f"   ❌ Error: {e}")
        
        await asyncio.sleep(0.5)


if __name__ == "__main__":
    print("\n" + "="*50)
    print("CARTESIA AI TTS TEST")
    print("="*50)
    
    # Choose test mode
    print("\nSelect test mode:")
    print("1. Test all voices")
    print("2. Quick single voice test")
    print("3. Test multilingual support")
    
    choice = input("\nEnter choice (1-3) or press Enter for quick test: ").strip()
    
    if choice == "1":
        asyncio.run(test_cartesia_voices())
    elif choice == "3":
        asyncio.run(test_multilingual())
    else:
        asyncio.run(test_single_voice())

