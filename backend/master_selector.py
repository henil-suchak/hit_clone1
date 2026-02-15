"""
Master Video Selector — LLM-Powered Best Pick for Marketing
=============================================================
Reads 5-7 (or more) finalized video metadata (.meta.json) from the
finalize folder, feeds all transcriptions + metadata as context to
Groq's llama-3.3-70b-versatile, and returns a detailed ranking of
which video is best for marketing, branding, or social media use.

Usage:
  python master_selector.py                          # auto-scan finalize/ folder
  python master_selector.py --folder finalize        # custom folder
  python master_selector.py --top 3                  # show top 3 picks
  python master_selector.py --output results.json    # save results to file

Requirements:
  pip install groq python-dotenv
"""

import os
import sys
import json
import argparse
from pathlib import Path
from datetime import datetime
from dotenv import load_dotenv


# ── Load environment ─────────────────────────────────────────────────────
env_path = Path(__file__).parent / ".env"
load_dotenv(env_path)


# ── Master System Prompt ─────────────────────────────────────────────────
MASTER_SYSTEM_PROMPT = """
You are an elite Marketing Content Strategist AI with deep expertise in:
- Video marketing for social media (Instagram Reels, YouTube Shorts, TikTok)
- Brand storytelling and emotional engagement
- Consumer psychology and persuasion frameworks
- Content virality factors (hook, pacing, clarity, CTA)
- Testimonial and UGC (User-Generated Content) evaluation

═══════════════════════════════════════════════════════════
CONTEXT
═══════════════════════════════════════════════════════════

You will receive metadata and transcriptions from multiple finalized videos.
Each video entry includes:
  - video_id: unique identifier (filename)
  - duration: length in seconds
  - transcription_text: the full spoken content
  - intent_analysis: (if available) prior intent scoring
  - processing_info: silence trimmed, noise cleaned, etc.

Your job is to deeply analyze EVERY video and rank them for marketing effectiveness.

═══════════════════════════════════════════════════════════
EVALUATION CRITERIA  (score each 0-100)
═══════════════════════════════════════════════════════════

1. HOOK STRENGTH (0-100)
   - Does the first sentence grab attention in under 3 seconds?
   - Would a viewer stop scrolling for this?
   - Is there curiosity, urgency, or surprise?

2. MESSAGE CLARITY (0-100)
   - Is the core message immediately understandable?
   - Is there a single clear takeaway?
   - No rambling, confusion, or contradictions?

3. EMOTIONAL IMPACT (0-100)
   - Does the content evoke emotion (excitement, trust, delight, curiosity)?
   - Is the speaker passionate, authentic, genuine?
   - Would this create an emotional connection with viewers?

4. MARKETING VALUE (0-100)
   - Does this work as a testimonial, product showcase, or brand story?
   - Is there implicit or explicit purchase motivation?
   - Could this drive conversions, shares, or brand awareness?

5. STORYLINE QUALITY (0-100)
   - Is there a clear beginning, middle, end?
   - Does the narrative flow logically?
   - Is the pacing appropriate (not too rushed, not too slow)?

6. AUTHENTICITY (0-100)
   - Does the speaker sound natural and genuine?
   - Is this believable as real user-generated content?
   - No scripted/robotic feel?

7. SHAREABILITY (0-100)
   - Would someone share this on social media?
   - Is it relatable, useful, entertaining, or surprising?
   - Does it have viral potential?

8. PRODUCTION QUALITY INDICATORS (0-100)
   - Based on metadata: proper duration, audio present, noise cleaned?
   - Is the length optimal for social media (15-60s ideal)?
   - Was processing applied (silence trimmed, denoised)?

═══════════════════════════════════════════════════════════
SCORING FORMULA
═══════════════════════════════════════════════════════════

Calculate a weighted MASTER SCORE for each video:

  master_score = (
      hook_strength     × 0.20 +
      message_clarity   × 0.15 +
      emotional_impact  × 0.15 +
      marketing_value   × 0.20 +
      storyline_quality × 0.10 +
      authenticity      × 0.10 +
      shareability      × 0.05 +
      production_quality× 0.05
  )

═══════════════════════════════════════════════════════════
OUTPUT RULES (STRICT)
═══════════════════════════════════════════════════════════

1. Return ONLY valid JSON — no markdown, no explanation outside JSON
2. Rankings must be sorted by master_score descending (best first)
3. Include ALL videos in the ranking, not just the winner
4. Provide actionable marketing recommendations for the #1 pick
5. Suggest specific platforms for the top video (Instagram, TikTok, YouTube, LinkedIn)

═══════════════════════════════════════════════════════════
OUTPUT FORMAT
═══════════════════════════════════════════════════════════

{
  "analysis_timestamp": "ISO timestamp",
  "total_videos_analyzed": number,
  "best_video": "video_id of the #1 pick",
  "best_video_summary": "2-3 sentence summary of WHY this video is the best choice",
  "recommended_platforms": ["platform1", "platform2"],
  "marketing_recommendations": [
    "specific recommendation 1",
    "specific recommendation 2",
    "specific recommendation 3"
  ],
  "rankings": [
    {
      "rank": 1,
      "video_id": "filename",
      "master_score": number (0-100, 2 decimal places),
      "scores": {
        "hook_strength": number,
        "message_clarity": number,
        "emotional_impact": number,
        "marketing_value": number,
        "storyline_quality": number,
        "authenticity": number,
        "shareability": number,
        "production_quality": number
      },
      "strengths": ["strength1", "strength2"],
      "weaknesses": ["weakness1"],
      "best_use_case": "e.g. Instagram Reel testimonial",
      "one_line_verdict": "short punchy verdict"
    }
  ]
}

═══════════════════════════════════════════════════════════
IMPORTANT NOTES
═══════════════════════════════════════════════════════════

- Be ruthlessly honest. Do NOT inflate scores.
- If all videos are mediocre, say so. Don't fake enthusiasm.
- If a video has NO useful marketing content, score it below 30.
- Consider the COMBINATION of factors, not just individual scores.
- A short, punchy, emotionally engaging video beats a long, boring one.
- Authenticity matters more than polish for UGC/testimonial content.
- The best marketing video is the one that makes someone ACT (buy, share, follow).
"""


