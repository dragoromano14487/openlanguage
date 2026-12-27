# Palabras: languages for kids, from A1 into A2 (Android 8 → 16)

A colourful learning game for Spanish-speaking children (and curious adults) with
**French, Italian, Portuguese (Brazil), Russian and Arabic**. Everything in the game
works offline: no ads, no accounts, no tracking.

**Kami**, a chameleon who changes colour with each language, leads the way:

- **A path of 20 units** (10 at A1, 10 at A2) and more than 100 short lessons per language,
  plus an alphabet unit for Russian and Arabic
- **444 everyday words** in 21 themes, **about 100 function words** per language taken from the
  five guides, **121 sentences** and **4 short stories** with questions
- Ten kinds of exercise: pictures, listening, meanings, pairs, spelling, fill the gap,
  build the sentence, letters, stories
- **Arabic and Russian always show how to say them**, written the Spanish way
  (كِتَاب → `ki-táab`), with a key to the symbols in Settings
- Mistakes come back at the end of the lesson, then spaced repetition (1, 2, 4, 8, 16 days),
  stars, streak, and an album of learned words
- No lives and no lock-outs: a child can always keep trying
- A challenge at the end of each unit, which also lets you skip ahead

The course covers A1 vocabulary and grammar words and starts A2. It trains reading, listening
and vocabulary; free conversation and writing need a person to practise with.

**Grown-ups' area** (behind a multiplication): dictionary of the guides, grammar lessons,
vocabulary by theme, 60-second game and translator. Only the translator uses the internet.

### Recording the voices

Actions → **🔊 Record voices** → *Run workflow*. It records only the clips that are missing and puts them on the
`voices-audio` branch; open a pull request from it to `main`. On a computer: `pip install edge-tts`, install
ffmpeg, then `python3 tools/build_voices.py`. Until a clip exists, the app uses the phone's own voice.

The recordings come from the free, unofficial service behind Edge's *Read aloud* (through the open-source
[edge-tts](https://github.com/rany2/edge-tts)), so it can change or refuse requests. Check Microsoft's terms
before selling the app.

### Changing the course

The content lives in plain text in `tools/kids/` (one line per word or sentence, `|` between
languages). After editing: `python3 tools/build_kids_course.py`, which also checks that each function
word is in the guides. `python3 tools/test_kids.py` plays every lesson in every language
and checks that the voices cover everything the game says. Then record the voices again.

Translation is **free and needs no API key**: with internet it uses Google Translate's public
endpoint; without internet, **Google ML Kit** on the phone. Each language pack (~30 MB)
downloads once (manage them in Settings); after that your text never leaves the phone.

- minSdk 26 (Android 8.0), targetSdk/compileSdk 36 (Android 16)
- Kotlin 2.1.21, AGP 8.10.1, Gradle 8.11.1, JDK 17, no Compose, 7 small AndroidX deps
- Every word, example and sentence is recorded with Microsoft Edge's neural voices and bundled, so listening
  works offline on any phone; other text (the translator) uses the phone's own text-to-speech
- Select text in any app → **Translate with Palabras**

## 1. Get the APK (no computer needed)

1. Create a new GitHub repo and upload **everything in this folder**, including
   the hidden `.github/` and `.semgrep/` folders and `gradle/wrapper/gradle-wrapper.jar`.
2. Pushing to `main` runs **📦 Build APK** automatically (or run it from the
   Actions tab → *Run workflow*).
3. Open the finished run → **Artifacts** → `palabras-apk-N` → unzip →
   install `Palabras-debug.apk` (allow "install unknown apps").

## 2. Signed release builds (optional, recommended)

1. Actions → **🔑 Generate release keystore** → Run workflow → type `GENERATE`.
2. Download its artifact, create the 4 repository secrets listed in
   `secrets-to-save.txt` (`RELEASE_KEYSTORE_BASE64`, `RELEASE_KEYSTORE_PASSWORD`,
   `RELEASE_KEY_ALIAS`, `RELEASE_KEY_PASSWORD`), keep an offline backup, then
   **delete the artifact and the run**.
3. From now on **📦 Build APK** also outputs a signed, minified
   `Palabras-release.apk`, and pushing a tag `v1.0.0` runs **🚀 Signed release**,
   which publishes `Palabras-v1.0.0.apk` + checksums on a GitHub Release.

## 3. Optional: Google Cloud API key

Not needed. If you have a Cloud Translation API key, paste it in
Settings and the app uses it instead of the offline packs. Restrict the key to
the Cloud Translation API and to this app's package name + SHA-1 (shown in Settings).

## Security measures

App: HTTPS only and system CAs only (`network_security_config.xml`), no
backups or device transfer, API key encrypted with AES-256-GCM in the Android
Keystore and sent in a header (never in the URL), `X-Android-Package` /
`X-Android-Cert` headers so the key can be locked to the app, only the INTERNET
permission, R8 minification and debug logs stripped in release, no analytics
or third-party SDKs.

CI (same approach as the reference repo): every action pinned to a commit SHA,
read-only default token with per-job permissions, `persist-credentials: false`,
Gradle wrapper validation, no `${{ }}` interpolation of user input inside
scripts, signing secrets only in env vars, keystore deleted after use, no
Gradle cache for release builds, APKs checked with `apksigner` + `aapt`
(package id, minSdk 26, targetSdk 36, not debuggable), SHA-256 checksums.
Scanners: CodeQL (Kotlin + workflows), detekt, Semgrep (+ project rules in
`.semgrep/`), mobsfscan, gitleaks (full history), OSV-Scanner, dependency
review on PRs, Dependabot with a 14-day cooldown.

Optional hardening: add `distributionSha256Sum=` (from
https://gradle.org/release-checksums/) to `gradle/wrapper/gradle-wrapper.properties`.
