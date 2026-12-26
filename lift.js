// Shubh Virtual Estate: the lift, from the lobby to a home. No libraries.
//
//   const lift = createLift(element, { homes: [{ id, name, floor }], sound, onArrive: id => tour.open(id) });
//   lift.open();            the panel
//   lift.ride('F14-02');    straight there from the lobby. lift.ride('F14-02', 1): from floor 1
//
// onArrive is called as soon as the doors have closed, so the home can load behind them.
// If it returns a promise, the ride lasts until the promise is done. Only then do the doors open.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const el = (tag, cls, props) => Object.assign(document.createElement(tag), cls ? { className: cls } : null, props);
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const later = ms => new Promise(r => setTimeout(r, ms));
const CLOSE = 820, OPEN = 1250;             // ms for the doors

export function createLift(element, options = {}) {
  const { homes = [], sound, onArrive, onClose } = options;
  const stop = new AbortController(), on = (t, type, fn, extra) => t.addEventListener(type, fn, { signal: stop.signal, ...extra });
  const top = Math.max(1, ...homes.map(h => h.floor));

  const root = el('div', 'lift'); root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Lift');
  root.innerHTML = `
    <div class="lift-cabin" aria-hidden="true">
      <div class="lift-stone"></div>
      <div class="lift-frame"><div class="lift-shaft"></div>
        <div class="lift-door lift-left"><i></i></div><div class="lift-door lift-right"><i></i></div>
        <div class="lift-gap"><i></i></div>
      </div>
      <div class="lift-head"><i class="lift-up"></i><b class="lift-number">G</b></div>
      <div class="lift-lamp"></div>
    </div>
    <div class="lift-plain" aria-hidden="true"><b></b><span></span></div>
    <button type="button" class="lift-skip">Skip</button>
    <div class="lift-wall"><div class="lift-panel"><div class="lift-plate">
      <i class="lift-screw"></i><i class="lift-screw"></i><i class="lift-screw"></i><i class="lift-screw"></i>
      <div class="lift-display" aria-hidden="true"><i class="lift-up"></i><b>G</b></div>
      <h2 tabindex="-1">Choose a home</h2>
      <div class="lift-homes"></div>
      <button type="button" class="lift-stay">Stay in the lobby</button>
    </div></div></div>
    <p class="lift-say" aria-live="polite"></p>`;
  element.append(root);
  const $ = s => root.querySelector(s), cabin = $('.lift-cabin'), frame = $('.lift-frame'), number = $('.lift-number'), say = $('.lift-say'), list = $('.lift-homes'), gap = $('.lift-gap i'), plain = $('.lift-plain');
  for (const h of [...homes].reverse().sort((a, b) => b.floor - a.floor)) {   // the highest floor on top, as in a real lift
    const b = el('button', 'lift-home', { type: 'button' }); b.dataset.id = h.id; b.setAttribute('aria-label', `${h.name}, floor ${h.floor}`);
    b.innerHTML = '<i class="lift-key"></i><b></b><span></span>'; b.children[0].textContent = h.floor; b.children[1].textContent = h.name; b.children[2].textContent = `Floor ${h.floor}`; list.append(b);
  }

  let state = 'shut', before = null, trip = null, frameId = 0;
  function show(mode) {                     // full screen shows one element only, so the lift moves into it when needed
    const full = document.fullscreenElement, host = full && !full.contains(element) ? full : element; if (root.parentNode !== host) host.append(root);
    if (root.hidden) before = document.activeElement;
    root.hidden = false; root.dataset.mode = mode; void root.offsetWidth; state = mode;
  }
  function shut(giveBack) { cancelAnimationFrame(frameId); state = 'shut'; root.hidden = true; root.classList.remove('lift-seen'); if (giveBack) before?.focus?.({ preventScroll: true }); before = null; }

  /** The panel. */
  function open() {
    if (state !== 'shut') return; for (const b of list.children) b.classList.remove('lift-lit');
    show('panel'); root.classList.add('lift-seen'); $('.lift-panel h2').focus({ preventScroll: true }); say.textContent = '';
  }
  async function close() { if (state !== 'panel') return; state = 'closing'; root.classList.remove('lift-seen'); await later(calm() ? 0 : 320); if (state !== 'closing') return; shut(true); onClose?.(); }

  // ---- the ride: where the cabin is, in floors, worked out frame by frame
  function plan(floor) {                    // top speed that makes this trip last as long as it should
    const T = 1.1 + 1.45 * (floor / Math.max(top, 19)) ** .8; let lo = .2, hi = 40;
    for (let i = 0; i < 24; i++) { const vmax = (lo + hi) / 2; let x = 0, v = 0, t = 0; while (floor - x > .012 && t < 20) { [x, v] = move(x, v, floor, vmax, 1 / 60); t += 1 / 60; } if (t > T) lo = vmax; else hi = vmax; }
    return hi;
  }
  function move(x, v, goal, vmax, dt) {
    const want = Math.min(vmax, 3.1 * Math.max(0, goal - x) + .02), up = Math.max(1.5, vmax * 1.7) * dt; v += clamp(want - v, -up * 3, up); return [Math.min(goal, x + v * dt), v];
  }

  async function ride(id, start = 0) {
    const home = homes.find(h => h.id === id); if (!home || state === 'ride' || state === 'doors') return false;
    const quick = calm(), me = trip = { home, start, ready: false, skip: false, failed: false };
    show('ride'); root.classList.remove('lift-seen', 'lift-go', 'lift-through'); say.textContent = `Going up to ${home.name}, floor ${home.floor}.`; number.textContent = start < 1 ? 'G' : start; $('.lift-skip').focus({ preventScroll: true });
    if (quick) { plain.children[0].textContent = home.floor; plain.children[1].textContent = home.name; root.classList.add('lift-calm'); } else root.classList.remove('lift-calm');
    frame.style.setProperty('--open', 1); void root.offsetWidth; root.classList.add('lift-seen');
    if (quick) await later(320);
    else {                                  // the doors close in front of the visitor
      sound?.cue?.('lift-close'); sound?.scene?.('lift', 0);
      await tween(CLOSE, k => frame.style.setProperty('--open', (1 - inOut(k)).toFixed(4)), () => me.skip); frame.style.setProperty('--open', 0);
    }
    if (trip !== me) return false;
    root.classList.add('lift-closed');
    // Behind closed doors the home may load as long as it needs.
    const loaded = Promise.resolve().then(() => onArrive?.(home.id)).then(ok => { if (ok === false) me.failed = true; }, () => { me.failed = true; }).then(() => { me.ready = true; });
    const slow = setTimeout(() => { if (trip === me && !me.ready) say.textContent = 'Almost there.'; }, 7000);
    if (quick) { const t = performance.now(); await loaded; await later(Math.max(0, 900 - (performance.now() - t))); }
    else await travel(me);
    clearTimeout(slow); if (trip !== me) return false;
    say.textContent = me.failed ? '' : `Floor ${home.floor}. ${home.name}.`;
    state = 'doors'; root.classList.remove('lift-closed'); sound?.scene?.('home');
    if (quick) { root.classList.remove('lift-seen'); await later(340); }
    else {                                  // the doors open, and the visitor steps through
      sound?.cue?.('lift-open'); root.classList.add('lift-through');
      const fast = me.skip; if (fast) root.classList.add('lift-fast');
      await tween(fast ? 520 : OPEN, k => { frame.style.setProperty('--open', inOut(clamp(k / .8, 0, 1)).toFixed(4)); const z = inOut(clamp((k - .28) / .72, 0, 1)); cabin.style.transform = `scale(${1 + z * 1.15})`; cabin.style.opacity = 1 - smooth(clamp((k - .62) / .38, 0, 1)); });
      root.classList.remove('lift-through', 'lift-fast');
    }
    if (trip !== me) return false;
    const inside = root.contains(document.activeElement); trip = null; shut(false); cabin.style.transform = cabin.style.opacity = ''; if (inside) element.querySelector('h2[tabindex]')?.focus({ preventScroll: true });
    return !me.failed;
  }
  const inOut = k => k * k * k * (k * (k * 6 - 15) + 10), smooth = k => k * k * (3 - 2 * k);
  function tween(ms, fn, hurry) {
    return new Promise(done => { let k = 0, t = performance.now(); const f = n => { if (state === 'shut') return done(); k = Math.min(1, k + Math.min(250, n - t) / ms * (hurry?.() ? 4 : 1)); t = n; fn(k); k < 1 ? frameId = requestAnimationFrame(f) : done(); }; frameId = requestAnimationFrame(f); });
  }
  function travel(me) {
    const goal = me.home.floor, vmax = plan(Math.max(1, goal - me.start)); let x = me.start, v = 0, t = performance.now(), shown = me.start, told = -1, still = 0, landed = 0; root.classList.add('lift-go');
    return new Promise(done => {
      const f = n => {
        if (trip !== me) return done(); const dt = clamp((n - t) / 1000, 0, .25), small = Math.max(1, Math.ceil(dt * 60)); t = n; const was = v;      // real time in small steps, so a slow screen gets the same ride
        // Not ready yet: the cabin slows down below the floor and keeps drifting. It never stops at a closed door without a reason.
        const hold = !me.ready, stopAt = hold ? goal - .42 : goal;
        if (me.skip && me.ready && !landed) { x = goal; v = 0; } else for (let i = 0; i < small; i++) [x, v] = move(x, v, stopAt, vmax, dt / small);
        if (hold) still += dt * .55;        // the light in the gap goes on moving while we wait
        const now = x > goal - .5 && !hold ? goal : Math.min(goal - 1, Math.floor(x + .5)); if (now !== shown) { shown = now; number.textContent = shown < 1 ? 'G' : shown; }
        // One line of light for every floor. Close together at speed, so it glows and does not flicker.
        const speed = v / vmax, blur = clamp(v / 7, 0, 1); gap.style.setProperty('--at', (((x + still) % 1 + 1) % 1).toFixed(4)); gap.style.setProperty('--blur', blur.toFixed(3));
        root.style.setProperty('--glow', (.35 + .4 * Math.max(speed, hold ? .25 : 0)).toFixed(3));
        const push = clamp((v - was) / Math.max(dt, .001) / (vmax * 1.7), -1, 1); sway += (push - sway) * (1 - Math.exp(-dt * 7)); cabin.style.transform = `translateY(${(sway * 5).toFixed(2)}px) scale(${(1.004 + Math.abs(sway) * .002).toFixed(4)})`;
        const s = Math.round(speed * 10) / 10; if (s !== told) { told = s; sound?.scene?.('lift', s); }
        if (!hold && goal - x <= .012) { if (!landed) { landed = n; number.textContent = goal; sound?.cue?.('lift-arrive'); sound?.scene?.('lift', 0); root.classList.remove('lift-go'); } if (n - landed > (me.skip ? 60 : 320)) return done(); }
        frameId = requestAnimationFrame(f);
      };
      let sway = 0; frameId = requestAnimationFrame(f);
    });
  }
  function skip() { if (trip) trip.skip = true; }

  on(list, 'click', async e => {
    const b = e.target.closest('.lift-home'); if (!b || state !== 'panel') return; state = 'chosen'; b.classList.add('lift-lit'); sound?.cue?.('select');
    await later(calm() ? 120 : 420); if (state !== 'chosen') return; root.classList.remove('lift-seen'); await later(calm() ? 0 : 260); if (state === 'chosen') ride(b.dataset.id);
  });
  on(list, 'keydown', e => { const all = [...list.children], i = all.indexOf(e.target), d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d || i < 0) return; e.preventDefault(); all[(i + d + all.length) % all.length].focus(); });
  on($('.lift-stay'), 'click', close);
  on(root, 'click', e => { if (state === 'ride') skip(); else if (state === 'panel' && e.target.classList.contains('lift-wall')) close(); });
  // While the lift is on screen it has the keyboard, also when the home behind the doors has taken the focus.
  on(window, 'keydown', e => {
    if (state === 'shut') return;
    if (state !== 'panel') { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { skip(); e.preventDefault(); } e.stopImmediatePropagation(); if (e.key === 'Tab') e.preventDefault(); return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); }
    else if (e.key === 'Tab') { const all = [...root.querySelectorAll('.lift-panel button')], i = all.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === all.length - 1 || i < 0) { e.preventDefault(); all.at(e.shiftKey ? -1 : 0).focus(); } }
  }, { capture: true });

  return {
    open, ride, close,
    /** 'shut', 'panel', 'ride' or 'doors'. */
    get state() { return state === 'closing' || state === 'chosen' ? 'panel' : state; },
    destroy() { trip = null; cancelAnimationFrame(frameId); state = 'shut'; stop.abort(); root.remove(); }
  };
}
