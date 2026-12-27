#!/usr/bin/env python3
"""Plays every lesson of the kids' game in every language, with right and wrong answers,
and checks that build_voices.py records everything the game says.

Needs: pip install playwright && playwright install chromium
Run:   python3 tools/test_kids.py
"""
import pathlib, sys
from playwright.sync_api import sync_playwright
from build_voices import texts

PAGE = (pathlib.Path(__file__).resolve().parent.parent / "app/src/main/assets/kids/index.html").as_uri()

# Stands in for the Android app: keeps what the game asks it to say.
NATIVE = """
window.SAID = new Set();
window.Native = {
  load: () => localStorage.getItem('kami'), save: j => localStorage.setItem('kami', j),
  say: t => { SAID.add(t); }, hasVoice: () => true, buzz: () => {}, openGrownups: () => {},
};
"""

PLAYER = r"""
({lang, wrongEvery, voice}) => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], bad = [], kinds = {};
  if (voice) window.speechSynthesis.getVoices = () => [];
  let lessons = 0, stepsDone = 0;
  const click = e => { if (!e) throw Error('nothing to click'); e.click(); };
  for (let guard = 0; guard < 400; guard++) {
    const now = $('.leaf.now');
    if (!now) break;
    click(now); lessons++;
    let n = 0;
    while (KAMI.G) {
      if (++n > 120) { bad.push(lang + ' endless lesson ' + KAMI.G.l.k); return {bad, lessons}; }
      const G = KAMI.G, q = G.q[G.i], x = q.x, wrong = wrongEvery && !q.again && n % wrongEvery === 0;
      stepsDone++;
      const at = `${lang} ${G.l.k} ${q.k} ${x ? x.id + ' ' + x.t : ''}`;
      try {
        if (/undefined|NaN|null/.test($('#app').innerText)) bad.push(at + ': broken text');
        if (document.documentElement.scrollWidth > innerWidth) bad.push(at + ': wider than the screen');
        if (q.k === 'new' || q.k === 'page') { if (lang === 'ar' && q.k === 'new' && !$('.rd')) bad.push(at + ': no pronunciation'); }
        else if (q.k === 'pairs') {
          if (q.list.length < 3) bad.push(at + ': too few pairs');
          const c = $$('[data-c]');
          q.list.forEach(p => {
            const side = o => c.filter((_, i) => i % 2 === o);
            const L = side(0).find(b => b.querySelector('.es').textContent === p.es), R = side(1).find(b => b.querySelector('.tx').textContent === p.t);
            click(L); click(R);
          });
        } else if (q.k === 'spell' || q.k === 'build') {
          const want = q.k === 'build' ? x.k.map(k => k[0]) : null, tiles = $$('.bank .tile');
          if (want && !wrong) want.forEach(w => click(tiles.find(t => !t.disabled && t.querySelector('.tx').textContent === w)));
          else if (!want && !wrong) {
            let word = x.t.toLowerCase(); const ls = tiles.map(t => t.querySelector('.tx').textContent);
            word = [...x.t].slice(-ls.length); word.forEach(ch => click(tiles.find(t => !t.disabled && t.querySelector('.tx').textContent === ch)));
          } else click(tiles[0]);
          click($('[data-check]'));
          if (!wrong && !$('.fb.ok')) bad.push(at + ': right answer refused');
        } else {
          const o = q.k === 'ask' ? q.o.map(v => v === q.a) : q.o.map(v => v.id === x.id);
          if (o.filter(Boolean).length !== 1 || o.length < 3) bad.push(at + ': options ' + o.length);
          const texts = $$('.opt').map(b => b.innerText); if (new Set(texts).size !== texts.length) bad.push(at + ': repeated options');
          click($$('.opt')[o.indexOf(!wrong)]);
          if (!!$('.fb.ok') === wrong) bad.push(at + ': wrong verdict');
        }
        kinds[q.k] = (kinds[q.k] || 0) + 1;
        click($('#foot [data-next]'));
      } catch (e) { bad.push(at + ': ' + e.message); KAMI.skip(); }
    }
    click($('[data-next]'));
  }
  const left = KAMI.path().flatMap(u => u.les).length - lessons;
  if (left) bad.push(lang + ': ' + left + ' lessons never opened');
  return {bad, lessons, stepsDone, kinds, album: Object.keys(JSON.parse(localStorage.getItem('kami')).srs[lang]).length};
}
"""

with sync_playwright() as p:
    b = p.chromium.launch()
    failed = False
    for lang in ("fr", "it", "pt", "ru", "ar"):
        for wrong_every, app in ((0, False), (4, False), (3, True)):
            page = b.new_context(viewport={"width": 360, "height": 640}, reduced_motion="reduce").new_page()
            if app:
                page.add_init_script(NATIVE)
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(PAGE)
            page.evaluate("localStorage.setItem('kami', JSON.stringify({sound: false}))")
            page.reload()
            page.click(f"[data-l={lang}]")
            r = page.evaluate(PLAYER, {"lang": lang, "wrongEvery": wrong_every, "voice": True})
            bad = r.pop("bad") + errors
            print(lang, "in the app" if app else "with mistakes" if wrong_every else "all right", r)
            course = page.evaluate("l => { const L = COURSE.langs[l]; return L.w.length + L.f.length + L.s.length }", lang)
            if r["album"] < course:
                bad.append(f"{lang}: only {r['album']} of {course} items reached the review")
            if app:
                said = set(page.evaluate("[...SAID]"))
                bad += [f"{lang}: no recording for {t!r}" for t in sorted(said - set(texts(lang)))]
                print("  ", len(said), "different texts heard")
            for x in bad[:15]:
                print("   FAIL", x)
            failed |= bool(bad)
            page.context.close()
    b.close()
sys.exit(1 if failed else 0)
