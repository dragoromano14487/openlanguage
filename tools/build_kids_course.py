#!/usr/bin/env python3
"""Builds the kids' course and the bundled vocabulary from tools/kids/*.txt.

Run from the repository root:  python3 tools/build_kids_course.py
Writes: app/src/main/assets/kids/data.js, assets/vocab/core.json, assets/vocab/<lang>.json
Fails if a line is malformed or a functional word is not in the guides' dictionary.
"""
import json, pathlib, re, sys, unicodedata

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, ASSETS = ROOT / "tools/kids", ROOT / "app/src/main/assets"
LANGS = ["fr", "it", "pt", "ru", "ar"]
STRESS = "\u0301"

# Forms the guides give in their tables and examples rather than as headwords.
FROM_TABLES = {
    "fr": "je|beaucoup|un peu|trop|assez|peux|veux|il faut|avec moi|avec toi",
    "it": "questa|un po'|posso|voglio|devo|con me|con te",
    "pt": "esta|um pouco|posso|quero|tenho que",
    "ru": "моя|твой|у меня есть|что-то|хуже|могу|хочу|кто-то|со мной|с тобой",
    "ar": "أفضل|مثل|أريد|معك",
}

UNITS = [  # title, emoji, level, vocabulary themes, (part, parts) of the theme
    ("¡Hola!", "👋", "A1", ["1."], None), ("Mi familia", "👨‍👩‍👧‍👦", "A1", ["5."], None),
    ("Números y colores", "🎨", "A1", ["3.", "15."], None), ("Animales", "🦁", "A1", ["14."], None),
    ("¡A comer!", "🍎", "A1", ["8."], None), ("Mi cuerpo", "✋", "A1", ["6.", "7."], None),
    ("Mi casa", "🏠", "A1", ["9."], None), ("La ropa", "👕", "A1", ["10."], None),
    ("La escuela", "🎒", "A1", ["18."], None), ("Mi ciudad", "🏙️", "A1", ["11."], None),
    ("El calendario", "📅", "A2", ["4."], None), ("La naturaleza", "🌳", "A2", ["13."], None),
    ("De viaje", "🚀", "A2", ["12."], None), ("¿Cómo es?", "🔎", "A2", ["16."], None),
    ("¡En acción!", "🏃", "A2", ["17."], (0, 2)), ("Más acciones", "🎤", "A2", ["17."], (1, 2)),
    ("A jugar", "⚽", "A2", ["20."], None), ("Lo que siento", "💖", "A2", ["19."], None),
    ("Me entienden", "💬", "A2", ["2."], None), ("Cuentos", "🏰", "A2", ["21."], None),
]

def rows(name, n):
    out = []
    for i, line in enumerate((SRC / name).read_text("utf-8").splitlines(), 1):
        if not line.strip():
            continue
        p = line.split("|")
        if len(p) != n:
            sys.exit(f"{name}:{i}: expected {n} fields, got {len(p)}")
        out.append([x.strip() for x in p])
    return out

# ---------- reading aids, in the style of the guides ----------
CYR = dict(zip("абвгдзийклмнопрстуфхцчшщъыьэ",
               "a b v g d z i i k l m n o p r s t u f j ts ch sh sch  y  e".split(" ")))
CYR["ж"] = "zh"
ACUTE = dict(zip("aeiouy", "áéíóúý"))
ACUTE.update({k.upper(): v.upper() for k, v in list(ACUTE.items())})
G_AS_G = ("много", "немного", "дорого", "долго")

def read_ru(s):
    def word(m):
        w = m.group(0)
        plain = w.replace(STRESS, "").lower()
        if plain.startswith("что"):
            w = re.sub("^[Чч]", lambda c: "Ш" if c.group(0) == "Ч" else "ш", w)
        if plain not in G_AS_G and (re.search("[ое]го$", plain) or plain == "сегодня"):
            i = w.lower().rindex("г")
            w = w[:i] + "в" + w[i + 1:]
        out, prev = "", ""
        for i, ch in enumerate(w):
            if ch == STRESS:
                j = max(out.rfind(v) for v in "aeiouyAEIOUY")
                out = out[:j] + ACUTE[out[j]] + out[j + 1:]
                continue
            c = ch.lower()
            if c in "еёюя":
                soft = prev and prev not in "аеёиоуыэюяъь"
                r = {"е": "e" if soft else "ye", "ё": "ó" if prev in ("ж", "ч", "ш", "щ") else "yo", "ю": "iu" if soft else "yu", "я": "ia" if soft else "ya"}[c]
            else:
                r = CYR.get(c, ch)
            out += r[:1].upper() + r[1:] if ch.isupper() else r
            prev = c
        return re.sub("yi$", "y", out).replace("tsts", "ts")
    return re.sub(f"[А-Яа-яЁё{STRESS}]+", word, s)

