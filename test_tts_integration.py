"""
Test Cartesia TTS Integration
Tests the TTS endpoint in the transcription server
"""

import asyncio
import aiohttp

TTS_ENDPOINT = "http://localhost:8765/tts"

async def test_tts_endpoint():
    """Test the TTS endpoint"""
    
    print("=" * 60)
    print("TESTING CARTESIA TTS INTEGRATION")
    print("=" * 60)
    print()
    
    # Make sure the server is running
    print("📡 Testing connection to TTS server...")
    print(f"   Endpoint: {TTS_ENDPOINT}")
    print()
    
    test_cases = [
        {
            "text": "Hello! Welcome to your testimonial interview. I'm excited to hear about your experience.",
            "voice": "female_professional",
            "speed": 0.95,
        },
        {
            "text": "What made you choose our product or service?",
            "voice": "female_conversational",
            "speed": 1.0,
        },
        {
            "text": "Thank you for sharing your story with us today.",
            "voice": "female_calm",
            "speed": 0.9,
        },
    ]
    
    async with aiohttp.ClientSession() as session:
        for i, test in enumerate(test_cases, 1):
            print(f"Test {i}/{len(test_cases)}: {test['voice']}")
            print(f"   Text: \"{test['text'][:50]}...\"")
            
            try:
                async with session.post(TTS_ENDPOINT, json=test) as response:
                    if response.status == 200:
                        audio_data = await response.read()
                        output_file = f"output/test_tts_{i}_{test['voice']}.mp3"
                        
                        with open(output_file, "wb") as f:
                            f.write(audio_data)
                        
                        print(f"   ✅ Success: {len(audio_data)} bytes")
                        print(f"   📁 Saved: {output_file}")
                    else:
                        error = await response.text()
                        print(f"   ❌ Error: {response.status} - {error}")
                
            except aiohttp.ClientConnectorError:
                print(f"   ❌ Error: Cannot connect to server")
                print(f"   💡 Make sure to run: python backend/transcription_server.py")
                return
            except Exception as e:
                print(f"   ❌ Error: {e}")
            
            print()
            await asyncio.sleep(0.5)
    
    print("=" * 60)
    print("✅ TTS INTEGRATION TEST COMPLETE")
    print("=" * 60)
    print()
    print("Next steps:")
    print("1. Check the output/ folder for generated audio files")
    print("2. Play them to verify voice quality")
    print("3. Start your frontend to test the full customer interview flow")
    print()


if __name__ == "__main__":
    asyncio.run(test_tts_endpoint())