def load_video_metadata(folder_path):
    """
    Load all .meta.json files from the finalize folder.
    Returns a list of dicts with video_id + metadata.
    """
    folder = Path(folder_path)
    if not folder.exists():
        print(f"❌ Folder not found: {folder}")
        sys.exit(1)

    meta_files = sorted(folder.glob("*.meta.json"))

    if not meta_files:
        print(f"❌ No .meta.json files found in: {folder}")
        sys.exit(1)

    videos = []
    for meta_file in meta_files:
        try:
            with open(meta_file, "r", encoding="utf-8") as f:
                data = json.load(f)

            # Extract the video filename (remove .meta.json suffix)
            video_id = meta_file.name.replace(".meta.json", "")

            video_entry = {
                "video_id": video_id,
                "duration": data.get("duration"),
                "size_mb": data.get("size_mb"),
                "finalized_at": data.get("finalized_at"),
                "audio": data.get("audio", {}),
                "processing": data.get("processing", {}),
                "intent_analysis": data.get("intent_analysis"),
                "transcription_text": "",
            }

            # Get transcription text
            trans = data.get("transcription", {})
            if trans:
                video_entry["transcription_text"] = trans.get("text", "").strip()
                video_entry["segment_count"] = len(trans.get("segments", []))

            videos.append(video_entry)

        except Exception as e:
            print(f"⚠️  Skipping {meta_file.name}: {e}")

    return videos