AR = dict(zip("بتثجحخدذرزسشصضطظعغفقكلمنهويء",
              "b t th j ḥ kh d dh r z s sh ṣ ḍ ṭ ẓ ʿ gh f q k l m n h w y ʾ".split()))
AR.update({"أ": "ʾ", "إ": "ʾ", "ؤ": "ʾ", "ئ": "ʾ"})
F, D, K, SH, SK = "\u064e", "\u064f", "\u0650", "\u0651", "\u0652"
FN, DN, KN, DAG = "\u064b", "\u064c", "\u064d", "\u0670"
MARKS = {F, D, K, SH, SK, FN, DN, KN, DAG}
VOW = {F: "a", D: "u", K: "i", FN: "an", DN: "un", KN: "in"}

def read_ar_word(w):
    letters = []
    for ch in w:
        if ch in MARKS and letters:
            letters[-1][1].add(ch)
        else:
            letters.append((ch, set()))
    out, i, n = "", 0, len(letters)
    def vowel(m):
        return next((v for k, v in VOW.items() if k in m), "")
    while i < n:
        ch, m = letters[i]
        nxt = letters[i + 1] if i + 1 < n else None
        # the article, with sun-letter assimilation
        if ch == "ا" and not (m & set(VOW)) and nxt and nxt[0] == "ل" and nxt[1] <= {SK} and i + 2 < n \
                and (i == 0 or i == 1 and letters[0][0] in "وبفك"):
            sun = letters[i + 2]
            if out.endswith("a") or out.endswith("i"):
                pass
            else:
                out += "a"
            if SH in sun[1] and SK not in nxt[1]:
                out += AR[sun[0]] + "-" + AR[sun[0]] + vowel(sun[1])
                i += 3
                if i < n and vowel(sun[1]) == "a" and letters[i][0] in "اى" and not letters[i][1]:
                    out = out[:-1] + "ā"; i += 1
                continue
            out += "l-"
            i += 2
            continue
        if ch == "ا":
            if i == 0 and nxt and nxt[0] == "ل" and SH in nxt[1]:
                out += "a"
            elif m & set(VOW):
                out += vowel(m)
            elif out.endswith("an"):
                pass
            elif out.endswith("a"):
                out = out[:-1] + "ā"
        elif ch == "آ":
            out += "ā"
        elif ch == "ى":
            out = out[:-1] + "ā" if out.endswith("a") else out
        elif ch == "ة":
            out += ("h" if out.endswith("ā") else "" if out.endswith("a") else "a") + ("t" + vowel(m) if vowel(m) else "")
        elif ch == "و" and not m and out.endswith("u"):
            out = out[:-1] + "ū"
            if nxt and nxt[0] == "ا" and i + 2 == n:
                i += 1
        elif ch == "ي" and not m and out.endswith("i"):
            out = out[:-1] + "ī"
        elif ch in AR:
            c = AR[ch]
            if ch in "أإ" and (not out.strip("«") or out.endswith("-")):
                c = ""
            if c == "h" and out[-1:] in ("t", "s", "d", "k", "g"):
                out += "\u200c"  # t+h, not the sound "th"
            out += (c + c if SH in m else c) + ("ā" if DAG in m else vowel(m))
        else:
            out += {"؟": "?", "،": ","}.get(ch, ch)
        i += 1
    return out

def read_ar(s):
    t = " ".join(re.sub(r"iyy(?=\W*$)", "ī", re.sub(r"^(\W*)anā$", r"\1ana", read_ar_word(w).replace("ـ", "-"))) for w in s.split(" "))
    # "fī al-bayt" is said "fī l-bayt"
    return re.sub(r"(?<=[aiuāīū]) a((?:l|t|th|d|dh|r|z|s|sh|ṣ|ḍ|ṭ|ẓ|n)-)", r" \1", t)

