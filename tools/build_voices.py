#!/usr/bin/env python3
"""Records every word, example and sentence of the app with Microsoft Edge's free neural voices.

The clips are bundled with the app, so listening works offline and on phones that have no
Arabic, Russian... voice installed. Clips that already exist are skipped: after a network
error, or after changing the course, just run it again.

Needs: pip install edge-tts, and ffmpeg
Run:   python3 tools/build_voices.py            (add ar, ru... for only those languages)
       python3 tools/build_voices.py --check    (only lists what is missing)
"""
import argparse, asyncio, hashlib, json, pathlib, re, subprocess, sys

ASSETS = pathlib.Path(__file__).resolve().parent.parent / "app/src/main/assets"
VOICES = {
    "fr": "fr-FR-DeniseNeural",
    "it": "it-IT-ElsaNeural",
    "pt": "pt-BR-FranciscaNeural",
    "ru": "ru-RU-SvetlanaNeural",
    "ar": "ar-SA-ZariyahNeural",
}
RATE = "-10%"  # a little slower than normal speech, for learners
AT_ONCE = 4
TRIES = 4
MIN_SECONDS = 0.08  # anything shorter is silence, not a word
COMPLETE = "complete"  # marker file: Speaker.hasVoice() looks for it

# One-letter Arabic particles are written with a stretched line; say them with their vowel.
PARTICLES = {"بـ": "بِ", "لـ": "لِ", "كـ": "كَ", "سـ": "سَ"}


def key(text):
    """File name of a clip. Must match VoiceClips.kt."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]


def spoken(text):
    """What the voice should say: 'me (m')' -> 'me', 'ou / ou bien' -> 'ou, ou bien'."""
    s = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", text)
    s = re.sub(r"\+[^/]*", " ", s)              # "antes de + inf."
    s = re.sub(r",\s*-\w+", "", s)              # "quanto, -a, -i, -e?"
    s = re.sub(r"(?<!\S)-(?=\w)", "", s)        # "-ся"
    s = " ".join(PARTICLES.get(w, w) for w in s.split()).replace("ـ", "")
    s = re.sub(r"…(?=\s*[?!.])", "", s)         # "Знаешь ли ты…?"
    s = re.sub(r"\s*[…/]\s*", ", ", s)
    s = re.sub(r"\s+", " ", s)
    s = re.sub(r"\s+([,.])", r"\1", s)
    s = re.sub(r"([,?!.;:])(?:\s*,)+", r"\1", s)
    s = s.strip(" ,")
    return s.replace(",", "،") if re.search("[\u0621-\u064a]", s) else s


def texts(lang):
    """Everything the app can ask to hear in one language, exactly as it asks for it."""
    load = lambda p: json.loads((ASSETS / p).read_text("utf-8"))
    out = []
    for e in load(f"dict/{lang}.json")["entries"]:
        out += [e["w"], e.get("ex")]
    out += [w[0] for w in load(f"vocab/{lang}.json").values()]
    js = (ASSETS / "kids/data.js").read_text("utf-8")
    course = json.loads(js[js.index("{"):].rstrip().rstrip(";"))["langs"][lang]
    game = [w[0] for w in course["w"]] + [f[2] for f in course["f"]]
    for s in course["s"]:
        game += [s[0]] + [tile[0] for tile in s[2]]
    game += [line[0] for story in course["st"] for line in story]
    game += [a[3] for a in course.get("a", [])]
    out += [t.replace("ـ", "") for t in game]  # app.js say() drops the stretched line too
    return sorted({t.strip() for t in out if t and spoken(t)})


def shorten(mp3):
    """Cuts the silence at both ends and stores it small (Ogg Opus, Android 5+)."""
    cut = "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05"
    ff = ["ffmpeg", "-v", "error", "-nostdin"]
    pcm = subprocess.run(
        ff + ["-i", "pipe:0", "-af", f"{cut},areverse,{cut},areverse", "-f", "s16le", "-ac", "1", "-ar", "24000", "pipe:1"],
        input=mp3, capture_output=True, check=True).stdout
    if len(pcm) < MIN_SECONDS * 48000:
        raise ValueError("the clip is silent")
    return subprocess.run(
        ff + ["-f", "s16le", "-ac", "1", "-ar", "24000", "-i", "pipe:0", "-c:a", "libopus", "-b:a", "24k",
              "-application", "voip", "-fflags", "+bitexact", "-f", "ogg", "pipe:1"],
        input=pcm, capture_output=True, check=True).stdout


async def record(text, voice):
    import edge_tts
    mp3 = b""
    async for chunk in edge_tts.Communicate(spoken(text), voice, rate=RATE).stream():
        if chunk["type"] == "audio":
            mp3 += chunk["data"]
    return await asyncio.to_thread(shorten, mp3)


async def build(lang, todo, folder):
    gate, done, failed = asyncio.Semaphore(AT_ONCE), 0, []

    async def one(text):
        nonlocal done
        async with gate:
            if len(failed) >= 20:  # blocked or offline: stop asking
                failed.append((text, "skipped"))
                return
            for attempt in range(TRIES):
                try:
                    clip = await record(text, VOICES[lang])
                    break
                except Exception as e:  # network, rate limit, bad audio: try again
                    if attempt == TRIES - 1:
                        failed.append((text, f"{type(e).__name__}: {e}"))
                        return
                    await asyncio.sleep(2 ** attempt)
            tmp = folder / f"{key(text)}.tmp"
            tmp.write_bytes(clip)
            tmp.replace(folder / f"{key(text)}.ogg")
            done += 1
            if done % 100 == 0:
                print(f"  {lang}: {done}/{len(todo)}", flush=True)

    await asyncio.gather(*(one(t) for t in todo))
    return failed


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("langs", nargs="*", metavar="lang", help=" ".join(VOICES))
    ap.add_argument("--check", action="store_true", help="only list what is missing")
    args = ap.parse_args()
    if set(args.langs) - set(VOICES):
        ap.error("languages: " + " ".join(VOICES))
    incomplete = False
    for lang in args.langs or VOICES:
        folder = ASSETS / "voices" / lang
        wanted = {key(t): t for t in texts(lang)}
        have = {p.stem for p in folder.glob("*.ogg")}
        todo = [t for k, t in wanted.items() if k not in have]
        print(f"{lang}: {len(wanted)} clips, {len(todo)} missing", flush=True)
        if args.check:
            incomplete |= bool(todo)
            continue
        folder.mkdir(parents=True, exist_ok=True)
        for old in have - set(wanted):  # texts no longer in the app
            (folder / f"{old}.ogg").unlink()
        failed = asyncio.run(build(lang, todo, folder)) if todo else []
        for text, why in failed[:5]:
            print(f"  FAILED {text!r}: {why}")
        if failed:
            incomplete = True
            (folder / COMPLETE).unlink(missing_ok=True)
        else:
            (folder / COMPLETE).write_text(f"{VOICES[lang]}\n", "utf-8")
    if incomplete:
        sys.exit("Some clips are missing. Run it again to finish them.")


if __name__ == "__main__":
    main()
