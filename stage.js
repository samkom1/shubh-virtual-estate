// Shubh Virtual Estate: Meera inside the rooms. Films made in the exact frame of a 360 view, so film and view are one picture. No libraries.
//
//   const stage = createStage({ base, sound, onStart, onEnd });
//   await stage.play(tour, root, scenes);
//
// A scene: { clip, at, yaw, pitch, fov, lines: [{ t, text }], after: { yaw, by }, light, keep }
//   clip    the name of the film in `base`, without .mp4. Its first and last picture are the empty room
//   at      the spot of the home it was made at. When the visitor stands somewhere else, he is walked there first
//   yaw, pitch, fov   the frame of the film in degrees. fov is the height of the whole film picture
//   lines   her words, t in seconds. They are also what the visitor gets when the film does not come
//   after   a turn of the view when the scene is over, before the next one. `by`: the long way round, in degrees
//   light   'evening' when the film was made in the evening pictures. Without it: day
//   ask     { t, wait, items: [[key, words]] }: buttons that come at t. A choice ends the scene at once. 'next': the next scene, 'free': the visitor looks round by himself,
//           any other key is the answer of play(). wait: she is gone, the buttons stay until one is chosen
//   to      { t, at, yaw }: the film walks to another place. At t the view behind it goes there too, unseen
//   keep    a very wide window cannot show the whole height of the film. 0 keeps the top, .5 the middle, 1 the bottom. Without it .12: her face stays
//
// stage-test.html is the workbench for all of this.
const WIDE = 16 / 9, RAD = Math.PI / 180, PATIENCE = 4500, LONGEST = 9000, FADE = 340;   // ms: so long a film may keep the visitor waiting, so long when it is nearly there
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches, wait = ms => new Promise(r => setTimeout(r, ms)), now = () => performance.now();

/** The view that lies exactly under the film in a window of this shape: { fov, shift } for tour.aim, and `y`, the place of the film in percent. */
export function frameOf(s, w, h) {
  const a = w / h; if (a <= WIDE) return { fov: s.fov, shift: 0, y: 50 };                 // the sides are cut, the height is whole
  const keep = s.keep ?? .12, full = w / WIDE; return { fov: 2 * Math.atan(Math.tan(s.fov * RAD / 2) * WIDE / a) / RAD, shift: (.5 - keep) * (full - h) / (h / 2), y: keep * 100 };
}

