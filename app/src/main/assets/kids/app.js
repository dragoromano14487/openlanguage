/* Palabras con Kami: the kids' game. No network, no libraries.
 * Inside the Android app window.Native gives voice, storage and the grown-ups' area;
 * in a plain browser it falls back to speechSynthesis and localStorage. */
(function () {
  'use strict';
  const C = window.COURSE, N = window.Native || null;
  const $app = document.getElementById('app'), $sheet = document.getElementById('sheet');

  const LANGS = {
    fr: { n: 'Francés', o: 'Français', f: '🇫🇷', tts: 'fr-FR', c: '#4b5dff', d: '#2f3cc4', on: '#fff' },
    it: { n: 'Italiano', o: 'Italiano', f: '🇮🇹', tts: 'it-IT', c: '#14854c', d: '#0c5e34', on: '#fff' },
    pt: { n: 'Portugués', o: 'Português', f: '🇧🇷', tts: 'pt-BR', c: '#b84a00', d: '#833400', on: '#fff' },
    ru: { n: 'Ruso', o: 'Русский', f: '🇷🇺', tts: 'ru-RU', c: '#d42a52', d: '#971a37', on: '#fff' },
    ar: { n: 'Árabe', o: 'العربية', f: '🌙', tts: 'ar', c: '#007f7a', d: '#005a56', on: '#fff' },
  };
  const BANDS = ['#7a3df0', '#d6336c', '#c2410c', '#0b7a75', '#2f55e0', '#3c7d1f'];
  const CARDS = ['#ffcf33', '#ffb3d1', '#9fe8e0', '#c9b8ff', '#ffc49b', '#c4ee9b'];
  const DAYS = [0, 1, 2, 4, 8, 16];
  const GROUP = 6;

  // ---------- small helpers ----------
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const rnd = n => Math.floor(Math.random() * n);
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const today = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 864e5); };
  const norm = s => s.toLowerCase().trim();

  // ---------- progress ----------
  const blank = () => ({ lang: null, stars: 0, streak: 0, last: 0, done: {}, srs: {}, read: true, sound: true });
  let S = blank();
  try { S = Object.assign(blank(), JSON.parse((N ? N.load() : localStorage.getItem('kami')) || '{}')); } catch (e) { /* start fresh */ }
  function save() {
    const j = JSON.stringify(S);
    try { N ? N.save(j) : localStorage.setItem('kami', j); } catch (e) { /* private mode */ }
  }
  const done = () => S.done[S.lang] || (S.done[S.lang] = {});
  const srs = () => S.srs[S.lang] || (S.srs[S.lang] = {});
  function review(id, ok) {
    const m = srs(), box = ok ? Math.min(5, (m[id] ? m[id][0] : 1) + 1) : 1;
    m[id] = [box, today() + DAYS[box]];
  }
  const due = () => Object.keys(srs()).filter(k => srs()[k][1] <= today());
  function countDay() {
    const t = today();
    if (S.last !== t) { S.streak = S.last === t - 1 ? S.streak + 1 : 1; S.last = t; }
  }
  const streak = () => (S.last >= today() - 1 ? S.streak : 0);

  // ---------- voice and sounds ----------
  let voices = [];
  if (!N && window.speechSynthesis) {
    const get = () => { voices = speechSynthesis.getVoices(); };
    get(); speechSynthesis.onvoiceschanged = get;
  }
  function hasVoice() {
    const tag = LANGS[S.lang].tts;
    if (N) return N.hasVoice(tag);
    return voices.some(v => v.lang.toLowerCase().startsWith(tag.slice(0, 2)));
  }
  function say(text, slow) {
    const tag = LANGS[S.lang].tts, t = text.replace(/ـ/g, '');
    if (N) { N.say(t, tag, !!slow); return; }
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t), pre = tag.slice(0, 2);
    u.lang = tag; u.rate = slow ? 0.55 : 0.9;
    const v = voices.find(x => x.lang.replace('_', '-') === tag) || voices.find(x => x.lang.toLowerCase().startsWith(pre));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  }
  let ac = null;
  function tone(notes) {
    if (!S.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      notes.forEach((f, i) => {
        const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.09;
        o.type = 'triangle'; o.frequency.value = f;
        g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.24);
      });
    } catch (e) { /* no audio */ }
  }

  // ---------- course items ----------
  // id: w12 word, f3 functional word, s5 sentence, a4 letter
  // (the course file keeps functional words in order, so ids stay stable per language)
  let canDraw = null;
  function drawable(e) { // old phones miss newer emoji: then the Spanish word is used instead
    if (!e) return false;
    if (e[0] === '#') return true;
    if (!canDraw) {
      const c = document.createElement('canvas'); c.width = c.height = 24;
      const x = c.getContext('2d', { willReadFrequently: true }); x.textBaseline = 'top'; x.font = '18px sans-serif';
      const px = s => { x.clearRect(0, 0, 24, 24); x.fillText(s, 0, 0); return x.getImageData(0, 0, 24, 24).data.join(); };
      const none = px('\u{10FFFE}'), memo = {};
      canDraw = s => (s in memo ? memo[s] : (memo[s] = px(s) !== none));
    }
    return canDraw(e);
  }
  function item(id) {
    const L = C.langs[S.lang], i = +id.slice(1);
    if (id[0] === 'w') { const w = L.w[i]; return { id, t: w[0], r: w[1] || '', es: C.words[i][0], e: drawable(C.words[i][1]) ? C.words[i][1] : '' }; }
    if (id[0] === 'f') { const f = L.f[i]; return f && { id, t: f[2], r: f[3], es: f[1], e: '', u: f[0] }; }
    if (id[0] === 's') { const s = L.s[i]; return { id, t: s[0], r: s[1], es: C.sents[i][1].replace(/[[\]]/g, ''), k: s[2], g: s[3], esg: C.sents[i][1], u: C.sents[i][0] }; }
    const a = L.a[i]; return { id, t: a[0], r: a[1], es: a[1], e: a[2], w: a[3], wr: a[4], we: a[5] };
  }
  const idx = (n, p) => Array.from({ length: n }, (_, i) => p + i);
  const slice = (a, i, n) => a.slice(Math.floor(a.length * i / n), Math.floor(a.length * (i + 1) / n));

  /** The path of one language: units, each with its lessons. */
  function path() {
    const L = C.langs[S.lang], out = [];
    if (L.a) {
      const n = Math.ceil(L.a.length / GROUP);
      out.push({ t: 'Las letras', e: '🔤', v: 'A1', k: 'abc', tip: S.lang === 'ar'
        ? 'El árabe se lee de derecha a izquierda. Debajo de cada palabra verás cómo se dice.'
        : 'Son 33 letras. Algunas ya las conoces. Debajo de cada palabra verás cómo se dice.',
        les: Array.from({ length: n }, (_, i) => ({ k: 'abc' + i, type: 'abc', ids: L.a.slice(i * GROUP, i * GROUP + GROUP).map((_, j) => 'a' + (i * GROUP + j)) })) });
    }
    C.units.forEach((u, ui) => {
      const n = Math.ceil(u.w.length / GROUP);
      const f = idx(L.f.length, 0).filter(i => L.f[i][0] === ui).map(i => 'f' + i);
      const s = idx(L.s.length, 0).filter(i => C.sents[i][0] === ui).map(i => 's' + i);
      const les = Array.from({ length: n }, (_, i) => ({ k: ui + '.' + i, type: 'words', u: ui, w: slice(u.w, i, n).map(x => 'w' + x), f: slice(f, i, n), s: slice(s, i, n) }));
      const st = C.stories.findIndex(x => x.u === ui);
      if (st >= 0) les.push({ k: ui + '.st', type: 'story', st, u: ui });
      les.push({ k: ui + '.x', type: 'boss', u: ui, ids: u.w.map(x => 'w' + x).concat(f, s) });
      out.push({ t: u.t, e: u.e, v: u.v, k: ui, tip: L.t[ui], les });
    });
    return out;
  }

  // ---------- drawing ----------
  function kami(mood) { // our chameleon: takes the colour of the language
    const mouth = mood === 'sad' ? 'M150 92q14 -8 27 -2' : mood === 'wow' ? 'M150 86q12 22 27 0z' : 'M146 84q16 16 34 1';
    return `<svg class="kami" viewBox="0 0 220 170" aria-hidden="true">
<path d="M4 148 Q110 128 216 150" fill="none" stroke="#6b3f1d" stroke-width="12" stroke-linecap="round"/>
<path d="M34 146q-20 6-24 20q18 0 24-20z M190 146q22-2 26-18q-20 0-26 18z" fill="#2fa84f"/>
<path d="M62 112 C20 118 6 84 26 66 C44 50 68 64 60 82 C54 95 38 90 41 79" fill="none" stroke="var(--kd,var(--ld))" stroke-width="15" stroke-linecap="round"/>
<path d="M52 110 C54 62 92 36 126 44 L142 24 C152 34 158 42 160 50 C186 54 198 72 190 88 C182 104 160 106 148 104 C138 126 112 132 88 130 C66 130 50 126 52 110Z" fill="var(--k,var(--l))"/>
<path d="M72 118 C84 100 122 98 142 106 C130 124 108 130 88 129 C78 129 70 126 72 118Z" fill="#fff" opacity=".34"/>
<g fill="#ffd93b"><circle cx="84" cy="80" r="7"/><circle cx="104" cy="66" r="6"/><circle cx="108" cy="88" r="5"/><circle cx="72" cy="98" r="4.500"/></g>
<path d="M84 124v20m-9 2h20M122 122v20m-9 2h20" stroke="var(--kd,var(--ld))" stroke-width="11" stroke-linecap="round" fill="none"/>
<path d="${mouth}" stroke="#1c1850" stroke-width="4.500" stroke-linecap="round" fill="${mood === 'wow' ? '#ff6f91' : 'none'}"/>
<circle cx="152" cy="64" r="18" fill="#ffd93b"/><circle cx="152" cy="64" r="12.500" fill="#fff"/><circle cx="156" cy="64" r="7" fill="#1c1850"/><circle cx="158.500" cy="61" r="2.300" fill="#fff"/>
<circle cx="174" cy="80" r="5" fill="#ff8fab" opacity=".8"/></svg>`;
  }
  const T = (t, r) => `<span class="tx" lang="${S.lang}" dir="${S.lang === 'ar' ? 'rtl' : 'ltr'}">${esc(t)}</span>${r ? `<span class="rd" dir="ltr">${esc(r)}</span>` : ''}`;
  const pic = (e, small) => !e ? '' : `<span class="pic${small ? ' s' : ''}">${e[0] === '#' ? `<i class="sw" style="background:${e}"></i>` : esc(e)}</span>`;
  const sayBtns = '<div><button class="say" data-say aria-label="Escuchar">🔊</button><button class="say slow" data-slow aria-label="Escuchar despacio">🐢</button></div>';

  function show(html, bind) {
    $app.innerHTML = html;
    document.body.classList.toggle('noread', !S.read);
    if (bind) bind();
  }
  const on = (sel, fn, root) => (root || $app).querySelectorAll(sel).forEach((el, i) => el.addEventListener('click', ev => fn(el, i, ev)));
  function paint() {
    const l = LANGS[S.lang] || LANGS.fr, st = document.documentElement.style;
    st.setProperty('--l', l.c); st.setProperty('--ld', l.d); st.setProperty('--on', l.on);
    document.body.style.background = S.lang ? l.c : '#ffcf33';
  }
  function sheet(html, bind) {
    $sheet.innerHTML = `<div class="box">${html}</div>`; $sheet.hidden = false;
    on('[data-close]', closeSheet, $sheet);
    $sheet.onclick = e => { if (e.target === $sheet) closeSheet(); };
    if (bind) bind($sheet);
  }
  function closeSheet() { $sheet.hidden = true; $sheet.innerHTML = ''; }

  // ---------- screens ----------
  try { history.scrollRestoration = 'manual'; } catch (e) { /* not supported */ }
  let screen = 'home';
  function home() {
    screen = 'home'; S.lang = null; paint();
    show(`<section class="home" style="--k:#7a3df0;--kd:#5423b8">${kami()}<h1>¡Hola! Soy Kami</h1><p>Cambio de color con cada idioma. ¿Cuál aprendemos hoy?</p>
${Object.keys(LANGS).map(k => { const l = LANGS[k]; return `<button class="lang" data-l="${k}" style="background:${l.c}"><span class="flag">${l.f}</span><span>${l.n}<small lang="${k}">${l.o}</small></span><span>${Object.keys(S.done[k] || {}).length ? '⭐' : ''}</span></button>`; }).join('')}
</section>`, () => on('[data-l]', b => { S.lang = b.dataset.l; save(); map(); }));
  }

  function topbar() {
    const l = LANGS[S.lang];
    return `<div class="top"><button class="pill" data-home aria-label="Cambiar de idioma">${l.f} ${l.n}</button><span class="sp"></span><span class="pill" title="Días seguidos">🔥 ${streak()}</span><span class="pill" title="Estrellas">⭐ ${S.stars}</span></div>`;
  }
  function tabs(cur) {
    const n = due().length;
    return `<nav class="tabs">${[['map', '🌿', 'Camino'], ['rev', '🔁', 'Repaso'], ['alb', '📒', 'Álbum'], ['set', '⚙️', 'Ajustes']]
      .map(([k, i, t]) => `<button data-tab="${k}" class="${k === cur ? 'on' : ''}"><b>${i}</b>${t}${k === 'rev' && n ? `<i>${n}</i>` : ''}</button>`).join('')}</nav>`;
  }
  function bindShell() {
    on('[data-home]', home);
    on('[data-tab]', b => ({ map, rev: reviewPage, alb: album, set: settings })[b.dataset.tab]());
  }

  function map() {
    screen = 'map'; paint();
    const P = path(), D = done();
    let nowSeen = false, prevDone = true;
    const icon = { words: '⭐', abc: '🔤', story: '📖', boss: '🏆' };
    const body = P.map((u, ui) => {
      const h = u.les.length * 104 + 24, W = 320, xy = i => [W / 2 + Math.sin(i * 1.25 + ui) * 88, 62 + i * 104];
      const pts = u.les.map((_, i) => xy(i));
      let d = `M${W / 2} 0`, px = W / 2, py = 0;
      pts.concat([[W / 2, h]]).forEach(([x, y]) => { d += ` C${px} ${(py + y) / 2} ${x} ${(py + y) / 2} ${x} ${y}`; px = x; py = y; });
      let friend = '';
      const nodes = u.les.map((l, i) => {
        const st = D[l.k], open = st !== undefined || prevDone, now = open && st === undefined && !nowSeen;
        if (now) { nowSeen = true; const left = pts[i][0] < W / 2; friend = `<div style="position:absolute;left:${left ? pts[i][0] + 58 : pts[i][0] - 168}px;top:${pts[i][1] - 58}px;--k:#ffd93b;--kd:#e0a800">${kami()}</div>`; }
        prevDone = st !== undefined;
        return `<button class="leaf ${i % 2 ? 'r' : ''} ${st !== undefined ? 'done' : now ? 'now' : 'lock'}" style="left:${pts[i][0]}px;top:${pts[i][1]}px" data-n="${ui},${i},${open ? 1 : 0}" aria-label="${u.t}, parte ${i + 1}${open ? '' : ', cerrada'}"><span>${l.type === 'words' ? (st !== undefined || now ? u.e : '🌱') : icon[l.type]}</span>${st !== undefined ? `<span class="st">${'⭐'.repeat(st)}</span>` : ''}</button>`;
      }).join('');
      return `<section class="unit" style="background:${BANDS[ui % BANDS.length]}"><header><div><div class="lv">Nivel ${u.v}</div><h2>${u.t}</h2>${u.tip ? `<button class="tip" data-tip="${ui}">💡 Truco de Kami</button>` : ''}</div><span class="em">${u.e}</span></header>
<div class="vine" style="height:${h}px"><svg viewBox="0 0 ${W} ${h}" aria-hidden="true"><path d="${d}" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="12" stroke-linecap="round"/></svg>${friend}${nodes}</div></section>`;
    }).join('');
    show(topbar() + body + tabs('map'), () => {
      bindShell();
      on('[data-tip]', b => sheet(`<h2>💡 Truco de Kami</h2><p>${esc(P[+b.dataset.tip].tip)}</p><button class="btn" data-close>¡Entendido!</button>`));
      on('[data-n]', b => {
        const [ui, i, open] = b.dataset.n.split(',').map(Number);
        if (open) return start(P[ui].les[i], P[ui]);
        const boss = i === P[ui].les.length - 1 ? ui : ui - 1; // skip ahead by passing the challenge before it
        if (boss < 0) { sheet('<h2>Esta hoja aún está cerrada</h2><p>Termina la anterior y se abrirá sola.</p><button class="btn" data-close>Vale</button>'); return; }
        sheet(`<h2>Esta hoja aún está cerrada</h2><p>Sigue el camino, o supera el reto de «${P[boss].t}» para saltar hasta aquí.</p><button class="btn" data-go>Intentar el reto</button><button class="btn alt" data-close>Sigo el camino</button>`,
          r => on('[data-go]', () => { closeSheet(); const x = P[boss], l = x.les[x.les.length - 1]; start(l.type === 'boss' ? l : { k: 'abc.x', type: 'boss', u: 0, ids: x.les.flatMap(q => q.ids) }, x, true); }, r));
      });
      const n = $app.querySelector('.leaf.now');
      if (n) window.scrollTo(0, n.getBoundingClientRect().top + window.scrollY - innerHeight / 2);
    });
  }

  function reviewPage() {
    screen = 'rev'; paint();
    const d = due(), n = Object.keys(srs()).length;
    show(topbar() + `<section class="page" style="justify-content:center;text-align:center">${kami(d.length ? '' : 'wow')}
<h1>${d.length ? 'Hora de repasar' : n ? '¡Todo repasado!' : 'Aún no hay repaso'}</h1>
<p>${d.length ? `Tienes ${d.length} ${d.length === 1 ? 'palabra' : 'palabras'} para hoy. Repasar justo antes de olvidar hace más fuerte la memoria.` : n ? 'Vuelve mañana: tus palabras volverán cuando toque.' : 'Haz una lección y aquí aparecerán tus palabras.'}</p>
<button class="btn" data-go ${n ? '' : 'disabled'}>${d.length ? 'Repasar' : 'Practicar igual'}</button></section>` + tabs('rev'), () => {
      bindShell();
      on('[data-go]', () => start({ k: null, type: 'review', ids: shuffle(d.length ? d : Object.keys(srs())).slice(0, 12) }, { t: 'Repaso', e: '🔁' }));
    });
    window.scrollTo(0, 0);
  }

  function album() {
    screen = 'alb'; paint();
    const m = srs(), ids = Object.keys(m).filter(k => k[0] === 'w' || k[0] === 'f').map(item).filter(Boolean);
    show(topbar() + `<section class="page"><h1>Mi álbum</h1><p>${ids.length ? `${ids.length} palabras. Toca una para escucharla.` : 'Cada palabra que aprendas se pega aquí.'}</p>
${ids.length ? `<div class="grid">${ids.map((x, i) => `<button class="stk" data-i="${i}">${pic(x.e || '💬')}${T(x.t, x.r)}<span class="es">${esc(x.es)}</span></button>`).join('')}</div>` : kami()}</section>` + tabs('alb'), () => {
      bindShell(); on('[data-i]', b => say(ids[+b.dataset.i].t));
    });
    window.scrollTo(0, 0);
  }

  const LEGEND = {
    ar: [['á, í, ú', 'la sílaba más fuerte'], ['aa, ii, uu', 'vocal larga: alárgala el doble'], ['j', 'jota española'], ['dy', 'como la j inglesa de «jam»'], ['ḥ', 'h fuerte, desde la garganta'], ['h', 'h suave: siempre suena'], ['th / dh', 'z de España / d suave de «cada»'], ['sh / gh / q', 'pedir silencio / r francesa / k de garganta'], ['‘', 'garganta apretada'], ["'", 'un cortecito en la voz'], ['ṣ ḍ ṭ ẓ', 's, d, t graves, con la boca más cerrada'], ['-', 'separa las sílabas']],
    ru: [['á, é, ó', 'la sílaba más fuerte'], ['zh', '«ll» argentina'], ['j', 'jota suave'], ['sh / sch', 'pedir silencio / más larga y suave'], ['ts', 'como en «tsunami»'], ['y', 'i dura, entre i y u'], ['v', 'con dientes y labio'], ['z', 's con zumbido de abeja'], ['o sin tilde', 'suena casi como a']],
  };
  function settings() {
    screen = 'set'; paint();
    const sw = (k, t) => `<div class="row"><span>${t}</span><button class="pill" style="background:var(--soft)" data-t="${k}" aria-pressed="${S[k]}">${S[k] ? '✅ Sí' : '⬜ No'}</button></div>`;
    show(topbar() + `<section class="page"><h1>Ajustes</h1>${LEGEND[S.lang] ? sw('read', 'Mostrar cómo se pronuncia') : ''}${sw('sound', 'Sonidos del juego')}
${LEGEND[S.lang] ? '<button class="btn alt" data-leg>¿Cómo leo la pronunciación?</button>' : ''}
${hasVoice() ? '' : `<p>Este dispositivo no tiene voz en ${LANGS[S.lang].n.toLowerCase()}. ${N ? 'Un adulto puede instalarla en los ajustes de texto a voz de Android.' : ''} Mientras tanto, no saldrán ejercicios de escuchar.</p>`}
${N ? '<button class="btn" data-adult>Zona de adultos</button>' : ''}</section>` + tabs('set'), () => {
      bindShell();
      on('[data-t]', b => { S[b.dataset.t] = !S[b.dataset.t]; save(); settings(); });
      on('[data-leg]', () => sheet(`<h2>Cómo leer la pronunciación</h2><table>${LEGEND[S.lang].map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('')}</table><button class="btn" data-close>Listo</button>`));
      on('[data-adult]', gate);
    });
    window.scrollTo(0, 0);
  }
  function gate() {
    const a = 6 + rnd(4), b = 12 + rnd(7);
    sheet(`<h2>Solo para adultos</h2><p>Aquí están el diccionario, la gramática y el traductor. Resuelve la cuenta para entrar.</p><div class="sum">${a} × ${b}</div><input id="gate" inputmode="numeric" aria-label="Resultado"><button class="btn" data-ok>Entrar</button><button class="btn alt" data-close>Volver</button>`, r => {
      on('[data-ok]', () => { const i = r.querySelector('#gate'); if (+i.value === a * b) { closeSheet(); N.openGrownups(); } else { i.value = ''; i.classList.add('shake'); setTimeout(() => i.classList.remove('shake'), 400); } }, r);
    });
  }

  // ---------- building a lesson ----------
  function others(x, n, key, pool) { // wrong answers that are really wrong
    const seen = new Set([norm(x[key] || '')]), out = [];
    for (const o of shuffle(pool)) {
      if (!o || o.id === x.id || norm(o.t) === norm(x.t) || norm(o.es) === norm(x.es)) continue;
      if (key === 'e' && (!o.e || !x.e)) continue;
      if (seen.has(norm(o[key]))) continue;
      seen.add(norm(o[key])); out.push(o);
      if (out.length === n) break;
    }
    return out;
  }
  function pool(u, kind) {
    const L = C.langs[S.lang];
    if (kind === 'f') { const f = idx(L.f.length, 0).map(i => item('f' + i)); const near = f.filter(x => x.u <= u); return near.length >= 5 ? near : f; }
    if (kind === 'a') return L.a.map((_, i) => item('a' + i));
    const w = C.units[u].w.map(i => item('w' + i)); return w.length > 9 ? w : w.concat(C.units[(u + 1) % C.units.length].w.map(i => item('w' + i)));
  }
  const unitOf = id => id[0] === 'w' ? Math.max(0, C.units.findIndex(u => u.w.includes(+id.slice(1)))) : id[0] === 'a' ? 0 : item(id).u;
  const spellable = x => !['ar'].includes(S.lang) && x.id[0] === 'w' && spell(x).length >= 3 && spell(x).length <= 8 && !/[\s?!.,'’-]/.test(spell(x));
  const spell = x => x.t.replace(/^(le|la|les|il|lo|i|gli|o|a|os|as|l')\s*(?=\S{2})/i, (m, a) => (/\s$/.test(m) || a.toLowerCase() === "l'") ? '' : m);

  function quiz(id, n) { // the n-th time an item is asked it gets harder
    const x = item(id), u = unitOf(id);
    if (id[0] === 's') return x.g && n % 2 === 0 ? gapQ(x, u) : buildQ(x);
    const P = pool(u, id[0]);
    if (id[0] === 'a') return choice(n % 2 ? 'aw' : 'al', x, others(x, 3, 't', P));
    if (id[0] === 'f') return choice(n % 2 ? 'es2t' : 't2es', x, others(x, 3, n % 2 ? 't' : 'es', P));
    const kinds = x.e ? ['t2pic', 'pic2t'] : ['t2es', 'es2t'];
    if (hasVoice()) kinds.splice(1, 0, 'hear');
    if (spellable(x)) kinds.push('spell');
    const k = kinds[n % kinds.length];
    if (k === 'spell') return { k, x };
    const key = k === 't2pic' ? 'e' : k === 'pic2t' || k === 'es2t' ? 't' : 'es';
    const o = others(x, 3, key, P);
    return o.length < 2 ? choice('t2es', x, others(x, 3, 'es', P)) : choice(k, x, o);
  }
  const choice = (k, x, wrong) => ({ k, x, o: shuffle(wrong.concat([x])) });
  function gapQ(x, u) {
    const a = norm(x.g[1]), short = s => s.length <= 3;
    const w = pool(u, 'f').map(f => ({ id: f.id, t: f.t, r: f.r, es: f.es })).filter(f => {
      const t = norm(f.t); return t !== a && !t.includes('…') && !t.includes('ـ') && t.slice(0, 2) !== a.slice(0, 2) && !(t[0] === a[0] && (short(t) || short(a)));
    });
    return { k: 'gap', x, o: shuffle(shuffle(w).filter((f, i, all) => all.findIndex(y => norm(y.t) === norm(f.t)) === i).slice(0, 3).concat([{ id: x.id, t: x.g[1], r: x.g[4] }])) };
  }
  function buildQ(x) {
    const mine = x.k.map(k => k[0]), L = C.langs[S.lang];
    const extra = shuffle(L.s.flatMap(s => s[2])).filter(k => !mine.map(norm).includes(norm(k[0]))).slice(0, 2);
    return { k: 'build', x, b: shuffle(x.k.concat(extra)) };
  }

  function steps(l) {
    const out = [];
    if (l.type === 'words') {
      const half = Math.ceil(l.w.length / 2);
      [l.w.slice(0, half), l.w.slice(half)].forEach((g, i) => {
        g.forEach(id => out.push({ k: 'new', x: item(id) }));
        shuffle(g).forEach((id, j) => out.push(quiz(id, i + j)));
      });
      out.push(pairs(l.w.map(item)));
      l.f.forEach(id => { out.push({ k: 'new', x: item(id) }); out.push(quiz(id, 0)); });
      l.f.forEach(id => out.push(quiz(id, 1)));
      l.s.forEach((id, i) => { out.push({ k: 'new', x: item(id) }); out.push(quiz(id, i % 2)); });
    } else if (l.type === 'abc') {
      const a = l.ids, h = Math.ceil(a.length / 2);
      [a.slice(0, h), a.slice(h)].forEach(g => { g.forEach(id => out.push({ k: 'new', x: item(id) })); shuffle(g).forEach(id => out.push(quiz(id, 0))); });
      shuffle(a).forEach(id => out.push(quiz(id, 1)));
    } else if (l.type === 'story') {
      const s = C.stories[l.st], L = C.langs[S.lang].st[l.st];
      s.l.forEach((p, i) => out.push({ k: 'page', e: p[0], es: p[1], t: L[i][0], r: L[i][1] }));
      s.q.forEach(q => out.push({ k: 'ask', ask: q[0], a: q[1][0], o: shuffle(q[1]) }));
    } else {
      const ids = l.type === 'boss' ? shuffle(l.ids.filter(i => i[0] === 'w' || i[0] === 'a')).slice(0, 6).concat(shuffle(l.ids.filter(i => i[0] === 'f')).slice(0, 3), shuffle(l.ids.filter(i => i[0] === 's')).slice(0, 3)) : l.ids;
      ids.filter(i => item(i)).forEach((id, i) => out.push(quiz(id, l.type === 'review' ? (srs()[id] ? srs()[id][0] - 1 : 0) : i)));
      const w = ids.filter(i => i[0] === 'w').map(item); if (w.length >= 4) out.splice(Math.floor(out.length / 2), 0, pairs(w));
    }
    return out;
  }
  function pairs(list) {
    const pick = [];
    shuffle(list).forEach(x => { if (pick.length < 5 && !pick.some(p => norm(p.t) === norm(x.t) || norm(p.es) === norm(x.es) || (p.e && p.e === x.e))) pick.push(x); });
    return { k: 'pairs', list: pick };
  }

  // ---------- playing ----------
  let G = null;
  function start(l, unit, skip) {
    G = { l, unit, skip, q: steps(l), i: 0, right: 0, asked: 0, first: {} };
    screen = 'play'; next();
  }
  function quit() {
    sheet(`<h2>¿Salir de la lección?</h2><p>Lo que llevas en esta lección no se guardará.</p><button class="btn" data-close>Sigo jugando</button><button class="btn alt" data-out>Salir</button>`, r => on('[data-out]', () => { closeSheet(); G = null; map(); }, r));
  }
  function frame(inner, foot) {
    show(`<section class="play" style="--c:${CARDS[G.i % CARDS.length]}"><div class="bar"><button class="x" data-x aria-label="Salir">✕</button><div class="track"><div style="width:${Math.round(G.i / G.q.length * 100)}%"></div></div></div><div class="q">${inner}</div><div class="fb plain" id="foot">${foot || ''}</div></section>`, () => on('[data-x]', quit));
    window.scrollTo(0, 0);
  }
  const step = () => { G.i++; next(); };

  function verdict(ok, id, right, extra) {
    G.asked++;
    if (id && !(id in G.first)) G.first[id] = ok;
    if (ok) G.right++; else { const q = G.q[G.i]; if (!q.again) G.q.push(Object.assign({}, id && id[0] !== undefined && q.x ? quiz(id, 0) : q, { again: true })); }
    tone(ok ? [523, 659, 784] : [294, 247]);
    if (N && !ok) N.buzz();
    const f = document.getElementById('foot');
    f.className = 'fb ' + (ok ? 'ok' : 'no');
    f.innerHTML = `<h2>${ok ? ['¡Muy bien!', '¡Genial!', '¡Eso es!', '¡Bravo!'][rnd(4)] : 'Casi. Era:'}</h2>${right || ''}${extra ? `<p>${esc(extra)}</p>` : ''}<button class="btn" data-next>Seguir</button>`;
    on('[data-next]', step, f);
    f.querySelector('.btn').focus({ preventScroll: true });
  }

  function next() {
    if (!G) return;
    if (G.i >= G.q.length) return finish();
    const q = G.q[G.i], x = q.x;
    const listen = () => { on('[data-say]', () => say(x.w || x.t)); on('[data-slow]', () => say(x.w || x.t, true)); };
    const cont = '<button class="btn" data-next>Seguir</button>';
    if (q.k === 'new') {
      const head = x.id[0] === 'f' ? 'Palabra mágica' : x.id[0] === 's' ? 'Frase nueva' : x.id[0] === 'a' ? 'Letra nueva' : 'Palabra nueva';
      frame(`<h2>${head}</h2><div class="card big">${x.id[0] === 'a'
        ? `${T(x.t)}<p class="es">${esc(x.r)}</p>${pic(x.e, true)}${T(x.w, x.wr)}<p class="es">${esc(x.we)}</p>`
        : `${pic(x.e)}${T(x.t, x.r)}<p class="es">${esc(x.es)}</p>`}${sayBtns}<p>Dilo en voz alta</p></div>`, cont);
      listen(); on('[data-next]', step); say(x.w || x.t); return;
    }
    if (q.k === 'page') {
      frame(`<h2>${esc(C.stories[G.l.st].t)}</h2><div class="card">${pic(q.e)}<div style="font-size:25px">${T(q.t, q.r)}</div>${sayBtns}<button class="tip btn alt" data-tr>Ver en español</button><p class="es" hidden>${esc(q.es)}</p></div>`, cont);
      on('[data-say]', () => say(q.t)); on('[data-slow]', () => say(q.t, true));
      on('[data-tr]', b => { b.hidden = true; b.nextElementSibling.hidden = false; }); on('[data-next]', step); say(q.t); return;
    }
    if (q.k === 'ask') {
      frame(`<h2>${esc(q.ask)}</h2><div class="opts">${q.o.map(o => `<button class="opt">${esc(o)}</button>`).join('')}</div>`);
      on('.opt', (b, i) => mark(b, q.o[i] === q.a, i2 => q.o[i2] === q.a, () => verdict(q.o[i] === q.a, null, `<p class="es">${esc(q.a)}</p>`))); return;
    }
    if (q.k === 'pairs') return playPairs(q);
    if (q.k === 'spell') return playSpell(q);
    if (q.k === 'build') return playBuild(q);

    const title = { t2pic: '¿Cuál es?', pic2t: '¿Cómo se dice?', hear: 'Escucha y elige', t2es: '¿Qué significa?', es2t: '¿Cómo se dice?', gap: 'Completa la frase', al: '¿Cómo suena?', aw: '¿Con qué letra empieza?' }[q.k];
    let ask, opt, two = false;
    if (q.k === 't2pic') { ask = `<div class="big">${T(x.t, x.r)}${sayBtns}</div>`; opt = o => pic(o.e) + `<span class="es" style="font-size:15px">${esc(o.es)}</span>`; two = true; }
    else if (q.k === 'pic2t') { ask = pic(x.e) + `<p class="es">${esc(x.es)}</p>`; opt = o => T(o.t, o.r); }
    else if (q.k === 'hear') { ask = sayBtns; opt = o => (o.e ? pic(o.e) : '') + `<span class="es" style="font-size:16px">${esc(o.es)}</span>`; two = true; }
    else if (q.k === 't2es') { ask = `<div class="big">${T(x.t, x.r)}${sayBtns}</div>`; opt = o => esc(o.es); }
    else if (q.k === 'es2t') { ask = `<p class="es" style="font-size:28px">${esc(x.es)}</p>`; opt = o => T(o.t, o.r); two = true; }
    else if (q.k === 'al') { ask = `<div class="big">${T(x.t)}</div>`; opt = o => esc(o.r); }
    else if (q.k === 'aw') {
      if (/^[ЪЫЬ]/.test(x.t)) { q.k = 'al'; return next(); } // these never start a word
      ask = `${pic(x.e, true)}<div class="big">${T(x.w, x.wr)}</div><p class="es">${esc(x.we)}</p>${sayBtns}`; opt = o => T(o.t); two = true;
    } else {
      const g = x.g, rtl = S.lang === 'ar';
      ask = `<div class="sent"><div dir="${rtl ? 'rtl' : 'ltr'}" lang="${S.lang}">${esc(g[0])}<span class="gap">&nbsp;</span>${esc(g[2])}</div>${g[3] || g[5] ? `<small>${esc(g[3])} ____ ${esc(g[5])}</small>` : ''}</div><p class="es">${esc(x.esg).replace(/\[(.+?)\]/g, '<u>$1</u>')}</p>`;
      opt = o => T(o.t, o.r); two = true;
    }
    frame(`<h2>${title}</h2><div class="prompt" style="margin:auto 0">${ask}</div><div class="opts${two ? ' two' : ''}">${q.o.map(o => `<button class="opt">${opt(o)}</button>`).join('')}</div>`);
    listen();
    if (q.k === 'hear' || q.k === 't2pic' || q.k === 't2es') say(x.t);
    on('.opt', (b, i) => {
      const ok = q.o[i].id === x.id;
      mark(b, ok, j => q.o[j].id === x.id, () => {
        const gap = $app.querySelector('.gap'); if (gap) gap.textContent = x.g[1];
        if (q.k !== 'hear' && q.k !== 'al') say(x.w || x.t);
        verdict(ok, x.id, q.k === 'al' ? `<p class="es">${esc(x.r)}</p>` : q.k === 'aw' ? T(x.t, x.r) : `<div style="font-size:23px">${T(x.t, x.r)}</div>`, q.k === 'al' || q.k === 'aw' ? '' : x.es);
      });
    });
  }
  function mark(b, ok, isRight, then) {
    $app.querySelectorAll('.opt').forEach((o, i) => { o.disabled = true; if (isRight(i)) o.classList.add('ok'); });
    if (!ok) b.classList.add('no', 'shake');
    then();
  }

  function playPairs(q) {
    const L = shuffle(q.list), R = shuffle(q.list); let sel = null, left = L.length, miss = 0;
    const cells = L.flatMap((x, i) => [[x, 0], [R[i], 1]]);
    frame(`<h2>Une las parejas</h2><div class="opts two" style="margin:auto 0">${cells.map(([x, s], i) => `<button class="opt" data-c="${i}">${s ? T(x.t, x.r) : (x.e ? pic(x.e).replace('class="pic', 'style="font-size:38px" class="pic') : '') + `<span class="es" style="font-size:15px">${esc(x.es)}</span>`}</button>`).join('')}</div>`);
    on('[data-c]', b => {
      const [x, side] = cells[+b.dataset.c];
      if (b.classList.contains('ok')) return;
      if (side) say(x.t);
      if (!sel || sel.side === side) { if (sel) sel.b.classList.remove('sel'); sel = { b, x, side }; b.classList.add('sel'); return; }
      const a = sel; sel = null; a.b.classList.remove('sel');
      if (a.x.id === x.id) { [a.b, b].forEach(e => { e.classList.add('ok'); e.disabled = true; }); tone([659, 784]); if (!--left) { G.right++; G.asked++; const f = document.getElementById('foot'); f.className = 'fb ok'; f.innerHTML = `<h2>${miss ? '¡Conseguido!' : '¡Sin un solo fallo!'}</h2><button class="btn" data-next>Seguir</button>`; on('[data-next]', step, f); } }
      else { miss++; tone([247]); [a.b, b].forEach(e => { e.classList.add('no', 'shake'); setTimeout(() => e.classList.remove('no', 'shake'), 450); }); }
    });
  }

  function tileGame(q, title, ask, tiles, answer, joiner, right) {
    const used = [];
    const rtl = S.lang === 'ar' ? 'rtl' : 'ltr';
    frame(`<h2>${title}</h2>${ask}<div class="line" dir="${rtl}"></div><div class="bank" dir="${rtl}">${tiles.map((t, i) => `<button class="tile" data-i="${i}">${T(t[0], t[1])}</button>`).join('')}</div>`, '<button class="btn" data-check disabled>Comprobar</button>');
    const line = $app.querySelector('.line'), bank = [...$app.querySelectorAll('.bank .tile')], check = $app.querySelector('[data-check]');
    const draw = () => {
      line.innerHTML = used.map(i => `<button class="tile" data-u="${i}">${T(tiles[i][0], tiles[i][1])}</button>`).join('');
      bank.forEach((b, i) => { const u = used.includes(i); b.classList.toggle('used', u); b.disabled = u; });
      check.disabled = !used.length;
      on('[data-u]', b => { used.splice(used.indexOf(+b.dataset.u), 1); draw(); }, line);
    };
    on('.bank .tile', b => { const i = +b.dataset.i; if (tiles[i][0].length > 1) say(tiles[i][0]); used.push(i); draw(); });
    check.addEventListener('click', () => {
      const ok = norm(used.map(i => tiles[i][0]).join(joiner)) === norm(answer);
      $app.querySelectorAll('.tile').forEach(b => { b.disabled = true; });
      say(q.x.t); verdict(ok, q.x.id, right, q.x.es);
    });
    on('[data-say]', () => say(q.x.t)); on('[data-slow]', () => say(q.x.t, true));
  }
  function playSpell(q) {
    const x = q.x, w = spell(x), ls = shuffle([...w]).map(c => [c, '']);
    tileGame(q, 'Escribe la palabra', `<div class="prompt">${pic(x.e, true)}<p class="es">${esc(x.es)}</p>${hasVoice() ? sayBtns : ''}</div>`, ls, w, '', `<div style="font-size:23px">${T(x.t, x.r)}</div>`);
  }
  function playBuild(q) {
    const x = q.x;
    tileGame(q, 'Ordena la frase', `<p class="es" style="font-size:23px">${esc(x.es)}</p>`, q.b, x.k.map(k => k[0]).join(' '), ' ', `<div style="font-size:23px">${T(x.t, x.r)}</div>`);
  }

  function finish() {
    const { l, unit, skip } = G, pct = G.asked ? G.right / G.asked : 1;
    const st = pct >= 0.9 ? 3 : pct >= 0.7 ? 2 : 1, failed = skip && pct < 0.75;
    Object.keys(G.first).forEach(id => { if (id[0] !== 'a' && G.first[id] !== undefined) review(id, G.first[id]); });
    if (!failed) {
      if (skip) { // passing the challenge opens everything before it
        for (const u of path()) { u.les.forEach(x => { if (!(x.k in done())) done()[x.k] = 1; }); if (u.k === unit.k) break; }
      }
      if (l.k && l.k !== 'abc.x') done()[l.k] = Math.max(st, done()[l.k] || 0);
      S.stars += st;
    }
    countDay(); save(); G = null; screen = 'end';
    const end = path().every(u => u.les.every(x => x.k in done()));
    show(`<section class="end">${failed ? '' : Array.from({ length: 16 }, () => `<span class="leafy" style="left:${rnd(96)}%;animation-delay:${(Math.random() * 1.2).toFixed(2)}s">${['🍃', '🌸', '⭐', '🍀'][rnd(4)]}</span>`).join('')}
<div style="--k:#ffd93b;--kd:#e0a800">${kami(failed ? 'sad' : 'wow')}</div>
<h1>${failed ? '¡Casi lo logras!' : l.type === 'boss' ? '¡Reto superado!' : l.type === 'review' ? '¡Repaso hecho!' : '¡Lección terminada!'}</h1>
${failed ? '<p>Este reto pide 3 de cada 4 respuestas bien. Practica un poco más y vuelve.</p>' : `<div class="stars">${[1, 2, 3].map(i => `<span class="${i > st ? 'off' : ''}" style="animation-delay:${i * 0.2}s">⭐</span>`).join('')}</div>
<p>${end ? 'Has completado todo el camino. ¡Eres increíble!' : `Racha: ${S.streak} ${S.streak === 1 ? 'día' : 'días'}. ${l.type === 'review' ? 'Tu memoria está más fuerte.' : 'Las palabras nuevas volverán en el repaso.'}`}</p>`}
<button class="btn alt" data-next>Seguir el camino</button></section>`, () => on('[data-next]', map));
    if (!failed) tone([523, 659, 784, 1047]);
    window.scrollTo(0, 0);
  }

  // Android's back button. Returns true when the game used it.
  window.onBack = function () {
    if (!$sheet.hidden) { closeSheet(); return true; }
    if (screen === 'play') { quit(); return true; }
    if (screen === 'home') return false;
    if (screen === 'map') { home(); return true; }
    map(); return true;
  };
  window.KAMI = { skip: () => step(), path, item, steps, setLang: l => { S.lang = l; }, get G() { return G; } }; // used by tools/test_kids.py

  if (S.lang && LANGS[S.lang]) map(); else home();
})();