SAY = {"ā": "aa", "ī": "ii", "ū": "uu", "kh": "j", "j": "dy", "ʿ": "‘", "ʾ": "'"}
TOKEN = re.compile("kh|sh|th|dh|gh|[aiuāīū]|[bcdfghjklmnqrstwyzḥṣḍṭẓʿʾ]")
TILDE = {"a": "á", "i": "í", "u": "ú"}

def syllables(word):
    """Arabic syllables start with one consonant: CV, CVV, CVC."""
    toks, out = TOKEN.findall(word), []
    for i, t in enumerate(toks):
        if t in "aiuāīū":
            onset = [out[-1].pop()] if out and len(out[-1]) > 1 and out[-1][-1] not in "aiuāīū" else []
            if out and out[-1] and not any(x in "aiuāīū" for x in out[-1]):
                onset = out.pop() + onset
            out.append(onset + [t])
        elif out:
            out[-1].append(t)
        else:
            out.append([t])
    return out

def say_ar(translit):
    """Spanish-style reading like the guide's: limādhā -> li-máa-dhaa, fī l-bayt -> fil-báit."""
    phrase = re.sub("([āīū]) (?=[^ aiuāīū-]{1,2}-)", lambda m: {"ā": "a", "ī": "i", "ū": "u"}[m[1]] + "~", translit)
    phrase = re.sub("([aiu]) (?=[^ aiuāīū-]{1,2}-)", r"\1~", phrase)
    def word(m):
        w = m.group(0)
        parts = [p for p in re.split("[-~]", w)]
        if "~" in w:  # glue the article's consonant to the word before
            i = w.index("~"); head = w[:i].split("-"); tail = w[i + 1:].split("-")
            parts = head[:-1] + [head[-1] + tail[0]] + tail[1:]
        done = []
        for k, part in enumerate(parts):
            syl = [x for x in syllables(part) if x]
            if not syl:
                continue
            last = k == len(parts) - 1
            weight = lambda x: sum(2 if t in "āīū" else 1 for t in x[next((i for i, t in enumerate(x) if t in "aiuāīū"), 0):])
            n = len(syl)
            hit = n - 1 if n == 1 or weight(syl[-1]) >= 3 else n - 2 if n == 2 or weight(syl[-2]) >= 2 else n - 3
            for i, x in enumerate(syl):
                txt = "".join(SAY.get(t, t) for t in x)
                txt = re.sub("ay$|ay(?=[^aiuy])", "ai", txt); txt = re.sub("aw$|aw(?=[^aiuw])", "au", txt)
                if last and i == hit and (n > 1 or len(done)):
                    txt = re.sub("[aiu]", lambda v: TILDE[v[0]], txt, count=1)
                done.append(txt)
        return "-".join(done)
    return re.sub("[^ ?!.,:;«»—]+", word, phrase)

def reading(lang, s):
    s = s.replace("[", "").replace("]", "")
    return read_ru(s) if lang == "ru" else say_ar(read_ar(s)) if lang == "ar" else ""

def sentence(lang, raw):
    """[text, reading, tiles, gap] - gap: [before, answer, after] with readings, or 0."""
    text = raw.replace("[", "").replace("]", "")
    tiles = [t for t in (x.strip(".,!?¿¡؟،:;«»") for x in clean(text).split()) if t]
    marks = [t.strip(".,!?¿¡؟،:;«»") for t in text.split()]
    out = [clean(text), reading(lang, text), [[t, reading(lang, m)] for t, m in zip(tiles, [m for m in marks if m])], 0]
    m = re.match(r"(.*?)\[(.+?)\](.*)$", raw)
    if m:
        a, g, z = m.group(1), m.group(2), m.group(3).replace("[", "").replace("]", "")
        out[3] = [clean(a), clean(g), clean(z), reading(lang, a), reading(lang, g), reading(lang, z)]
    return out

def clean(s):
    return s.replace(STRESS, "")

def fold(s):
    s = unicodedata.normalize("NFD", s.replace("ٱ", "ا"))
    s = "".join(c for c in s if unicodedata.category(c) != "Mn" and c not in "ـ")
    return re.sub(r"[?؟!.,،’]", "", s).lower().strip()

