// Shubh Virtual Estate: the guide. A transparent video, lower right, with captions. No libraries.

const KEY = 'shubh-guide-closed', SOUND = 'shubh-guide-sound';
const PACE = 2.5;                           // words a second, used when there is no video
const WAIT = 7000;                          // ms before a slow clip gives way to captions
const NAMES = [[/lobby/i, 'lobby'], [/flat\s*0?5/i, 'flat05'], [/1\s*bhk/i, '1bhk'], [/3\s*bhk/i, '3bhk'], [/penthouse/i, 'penthouse']];
const store = { get(k) { try { return sessionStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k); } catch { /* private mode */ } } };

/** Reads the "### 1. Lobby" blocks of words.md into { lobby, flat05, '1bhk', '3bhk', penthouse }. */
export function captionsFromWords(markdown) {
  const out = {};
  for (const [, title, text] of markdown.matchAll(/^###\s+(?:\d+\.\s*)?(.+?)\s*\n+([^#\n][^\n]*)/gm)) {
    const name = NAMES.find(([re]) => re.test(title))?.[1]; if (name) out[name] = text.trim();
  }
  return out;
}

/** Splits a script into short lines, at sentences first, then commas, then the middle. */
export function splitLines(text, max = 46) {
  const cut = s => {
    if (s.length <= max) return [s];
    const mid = s.length / 2, spaces = [...s.matchAll(/ /g)].map(m => m.index);
    const cost = i => Math.abs(i - mid) + (Math.min(i, s.length - i) < 15 ? max * .4 : 0) - (/[,;:]/.test(s[i - 1]) ? max * .26 : 0) - (/^(and|with|through|from|so|to|just|in|on)\b/.test(s.slice(i + 1)) ? max * .12 : 0);
    const i = spaces.sort((a, b) => cost(a) - cost(b))[0];
    return i ? [...cut(s.slice(0, i)), ...cut(s.slice(i + 1))] : [s];
  };
  return (text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? []).map(s => s.trim()).filter(Boolean).flatMap(cut);
}

/** Gives each line a start time. Longer lines and full stops take longer. */
function timing(source, length) {
  if (Array.isArray(source)) return source.map(l => ({ t: l.t, text: l.text })); // exact times: [{ t: 0.4, text }]
  const lines = splitLines(source), w = lines.map(l => l.split(' ').length + (/[.!?]$/.test(l) ? 1.1 : .4));
  const lead = .35, room = Math.max(1, length - lead - .5), sum = w.reduce((a, b) => a + b, 0); let t = lead;
  return lines.map((text, i) => { const o = { t, text }; t += room * w[i] / sum; return o; });
}
const plain = s => Array.isArray(s) ? s.map(l => l.text).join(' ') : s;

// Safari, and every browser on iPhone and iPad, plays HEVC with alpha. It would show VP9 alpha on black.
const apple = () => /Apple/.test(navigator.vendor);

export function createGuide(parent, options = {}) {
  const { base = 'assets/guide/', captions = {}, clips = null, still = '', avoid = '.primary,#skip,#turn,#room .tools,[data-guide-avoid]' } = options;
  const root = base.endsWith('/') ? base : base + '/';
  const stop = new AbortController(), heard = new Map();
  const on = (t, type, fn) => t.addEventListener(type, fn, { signal: stop.signal });

  const box = document.createElement('section');
  box.className = 'guide'; box.setAttribute('aria-label', 'Guide'); box.hidden = true;
  box.innerHTML = `
    <div class="guide-her"><div class="guide-glow"></div><img alt="" hidden><video playsinline muted preload="auto" disablepictureinpicture tabindex="-1" aria-hidden="true"></video></div>
    <div class="guide-card">
      <p class="guide-line" aria-hidden="true"></p><p class="guide-all"></p>
      <div class="guide-tools">
        <button type="button" class="guide-again">Play again</button>
        <button type="button" class="guide-sound">Turn sound on</button>
        <button type="button" class="guide-close">Close</button>
      </div>
    </div>`;
  parent.append(box);
  const $ = s => box.querySelector(s), photo = $('img'), video = $('video'), line = $('.guide-line'), sound = $('.guide-sound');

  let name = null, token = 0, mode = 'off';  // mode: off | load | video | text
  let lines = [], at = -1, length = 0, ended = false, tick = 0, waiting = 0, leaving = 0;
  let begun = 0, spent = 0, running = false; // clock for captions without video
  let wants = store.get(SOUND) === '1';

  const emit = (type, detail) => { for (const fn of [...heard.get(type) ?? []]) fn(detail ?? { name }); };
  const time = () => mode === 'video' ? video.currentTime : spent + (running ? (performance.now() - begun) / 1000 : 0);

  function draw() {
    const t = time(); let i = -1; while (i + 1 < lines.length && lines[i + 1].t <= t) i++;
    if (i !== at) {
      at = i; line.classList.remove('guide-on');
      if (i >= 0) { line.textContent = lines[i].text; void line.offsetWidth; line.classList.add('guide-on'); }
    }
    if (mode === 'text' && running && t >= length) finish();
  }
  function clock(go) {
    clearInterval(tick); tick = 0;
    if (mode === 'text') { if (go && !running) begun = performance.now(); if (!go && running) spent += (performance.now() - begun) / 1000; running = go; }
    if (go) tick = setInterval(draw, 100);
  }
  function finish() { if (ended) return; ended = true; clock(false); draw(); emit('end'); }
  const label = () => { const live = mode === 'video' && !video.muted; sound.textContent = live ? 'Turn sound off' : 'Turn sound on'; sound.hidden = mode === 'text'; };

  async function start() {                  // play from the current position; fall back to silent if refused
    if (document.hidden) return;            // visibilitychange starts it later
    const mine = token;
    video.muted = !(wants && navigator.userActivation?.hasBeenActive !== false);
    try { await video.play(); }
    catch (e) {
      if (mine !== token || e.name === 'AbortError') return;
      video.muted = true;
      try { await video.play(); } catch (e2) { if (mine === token && e2.name !== 'AbortError') textOnly(); return; }
    }
    if (mine === token) { label(); clock(true); }
  }
  function textOnly() {
    if (mode === 'text') return;
    clearTimeout(waiting); clock(false); video.pause(); video.removeAttribute('src'); video.load();
    mode = 'text'; box.classList.add(still ? 'guide-photo' : 'guide-text'); if (still) { photo.src ||= still; photo.hidden = false; } length = Math.max(4, plain(captions[name] ?? '').split(/\s+/).length / PACE + 1);
    lines = timing(captions[name] ?? '', length); at = -1; spent = 0; running = false; label();
    if (!lines.length) return hide();
    reveal(); clock(!document.hidden); draw();
  }
  function reveal() {
    clearTimeout(leaving); box.hidden = false; dodge(true); void box.offsetWidth;
    if (!box.classList.contains('guide-in')) { box.classList.add('guide-in'); emit('start'); }
  }

  /** Shows a clip. Returns false if she was closed earlier in this visit. `force` is for a "Show the guide" button. */
  function play(clip, { force = false } = {}) {
    if (force) store.set(KEY, ''); else if (store.get(KEY)) return false;
    token++; clearTimeout(waiting); clearTimeout(leaving); clock(false); video.pause();
    name = clip; ended = false; at = -1; lines = []; spent = 0; running = false; mode = 'load';
    line.textContent = ''; line.classList.remove('guide-on'); $('.guide-all').textContent = plain(captions[clip] ?? '');
    box.classList.remove('guide-text', 'guide-photo'); photo.hidden = true;
    if (box.classList.contains('guide-in')) { box.classList.remove('guide-in'); }
    if (clips && !clips.includes(clip)) { textOnly(); return true; }
    video.muted = true; video.src = root + clip + (apple() ? '.mp4' : '.webm'); video.load();
    waiting = setTimeout(() => { if (mode === 'load') textOnly(); }, WAIT);
    label();
    return true;
  }
  on(video, 'loadeddata', () => {
    if (mode !== 'load') return;
    clearTimeout(waiting); mode = 'video'; length = video.duration; lines = timing(captions[name] ?? '', Number.isFinite(length) ? length : 16);
    reveal(); label(); start();
  });
  on(video, 'error', () => { if (video.getAttribute('src') && (mode === 'load' || mode === 'video')) textOnly(); });
  on(video, 'ended', finish);
  on(photo, 'error', () => { photo.hidden = true; box.classList.remove('guide-photo'); box.classList.add('guide-text'); });

  function again() {
    ended = false; at = -1;
    if (mode === 'video') { video.currentTime = 0; start(); }
    else if (mode === 'text') { clock(false); spent = 0; clock(true); draw(); }
  }
  function hide() {
    if (mode === 'off') return;
    token++; clearTimeout(waiting); clock(false); video.pause(); mode = 'off';
    box.classList.remove('guide-in');
    leaving = setTimeout(() => { box.hidden = true; video.removeAttribute('src'); video.load(); }, 650);
    emit('hide');
  }
  on($('.guide-again'), 'click', again);
  on(sound, 'click', () => {
    if (mode !== 'video') return;
    wants = video.muted; store.set(SOUND, wants ? '1' : ''); video.muted = !wants; label();
    if (wants) again(); // with sound she starts from the beginning, never in the middle of a sentence
  });
  on($('.guide-close'), 'click', () => { store.set(KEY, '1'); hide(); emit('close'); });
  on(document, 'visibilitychange', () => {
    if (mode === 'off' || mode === 'load' || ended) return;
    if (document.hidden) { video.pause(); clock(false); } else if (mode === 'video') start(); else clock(true);
  });

  // ---- keep clear of the main buttons: slide left until nothing important is underneath ----
  let shift = 0, soon = 0;
  function dodge(now) {
    if (box.hidden) return;
    const w = box.offsetWidth, r = box.getBoundingClientRect(), home = innerWidth - parseFloat(getComputedStyle(box).right) - w;
    const top = innerHeight - box.offsetHeight + (mode === 'text' ? 0 : box.offsetHeight * .04);
    const rects = [...document.querySelectorAll(avoid)].filter(e => !box.contains(e) && !e.closest('[inert]') && e.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) !== false)
      .map(e => e.getBoundingClientRect()).filter(b => b.width && b.bottom > top - 12 && b.top < innerHeight && b.right > 0 && b.left < innerWidth);
    const hits = x => rects.filter(b => b.left < x + w + 16 && b.right > x - 16);
    let best = 0, least = Infinity;
    for (let s = 0; s <= innerWidth * .5 && home - s > 0; s += 12) { const n = hits(home - s).length; if (n < least) { least = n; best = s; } if (!n) break; }
    if (best !== shift || now) { shift = best; box.style.setProperty('--guide-shift', -shift + 'px'); }
  }
  const later = () => { clearTimeout(soon); soon = setTimeout(dodge, 180); };
  addEventListener('scroll', later, { passive: true, capture: true, signal: stop.signal }); on(window, 'resize', later);
  const look = setInterval(() => { if (mode !== 'off') dodge(); }, 800); // panels opening and closing

  return {
    play, hide,
    /** The sound switch of the whole site also decides about her voice. */
    sound(yes) { wants = yes; store.set(SOUND, yes ? '1' : ''); if (mode === 'video') { const was = video.muted; video.muted = !yes; label(); if (yes && was) again(); } },
    on(type, fn) { if (!heard.has(type)) heard.set(type, new Set()); heard.get(type).add(fn); return () => heard.get(type).delete(fn); },
    get closed() { return !!store.get(KEY); },
    destroy() { token++; stop.abort(); clearInterval(tick); clearInterval(look); clearTimeout(waiting); clearTimeout(leaving); clearTimeout(soon); video.pause(); box.remove(); heard.clear(); mode = 'off'; }
  };
}
