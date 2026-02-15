"""
Video Processor - Silence Trimmer, Noise Cleaner, Intent Filter & Segment Splitter
==================================================================================
Uses Whisper transcription JSON (with word_timestamps) to:
1. Detect and trim silent parts from video
2. Analyze intent & storyline quality (Groq LLM filter)
3. Split video into individual segments/sentences
4. Merge speech-only parts into a clean video
5. Clean background noise from audio (FFmpeg afftdn)
6. Generate a highlight reel (no silence)

Requirements (all pre-installed):
  - ffmpeg (in PATH)
  - whisper (OpenAI whisper)
  - Python 3.8+

Usage:
  python video_processor.py video.mp4
  python video_processor.py video.mp4 --transcribe          # auto-transcribe first
  python video_processor.py video.mp4 --json transcribes/video.json  # use existing JSON
  python video_processor.py video.mp4 --silence-threshold 0.5        # min silence gap (seconds)
  python video_processor.py video.mp4 --padding 0.15                 # padding around speech (seconds)
  python video_processor.py video.mp4 --denoise                      # clean background noise
  python video_processor.py video.mp4 --denoise --noise-level 20     # stronger noise reduction
  python video_processor.py video.mp4 --filter                       # run Groq intent analysis
"""

import os
import sys
import json
import subprocess
import argparse
import shutil
from pathlib import Path
from datetime import datetime
from dotenv import load_dotenv


# ── Configuration ────────────────────────────────────────────────────────
DEFAULT_SILENCE_THRESHOLD = 0.4   # Gaps longer than this (seconds) are considered silence
DEFAULT_PADDING = 0.1             # Padding before/after each speech segment (seconds)
OUTPUT_DIR = "processed_videos"
FINALIZE_DIR = "finalize"

# Audio settings (consistent across all FFmpeg commands)
AUDIO_CODEC = "aac"
AUDIO_BITRATE = "128k"
AUDIO_SAMPLE_RATE = "44100"
AUDIO_CHANNELS = "2"

# Noise reduction defaults
DEFAULT_NOISE_LEVEL = 40         # afftdn noise floor (-dB) — valid range 20-80, higher = stronger
DEFAULT_HIGHPASS = 80            # Remove rumble below this Hz
DEFAULT_LOWPASS = 13000          # Remove hiss above this Hz

# ── Groq Intent Analysis ─────────────────────────────────────────────────
INTENT_SYSTEM_PROMPT = """
You are an intent analysis engine.

Your task:
- Identify the primary user intent
- Assign a single intent_score from -100 to +100
- Use negative values for negative intent
- Use positive values for positive intent
- Assign a storyline_score from 0 to 100 based on clarity and coherence
- Estimate confidence from 0 to 1
- Provide a short justification

Scoring Rules:

Intent Score:
+70 to +100 → strong positive intent
+30 to +69 → mild positive intent
-1 to -29 → weak negative intent
-30 to -69 → moderate negative intent
-70 to -100 → strong negative intent

Storyline Score:
80 to 100 → very clear and consistent
50 to 79 → moderately clear
Below 50 → confusing or inconsistent

Allowed intents:
strong_marketing_intent
positive_product_review
impressed_customer
purchase_intent
trust_in_brand
profit_potential
feature_interest
comparison_shopping
neutral_response
low_interest
negative_feedback

Rules:
- Return ONLY valid JSON
- No markdown
- No explanation
- No extra text
- No conversational tone

Output format:

{
  "primary_intent": "intent_name",
  "intent_score": number,
  "storyline_score": number,
  "confidence": number,
  "justification": "brief explanation"
}
"""


def ensure_ffmpeg():
    """Check if ffmpeg is available."""
    try:
        result = subprocess.run(
            ["ffmpeg", "-version"],
            capture_output=True, text=True, timeout=5
        )
        return result.returncode == 0
    except (FileNotFoundError, subprocess.TimeoutExpired):
        return False


def transcribe_video(video_path, model="base", language="en"):
    """Transcribe video using OpenAI Whisper CLI."""
    print(f"\n🎙️  Transcribing: {video_path}")
    print(f"   Model: {model} | Language: {language}")

    output_dir = Path(video_path).parent / "transcribes"
    output_dir.mkdir(exist_ok=True)

    cmd = [
        "whisper", str(video_path),
        "--model", model,
        "--language", language,
        "--word_timestamps", "True",
        "--output_format", "json",
        "--output_dir", str(output_dir)
    ]

    print(f"   Running: {' '.join(cmd)}")
    result = subprocess.run(cmd, capture_output=True, text=True)

    if result.returncode != 0:
        print(f"❌ Transcription failed:\n{result.stderr}")
        return None

    # Find the output JSON
    json_path = output_dir / f"{Path(video_path).stem}.json"
    if json_path.exists():
        print(f"✅ Transcription saved: {json_path}")
        return json_path
    else:
        print(f"❌ Expected JSON not found: {json_path}")
        return None