def main():
    core = json.loads((ASSETS / "vocab/core.json").read_text("utf-8"))[:399]
    words = rows("words1.txt", 7) + rows("words2.txt", 7)
    assert len(words) == len(core) == 399
    for c, w in zip(core, words):
        if c["es"] != w[0]:
            sys.exit(f"word list out of step: {c['es']} / {w[0]}")
    for cat, en, es, emoji, *t in rows("words_new.txt", 9):
        core.append({"c": cat, "es": es, "en": en})
        words.append([es, emoji, *t])
    (ASSETS / "vocab/core.json").write_text(json.dumps(core, ensure_ascii=False, separators=(",", ":")), "utf-8")

    func, sents, tips = rows("function.txt", 7), rows("sentences.txt", 7), rows("tips.txt", 3)
    stories, cur = [], None
    for line in (SRC / "stories.txt").read_text("utf-8").splitlines():
        if line.startswith("#"):
            u, t, e = line[1:].split("|")
            cur = {"u": int(u) - 1, "t": t, "e": e, "l": [], "q": []}
            stories.append(cur)
        elif line.startswith("?"):
            q, *o = line[1:].split("|")
            cur["q"].append([q, o])
        elif line:
            p = line.split("|")
            assert len(p) == 7, line
            cur["l"].append(p)

    missing, out = [], {}
    for li, lang in enumerate(LANGS):
        d = json.loads((ASSETS / f"dict/{lang}.json").read_text("utf-8"))["entries"]
        known = {fold(p) for e in d for p in [e["w"], *re.split(r"\s*[/,…]\s*|\s+o\s+", e["w"])]}
        known |= {fold(w) for w in FROM_TABLES[lang].split("|")}
        col = li + 2
        vocab = {str(i): [clean(w[col]), f"{read_ar(w[col])}  [{reading(lang, w[col])}]" if lang == "ar" else reading(lang, w[col])] for i, w in enumerate(words)}
        (ASSETS / f"vocab/{lang}.json").write_text(json.dumps(vocab, ensure_ascii=False, separators=(",", ":")), "utf-8")
        fw = []
        for r in func:
            cell, es = r[col], r[1]
            if cell == "-":
                continue
            if "~" in cell:
                cell, es = cell.split("~")
            if fold(clean(cell)) not in known:
                missing.append(f"{lang}:{cell}")
            fw.append([int(r[0]) - 1, es, clean(cell), reading(lang, cell)])
        out[lang] = {
            "w": [[clean(w[col]), reading(lang, w[col])] if lang in ("ru", "ar") else [w[col]] for w in words],
            "f": fw,
            "s": [sentence(lang, r[col]) for r in sents],
            "t": {str(int(u) - 1): t for l, u, t in tips if l == lang},
            "st": [[[clean(p[col]), reading(lang, p[col])] for p in s["l"]] for s in stories],
        }
    for lang in ("ru", "ar"):
        out[lang]["a"] = [[a, b, e, clean(w), reading(lang, w), es] for a, b, e, w, es in rows(f"alphabet_{lang}.txt", 5)]

    units = []
    for title, emoji, level, cats, part in UNITS:
        ids = [i for i, c in enumerate(core) if any(c["c"].startswith(x) for x in cats)]
        if part:
            k, n = part
            ids = ids[len(ids) * k // n: len(ids) * (k + 1) // n]
        units.append({"t": title, "e": emoji, "v": level, "w": ids})
    data = {
        "units": units, "words": [[w[0], w[1]] for w in words],
        "sents": [[int(r[0]) - 1, r[1]] for r in sents],
        "stories": [{"u": s["u"], "t": s["t"], "e": s["e"], "l": [[p[0], p[1]] for p in s["l"]], "q": s["q"]} for s in stories],
        "langs": out,
    }
    (ASSETS / "kids").mkdir(exist_ok=True)
    (ASSETS / "kids/data.js").write_text(
        "// Generated by tools/build_kids_course.py. Edit tools/kids/*.txt instead.\nwindow.COURSE="
        + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n", "utf-8")
    print("words", len(words), "sentences", len(sents), {l: len(out[l]["f"]) for l in LANGS})
    if missing:
        print("NOT IN GUIDES:", *missing, sep="\n  ")
        sys.exit(1)

if __name__ == "__main__":
    main()
