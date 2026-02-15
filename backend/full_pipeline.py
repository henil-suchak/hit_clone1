"""
Full Integrated Video Pipeline — Raw Video to Marketing Reel
══════════════════════════════════════════════════════════════
End-to-end automated pipeline that takes one or more raw videos
and processes them through every stage:

  ┌──────────┐   ┌────────────┐   ┌──────────┐   ┌─────────┐
  │ 1. STORE │──▶│2. TRANSCRIBE│──▶│ 3. FILTER│──▶│4. ANALYZE│
  └──────────┘   └────────────┘   └──────────┘   └─────────┘
       │                                               │
       ▼                                               ▼
  ┌──────────┐   ┌────────────┐   ┌──────────┐   ┌─────────┐
  │ 5. SPLIT │──▶│ 6. TRIM    │──▶│7. DENOISE│──▶│8.FINALIZE│
  └──────────┘   └────────────┘   └──────────┘   └─────────┘
       │                                               │
       ▼                                               ▼
  ┌─────────────┐   ┌──────────────┐   ┌──────────────────┐
  │9. RE-TRANSCR│──▶│10. MASTER LLM│──▶│11. MOVE TO REEL  │
  └─────────────┘   └──────────────┘   └──────────────────┘

Usage:
  python full_pipeline.py video.mp4                          # single video
  python full_pipeline.py video1.mp4 video2.mp4 video3.mp4   # multiple videos
  python full_pipeline.py *.mp4                              # all mp4 in folder
  python full_pipeline.py video.mp4 --no-denoise             # skip denoise
  python full_pipeline.py video.mp4 --no-filter              # skip intent filter
  python full_pipeline.py video.mp4 --no-master              # skip master selection
  python full_pipeline.py video.mp4 --model medium           # use medium whisper model

Requirements:
  pip install groq python-dotenv
  ffmpeg in PATH
  whisper (OpenAI) installed
"""

import os
import sys
import json
import shutil
import subprocess
import argparse
import glob
from pathlib import Path
from datetime import datetime
from dotenv import load_dotenv


# ── Load .env ────────────────────────────────────────────────────────────
env_path = Path(__file__).parent / ".env"
load_dotenv(env_path)


# ══════════════════════════════════════════════════════════════════════════
# CONFIGURATION
# ══════════════════════════════════════════════════════════════════════════
INBOX_DIR = "inbox"            # Raw incoming videos stored here
TRANSCRIBES_DIR = "transcribes"
PROCESSED_DIR = "processed_videos"
FINALIZE_DIR = "finalize"
REEL_DIR = "reel"              # Final best video(s) go here

# Audio
AUDIO_CODEC = "aac"
AUDIO_BITRATE = "128k"
AUDIO_SAMPLE_RATE = "44100"
AUDIO_CHANNELS = "2"

# Processing
DEFAULT_SILENCE_THRESHOLD = 0.4
DEFAULT_PADDING = 0.1
DEFAULT_NOISE_LEVEL = 40
DEFAULT_HIGHPASS = 80
DEFAULT_LOWPASS = 13000

# Whisper
DEFAULT_MODEL = "base"
DEFAULT_LANGUAGE = "en"

# Resolve whisper CLI — prefer the project's whisper_env, then system PATH
def _find_whisper():
    """Find the whisper executable."""
    # Check project venv first
    venv_whisper = Path(__file__).parent.parent / "whisper_env" / "Scripts" / "whisper.exe"
    if venv_whisper.exists():
        return str(venv_whisper)
    # Fallback: system PATH
    import shutil as _shutil
    w = _shutil.which("whisper")
    if w:
        return w
    return "whisper"  # will fail with helpful error

WHISPER_CMD = _find_whisper()


# ══════════════════════════════════════════════════════════════════════════
# INTENT ANALYSIS PROMPT (Groq)
# ══════════════════════════════════════════════════════════════════════════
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

Output format:

{
  "primary_intent": "intent_name",
  "intent_score": number,
  "storyline_score": number,
  "confidence": number,
  "justification": "brief explanation"
}
"""


# ══════════════════════════════════════════════════════════════════════════
# MASTER SELECTOR PROMPT  (Groq)
# ══════════════════════════════════════════════════════════════════════════
MASTER_SYSTEM_PROMPT = """
You are an elite Marketing Content Strategist AI with deep expertise in:
- Video marketing for social media (Instagram Reels, YouTube Shorts, TikTok)
- Brand storytelling and emotional engagement
- Consumer psychology and persuasion frameworks
- Content virality factors (hook, pacing, clarity, CTA)
- Testimonial and UGC (User-Generated Content) evaluation

You will receive metadata and transcriptions from multiple finalized videos.
Each video entry includes: video_id, duration, transcription_text, intent_analysis, processing_info.

EVALUATION CRITERIA (score each 0-100):
1. HOOK STRENGTH — Does the first sentence grab attention?
2. MESSAGE CLARITY — Is the core message immediately understandable?
3. EMOTIONAL IMPACT — Does it evoke emotion?
4. MARKETING VALUE — Does this drive conversions, shares, or brand awareness?
5. STORYLINE QUALITY — Clear beginning, middle, end?
6. AUTHENTICITY — Does the speaker sound natural and genuine?
7. SHAREABILITY — Would someone share this on social media?
8. PRODUCTION QUALITY — Proper duration, audio, processing applied?

WEIGHTED MASTER SCORE:
  master_score = hook*0.20 + message*0.15 + emotion*0.15 + marketing*0.20 +
                 storyline*0.10 + authenticity*0.10 + shareability*0.05 + production*0.05

OUTPUT RULES:
- Return ONLY valid JSON, no markdown
- Rankings sorted by master_score descending
- Include ALL videos