def build_user_prompt(videos):
    """
    Build the user message containing all video data for the LLM.
    """
    lines = []
    lines.append(f"I have {len(videos)} finalized videos. Analyze each one and rank them for marketing effectiveness.\n")
    lines.append("=" * 60)

    for i, v in enumerate(videos, 1):
        lines.append(f"\n{'─' * 60}")
        lines.append(f"VIDEO {i}: {v['video_id']}")
        lines.append(f"{'─' * 60}")
        lines.append(f"Duration:       {v.get('duration', 'unknown')}s")
        lines.append(f"Size:           {v.get('size_mb', '?')} MB")
        lines.append(f"Finalized:      {v.get('finalized_at', '?')}")
        lines.append(f"Segments:       {v.get('segment_count', '?')}")

        # Audio info
        audio = v.get("audio", {})
        if audio.get("has_audio"):
            lines.append(f"Audio:          ✅ {audio.get('codec', '?')} | {audio.get('sample_rate', '?')}Hz | {audio.get('channels', '?')}ch")
        else:
            lines.append(f"Audio:          ❌ No audio")

        # Processing info
        proc = v.get("processing", {})
        if proc:
            lines.append(f"Silence trim:   {'✅' if proc.get('silence_trimmed') else '❌'}")
            lines.append(f"Noise cleaned:  {'✅' if proc.get('noise_cleaned') else '❌'}")

        # Intent analysis (if present)
        intent = v.get("intent_analysis")
        if intent:
            lines.append(f"Prior Intent:   {intent.get('primary_intent', '?')} (score: {intent.get('intent_score', '?')}, storyline: {intent.get('storyline_score', '?')})")
            lines.append(f"Justification:  {intent.get('justification', '')}")

        # Transcription
        text = v.get("transcription_text", "")
        if text:
            lines.append(f"\nTRANSCRIPTION:")
            lines.append(f'"{text}"')
        else:
            lines.append(f"\nTRANSCRIPTION: [No transcription available]")

    lines.append(f"\n{'=' * 60}")
    lines.append(f"\nNow analyze all {len(videos)} videos and return the JSON ranking.")

    return "\n".join(lines)


def run_master_analysis(videos):
    """
    Send all video data to Groq LLM and get the marketing ranking.
    """
    groq_key = os.getenv("GROQ_API_KEY")
    if not groq_key or groq_key == "your_groq_api_key_here":
        print("❌ GROQ_API_KEY not set in backend/.env")
        sys.exit(1)

    try:
        from groq import Groq
    except ImportError:
        print("❌ groq package not installed. Run: pip install groq")
        sys.exit(1)

    user_prompt = build_user_prompt(videos)

    print(f"\n🧠 Sending {len(videos)} videos to Master LLM for analysis...")
    print(f"   Model: llama-3.3-70b-versatile")
    print(f"   Prompt size: ~{len(user_prompt)} chars")

    client = Groq(api_key=groq_key)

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

        # Clean markdown fences if present
        raw = raw.replace("```json", "").replace("```", "").strip()

        result = json.loads(raw)
        return result

    except json.JSONDecodeError:
        print(f"\n❌ LLM returned invalid JSON:")
        print(raw[:500])
        return None
    except Exception as e:
        print(f"\n❌ Groq API error: {e}")
        return None