/** sound: { get enabled(), enable(), duck(yes) }, the sound of the site. duck: the room goes down while she speaks. */
export function createStage({ base = 'assets/guide/', sound, onStart, onEnd, onMenu } = {}) {
  const box = document.createElement('section'); box.className = 'stage'; box.hidden = true; box.setAttribute('aria-label', 'Meera shows you the home');
  box.innerHTML = '<div class="stage-film"></div><div class="stage-card"><p class="stage-line" aria-hidden="true"></p><p class="stage-all" aria-live="polite"></p><div class="stage-choices" hidden></div><div class="stage-tools"><button type="button" class="stage-sound">Hear Meera</button><button type="button" class="stage-pause" aria-pressed="false">Pause</button><button type="button" class="stage-next">Skip film</button><button type="button" class="stage-menu">Tour menu</button><button type="button" class="stage-skip">Look around myself</button></div></div>';
  const $ = s => box.querySelector(s), screen = $('.stage-film'), line = $('.stage-line'), all = $('.stage-all'), ear = $('.stage-sound');
  const choices = $('.stage-choices'); let run = null, act = null, going = null, picked = null, answer = null; const held = new Set();                       // run: this visit of hers. act: the scene now. held: the reasons to wait

  // ---------------------------------------------------------------- the films. Only the one that plays and the next one are kept
  const films = new Map();
  function film(clip) {
    let v = films.get(clip); if (v && !v.error) return v; if (v) drop(clip);
    v = document.createElement('video'); Object.assign(v, { preload: 'auto', playsInline: true, muted: true, disablePictureInPicture: true, tabIndex: -1, src: base + clip + '.mp4' }); v.setAttribute('aria-hidden', 'true'); v.asked = now(); films.set(clip, v); v.load(); return v;
  }
  function drop(clip) { const v = films.get(clip); if (!v) return; films.delete(clip); empty(v); }
  function empty(v) { v.pause(); v.remove(); v.removeAttribute('src'); v.load(); }          // the browser gives the pictures and the decoder back
  const there = v => { const b = v.buffered; for (let i = 0; i < b.length; i++) if (b.start(i) <= v.currentTime + .1 && b.end(i) >= v.currentTime) return b.end(i); return 0; };
  const whole = v => v.duration > 0 && there(v) >= v.duration - .15;
  /** Can it play to the end without stopping? 0 yes, otherwise the ms it probably still needs. */
  function needs(v) {
    if (v.error || v.networkState === 3) return Infinity; if (!(v.duration > 0)) return LONGEST; if (v.readyState >= 3 && whole(v)) return 0;
    const got = there(v), t = (now() - v.asked) / 1000, rate = got / Math.max(.2, t), left = v.duration - got;
    if (v.readyState === 4 && v.networkState === 1 && got > 1.5) return 0;                 // the browser has enough and has stopped loading by itself
    if (v.readyState === 4 && got > 2 && left / rate < v.duration * .75) return 0;         // the rest comes faster than she speaks
    return rate > 0 ? Math.max(120, (left / rate - v.duration * .75) * 1000) : LONGEST;
  }

  // ---------------------------------------------------------------- waiting
  const free = async mine => { while (run === mine && held.size) await wait(80); return run === mine; };
  const covered = () => !!document.querySelector('dialog[open]');
  function hold(yes, why) {
    if (yes === held.has(why)) return; yes ? held.add(why) : held.delete(why); if (!run) return;
    box.classList.toggle('stage-wait', held.size > 0 && !(held.size === 1 && held.has('hidden'))); if (yes ? held.size === 1 : !held.size) act?.hold(yes);
  }

  // ---------------------------------------------------------------- one scene
  const label = () => { ear.hidden = !!sound?.enabled || !!act?.words || !act && !choices.hidden; };
  function say(text) { if (line.dataset.now === text) return; line.dataset.now = text; line.classList.remove('stage-on'); if (!text) return; line.textContent = text; void line.offsetWidth; line.classList.add('stage-on'); }
  const lineAt = (s, t) => { let text = ''; for (const l of s.lines) if (l.t <= t) text = l.text; return text; };
  const shown = v => new Promise(r => { v.requestVideoFrameCallback ? v.requestVideoFrameCallback(() => r()) : requestAnimationFrame(() => requestAnimationFrame(r)); setTimeout(r, 400); });   // its first picture is really on the screen
  /** Her voice goes down with her picture. */
  function hush(v, ms) { if (v.muted) return; const s = now(), from = v.volume, f = () => { const k = Math.min(1, (now() - s) / ms); v.volume = from * (1 - k); if (k < 1) setTimeout(f, 30); }; f(); }
  const place = s => { const f = frameOf(s, run.root.clientWidth, run.root.clientHeight); return { yaw: s.yaw, pitch: s.pitch, fov: f.fov, shift: f.shift, y: f.y }; };

  // ---------------------------------------------------------------- pause and skip
  const rest = $('.stage-pause'), jump = $('.stage-next'); if (!onMenu) $('.stage-menu').hidden = true;
  const keys = () => { const f = !!act?.frozen; rest.textContent = f ? 'Play' : 'Pause'; rest.setAttribute('aria-pressed', f); rest.disabled = !act; for (const b of [rest, jump]) b.classList.toggle('stage-over', !act); };
  /** The film stands still and stays on the screen, until it is asked to go on. */
  rest.addEventListener('click', () => { act?.freeze(!act.frozen); keys(); });
  /** Only this film: the tour goes on. When the visitor has to decide something at its end, the buttons come at once. */
  jump.addEventListener('click', () => {
    if (!run || !act && answer) return; const s = run.scenes[run.i], k = s.ask?.items.map(i => i[0]) ?? []; if (k.length === 1) picked = k[0]; else if (k.includes('next')) picked = 'next';
    act ? act.end(true) : run.skip = true;
  });
  $('.stage-menu').addEventListener('click', () => onMenu?.());

  // ---------------------------------------------------------------- the choices
  function offer(s) {
    if (!choices.hidden || picked) return; choices.replaceChildren(...s.ask.items.map(([key, words], i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = words; b.dataset.pick = key; if (!i) b.className = 'stage-main'; b.onclick = () => pick(key); return b; }));
    choices.hidden = false; void choices.offsetWidth; box.classList.add('stage-asks');
  }
  function clear() { box.classList.remove('stage-asks'); choices.hidden = true; choices.replaceChildren(); picked = null; }
  function pick(key) { if (picked || !run) return; if (key === 'free') return stop(); picked = key; box.classList.remove('stage-asks'); act ? act.end(true) : answer?.(); }

  /** Plays a film that is ready, or goes through her words. Resolves when the scene is over. */
  function scene(tour, s, v, next) {
    return new Promise(end => {
      let words = !v, visible = false, seen = [0, 0], got = [0, 0], paused = false, frozen = false, turn = 0, gone = false, since = now(), told = words ? s.lines[0]?.t ?? 0 : 0, over = false;   // told: the time of the scene while there is no film
      const last = s.lines.at(-1), long = last ? last.t + Math.max(2.4, last.text.split(/\s+/).length / 2.4) : 0, time = () => words ? told + (paused || frozen ? 0 : (now() - since) / 1000) : v.currentTime;
      const speak = () => sound?.duck?.(!words && !paused && !frozen && !v.muted && !over);
      const show = yes => { visible = yes; v?.classList.toggle('stage-on', yes); };
      async function start(from) {          // begins or goes on, and she is seen when her picture is there
        const mine = ++turn; if (from !== undefined) v.currentTime = from; v.volume = 1;
        try { await v.play(); } catch (e) { if (mine !== turn) return; if (e.name !== 'NotAllowedError') return lost(); v.muted = true; try { await v.play(); } catch { return mine === turn ? lost() : undefined; } }
        if (mine !== turn) return; if (frozen) v.pause(); speak(); await shown(v); if (mine === turn && !over) show(true);
      }
      function lost() {                     // the film cannot go on: she fades while she is still moving, and her words stay
        if (words || over) return; const t = v.currentTime; turn++; hush(v, FADE); show(false); words = true; told = t; since = now(); const c = s.clip; setTimeout(() => drop(c), FADE + 40); speak(); label();
      }
      const me = act = {
        s, get words() { return words; }, get time() { return time(); }, get film() { return words ? null : v; }, get frozen() { return frozen; },
        freeze(yes) {
          if (over || yes === frozen) return; if (words) { if (yes) { told = time(); frozen = true; } else { frozen = false; since = now(); } return; }
          frozen = yes; seen = [0, 0]; if (yes) { if (!paused) v.pause(); } else if (!paused) start(); speak();
        },
        hold(yes) {
          if (yes === paused) return; if (words) { if (yes) told = time(); else since = now(); paused = yes; return; } paused = yes; seen = [0, 0]; turn++; const mine = turn;
          if (yes) { hush(v, FADE); show(false); if (document.hidden) v.pause(); else setTimeout(() => { if (mine === turn) v.pause(); }, FADE); } else if (frozen) { v.pause(); show(true); } else start(Math.max(0, v.currentTime - .4)); speak();
        },
        async again() { const mine = ++turn; show(false); await wait(FADE); if (mine === turn && !over && !paused) { v.muted = !sound?.enabled; start(0); } },   // the sound came on in the middle: from the beginning
        mute(yes) { if (words) return; if (yes) v.muted = true; else if (v.muted) { if (frozen) v.muted = false; else if (paused) { v.muted = false; v.currentTime = 0; } else me.again(); } speak(); },
        fit(ms = 0) { const p = place(s); if (v) v.style.objectPosition = `50% ${p.y}%`; return tour.aim({ ...p, ms }); },
        tick() {
          if (over || paused || frozen) return; const t = time(); say(lineAt(s, t)); if (s.ask && t >= s.ask.t) offer(s); if (s.to && !words && visible && !gone && t >= s.to.t) { gone = true; over_(tour, s); }
          if (words) { if (t >= long) me.end(); return; }
          if (v.ended) return me.end(); if (v.error) return lost();
          if (visible && !v.seeking && !whole(v)) {                       // the line is slow or broken: she leaves before her picture stands still
            const n = now(), b = there(v); if (t !== seen[0]) seen = [t, n]; if (b !== got[0]) got = [b, n];
            if (b - t < .5 || (b - t < 1.3 && n - got[1] > 600) || (n - seen[1] > 150 && v.readyState < 3)) return lost();
          }
          if (whole(v) && next && !films.has(next.clip)) film(next.clip);
        },
        end(quick) { if (over) return; over = true; turn++; say(''); if (act === me) act = null; keys(); if (v) { if (quick) hush(v, FADE); show(false); const c = s.clip; setTimeout(() => { if (films.get(c) === v && !(run && run.scenes.slice(run.i + 1).some(n => n.clip === c))) drop(c); else if (films.get(c) !== v) empty(v); else v.pause(); }, FADE + 60); } sound?.duck?.(false); end(); }
      };
      if (v) { v.style.objectPosition = `50% ${place(s).y}%`; v.muted = !sound?.enabled; screen.append(v); void v.offsetWidth; if (held.size) { paused = true; v.currentTime = 0; } else start(v.currentTime ? 0 : undefined); } else if (held.size) paused = true;
      label(); keys();
    });
  }

  async function over_(tour, s) { going = s.to.at; const ok = await tour.jump(s.to.at, s.to.yaw); if (going === s.to.at) going = null; if (ok && run) tour.marks(false); }

  /** The way to a scene: the light, the spot, the frame, the film. Answers the film, null for words only, false when the visitor took over. */
  async function reach(tour, s, mine) {
    const alive = () => run === mine; const v = film(s.clip); if (!await free(mine)) return false;
    if (s.at && tour.state.here !== s.at) {
      for (let t = now(); alive() && tour.state.busy && now() - t < 6000;) await wait(60); if (!alive()) return false;                      // he is still walking: let him arrive
      if (tour.state.here !== s.at) { going = s.at; const ok = await tour.open(tour.state.home, s.at, s.yaw); going = null; if (!alive() || !ok) return false; tour.marks(false); }
    }
    const evening = /dusk/.test(tour.state.picture ?? ''), want = s.light === 'evening'; if (evening !== want && (evening || want)) { mine.light ??= evening ? 'evening' : 'day'; tour.light(want ? 'evening' : 'day'); }
    if (!want) for (const t = now(); alive() && tour.state.lit > 0 && now() - t < 3200;) await wait(60);   // the evening has gone before her daylight film begins
    const { y, ...p } = place(s); if (!await tour.aim({ ...p, ms: 900 }) || !alive()) return false;
    for (const t = now(); alive();) { if (mine.skip) return null;       // the view stands in the frame of the film. Is the film there?
      const left = needs(v), waited = now() - t; if (!left) break; if (left === Infinity || waited > LONGEST || (waited > PATIENCE && waited + left > LONGEST)) { drop(s.clip); say(''); return alive() ? null : false; }
      if (waited > 900) say('One moment, please.'); await wait(60);
    }
    if (!await free(mine)) return false; const q = place(s); if (Math.abs(q.fov - p.fov) + Math.abs(q.shift - p.shift) > 1e-4 && !await tour.aim({ ...q, ms: 0 })) return false; say(''); return alive() ? v : false;
  }

  /** Plays the scenes of a home one after the other. Answers true at the end, false when the visitor took over. A film that does not come is replaced by her written words. */
  async function play(tour, root, scenes) {
    stop(); if (!scenes?.length) return null; const mine = run = { tour, root, scenes, i: 0, light: null }; held.delete('hidden'); held.delete('dialog'); if (document.hidden) held.add('hidden');
    root.append(box); box.hidden = false; void box.offsetWidth; box.classList.add('stage-in'); box.classList.toggle('stage-wait', held.size > 0); root.classList.add('staged'); line.dataset.now = ''; line.textContent = ''; label(); keys(); tour.marks(false); onStart?.();
    mine.clock = setInterval(() => { const c = covered(); if (c !== held.has('dialog')) hold(c, 'dialog'); act?.tick(); }, 60);
    for (; mine.i < scenes.length; mine.i++) {
      const s = scenes[mine.i], next = scenes[mine.i + 1]; all.textContent = s.lines.map(l => l.text).join(' '); ear.textContent = s.who ? 'Turn sound on' : 'Hear ' + (s.by ?? 'Meera'); box.setAttribute('aria-label', s.who ? s.who + ' speaks to you' : (s.by ?? 'Meera') + ' shows you the home');
      const v = await reach(tour, s, mine); if (run !== mine) return false; if (v === false) { stop(); return false; }
      if (mine.skip) { mine.skip = false; if (films.has(s.clip)) drop(s.clip); } else await scene(tour, s, v, next); if (run !== mine) return false; if (s.to && tour.state.here !== s.to.at) { going = s.to.at; const ok = await tour.open(tour.state.home, s.to.at, s.to.yaw); going = null; if (run !== mine || !ok) return false; } await wait(calm() ? 0 : FADE); if (!await free(mine)) return false;
      if (s.ask) { if (!picked && s.ask.wait) { offer(s); label(); await new Promise(r => { answer = r; }); answer = null; if (run !== mine) return false; } const got = picked; clear(); if (got && got !== 'next') { close(); return got; } }
      if (s.after) { const f = next ? frameOf(next, root.clientWidth, root.clientHeight) : { fov: null, shift: 0 }; if (!await tour.aim({ pitch: -6, fov: f.fov, shift: f.shift, ms: 2400, ...s.after })) { if (run === mine) stop(); return false; } if (run !== mine) return false; }
    }
    close(); return true;
  }
  function close() {
    const { tour, root, light, clock, scenes } = run; run = null; clearInterval(clock); clear(); answer?.(); act?.end(true); going = null; say(''); sound?.duck?.(false); if (light) tour.light(light); tour.marks(true); tour.relax(); box.classList.remove('stage-in', 'stage-wait'); root.classList.remove('staged');
    setTimeout(() => { if (run) return; box.hidden = true; for (const c of [...films.keys()]) if (films.get(c).isConnected || scenes.some(s => s.clip === c)) drop(c); }, 500); onEnd?.();
  }
  function stop() { if (run) close(); }

  // ---------------------------------------------------------------- the visitor
  ear.addEventListener('click', () => { sound?.enable(); }); $('.stage-skip').addEventListener('click', stop);
  // taking hold of the view, or a key, gives it back to the visitor at once
  let from = null; const view = e => !!run && !!e.target.closest?.('.tour-view');
  addEventListener('pointerdown', e => { from = view(e) ? [e.clientX, e.clientY] : null; }, true); addEventListener('pointerup', () => { from = null; }, true);
  addEventListener('pointermove', e => { if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 7) { from = null; stop(); } }, true);
  addEventListener('wheel', e => { if (view(e)) stop(); }, { capture: true, passive: true });
  addEventListener('keydown', e => { if (!run || covered() || held.has('ask') || e.target.matches?.('input,textarea,select')) return; if (/^(Arrow|[-+=0]$)/.test(e.key)) stop(); else if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); stop(); } }, true);
  document.addEventListener('visibilitychange', () => hold(document.hidden, 'hidden'));
  addEventListener('resize', () => { act?.fit(0); });

  return {
    play, stop,
    /** Fetches the first film early. */
    load(scenes) { if (scenes?.[0]) film(scenes[0].clip); },
    /** Gives back every film that does not play now. Call it when the visitor leaves the rooms. */
    free() { for (const c of [...films.keys()]) if (!run?.scenes.some(s => s.clip === c) && !films.get(c).isConnected) drop(c); },
    /** true: she waits, and the empty room is seen. false: she goes on. A second word keeps reasons apart. Menus (dialog) and a hidden tab are noticed without it. */
    pause(yes, why = 'page') { hold(!!yes, why); },
    /** The sound switch of the site. Turned on in the middle of a scene, she starts that scene again. */
    sound(yes) { label(); act?.mute(!yes); },
    get playing() { return !!run; },
    /** The spot she is walking the visitor to, or null. */
    get going() { return going; },
    /** For tests. */
    get state() { const v = act?.film; return { playing: !!run, scene: run?.i ?? null, clip: act?.s.clip ?? null, words: !!act?.words, time: act?.time ?? null, seen: !!v?.classList.contains('stage-on'), muted: v?.muted ?? null, held: [...held], films: [...films.keys()], line: line.classList.contains('stage-on') ? line.textContent : '' }; }
  };
}