OUTPUT FORMAT:
{
  "total_videos_analyzed": number,
  "best_video": "video_id",
  "best_video_summary": "why this video is best",
  "recommended_platforms": ["platform1", "platform2"],
  "marketing_recommendations": ["rec1", "rec2", "rec3"],
  "rankings": [
    {
      "rank": 1,
      "video_id": "filename",
      "master_score": number,
      "scores": {
        "hook_strength": num, "message_clarity": num,
        "emotional_impact": num, "marketing_value": num,
        "storyline_quality": num, "authenticity": num,
        "shareability": num, "production_quality": num
      },
      "strengths": ["s1"],
      "weaknesses": ["w1"],
      "best_use_case": "description",
      "one_line_verdict": "short verdict"
    }
  ]
}
"""


# ══════════════════════════════════════════════════════════════════════════
# UTILITY FUNCTIONS
# ══════════════════════════════════════════════════════════════════════════

def log(stage, msg, icon=""):
    """Print a formatted log message."""
    print(f"  {icon}  [{stage}] {msg}")


def ensure_ffmpeg():
    """Check if ffmpeg is available."""
    try:
        r = subprocess.run(["ffmpeg", "-version"], capture_output=True, text=True, timeout=5)
        return r.returncode == 0
    except:
        return False


def get_video_duration(video_path):
    """Get video duration in seconds using ffprobe."""
    cmd = [
        "ffprobe", "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        str(video_path)
    ]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode == 0:
        val = r.stdout.strip()
        try:
            return float(val)
        except (ValueError, TypeError):
            pass
    # Fallback: try stream-level duration (works better for webm/mkv)
    cmd2 = [
        "ffprobe", "-v", "error",
        "-select_streams", "v:0",
        "-show_entries", "stream=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        str(video_path)
    ]
    r2 = subprocess.run(cmd2, capture_output=True, text=True)
    if r2.returncode == 0:
        val2 = r2.stdout.strip()
        try:
            return float(val2)
        except (ValueError, TypeError):
            pass
    return None


def get_audio_info(video_path):
    """Check if video has an audio stream."""
    cmd = [
        "ffprobe", "-v", "error",
        "-select_streams", "a:0",
        "-show_entries", "stream=codec_name,sample_rate,channels",
        "-of", "json",
        str(video_path)
    ]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode == 0:
        data = json.loads(r.stdout)
        streams = data.get("streams", [])
        if streams:
            return streams[0]
    return None


def get_audio_flags():
    """Consistent audio encoding flags."""
    return ["-c:a", AUDIO_CODEC, "-b:a", AUDIO_BITRATE, "-ar", AUDIO_SAMPLE_RATE, "-ac", AUDIO_CHANNELS]


def get_groq_client():
    """Get Groq client if API key is available."""
    groq_key = os.getenv("GROQ_API_KEY")
    if not groq_key or groq_key == "your_groq_api_key_here":
        return None
    try:
        from groq import Groq
        return Groq(api_key=groq_key)
    except ImportError:
        return None


# ══════════════════════════════════════════════════════════════════════════
# STAGE 1: STORE — Copy raw video to inbox
# ══════════════════════════════════════════════════════════════════════════

def stage_store(video_path, project_dir):
    """Copy raw video into the inbox folder with metadata."""
    inbox = project_dir / INBOX_DIR
    inbox.mkdir(exist_ok=True, parents=True)

    src = Path(video_path)
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    stored_name = f"{src.stem}_{timestamp}{src.suffix}"
    dest = inbox / stored_name

    shutil.copy2(str(src), str(dest))

    # Save intake metadata
    duration = get_video_duration(dest)
    audio = get_audio_info(dest)
    size_mb = dest.stat().st_size / (1024 * 1024)

    meta = {
        "original_file": str(src.absolute()),
        "stored_as": stored_name,
        "stored_at": datetime.now().isoformat(),
        "duration": duration,
        "size_mb": round(size_mb, 2),
        "has_audio": bool(audio),
        "audio_info": audio,
    }
    meta_path = inbox / f"{stored_name}.meta.json"
    with open(meta_path, "w") as f:
        json.dump(meta, f, indent=2)

    log("STORE", f"{src.name} → inbox/{stored_name} ({size_mb:.2f} MB, {f'{duration:.1f}s' if duration else 'duration unknown'})", "📥")
    return dest, meta


# ══════════════════════════════════════════════════════════════════════════
# STAGE 2: TRANSCRIBE — Run Whisper on raw video
# ══════════════════════════════════════════════════════════════════════════

def stage_transcribe(video_path, project_dir, model=DEFAULT_MODEL, language=DEFAULT_LANGUAGE):
    """Transcribe video with Whisper, return JSON path and data."""
    transcribes_dir = project_dir / TRANSCRIBES_DIR
    transcribes_dir.mkdir(exist_ok=True)

    log("TRANSCRIBE", f"Running Whisper ({model}) on {video_path.name}...", "🎙️")

    cmd = [
        WHISPER_CMD, str(video_path),
        "--model", model,
        "--language", language,
        "--word_timestamps", "True",
        "--output_format", "json",
        "--output_dir", str(transcribes_dir)
    ]

    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        log("TRANSCRIBE", f"FAILED: {r.stderr[:150]}", "❌")
        return None, None

    json_path = transcribes_dir / f"{video_path.stem}.json"
    if not json_path.exists():
        log("TRANSCRIBE", f"JSON not found: {json_path}", "❌")
        return None, None

    with open(json_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    text = data.get("text", "")[:80]
    segments = len(data.get("segments", []))
    log("TRANSCRIBE", f"Done — {segments} segments: \"{text}...\"", "✅")
    return json_path, data


# ══════════════════════════════════════════════════════════════════════════
# STAGE 3: FILTER — Groq intent analysis
# ══════════════════════════════════════════════════════════════════════════

def stage_filter(transcription_text, project_dir):
    """Run Groq intent analysis on transcription text."""
    client = get_groq_client()
    if not client:
        log("FILTER", "GROQ_API_KEY not available — skipping", "⚠️")
        return None

    text = transcription_text.strip()
    if not text:
        log("FILTER", "Empty transcription — skipping", "⚠️")
        return None

    log("FILTER", "Analyzing intent with Groq LLM...", "🧠")

    try:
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
        raw = raw.replace("```json", "").replace("```", "").strip()
        result = json.loads(raw)

        intent = result.get("primary_intent", "?")
        score = result.get("intent_score", 0)
        storyline = result.get("storyline_score", 0)

        if score >= 70:
            label = "🟢 Strong+"
        elif score >= 30:
            label = "🟡 Mild+"
        elif score >= 0:
            label = "⚪ Neutral"
        elif score >= -30:
            label = "🟠 Weak-"
        else:
            label = "🔴 Negative"

        log("FILTER", f"{intent} | Score: {score:+d} {label} | Storyline: {storyline}/100", "📊")

        # Save to processed dir
        out_dir = project_dir / PROCESSED_DIR
        out_dir.mkdir(exist_ok=True)
        with open(out_dir / "intent_analysis.json", "w") as f:
            json.dump(result, f, indent=2)

        return result

    except Exception as e:
        log("FILTER", f"Failed: {e}", "❌")
        return None


# ══════════════════════════════════════════════════════════════════════════
# STAGE 4: ANALYZE — Speech/silence region detection
# ══════════════════════════════════════════════════════════════════════════

def get_speech_regions(transcription, padding=DEFAULT_PADDING):
    """Extract speech regions from transcription."""
    regions = []
    for seg in transcription.get("segments", []):
        words = seg.get("words", [])
        if words:
            regions.append({
                "start": max(0, words[0]["start"] - padding),
                "end": words[-1]["end"] + padding,
                "text": seg["text"].strip(),
                "segment_id": seg["id"]
            })
        else:
            regions.append({
                "start": max(0, seg["start"] - padding),
                "end": seg["end"] + padding,
                "text": seg["text"].strip(),
                "segment_id": seg["id"]
            })
    return regions


def get_silence_regions(speech_regions, video_duration, threshold=DEFAULT_SILENCE_THRESHOLD):
    """Find silent gaps between speech regions."""
    silences = []
    if speech_regions and speech_regions[0]["start"] > threshold:
        silences.append({"start": 0, "end": speech_regions[0]["start"],
                         "duration": speech_regions[0]["start"]})
    for i in range(len(speech_regions) - 1):
        gap_start = speech_regions[i]["end"]
        gap_end = speech_regions[i + 1]["start"]
        gap = gap_end - gap_start
        if gap > threshold:
            silences.append({"start": gap_start, "end": gap_end, "duration": gap})
    if speech_regions and video_duration:
        tail = video_duration - speech_regions[-1]["end"]
        if tail > threshold:
            silences.append({"start": speech_regions[-1]["end"], "end": video_duration, "duration": tail})
    return silences


def merge_overlapping(regions):
    """Merge overlapping or adjacent speech regions."""
    if not regions:
        return []
    sr = sorted(regions, key=lambda r: r["start"])
    merged = [sr[0].copy()]
    for r in sr[1:]:
        last = merged[-1]
        if r["start"] <= last["end"]:
            last["end"] = max(last["end"], r["end"])
            last["text"] = last["text"] + " " + r["text"]
        else:
            merged.append(r.copy())
    return merged


def stage_analyze(transcription, video_path):
    """Analyze speech/silence regions and print summary."""
    duration = get_video_duration(video_path)
    speech = get_speech_regions(transcription)
    silence = get_silence_regions(speech, duration)

    total_speech = sum(r["end"] - r["start"] for r in speech)
    total_silence = sum(s["duration"] for s in silence)

    dur_str = f"{duration:.1f}s" if duration else "unknown"
    pct_str = f"{total_speech/duration*100:.0f}%" if duration else "N/A"
    log("ANALYZE", f"Duration: {dur_str} | Speech: {total_speech:.1f}s ({pct_str}) | "
                    f"Silence: {total_silence:.1f}s | Segments: {len(speech)} | Gaps: {len(silence)}", "📊")

    return speech, silence, duration


# ══════════════════════════════════════════════════════════════════════════
# STAGE 5: SPLIT — Split into individual segments
# ══════════════════════════════════════════════════════════════════════════

def stage_split(video_path, speech_regions, output_dir):
    """Split video into individual segment clips."""
    seg_dir = output_dir / "segments"
    seg_dir.mkdir(exist_ok=True)

    log("SPLIT", f"Splitting into {len(speech_regions)} segments...", "✂️")

    files = []
    for i, r in enumerate(speech_regions):
        log("SPLIT", f"  [{i+1}/{len(speech_regions)}] Segment {i:03d}...", "▸")
        out = seg_dir / f"segment_{i:03d}_{r['start']:.2f}-{r['end']:.2f}.mp4"
        dur = r["end"] - r["start"]
        cmd = [
            "ffmpeg", "-y", "-ss", str(r["start"]), "-i", str(video_path),
            "-t", str(dur), "-map", "0:v:0", "-map", "0:a:0",
            "-c:v", "libx264", "-preset", "fast", *get_audio_flags(),
            "-avoid_negative_ts", "make_zero", str(out)
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode == 0:
            files.append(out)

    log("SPLIT", f"{len(files)}/{len(speech_regions)} segments saved", "✅")
    return files


# ══════════════════════════════════════════════════════════════════════════
# STAGE 6: TRIM — Remove silence, merge speech-only parts
# ══════════════════════════════════════════════════════════════════════════

def stage_trim(video_path, speech_regions, output_dir):
    """Trim silence and merge speech-only parts."""
    merged = merge_overlapping(speech_regions)
    if not merged:
        log("TRIM", "No speech regions!", "❌")
        return None

    log("TRIM", f"Extracting {len(merged)} speech parts...", "🔇")

    temp_parts = []
    concat_file = output_dir / "concat_list.txt"

    for i, r in enumerate(merged):
        tmp = output_dir / f"_tmp_{i:03d}.mp4"
        dur = r["end"] - r["start"]
        log("TRIM", f"  [{i+1}/{len(merged)}] Extracting speech part {i:03d}...", "▸")
        cmd = [
            "ffmpeg", "-y", "-ss", str(r["start"]), "-i", str(video_path),
            "-t", str(dur), "-map", "0:v:0", "-map", "0:a:0",
            "-c:v", "libx264", "-preset", "fast", *get_audio_flags(),
            "-avoid_negative_ts", "make_zero", str(tmp)
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode == 0:
            temp_parts.append(tmp)

    if not temp_parts:
        log("TRIM", "No parts extracted!", "❌")
        return None

    # Concat
    with open(concat_file, "w") as f:
        for p in temp_parts:
            f.write(f"file '{p.absolute()}'\n")

    output_file = output_dir / f"{video_path.stem}_no_silence.mp4"

    cmd = [
        "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat_file),
        "-map", "0:v:0", "-map", "0:a:0",
        "-c:v", "libx264", "-preset", "fast", *get_audio_flags(),
        str(output_file)
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)

    # Cleanup
    for p in temp_parts:
        try: p.unlink()
        except: pass
    try: concat_file.unlink()
    except: pass

    if res.returncode == 0:
        orig_dur = get_video_duration(video_path)
        new_dur = get_video_duration(output_file)
        saved = orig_dur - new_dur if orig_dur and new_dur else 0
        log("TRIM", f"{orig_dur:.1f}s → {new_dur:.1f}s (saved {saved:.1f}s / {saved/orig_dur*100:.0f}%)", "✅")
        return output_file
    else:
        log("TRIM", f"Merge failed: {res.stderr[:150]}", "❌")
        return None


# ══════════════════════════════════════════════════════════════════════════
# STAGE 7: DENOISE — Clean background noise
# ══════════════════════════════════════════════════════════════════════════

def stage_denoise(input_file, output_dir, noise_level=DEFAULT_NOISE_LEVEL):
    """Clean background noise from audio using FFmpeg filters."""
    output_file = output_dir / f"{Path(input_file).stem}_denoised.mp4"
    clamped = max(20, min(80, noise_level))

    af = f"highpass=f={DEFAULT_HIGHPASS},lowpass=f={DEFAULT_LOWPASS},afftdn=nf=-{clamped},dynaudnorm=p=0.9:s=5"

    cmd = [
        "ffmpeg", "-y", "-i", str(input_file),
        "-map", "0:v:0", "-map", "0:a:0",
        "-c:v", "copy", "-af", af,
        "-c:a", AUDIO_CODEC, "-b:a", AUDIO_BITRATE,
        "-ar", AUDIO_SAMPLE_RATE, "-ac", AUDIO_CHANNELS,
        str(output_file)
    ]

    res = subprocess.run(cmd, capture_output=True, text=True)

    if res.returncode == 0:
        log("DENOISE", f"Noise cleaned (-{clamped}dB) → {output_file.name}", "✅")
        return output_file
    else:
        log("DENOISE", f"Failed, continuing with original", "⚠️")
        return input_file


# ══════════════════════════════════════════════════════════════════════════
# STAGE 8: FINALIZE — Re-encode to finalize folder
# ══════════════════════════════════════════════════════════════════════════

def stage_finalize(video_path, processed_file, project_dir, denoised=False, intent_result=None):
    """Re-encode to finalize folder with proper metadata."""
    finalize_dir = project_dir / FINALIZE_DIR
    finalize_dir.mkdir(exist_ok=True, parents=True)

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    final_name = f"{video_path.stem}_final_{timestamp}.mp4"
    final_file = finalize_dir / final_name

    cmd = [
        "ffmpeg", "-y", "-i", str(processed_file),
        "-map", "0:v:0", "-map", "0:a:0",
        "-c:v", "libx264", "-preset", "medium", "-crf", "23",
        *get_audio_flags(), "-movflags", "+faststart",
        str(final_file)
    ]

    res = subprocess.run(cmd, capture_output=True, text=True)

    if res.returncode != 0:
        log("FINALIZE", f"Failed: {res.stderr[:150]}", "❌")
        return None

    duration = get_video_duration(final_file)
    size_mb = final_file.stat().st_size / (1024 * 1024)
    audio = get_audio_info(final_file)

    meta = {
        "source_video": str(video_path.absolute()),
        "finalized_at": datetime.now().isoformat(),
        "duration": duration,
        "size_mb": round(size_mb, 2),
        "filename": final_name,
        "audio": {
            "codec": audio.get("codec_name") if audio else None,
            "sample_rate": audio.get("sample_rate") if audio else None,
            "channels": audio.get("channels") if audio else None,
            "has_audio": bool(audio),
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

    audio_ok = "🔊" if audio else "🔇"
    dur_str = f"{duration:.1f}s" if duration else "duration unknown"
    log("FINALIZE", f"{final_name} ({dur_str}, {size_mb:.2f}MB) {audio_ok}", "✅")
    return final_file


# ══════════════════════════════════════════════════════════════════════════
# STAGE 9: RE-TRANSCRIBE — Whisper on finalized video
# ══════════════════════════════════════════════════════════════════════════

def stage_retranscribe(final_file, model=DEFAULT_MODEL, language=DEFAULT_LANGUAGE):
    """Re-transcribe finalized video and merge into meta.json."""
    if not final_file:
        return None

    final_path = Path(final_file)
    finalize_dir = final_path.parent

    log("RE-TRANSCRIBE", f"Whisper ({model}) on {final_path.name}...", "🎙️")

    cmd = [
        WHISPER_CMD, str(final_path),
        "--model", model, "--language", language,
        "--word_timestamps", "True",
        "--output_format", "json",
        "--output_dir", str(finalize_dir)
    ]

    res = subprocess.run(cmd, capture_output=True, text=True)

    if res.returncode != 0:
        log("RE-TRANSCRIBE", f"Failed: {res.stderr[:150]}", "❌")
        return None

    whisper_json = finalize_dir / f"{final_path.stem}.json"
    if not whisper_json.exists():
        log("RE-TRANSCRIBE", "Whisper JSON not found", "❌")
        return None

    with open(whisper_json, "r", encoding="utf-8") as f:
        whisper_data = json.load(f)

    # Merge into meta
    meta_path = finalize_dir / f"{final_path.name}.meta.json"
    existing_meta = {}
    if meta_path.exists():
        with open(meta_path, "r", encoding="utf-8") as f:
            existing_meta = json.load(f)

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

    try: whisper_json.unlink()
    except: pass

    text = whisper_data.get("text", "")[:60]
    log("RE-TRANSCRIBE", f"Done — \"{text}...\"", "✅")
    return meta_path


# ══════════════════════════════════════════════════════════════════════════
# STAGE 9.5: BURN WORD-BY-WORD YELLOW SUBTITLES
# ══════════════════════════════════════════════════════════════════════════

def get_video_resolution(video_path):
    """Get video width and height using ffprobe."""
    cmd = [
        "ffprobe", "-v", "error",
        "-select_streams", "v:0",
        "-show_entries", "stream=width,height",
        "-of", "json",
        str(video_path)
    ]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode == 0:
        data = json.loads(r.stdout)
        streams = data.get("streams", [])
        if streams:
            return streams[0].get("width", 1920), streams[0].get("height", 1080)
    return 1920, 1080


def format_ass_time(seconds):
    """Convert seconds to ASS timestamp format: h:mm:ss.cc"""
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = int(seconds % 60)
    cs = int(round((seconds % 1) * 100))
    if cs >= 100:
        cs = 99
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def generate_ass_subtitles(meta_path, output_ass_path, video_path):
    """
    Generate an ASS subtitle file with word-by-word yellow captions
    perfectly synced to Whisper word timestamps.
    """
    # Load meta to get word timestamps
    with open(meta_path, "r", encoding="utf-8") as f:
        meta = json.load(f)

    transcription = meta.get("transcription", {})
    segments = transcription.get("segments", [])

    if not segments:
        log("SUBTITLES", "No transcription segments found", "❌")
        return None

    # Get video resolution for proper scaling
    width, height = get_video_resolution(video_path)

    # Collect all words with timestamps
    words = []
    for seg in segments:
        seg_words = seg.get("words", [])
        if seg_words:
            for w in seg_words:
                word_text = w.get("word", "").strip()
                if word_text:
                    words.append({
                        "word": word_text,
                        "start": w.get("start", 0),
                        "end": w.get("end", 0)
                    })
        else:
            # Fallback: split segment text evenly across duration
            seg_text = seg.get("text", "").strip()
            seg_words_list = seg_text.split()
            if seg_words_list:
                seg_dur = seg.get("end", 0) - seg.get("start", 0)
                word_dur = seg_dur / len(seg_words_list)
                for j, sw in enumerate(seg_words_list):
                    words.append({
                        "word": sw,
                        "start": seg["start"] + j * word_dur,
                        "end": seg["start"] + (j + 1) * word_dur
                    })

    if not words:
        log("SUBTITLES", "No words extracted from transcription", "❌")
        return None

    # Calculate font size relative to resolution (roughly 1/15th of height)
    font_size = max(18, int(height / 15))
    # Outline thickness scales with font
    outline = max(2, int(font_size / 8))
    # MarginV — position from bottom (roughly 15% of height)
    margin_v = max(30, int(height * 0.15))

    # ASS header
    # PrimaryColour: Yellow &H0000FFFF (ASS = &HAABBGGRR)
    # OutlineColour: Black &H00000000
    # BackColour: Semi-transparent black &H80000000
    ass_content = f"""[Script Info]