def print_results(result, top_n=None):
    """
    Pretty-print the master analysis results.
    """
    if not result:
        return

    rankings = result.get("rankings", [])
    if top_n:
        rankings = rankings[:top_n]

    total = result.get("total_videos_analyzed", len(rankings))
    best = result.get("best_video", "?")
    summary = result.get("best_video_summary", "")
    platforms = result.get("recommended_platforms", [])
    recommendations = result.get("marketing_recommendations", [])

    print("\n" + "═" * 60)
    print("🏆 MASTER VIDEO SELECTOR — RESULTS")
    print("═" * 60)
    print(f"\n📊 Videos Analyzed: {total}")
    print(f"🥇 Best Video:     {best}")
    print(f"📝 Why:            {summary}")

    if platforms:
        print(f"📱 Best Platforms:  {', '.join(platforms)}")

    if recommendations:
        print(f"\n💡 MARKETING RECOMMENDATIONS:")
        for i, rec in enumerate(recommendations, 1):
            print(f"   {i}. {rec}")

    print(f"\n{'─' * 60}")
    print(f"📊 FULL RANKING")
    print(f"{'─' * 60}")

    for entry in rankings:
        rank = entry.get("rank", "?")
        vid = entry.get("video_id", "?")
        score = entry.get("master_score", 0)
        scores = entry.get("scores", {})
        strengths = entry.get("strengths", [])
        weaknesses = entry.get("weaknesses", [])
        use_case = entry.get("best_use_case", "")
        verdict = entry.get("one_line_verdict", "")

        # Medal emoji
        medal = {1: "🥇", 2: "🥈", 3: "🥉"}.get(rank, f"#{rank}")

        # Score bar
        bar_len = int(score / 2)
        bar = "█" * bar_len + "░" * (50 - bar_len)

        print(f"\n   {medal}  {vid}")
        print(f"      Master Score: {score:.1f}/100  |{bar}|")

        # Individual scores
        if scores:
            print(f"      ┌─────────────────────────────────────────┐")
            print(f"      │ Hook:     {scores.get('hook_strength', 0):>3}  │ Message:  {scores.get('message_clarity', 0):>3}  │")
            print(f"      │ Emotion:  {scores.get('emotional_impact', 0):>3}  │ Market:   {scores.get('marketing_value', 0):>3}  │")
            print(f"      │ Story:    {scores.get('storyline_quality', 0):>3}  │ Authent:  {scores.get('authenticity', 0):>3}  │")
            print(f"      │ Share:    {scores.get('shareability', 0):>3}  │ Prod:     {scores.get('production_quality', 0):>3}  │")
            print(f"      └─────────────────────────────────────────┘")

        if strengths:
            print(f"      ✅ Strengths: {', '.join(strengths)}")
        if weaknesses:
            print(f"      ⚠️  Weaknesses: {', '.join(weaknesses)}")
        if use_case:
            print(f"      🎯 Best for: {use_case}")
        if verdict:
            print(f"      💬 Verdict: \"{verdict}\"")

    print(f"\n{'═' * 60}")


def main():
    parser = argparse.ArgumentParser(
        description="Master Video Selector — LLM-powered marketing pick from finalized videos"
    )
    parser.add_argument("--folder", default=None,
                        help="Folder containing .meta.json files (default: finalize/)")
    parser.add_argument("--top", type=int, default=None,
                        help="Show only top N results")
    parser.add_argument("--output", default=None,
                        help="Save results JSON to this file")

    args = parser.parse_args()

    # Default folder: finalize/ relative to project root
    if args.folder:
        folder = Path(args.folder)
    else:
        # Try finalize/ from script location, then from cwd
        script_dir = Path(__file__).parent.parent
        folder = script_dir / "finalize"
        if not folder.exists():
            folder = Path.cwd() / "finalize"

    print("═" * 60)
    print("🧠 MASTER VIDEO SELECTOR")
    print("═" * 60)
    print(f"📁 Scanning: {folder}")

    # Load all video metadata
    videos = load_video_metadata(folder)
    print(f"📹 Found {len(videos)} finalized videos")

    # Show brief list
    for i, v in enumerate(videos, 1):
        text_preview = v.get("transcription_text", "")[:50]
        duration = v.get("duration", 0)
        print(f"   [{i}] {v['video_id']} ({duration:.1f}s) — \"{text_preview}...\"")

    # Run master analysis
    result = run_master_analysis(videos)

    if not result:
        print("\n❌ Analysis failed. Check your GROQ_API_KEY and try again.")
        sys.exit(1)

    # Print results
    print_results(result, top_n=args.top)

    # Save results
    output_path = args.output
    if not output_path:
        output_path = folder / "master_selection.json"

    result["analyzed_at"] = datetime.now().isoformat()
    result["source_folder"] = str(folder.absolute())

    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(result, f, indent=2, ensure_ascii=False)
    print(f"\n💾 Results saved: {output_path}")


if __name__ == "__main__":
    main()