def load_transcription(json_path):
    """Load and parse Whisper transcription JSON."""
    with open(json_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    return data


def analyze_intent(transcription_text, output_dir):
    """
    Analyze the transcribed text using Groq LLM for intent & storyline scoring.
    Returns the analysis result dict, or None if unavailable.
    """
    # Load .env from backend/ directory
    env_path = Path(__file__).parent / ".env"
    load_dotenv(env_path)

    groq_key = os.getenv("GROQ_API_KEY")
    if not groq_key or groq_key == "your_groq_api_key_here":
        print("\n⚠️  GROQ_API_KEY not set in backend/.env — skipping intent filter.")
        return None

    try:
        from groq import Groq
    except ImportError:
        print("\n⚠️  groq package not installed (pip install groq) — skipping intent filter.")
        return None

    text = transcription_text.strip()
    if not text:
        print("\n⚠️  Empty transcription — skipping intent filter.")
        return None

    print(f"\n🧠 Analyzing intent & storyline quality...")
    print(f"   Text: \"{text[:80]}...\"")

    try:
        client = Groq(api_key=groq_key)

        response = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {"role": "system", "content": INTENT_SYSTEM_PROMPT},
                {"role": "user", "content": text}
            ],
            temperature=0,
            max_completion_tokens=300,
            top_p=1
        )

        raw = response.choices[0].message.content.strip()

        # Clean markdown fences if present
        raw = raw.replace("```json", "").replace("```", "").strip()

        result = json.loads(raw)

        # Print results
        intent = result.get("primary_intent", "unknown")
        intent_score = result.get("intent_score", 0)
        storyline_score = result.get("storyline_score", 0)
        confidence = result.get("confidence", 0)
        justification = result.get("justification", "")

        # Score labels
        if intent_score >= 70:
            intent_label = "🟢 Strong Positive"
        elif intent_score >= 30:
            intent_label = "🟡 Mild Positive"
        elif intent_score >= 0:
            intent_label = "⚪ Neutral"
        elif intent_score >= -30:
            intent_label = "🟠 Weak Negative"
        elif intent_score >= -70:
            intent_label = "🔴 Moderate Negative"
        else:
            intent_label = "⛔ Strong Negative"

        if storyline_score >= 80:
            story_label = "Very Clear"
        elif storyline_score >= 50:
            story_label = "Moderately Clear"
        else:
            story_label = "Confusing"

        print(f"\n   ┌─────────────────────────────────────────┐")
        print(f"   │  📊 INTENT ANALYSIS RESULT              │")
        print(f"   ├─────────────────────────────────────────┤")
        print(f"   │  Intent:      {intent:<24}│")
        print(f"   │  Score:       {intent_score:>+4}  {intent_label:<17}│")
        print(f"   │  Storyline:   {storyline_score:>3}/100  ({story_label}){' ' * (9 - len(story_label))}│")
        print(f"   │  Confidence:  {confidence:.2f}{' ' * 24}│")
        print(f"   │  Reason:      {justification[:24]:<24}│")
        print(f"   └─────────────────────────────────────────┘")

        # Save to output dir
        intent_path = output_dir / "intent_analysis.json"
        with open(intent_path, "w", encoding="utf-8") as f:
            json.dump(result, f, indent=2, ensure_ascii=False)
        print(f"   Saved: {intent_path}")

        return result

    except json.JSONDecodeError:
        print(f"   ❌ Invalid JSON from Groq:\n   {raw[:200]}")
        return None
    except Exception as e:
        print(f"   ❌ Intent analysis failed: {e}")
        return None


def get_speech_regions(transcription, padding=DEFAULT_PADDING):
    """
    Extract speech regions from transcription.
    Returns list of (start, end, text) tuples.
    """
    regions = []

    for segment in transcription.get("segments", []):
        words = segment.get("words", [])
        if not words:
            # Fallback to segment-level timestamps
            regions.append({
                "start": max(0, segment["start"] - padding),
                "end": segment["end"] + padding,
                "text": segment["text"].strip(),
                "segment_id": segment["id"]
            })
        else:
            # Use word-level timestamps for precise boundaries
            first_word = words[0]
            last_word = words[-1]
            regions.append({
                "start": max(0, first_word["start"] - padding),
                "end": last_word["end"] + padding,
                "text": segment["text"].strip(),
                "segment_id": segment["id"]
            })

    return regions