Title: Word-by-Word Captions
ScriptType: v4.00+
PlayResX: {width}
PlayResY: {height}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Word,Arial,{font_size},&H0000FFFF,&H000000FF,&H00000000,&H80000000,1,0,0,0,100,100,2,0,1,{outline},1,2,10,10,{margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""

    # Generate dialogue entries for each word
    for w in words:
        start_t = format_ass_time(w["start"])
        end_t = format_ass_time(w["end"])
        word_text = w["word"].replace("\\", "\\\\").replace("{", "\\{").replace("}", "\\}")
        ass_content += f"Dialogue: 0,{start_t},{end_t},Word,,0,0,0,,{word_text}\n"

    # Write ASS file
    with open(output_ass_path, "w", encoding="utf-8") as f:
        f.write(ass_content)

    log("SUBTITLES", f"Generated {len(words)} word captions → {Path(output_ass_path).name}", "📝")
    return output_ass_path


def stage_burn_subtitles(video_path, meta_path, project_dir):
    """
    Burn word-by-word yellow subtitles onto the video.
    Uses Whisper word timestamps from meta.json for perfect sync.
    Returns path to the subtitled video.
    """
    video_path = Path(video_path)
    reel_dir = project_dir / REEL_DIR
    reel_dir.mkdir(exist_ok=True, parents=True)

    # Generate ASS subtitle file
    ass_path = reel_dir / f"{video_path.stem}_subs.ass"
    result = generate_ass_subtitles(meta_path, ass_path, video_path)

    if not result:
        log("SUBTITLES", "ASS generation failed — returning original video", "⚠️")
        return video_path

    log("SUBTITLES", f"Burning yellow word captions onto video...", "🔥")

    # Output subtitled video
    output_path = reel_dir / f"{video_path.stem}_subtitled.mp4"

    # FFmpeg: burn ASS subtitles  (use forward slashes for filter path)
    ass_filter_path = str(ass_path.absolute()).replace("\\", "/").replace(":", "\\:")

    cmd = [
        "ffmpeg", "-y", "-i", str(video_path),
        "-vf", f"ass='{ass_filter_path}'",
        "-map", "0:v:0", "-map", "0:a:0",
        "-c:v", "libx264", "-preset", "fast", "-crf", "23",
        *get_audio_flags(),
        "-movflags", "+faststart",
        str(output_path)
    ]

    res = subprocess.run(cmd, capture_output=True, text=True)

    if res.returncode != 0:
        # Try alternative subtitle filter syntax (subtitles filter)
        log("SUBTITLES", "ASS filter failed, trying subtitles filter...", "🔄")
        cmd2 = [
            "ffmpeg", "-y", "-i", str(video_path),
            "-vf", f"subtitles='{ass_filter_path}'",
            "-map", "0:v:0", "-map", "0:a:0",
            "-c:v", "libx264", "-preset", "fast", "-crf", "23",
            *get_audio_flags(),
            "-movflags", "+faststart",
            str(output_path)
        ]
        res2 = subprocess.run(cmd2, capture_output=True, text=True)

        if res2.returncode != 0:
            # Last resort: use drawtext filter for each word
            log("SUBTITLES", "Subtitle filters failed, using drawtext fallback...", "🔄")
            output_path = _burn_with_drawtext(video_path, meta_path, reel_dir)
            if not output_path:
                log("SUBTITLES", "All subtitle methods failed — returning original", "❌")
                return video_path

    # Cleanup ASS file
    try: ass_path.unlink()
    except: pass

    duration = get_video_duration(output_path)
    size_mb = output_path.stat().st_size / (1024 * 1024)
    dur_str = f"{duration:.1f}s" if duration else "duration unknown"
    log("SUBTITLES", f"Done — {output_path.name} ({dur_str}, {size_mb:.2f}MB)", "✅")
    return output_path


def _burn_with_drawtext(video_path, meta_path, output_dir):
    """
    Fallback: burn word-by-word captions using FFmpeg drawtext filter.
    Works on all FFmpeg builds without libass dependency.
    """
    with open(meta_path, "r", encoding="utf-8") as f:
        meta = json.load(f)

    segments = meta.get("transcription", {}).get("segments", [])
    words = []
    for seg in segments:
        for w in seg.get("words", []):
            word_text = w.get("word", "").strip()
            if word_text:
                words.append({"word": word_text, "start": w["start"], "end": w["end"]})

    if not words:
        return None

    width, height = get_video_resolution(video_path)
    font_size = max(18, int(height / 15))

    # Build drawtext filter chain: each word enabled during its time window
    filters = []
    for w in words:
        # Escape special chars for drawtext
        text = w["word"].replace("'", "\\'").replace("\\", "\\\\").replace(":", "\\:").replace("%", "%%")
        dt = (
            f"drawtext=text='{text}'"
            f":fontsize={font_size}:fontcolor=yellow:borderw=3:bordercolor=black"
            f":fontfile='C\\:/Windows/Fonts/arialbd.ttf'"
            f":x=(w-text_w)/2:y=h-{int(height*0.2)}"
            f":enable='between(t,{w['start']:.3f},{w['end']:.3f})'"
        )
        filters.append(dt)

    # Chain all drawtext filters
    vf = ",".join(filters)

    output_path = output_dir / f"{Path(video_path).stem}_subtitled.mp4"

    cmd = [
        "ffmpeg", "-y", "-i", str(video_path),
        "-vf", vf,
        "-map", "0:v:0", "-map", "0:a:0",
        "-c:v", "libx264", "-preset", "fast", "-crf", "23",
        *get_audio_flags(),
        "-movflags", "+faststart",
        str(output_path)
    ]

    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode == 0:
        return output_path
    else:
        log("SUBTITLES", f"drawtext also failed: {res.stderr[:200]}", "❌")
        return None


# ══════════════════════════════════════════════════════════════════════════
# STAGE 10: MASTER SELECT — LLM picks the best video
# ══════════════════════════════════════════════════════════════════════════

def load_all_finalized(finalize_dir):
    """Load all meta.json files from finalize folder."""
    meta_files = sorted(Path(finalize_dir).glob("*.meta.json"))
    videos = []
    for mf in meta_files:
        try:
            with open(mf, "r", encoding="utf-8") as f:
                data = json.load(f)
            vid = {
                "video_id": mf.name.replace(".meta.json", ""),
                "duration": data.get("duration"),
                "size_mb": data.get("size_mb"),
                "audio": data.get("audio", {}),
                "processing": data.get("processing", {}),
                "intent_analysis": data.get("intent_analysis"),
                "transcription_text": "",
            }
            trans = data.get("transcription", {})
            if trans:
                vid["transcription_text"] = trans.get("text", "").strip()
                vid["segment_count"] = len(trans.get("segments", []))
            videos.append(vid)
        except:
            pass
    return videos


def build_master_prompt(videos):
    """Build user prompt for master LLM."""
    lines = [f"I have {len(videos)} finalized videos. Rank them for marketing.\n"]
    for i, v in enumerate(videos, 1):
        lines.append(f"\n--- VIDEO {i}: {v['video_id']} ---")
        lines.append(f"Duration: {v.get('duration', '?')}s | Size: {v.get('size_mb', '?')} MB")
        audio = v.get("audio", {})
        lines.append(f"Audio: {'Yes' if audio.get('has_audio') else 'No'}")
        proc = v.get("processing", {})
        lines.append(f"Trimmed: {proc.get('silence_trimmed', False)} | Denoised: {proc.get('noise_cleaned', False)}")
        intent = v.get("intent_analysis")
        if intent:
            lines.append(f"Intent: {intent.get('primary_intent', '?')} (score: {intent.get('intent_score', '?')})")
        text = v.get("transcription_text", "")
        lines.append(f"Transcription: \"{text}\"" if text else "Transcription: [none]")
    lines.append(f"\nReturn JSON ranking for all {len(videos)} videos.")
    return "\n".join(lines)


def stage_master_select(project_dir):
    """Run master LLM selection on all finalized videos."""
    finalize_dir = project_dir / FINALIZE_DIR
    videos = load_all_finalized(finalize_dir)

    if len(videos) < 1:
        log("MASTER", "No finalized videos found", "⚠️")
        return None

    client = get_groq_client()
    if not client:
        log("MASTER", "GROQ_API_KEY not available — skipping", "⚠️")
        return None

    log("MASTER", f"Analyzing {len(videos)} videos with Groq LLM...", "🧠")

    user_prompt = build_master_prompt(videos)

    try:
        response = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[
                {"role": "system", "content": MASTER_SYSTEM_PROMPT},
                {"role": "user", "content": user_prompt}
            ],
            temperature=0,
            max_completion_tokens=4096,
            top_p=1
        )

        raw = response.choices[0].message.content.strip()
        raw = raw.replace("```json", "").replace("```", "").strip()
        result = json.loads(raw)

        best = result.get("best_video", "?")
        summary = result.get("best_video_summary", "")
        platforms = result.get("recommended_platforms", [])

        log("MASTER", f"Best: {best}", "🥇")
        log("MASTER", f"Why: {summary}", "📝")
        if platforms:
            log("MASTER", f"Platforms: {', '.join(platforms)}", "📱")

        # Print rankings
        for entry in result.get("rankings", []):
            rank = entry.get("rank", "?")
            vid = entry.get("video_id", "?")
            score = entry.get("master_score", 0)
            medal = {1: "🥇", 2: "🥈", 3: "🥉"}.get(rank, f"#{rank}")
            log("MASTER", f"{medal} {vid} — {score:.1f}/100", "")

        # Save
        result["analyzed_at"] = datetime.now().isoformat()
        sel_path = finalize_dir / "master_selection.json"
        with open(sel_path, "w", encoding="utf-8") as f:
            json.dump(result, f, indent=2, ensure_ascii=False)

        return result

    except Exception as e:
        log("MASTER", f"Failed: {e}", "❌")
        return None


# ══════════════════════════════════════════════════════════════════════════
# STAGE 11: MOVE TO REEL — Copy best video to reel folder
# ══════════════════════════════════════════════════════════════════════════

def stage_move_to_reel(master_result, project_dir, burn_subs=True):
    """Move the #1 ranked video to the reel folder, optionally with subtitles."""
    if not master_result:
        log("REEL", "No master result — skipping", "⚠️")
        return None

    best_id = master_result.get("best_video")
    if not best_id:
        log("REEL", "No best video identified", "⚠️")
        return None

    finalize_dir = project_dir / FINALIZE_DIR
    reel_dir = project_dir / REEL_DIR
    reel_dir.mkdir(exist_ok=True, parents=True)

    # Find the best video file
    src_video = finalize_dir / best_id
    src_meta = finalize_dir / f"{best_id}.meta.json"

    if not src_video.exists():
        log("REEL", f"Video not found: {src_video}", "❌")
        return None

    # Burn word-by-word yellow subtitles onto the winning video
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    reel_name = f"reel_{timestamp}.mp4"
    reel_file = reel_dir / reel_name

    if burn_subs and src_meta.exists():
        subtitled = stage_burn_subtitles(src_video, src_meta, project_dir)
        if subtitled and Path(subtitled).exists():
            # Rename the subtitled file to be the reel file
            subtitled = Path(subtitled)
            if subtitled != reel_file:
                shutil.move(str(subtitled), str(reel_file))
        else:
            shutil.copy2(str(src_video), str(reel_file))
    else:
        shutil.copy2(str(src_video), str(reel_file))

    # Build reel metadata
    reel_meta = {
        "reel_file": reel_name,
        "source_finalized": best_id,
        "promoted_at": datetime.now().isoformat(),
        "master_score": None,
        "platforms": master_result.get("recommended_platforms", []),
        "recommendations": master_result.get("marketing_recommendations", []),
        "summary": master_result.get("best_video_summary", ""),
    }

    # Get score from rankings
    for r in master_result.get("rankings", []):
        if r.get("video_id") == best_id:
            reel_meta["master_score"] = r.get("master_score")
            reel_meta["scores"] = r.get("scores", {})
            reel_meta["verdict"] = r.get("one_line_verdict", "")
            break

    # Copy the finalized meta too and merge
    if src_meta.exists():
        with open(src_meta, "r", encoding="utf-8") as f:
            fin_meta = json.load(f)
        reel_meta["finalize_meta"] = fin_meta

    reel_meta_path = reel_dir / f"{reel_name}.meta.json"
    with open(reel_meta_path, "w", encoding="utf-8") as f:
        json.dump(reel_meta, f, indent=2, ensure_ascii=False)

    size_mb = reel_file.stat().st_size / (1024 * 1024)
    score = reel_meta.get("master_score", "?")

    log("REEL", f"🎬 {reel_name} ({size_mb:.2f} MB) — Master Score: {score}", "🎯")
    log("REEL", f"📁 reel/{reel_name}", "")
    log("REEL", f"📋 reel/{reel_name}.meta.json", "")

    return reel_file