def get_silence_regions(speech_regions, video_duration, silence_threshold=DEFAULT_SILENCE_THRESHOLD):
    """
    Find silent gaps between speech regions.
    Returns list of (start, end, duration) tuples.
    """
    silences = []

    # Check silence at beginning
    if speech_regions and speech_regions[0]["start"] > silence_threshold:
        silences.append({
            "start": 0,
            "end": speech_regions[0]["start"],
            "duration": speech_regions[0]["start"]
        })

    # Check gaps between segments
    for i in range(len(speech_regions) - 1):
        gap_start = speech_regions[i]["end"]
        gap_end = speech_regions[i + 1]["start"]
        gap_duration = gap_end - gap_start

        if gap_duration > silence_threshold:
            silences.append({
                "start": gap_start,
                "end": gap_end,
                "duration": gap_duration
            })

    # Check silence at end
    if speech_regions and video_duration:
        last_end = speech_regions[-1]["end"]
        if video_duration - last_end > silence_threshold:
            silences.append({
                "start": last_end,
                "end": video_duration,
                "duration": video_duration - last_end
            })

    return silences


def get_video_duration(video_path):
    """Get video duration using ffprobe."""
    cmd = [
        "ffprobe", "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        str(video_path)
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode == 0:
        return float(result.stdout.strip())
    return None


def merge_overlapping_regions(regions):
    """Merge overlapping or adjacent speech regions."""
    if not regions:
        return []

    sorted_regions = sorted(regions, key=lambda r: r["start"])
    merged = [sorted_regions[0].copy()]

    for region in sorted_regions[1:]:
        last = merged[-1]
        if region["start"] <= last["end"]:
            # Overlapping - merge
            last["end"] = max(last["end"], region["end"])
            last["text"] = last["text"] + " " + region["text"]
        else:
            merged.append(region.copy())

    return merged


def get_audio_info(video_path):
    """Check if video has an audio stream and get its properties."""
    cmd = [
        "ffprobe", "-v", "error",
        "-select_streams", "a:0",
        "-show_entries", "stream=codec_name,sample_rate,channels,bit_rate",
        "-of", "json",
        str(video_path)
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode == 0:
        data = json.loads(result.stdout)
        streams = data.get("streams", [])
        if streams:
            return streams[0]
    return None


def get_audio_flags():
    """Return consistent audio encoding flags for all FFmpeg commands."""
    return [
        "-c:a", AUDIO_CODEC,
        "-b:a", AUDIO_BITRATE,
        "-ar", AUDIO_SAMPLE_RATE,
        "-ac", AUDIO_CHANNELS,
    ]


def split_video_segments(video_path, speech_regions, output_dir):
    """
    Split video into individual segments based on speech regions.
    Each segment = one sentence/phrase. Audio is always preserved.
    """
    segments_dir = output_dir / "segments"
    segments_dir.mkdir(exist_ok=True)

    segment_files = []
    total = len(speech_regions)

    # Check source audio
    audio_info = get_audio_info(video_path)
    if audio_info:
        print(f"\n🔊 Source audio: {audio_info.get('codec_name', '?')} | "
              f"{audio_info.get('sample_rate', '?')}Hz | "
              f"{audio_info.get('channels', '?')}ch")
    else:
        print("\n⚠️  WARNING: No audio stream detected in source video!")

    print(f"✂️  Splitting into {total} segments...")

    for i, region in enumerate(speech_regions):
        segment_file = segments_dir / f"segment_{i:03d}_{region['start']:.2f}-{region['end']:.2f}.mp4"

        duration = region["end"] - region["start"]

        cmd = [
            "ffmpeg", "-y",
            "-ss", str(region["start"]),
            "-i", str(video_path),
            "-t", str(duration),
            "-map", "0:v:0", "-map", "0:a:0",   # Explicitly map video & audio
            "-c:v", "libx264", "-preset", "fast",
            *get_audio_flags(),
            "-avoid_negative_ts", "make_zero",
            str(segment_file)
        ]

        result = subprocess.run(cmd, capture_output=True, text=True)

        if result.returncode == 0:
            # Verify audio exists in output
            out_audio = get_audio_info(segment_file)
            audio_ok = "🔊" if out_audio else "🔇"
            segment_files.append(str(segment_file))
            print(f"   [{i+1}/{total}] ✅ {audio_ok} {region['start']:.2f}s - {region['end']:.2f}s | \"{region['text'][:50]}\"")
        else:
            print(f"   [{i+1}/{total}] ❌ Failed: {result.stderr[:100]}")

    return segment_files


def trim_silence(video_path, speech_regions, output_dir):
    """
    Create a single video with all silent parts removed.
    Uses ffmpeg complex filter to concatenate speech-only parts.
    """
    merged_regions = merge_overlapping_regions(speech_regions)

    if not merged_regions:
        print("❌ No speech regions found!")
        return None

    output_file = output_dir / f"{Path(video_path).stem}_no_silence.mp4"

    print(f"\n🔇 Removing silence from video...")
    print(f"   Speech regions: {len(merged_regions)}")

    # Create a concat file for ffmpeg
    concat_file = output_dir / "concat_list.txt"
    temp_parts = []

    for i, region in enumerate(merged_regions):
        temp_file = output_dir / f"_temp_part_{i:03d}.mp4"
        duration = region["end"] - region["start"]

        cmd = [
            "ffmpeg", "-y",
            "-ss", str(region["start"]),
            "-i", str(video_path),
            "-t", str(duration),
            "-map", "0:v:0", "-map", "0:a:0",   # Explicitly map video & audio
            "-c:v", "libx264", "-preset", "fast",
            *get_audio_flags(),
            "-avoid_negative_ts", "make_zero",
            str(temp_file)
        ]

        result = subprocess.run(cmd, capture_output=True, text=True)

        if result.returncode == 0:
            temp_parts.append(temp_file)
            out_audio = get_audio_info(temp_file)
            audio_ok = "🔊" if out_audio else "🔇"
            print(f"   Part {i+1}: {audio_ok} {region['start']:.2f}s - {region['end']:.2f}s ({duration:.2f}s)")
        else:
            print(f"   ❌ Part {i+1} failed: {result.stderr[:100]}")

    if not temp_parts:
        print("❌ No parts extracted!")
        return None

    # Write concat file
    with open(concat_file, "w") as f:
        for part in temp_parts:
            f.write(f"file '{part.absolute()}'\n")

    # Concatenate all parts
    print(f"\n🔗 Merging {len(temp_parts)} speech parts...")

    cmd = [
        "ffmpeg", "-y",
        "-f", "concat", "-safe", "0",
        "-i", str(concat_file),
        "-map", "0:v:0", "-map", "0:a:0",   # Explicitly map video & audio
        "-c:v", "libx264", "-preset", "fast",
        *get_audio_flags(),
        str(output_file)
    ]

    result = subprocess.run(cmd, capture_output=True, text=True)

    # Cleanup temp files
    for temp_file in temp_parts:
        try:
            temp_file.unlink()
        except:
            pass
    try:
        concat_file.unlink()
    except:
        pass

    if result.returncode == 0:
        original_duration = get_video_duration(video_path)
        new_duration = get_video_duration(output_file)

        # Verify audio in final output
        final_audio = get_audio_info(output_file)

        if original_duration and new_duration:
            saved = original_duration - new_duration
            print(f"\n✅ Silence-trimmed video saved!")
            print(f"   Original:  {original_duration:.2f}s")
            print(f"   Trimmed:   {new_duration:.2f}s")
            print(f"   Saved:     {saved:.2f}s ({saved/original_duration*100:.1f}%)")
        else:
            print(f"\n✅ Silence-trimmed video saved!")

        if final_audio:
            print(f"   Audio:     ✅ {final_audio.get('codec_name', '?')} | {final_audio.get('sample_rate', '?')}Hz | {final_audio.get('channels', '?')}ch")
        else:
            print(f"   Audio:     ❌ NO AUDIO in output!")

        print(f"   Output:    {output_file}")
        return output_file
    else:
        print(f"❌ Merge failed: {result.stderr[:200]}")
        return None


def denoise_audio(video_path, input_file, output_dir, noise_level=DEFAULT_NOISE_LEVEL,
                   highpass=DEFAULT_HIGHPASS, lowpass=DEFAULT_LOWPASS):
    """
    Clean background noise from the video's audio track using FFmpeg filters.
    Uses:
      - highpass: removes low-frequency rumble (AC hum, wind, etc.)
      - lowpass:  removes high-frequency hiss
      - afftdn:   FFT-based noise reduction (adaptive)
      - dynaudnorm: normalize volume levels
    """
    output_file = output_dir / f"{Path(input_file).stem}_denoised.mp4"

    print(f"\n🔉 Cleaning audio noise...")
    print(f"   Noise reduction: -{noise_level}dB | Highpass: {highpass}Hz | Lowpass: {lowpass}Hz")

    # Clamp noise level to valid afftdn range: -80 to -20
    clamped_nf = max(20, min(80, noise_level))

    # Build the audio filter chain
    audio_filters = [
        f"highpass=f={highpass}",              # Cut rumble
        f"lowpass=f={lowpass}",                # Cut hiss
        f"afftdn=nf=-{clamped_nf}",            # FFT denoise (noise floor: -20 to -80)
        "dynaudnorm=p=0.9:s=5",                # Normalize volume (gentle)
    ]
    af_chain = ",".join(audio_filters)

    cmd = [
        "ffmpeg", "-y",
        "-i", str(input_file),
        "-map", "0:v:0", "-map", "0:a:0",
        "-c:v", "copy",                        # Don't re-encode video (fast)
        "-af", af_chain,
        "-c:a", AUDIO_CODEC,
        "-b:a", AUDIO_BITRATE,
        "-ar", AUDIO_SAMPLE_RATE,
        "-ac", AUDIO_CHANNELS,
        str(output_file)
    ]

    result = subprocess.run(cmd, capture_output=True, text=True)

    if result.returncode == 0:
        out_audio = get_audio_info(output_file)
        print(f"   ✅ Noise cleaned!")
        if out_audio:
            print(f"   Audio:     ✅ {out_audio.get('codec_name', '?')} | {out_audio.get('sample_rate', '?')}Hz | {out_audio.get('channels', '?')}ch")
        print(f"   Output:    {output_file}")
        return output_file
    else:
        print(f"   ❌ Denoise failed: {result.stderr[:200]}")
        # Fall back to original file
        print(f"   ⚠️  Continuing with original audio (no denoise).")
        return input_file


def finalize_video(video_path, trimmed_file, output_dir, denoised=False, intent_result=None):
    """
    Copy the final merged (silence-removed) video into the finalize folder.
    Applies a clean re-encode for maximum compatibility.
    """
    finalize_dir = video_path.parent / FINALIZE_DIR
    finalize_dir.mkdir(exist_ok=True, parents=True)

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    final_name = f"{Path(video_path).stem}_final_{timestamp}.mp4"
    final_file = finalize_dir / final_name

    print(f"\n📦 Finalizing video...")
    print(f"   Source: {trimmed_file}")

    # Re-encode for clean output with proper timestamps
    cmd = [
        "ffmpeg", "-y",
        "-i", str(trimmed_file),
        "-map", "0:v:0", "-map", "0:a:0",   # Explicitly map video & audio
        "-c:v", "libx264", "-preset", "medium", "-crf", "23",
        *get_audio_flags(),
        "-movflags", "+faststart",
        str(final_file)
    ]

    result = subprocess.run(cmd, capture_output=True, text=True)

    if result.returncode == 0:
        final_duration = get_video_duration(final_file)
        final_size_mb = final_file.stat().st_size / (1024 * 1024)

        # Verify audio in finalized video
        final_audio = get_audio_info(final_file)

        print(f"   ✅ Finalized!")
        print(f"   Duration:  {final_duration:.2f}s" if final_duration else "")
        print(f"   Size:      {final_size_mb:.2f} MB")
        if final_audio:
            print(f"   Audio:     ✅ {final_audio.get('codec_name', '?')} | {final_audio.get('sample_rate', '?')}Hz | {final_audio.get('channels', '?')}ch")
        else:
            print(f"   Audio:     ❌ NO AUDIO in finalized video!")
        print(f"   Output:    {final_file}")

        # Also save a metadata JSON alongside the final video
        meta = {
            "source_video": str(video_path.absolute()),
            "finalized_at": datetime.now().isoformat(),
            "duration": final_duration,
            "size_mb": round(final_size_mb, 2),
            "filename": final_name,
            "audio": {
                "codec": final_audio.get("codec_name") if final_audio else None,
                "sample_rate": final_audio.get("sample_rate") if final_audio else None,
                "channels": final_audio.get("channels") if final_audio else None,
                "has_audio": bool(final_audio),
            },
            "processing": {
                "silence_trimmed": True,
                "noise_cleaned": denoised,
            },
        }
        if intent_result:
            meta["intent_analysis"] = intent_result
        meta_path = finalize_dir / f"{final_name}.meta.json"
        with open(meta_path, "w") as f:
            json.dump(meta, f, indent=2)

        return final_file
    else:
        print(f"   ❌ Finalization failed: {result.stderr[:200]}")
        return None


def retranscribe_final(final_file, model="base", language="en"):
    """
    Re-transcribe the finalized video using Whisper and save
    the new transcription as <filename>.meta.json alongside the video.
    This gives an accurate transcript of the processed/trimmed video.
    """
    if not final_file or not Path(final_file).exists():
        print("\n⚠️  Cannot re-transcribe: finalized file not found.")
        return None

    final_path = Path(final_file)
    finalize_dir = final_path.parent

    print(f"\n🎙️  Re-transcribing finalized video with Whisper...")
    print(f"   Model: {model} | Language: {language}")
    print(f"   File:  {final_path.name}")

    # Run Whisper on the finalized video
    cmd = [
        "whisper", str(final_path),
        "--model", model,
        "--language", language,
        "--word_timestamps", "True",
        "--output_format", "json",
        "--output_dir", str(finalize_dir)
    ]

    result = subprocess.run(cmd, capture_output=True, text=True)

    if result.returncode != 0:
        print(f"   ❌ Re-transcription failed: {result.stderr[:200]}")
        return None

    # Whisper outputs as <stem>.json — rename to <filename>.meta.json format
    whisper_json = finalize_dir / f"{final_path.stem}.json"
    if not whisper_json.exists():
        print(f"   ❌ Whisper JSON output not found at: {whisper_json}")
        return None

    # Load the whisper transcription
    with open(whisper_json, "r", encoding="utf-8") as f:
        whisper_data = json.load(f)

    # Build enhanced metadata that merges existing meta with transcription
    meta_path = finalize_dir / f"{final_path.name}.meta.json"
    existing_meta = {}
    if meta_path.exists():
        with open(meta_path, "r", encoding="utf-8") as f:
            existing_meta = json.load(f)

    # Merge transcription into metadata
    existing_meta["transcription"] = {
        "text": whisper_data.get("text", ""),
        "language": whisper_data.get("language", language),
        "segments": whisper_data.get("segments", []),
        "model": model,
        "transcribed_at": datetime.now().isoformat(),
    }
    existing_meta["retranscribed"] = True

    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(existing_meta, f, indent=2, ensure_ascii=False)

    # Cleanup the standalone whisper json (data is merged into meta)
    try:
        whisper_json.unlink()
    except:
        pass

    segment_count = len(whisper_data.get("segments", []))
    full_text = whisper_data.get("text", "")[:80]
    print(f"   ✅ Re-transcription complete!")
    print(f"   Segments: {segment_count}")
    print(f"   Text:     \"{full_text}...\"")
    print(f"   Saved:    {meta_path}")

    return meta_path


def generate_report(video_path, transcription, speech_regions, silence_regions, output_dir):
    """Generate a detailed processing report."""
    report = {
        "source_video": str(video_path),
        "processed_at": datetime.now().isoformat(),
        "language": transcription.get("language", "unknown"),
        "full_text": transcription.get("text", ""),
        "total_segments": len(speech_regions),
        "total_silences": len(silence_regions),
        "speech_regions": speech_regions,
        "silence_regions": silence_regions,
        "statistics": {}
    }

    # Calculate statistics
    video_duration = get_video_duration(video_path)
    total_speech = sum(r["end"] - r["start"] for r in speech_regions)
    total_silence = sum(s["duration"] for s in silence_regions)

    if video_duration:
        report["statistics"] = {
            "video_duration": round(video_duration, 2),
            "total_speech_time": round(total_speech, 2),
            "total_silence_time": round(total_silence, 2),
            "speech_percentage": round(total_speech / video_duration * 100, 1),
            "silence_percentage": round(total_silence / video_duration * 100, 1),
            "avg_segment_length": round(total_speech / max(len(speech_regions), 1), 2),
            "longest_silence": round(max((s["duration"] for s in silence_regions), default=0), 2),
            "shortest_silence": round(min((s["duration"] for s in silence_regions), default=0), 2),
        }

    report_path = output_dir / "processing_report.json"
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, ensure_ascii=False)

    print(f"📊 Report saved: {report_path}")
    return report


def print_analysis(speech_regions, silence_regions, video_duration):
    """Print a visual analysis of the video."""
    print("\n" + "=" * 60)
    print("📊 VIDEO ANALYSIS")
    print("=" * 60)

    total_speech = sum(r["end"] - r["start"] for r in speech_regions)
    total_silence = sum(s["duration"] for s in silence_regions)

    print(f"\n⏱️  Video Duration:    {video_duration:.2f}s")
    print(f"🗣️  Speech Time:       {total_speech:.2f}s ({total_speech/video_duration*100:.1f}%)")
    print(f"🔇 Silence Time:      {total_silence:.2f}s ({total_silence/video_duration*100:.1f}%)")
    print(f"📝 Total Segments:    {len(speech_regions)}")
    print(f"⏸️  Silent Gaps:       {len(silence_regions)}")

    if silence_regions:
        longest = max(silence_regions, key=lambda s: s["duration"])
        print(f"⏳ Longest Silence:   {longest['duration']:.2f}s (at {longest['start']:.2f}s)")

    print("\n" + "-" * 60)
    print("🗣️  SPEECH SEGMENTS:")
    print("-" * 60)
    for i, region in enumerate(speech_regions):
        duration = region["end"] - region["start"]
        print(f"  [{i+1}] {region['start']:6.2f}s - {region['end']:6.2f}s ({duration:.2f}s) | \"{region['text'][:60]}\"")

    if silence_regions:
        print("\n" + "-" * 60)
        print("🔇 SILENCE GAPS:")
        print("-" * 60)
        for i, silence in enumerate(silence_regions):
            print(f"  [{i+1}] {silence['start']:6.2f}s - {silence['end']:6.2f}s ({silence['duration']:.2f}s)")

    # Visual timeline
    if video_duration:
        print("\n" + "-" * 60)
        print("📊 TIMELINE (▓ = speech, ░ = silence)")
        print("-" * 60)
        width = 50
        timeline = ["░"] * width

        for region in speech_regions:
            start_pos = int(region["start"] / video_duration * width)
            end_pos = int(region["end"] / video_duration * width)
            for p in range(start_pos, min(end_pos + 1, width)):
                timeline[p] = "▓"

        print(f"  |{''.join(timeline)}|")
        print(f"  0s{' ' * (width - 6)}{video_duration:.1f}s")

    print("=" * 60)


def main():
    parser = argparse.ArgumentParser(
        description="Video Processor - Trim silence & split segments using Whisper transcription"
    )
    parser.add_argument("video", help="Path to input video file")
    parser.add_argument("--json", help="Path to Whisper JSON transcription (skip transcription)")
    parser.add_argument("--transcribe", action="store_true", help="Auto-transcribe video first")
    parser.add_argument("--model", default="base", help="Whisper model size (default: base)")
    parser.add_argument("--language", default="en", help="Language code (default: en)")
    parser.add_argument("--silence-threshold", type=float, default=DEFAULT_SILENCE_THRESHOLD,
                        help=f"Min silence gap in seconds (default: {DEFAULT_SILENCE_THRESHOLD})")
    parser.add_argument("--padding", type=float, default=DEFAULT_PADDING,
                        help=f"Padding around speech in seconds (default: {DEFAULT_PADDING})")
    parser.add_argument("--split", action="store_true", help="Split into individual segments")
    parser.add_argument("--trim", action="store_true", help="Create silence-trimmed video")
    parser.add_argument("--analyze-only", action="store_true", help="Only analyze, don't process")
    parser.add_argument("--filter", action="store_true", help="Run Groq intent analysis filter on transcription")
    parser.add_argument("--denoise", action="store_true", help="Clean background noise from audio")
    parser.add_argument("--noise-level", type=int, default=DEFAULT_NOISE_LEVEL,
                        help=f"Noise reduction strength in dB, range 20-80 (default: {DEFAULT_NOISE_LEVEL}, higher=stronger)")
    parser.add_argument("--output-dir", default=None, help="Output directory")

    args = parser.parse_args()

    # Validate video file
    video_path = Path(args.video)
    if not video_path.exists():
        print(f"❌ Video file not found: {video_path}")
        sys.exit(1)

    # Check ffmpeg
    if not ensure_ffmpeg():
        print("❌ ffmpeg not found! Please install ffmpeg.")
        sys.exit(1)

    print("=" * 60)
    print("🎬 VIDEO PROCESSOR - Silence Trimmer & Segment Splitter")
    print("=" * 60)
    print(f"📁 Input: {video_path}")

    # Setup output directory
    output_dir = Path(args.output_dir) if args.output_dir else video_path.parent / OUTPUT_DIR
    output_dir.mkdir(exist_ok=True, parents=True)

    # Step 1: Get transcription
    json_path = None

    if args.json:
        json_path = Path(args.json)
        if not json_path.exists():
            print(f"❌ JSON file not found: {json_path}")
            sys.exit(1)
    elif args.transcribe:
        json_path = transcribe_video(video_path, model=args.model, language=args.language)
        if not json_path:
            sys.exit(1)
    else:
        # Auto-detect: check transcribes folder
        auto_json = video_path.parent / "transcribes" / f"{video_path.stem}.json"
        if auto_json.exists():
            json_path = auto_json
            print(f"🔍 Found existing transcription: {json_path}")
        else:
            print(f"⚠️  No transcription found. Use --transcribe or --json options.")
            print(f"   Example: python video_processor.py {video_path} --transcribe")
            print(f"   Or:      python video_processor.py {video_path} --json path/to/video.json")
            sys.exit(1)

    # Load transcription
    transcription = load_transcription(json_path)
    print(f"📝 Loaded transcription: \"{transcription.get('text', '')[:80]}...\"")

    # Step 2: Intent analysis filter (Groq)
    intent_result = None
    if args.filter:
        intent_result = analyze_intent(transcription.get("text", ""), output_dir)

    # Step 3: Extract speech & silence regions
    speech_regions = get_speech_regions(transcription, padding=args.padding)
    video_duration = get_video_duration(video_path)
    silence_regions = get_silence_regions(speech_regions, video_duration, args.silence_threshold)

    # Step 4: Print analysis
    if video_duration:
        print_analysis(speech_regions, silence_regions, video_duration)

    # Generate report
    generate_report(video_path, transcription, speech_regions, silence_regions, output_dir)

    if args.analyze_only:
        print("\n✅ Analysis complete! (--analyze-only mode)")
        return

    # Default: do both split and trim if nothing specified
    do_split = args.split
    do_trim = args.trim
    if not do_split and not do_trim:
        do_split = True
        do_trim = True

    # Step 5: Split into segments
    if do_split:
        segment_files = split_video_segments(video_path, speech_regions, output_dir)
        print(f"\n✅ {len(segment_files)} segments saved to: {output_dir / 'segments'}")

    # Step 6: Trim silence
    trimmed_file = None
    if do_trim:
        trimmed_file = trim_silence(video_path, speech_regions, output_dir)

    # Step 7: Denoise audio (if requested)
    file_for_finalize = trimmed_file
    if args.denoise and file_for_finalize:
        denoised_file = denoise_audio(
            video_path, file_for_finalize, output_dir,
            noise_level=args.noise_level
        )
        file_for_finalize = denoised_file
    elif args.denoise and not file_for_finalize:
        # Denoise only (no trim)
        file_for_finalize = denoise_audio(
            video_path, video_path, output_dir,
            noise_level=args.noise_level
        )

    # Step 8: Finalize — merge non-silent clips into finalize folder
    final_file = None
    if file_for_finalize:
        final_file = finalize_video(video_path, file_for_finalize, output_dir,
                                    denoised=args.denoise, intent_result=intent_result)

    # Step 9: Re-transcribe finalized video with Whisper
    meta_path = None
    if final_file:
        meta_path = retranscribe_final(final_file, model=args.model, language=args.language)

    # Final summary
    finalize_dir = video_path.parent / FINALIZE_DIR
    print("\n" + "=" * 60)
    print("🎉 PROCESSING COMPLETE!")
    print("=" * 60)
    print(f"📂 Output directory: {output_dir}")

    if do_split:
        print(f"✂️  Segments:          {output_dir / 'segments'}")
    if do_trim:
        print(f"🔇 Trimmed video:     {output_dir / f'{video_path.stem}_no_silence.mp4'}")
    if args.denoise:
        print(f"🔉 Denoised:          ✅ (noise level: {args.noise_level}dB)")
    if intent_result:
        score = intent_result.get('intent_score', 0)
        intent = intent_result.get('primary_intent', '?')
        print(f"🧠 Intent:            {intent} (score: {score:+d})")
    if final_file:
        print(f"🎬 Final video:       {final_file}")
    if meta_path:
        print(f"📝 Transcription:     {meta_path}")
        print(f"📁 Finalize folder:   {finalize_dir}")

    print(f"📊 Report:            {output_dir / 'processing_report.json'}")
    print("=" * 60)


if __name__ == "__main__":
    main()