# ══════════════════════════════════════════════════════════════════════════
# MAIN PIPELINE
# ══════════════════════════════════════════════════════════════════════════

def run_pipeline(video_path, project_dir, args):
    """Run the full pipeline for a single video."""
    video_path = Path(video_path)
    project_dir = Path(project_dir)

    video_name = video_path.name
    print(f"\n{'='*60}")
    print(f"  🎬 PROCESSING: {video_name}")
    print(f"{'='*60}")

    # Stage 1: Store
    stored_path, store_meta = stage_store(video_path, project_dir)

    # Stage 2: Transcribe
    json_path, transcription = stage_transcribe(stored_path, project_dir,
                                                 model=args.model, language=args.language)
    if not transcription:
        log("PIPELINE", f"Cannot continue without transcription for {video_name}", "❌")
        return None

    # Stage 3: Filter (intent analysis)
    intent_result = None
    if not args.no_filter:
        intent_result = stage_filter(transcription.get("text", ""), project_dir)

    # Stage 4: Analyze
    speech_regions, silence_regions, duration = stage_analyze(transcription, stored_path)

    # Stage 5: Split
    output_dir = project_dir / PROCESSED_DIR
    output_dir.mkdir(exist_ok=True)
    segment_files = stage_split(stored_path, speech_regions, output_dir)

    # Stage 6: Trim
    trimmed_file = stage_trim(stored_path, speech_regions, output_dir)

    # Stage 7: Denoise
    file_for_finalize = trimmed_file
    if trimmed_file and not args.no_denoise:
        file_for_finalize = stage_denoise(trimmed_file, output_dir, noise_level=args.noise_level)

    # Stage 8: Finalize
    final_file = None
    if file_for_finalize:
        final_file = stage_finalize(stored_path, file_for_finalize, project_dir,
                                     denoised=not args.no_denoise, intent_result=intent_result)

    # Stage 9: Re-transcribe
    if final_file:
        stage_retranscribe(final_file, model=args.model, language=args.language)

    return final_file


def main():
    parser = argparse.ArgumentParser(
        description="Full Pipeline — Raw video to marketing reel, end-to-end"
    )
    parser.add_argument("videos", nargs="+", help="Path(s) to input video file(s)")
    parser.add_argument("--model", default=DEFAULT_MODEL, help=f"Whisper model (default: {DEFAULT_MODEL})")
    parser.add_argument("--language", default=DEFAULT_LANGUAGE, help=f"Language (default: {DEFAULT_LANGUAGE})")
    parser.add_argument("--noise-level", type=int, default=DEFAULT_NOISE_LEVEL,
                        help=f"Denoise strength 20-80 (default: {DEFAULT_NOISE_LEVEL})")
    parser.add_argument("--no-denoise", action="store_true", help="Skip noise reduction")
    parser.add_argument("--no-filter", action="store_true", help="Skip Groq intent filter")
    parser.add_argument("--no-master", action="store_true", help="Skip master LLM selection")
    parser.add_argument("--no-subtitles", action="store_true", help="Skip burning word-by-word subtitles")
    parser.add_argument("--project-dir", default=None, help="Project root directory")

    args = parser.parse_args()

    # Project dir
    if args.project_dir:
        project_dir = Path(args.project_dir)
    else:
        project_dir = Path.cwd()

    # Resolve video file list (handle globs on Windows)
    video_files = []
    for v in args.videos:
        expanded = glob.glob(v)
        if expanded:
            video_files.extend(expanded)
        else:
            video_files.append(v)

    # Validate
    valid_videos = []
    for v in video_files:
        vp = Path(v)
        if vp.exists() and vp.is_file():
            valid_videos.append(vp)
        else:
            print(f"⚠️  Skipping: {v} (not found)")

    if not valid_videos:
        print("❌ No valid video files provided.")
        sys.exit(1)

    # Check ffmpeg
    if not ensure_ffmpeg():
        print("❌ ffmpeg not found! Please install ffmpeg.")
        sys.exit(1)

    # Header
    print("\n" + "═" * 60)
    print("  🚀 FULL VIDEO PIPELINE — Raw to Reel")
    print("═" * 60)
    print(f"  📁 Project:     {project_dir}")
    print(f"  🎬 Videos:      {len(valid_videos)}")
    print(f"  🎙️  Whisper:     {args.model}")
    print(f"  🔉 Denoise:     {'ON' if not args.no_denoise else 'OFF'}")
    print(f"  🧠 Filter:      {'ON' if not args.no_filter else 'OFF'}")
    print(f"  🏆 Master LLM:  {'ON' if not args.no_master else 'OFF'}")
    print(f"  💛 Subtitles:   {'ON' if not args.no_subtitles else 'OFF'}")
    for i, v in enumerate(valid_videos, 1):
        print(f"  [{i}] {v.name}")
    print("═" * 60)

    start_time = datetime.now()

    # ── Process each video (stages 1-9) ──
    finalized = []
    for video in valid_videos:
        result = run_pipeline(video, project_dir, args)
        if result:
            finalized.append(result)

    print(f"\n{'='*60}")
    print(f"  📦 {len(finalized)}/{len(valid_videos)} videos finalized")
    print(f"{'='*60}")

    # ── Stage 10: Master Selection ──
    master_result = None
    if not args.no_master and len(finalized) >= 1:
        print(f"\n{'='*60}")
        print(f"  🏆 STAGE 10: MASTER LLM SELECTION")
        print(f"{'='*60}")
        master_result = stage_master_select(project_dir)

    # ── Stage 11: Burn Subtitles + Move to Reel ──
    reel_file = None
    if master_result:
        burn = not args.no_subtitles
        stage_label = "BURN SUBTITLES + MOVE TO REEL" if burn else "MOVE TO REEL"
        print(f"\n{'='*60}")
        print(f"  🎯 STAGE 11: {stage_label}")
        print(f"{'='*60}")
        reel_file = stage_move_to_reel(master_result, project_dir, burn_subs=burn)

    # ── Final Summary ──
    elapsed = (datetime.now() - start_time).total_seconds()

    print(f"\n{'═'*60}")
    print(f"  🎉 PIPELINE COMPLETE!")
    print(f"{'═'*60}")
    print(f"  ⏱️  Time:        {elapsed:.1f}s")
    print(f"  📥 Inbox:       {project_dir / INBOX_DIR}")
    print(f"  📝 Transcripts: {project_dir / TRANSCRIBES_DIR}")
    print(f"  ✂️  Processed:   {project_dir / PROCESSED_DIR}")
    print(f"  📦 Finalized:   {project_dir / FINALIZE_DIR}")
    if reel_file:
        print(f"  🎯 REEL:        {reel_file}")
    else:
        print(f"  🎯 Reel:        (no reel generated)")
    print(f"{'═'*60}\n")


if __name__ == "__main__":
    main()
