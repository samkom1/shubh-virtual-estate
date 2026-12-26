// Shubh Virtual Estate: quiet sound, made in code with the Web Audio API. No files, no music.

const KEY = 'shubh-sound';
const SOFTER = 10 ** (-13 / 20);             // the room while Meera speaks
const MELT = .62;                           // time constant: about two seconds from one scene to the next
const AHEAD = 1.4;                          // seconds planned in advance
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const db = v => 10 ** (v / 20);

export function createSound(options = {}) {
  const { onChange, context } = options;    // `context` is only for measuring: pass an OfflineAudioContext
  let ac = null, master, room, wet, noise, scenes = null, on = false, quiet = false, talk, wanted = null, level = 0, timer = 0, sleep = 0, planned = 0, lastSet = 0, late = 0;
  const lastCue = {};
  const stop = new AbortController();
  const memory = { get: () => { try { return localStorage.getItem(KEY); } catch { return null; } }, set: v => { try { localStorage.setItem(KEY, v); } catch { /* private mode */ } } };

  // ------------------------------------------------------------------ building blocks
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filter = (type, freq, q, to) => { const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; if (to) f.connect(to); return f; };
  // Long noise whose end melts into its beginning. The lengths have no common beat, so nothing repeats together.
  function makeNoise(seconds, brown) {
    const rate = ac.sampleRate, n = Math.floor(seconds * rate), fade = Math.floor(rate * .8), out = ac.createBuffer(2, n, rate);
    for (let c = 0; c < 2; c++) {
      const raw = new Float32Array(n + fade); let a = 0, b = 0, d = 0, e = 0, sum = 0;
      for (let i = 0; i < raw.length; i++) {
        const w = Math.random() * 2 - 1;
        if (brown) { a = a * .9965 + w * .06; raw[i] = a; }
        else { a = .99765 * a + w * .099046; b = .963 * b + w * .2965164; d = .57 * d + w * 1.0526913; raw[i] = (a + b + d + w * .1848) * .16; }
      }
      const o = out.getChannelData(c); o.set(raw.subarray(0, n));
      for (let i = 0; i < fade; i++) { const k = i / fade; o[i] = raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k); }
      for (let i = 0; i < n; i++) sum += o[i] * o[i]; const r = .2 / Math.sqrt(sum / n); for (let i = 0; i < n; i++) o[i] *= r;
    }
    return out;
  }
  function bed(buffer, to) { const s = ac.createBufferSource(); s.buffer = buffer; s.loop = true; s.connect(to); s.start(0, rnd(0, buffer.duration)); return s; }
  function makeRoom(seconds) {              // a large soft room
    const rate = ac.sampleRate, n = Math.floor(seconds * rate), ir = ac.createBuffer(2, n, rate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { const t = i / n, k = .5 - .42 * t; y += ((Math.random() * 2 - 1) - y) * k; d[i] = y * Math.exp(-6.2 * t) * Math.min(1, i / (rate * .012)); } }
    return ir;
  }
  // A short puff of noise. Everything starts and ends at silence, so there are no clicks.
  function puff(to, t, { length = .1, attack = .006, peak = .1, from = 800, till = from, q = .8, type = 'bandpass', pan = 0, src = noise.pink }) {
    const s = ac.createBufferSource(), f = filter(type, from, q), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = src;
    f.frequency.setValueAtTime(from, t); if (till !== from) f.frequency.exponentialRampToValueAtTime(till, t + length);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + attack); g.gain.setTargetAtTime(0, t + attack, (length - attack) / 4.5); g.gain.linearRampToValueAtTime(0, t + length + .12);
    p.pan.value = pan; s.connect(f); f.connect(g); g.connect(p); p.connect(to); s.start(t, rnd(0, src.duration - length - 1)); s.stop(t + length + .14);
  }
  function swell(to, t, { length, peak, from, till, q = .6, pan = 0, drift = 0 }) {      // slow rise and fall
    const s = ac.createBufferSource(), f = filter('bandpass', from, q), g = ac.createGain(), p = ac.createStereoPanner(); s.buffer = noise.pink; s.loop = true;
    f.frequency.setValueAtTime(from, t); f.frequency.linearRampToValueAtTime(till, t + length / 2); f.frequency.linearRampToValueAtTime(from, t + length);
    const n = 48, shape = new Float32Array(n); for (let i = 0; i < n; i++) shape[i] = peak * Math.sin(Math.PI * i / (n - 1)) ** 2; g.gain.setValueAtTime(0, t); g.gain.setValueCurveAtTime(shape, t + .001, length);
    p.pan.setValueAtTime(pan, t); p.pan.linearRampToValueAtTime(clamp(pan + drift, -1, 1), t + length);
    s.connect(f); f.connect(g); g.connect(p); p.connect(to); s.start(t, rnd(0, 9)); s.stop(t + length + .02);
  }
  function thump(to, t, { freq = 70, peak = .1, length = .16, pan = 0 }) {
    const o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(); o.frequency.setValueAtTime(freq * 1.35, t); o.frequency.exponentialRampToValueAtTime(freq, t + length * .5);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + .009); g.gain.setTargetAtTime(0, t + .009, length / 4); g.gain.linearRampToValueAtTime(0, t + length + .1); p.pan.value = pan; o.connect(g); g.connect(p); p.connect(to); o.start(t); o.stop(t + length + .12);
  }

  // ------------------------------------------------------------------ scenes
  function build() {
    master = gain(0); const soft = ac.createWaveShaper(), curve = new Float32Array(2049);  // straight up to half, then bends: it can never clip
    for (let i = 0; i < curve.length; i++) { const x = i / 1024 - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a < .5 ? a : .5 + .3 * Math.tanh((a - .5) / .3)); }
    soft.curve = curve; const low = filter('highpass', 28, .6, soft); talk = gain(quiet ? SOFTER : 1, low); master.connect(talk); soft.connect(ac.destination);
    noise = { pink: makeNoise(23.7), brown: makeNoise(17.3, true) };
    room = ac.createConvolver(); room.buffer = makeRoom(2.8); wet = gain(.9, master); room.connect(wet);

    const scene = (make) => { const out = gain(0, master), send = gain(0, room), s = { out, send, want: 0, drifts: [], events: [] }; make(s); return s; };
    const layer = (s, src, { type = 'lowpass', freq, q = .5, level, second }) => { const g = gain(level, s.out), f = filter(type, freq, q, g); const n = bed(src, second ? filter(second[0], second[1], .5, f) : f); restless(s, n); return { g: g.gain, f: f.frequency, level, freq }; };
    // The speed of each layer wanders, so the noise never meets itself again: there is no loop to notice.
    const restless = (s, n) => s.drifts.push({ param: n.playbackRate, lo: .86, hi: 1.14, every: [2, 5], tau: 2, next: 0 });
    // drift: a value wanders slowly and never in the same way twice
    const drift = (s, param, lo, hi, every = [2.5, 6], tau = 1.6) => s.drifts.push({ param, lo, hi, every, tau, next: 0 });
    const event = (s, gap, play, first) => s.events.push({ gap, play, next: null, first });

    scenes = {
      land: scene(s => {
        const wind = layer(s, noise.pink, { type: 'bandpass', freq: 320, q: .45, level: db(-19), second: ['lowpass', 1100] }), low = layer(s, noise.brown, { freq: 170, level: db(-27) });
        drift(s, wind.g, db(-27), db(-17), [2, 6], 2); drift(s, wind.f, 230, 470, [2, 5], 2); drift(s, low.g, db(-32), db(-25));
        event(s, () => rnd(5, 13), t => {    // a far bird: two to four soft falling or rising notes, almost only echo
          const n = 2 + Math.floor(rnd(0, 3)), pan = rnd(-.8, .8), base = rnd(2500, 3700), v = db(rnd(-37, -31)); let at = t;
          for (let i = 0; i < n; i++) {
            const o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(), l = rnd(.05, .11), f = base * rnd(.88, 1.12);
            o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(f * rnd(.78, 1.18), at + l); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + l * .4); g.gain.linearRampToValueAtTime(0, at + l); p.pan.value = pan;
            o.connect(g); g.connect(p); p.connect(s.send); p.connect(gain(.22, s.out)); o.start(at); o.stop(at + l + .01); at += l + rnd(.05, .16);
          }
        }, 3);
      }),
      build: scene(s => {
        const rumble = layer(s, noise.brown, { freq: 105, level: db(-20) }), air = layer(s, noise.pink, { type: 'bandpass', freq: 260, q: .5, level: db(-29) });
        const work = gain(0, s.out), machine = filter('bandpass', 180, .9, work); restless(s, bed(noise.brown, machine)); s.work = work.gain;
        drift(s, rumble.g, db(-24), db(-18)); drift(s, air.g, db(-34), db(-27)); drift(s, machine.frequency, 130, 250, [.9, 2.6], .7);
        event(s, p => rnd(2.6, 6) - p * 1.7, (t, p) => {   // far movement: something heavy set down, or a slow slide
          const pan = rnd(-.7, .7), v = db(-30 + p * 7);
          if (Math.random() < .55) { thump(s.out, t, { freq: rnd(52, 84), peak: v * 1.6, length: rnd(.2, .34), pan }); puff(s.send, t, { from: rnd(240, 460), length: .22, attack: .012, peak: v * 1.3, pan }); }
          else swell(s.out, t, { length: rnd(1.4, 2.8), peak: v * 1.5, from: rnd(170, 260), till: rnd(320, 480), q: 1, pan, drift: rnd(-.4, .4) });
        }, 1);
      }),
      dusk: scene(s => {
        const air = layer(s, noise.pink, { freq: 480, level: db(-24) }), city = layer(s, noise.brown, { type: 'bandpass', freq: 140, q: .5, level: db(-22) });
        drift(s, air.g, db(-29), db(-23)); drift(s, air.f, 340, 620); drift(s, city.g, db(-26), db(-20));
        event(s, () => rnd(7, 15), t => { const side = Math.random() < .5 ? -1 : 1; swell(s.out, t, { length: rnd(5, 8.5), peak: db(rnd(-27, -23)), from: rnd(190, 260), till: rnd(300, 420), pan: -.6 * side, drift: 1.2 * side }); }, 4);
      }),
      water: scene(s => {
        const calm = layer(s, noise.pink, { type: 'bandpass', freq: 420, q: .4, level: db(-28), second: ['lowpass', 900] }), low = layer(s, noise.brown, { freq: 140, level: db(-29) });
        drift(s, calm.g, db(-33), db(-26), [1.5, 4], 1.1); drift(s, calm.f, 300, 560, [1.5, 4], 1.1); drift(s, low.g, db(-33), db(-27));
        event(s, () => rnd(1.6, 4.6), t => { // a small lap at the edge, sometimes answered by a second
          const pan = rnd(-.6, .6), v = db(rnd(-31, -25)), n = Math.random() < .45 ? 2 : 1;
          for (let i = 0; i < n; i++) { const at = t + i * rnd(.32, .6), l = rnd(.5, .95); swell(s.out, at, { length: l, peak: v * (i ? .6 : 1), from: rnd(420, 560), till: rnd(760, 1050), q: .9, pan }); swell(s.send, at + .1, { length: l * .7, peak: v * .4, from: 900, till: 620, q: .8, pan }); }
        }, .8);
      }),
      lobby: scene(s => {
        const hall = layer(s, noise.brown, { freq: 125, level: db(-26) }), air = layer(s, noise.pink, { type: 'bandpass', freq: 240, q: .5, level: db(-31) });
        drift(s, hall.g, db(-29), db(-24), [4, 9], 3); drift(s, air.g, db(-35), db(-30), [3, 8], 2.5);
        event(s, () => rnd(9, 20), t => puff(s.send, t, { from: rnd(300, 620), length: .16, attack: .03, peak: db(rnd(-34, -28)), pan: rnd(-.6, .6) }), 6);
      }),
      lift: scene(s => {                    // inside the lift: a soft low hum of air that rises and falls with the speed
        const cabin = layer(s, noise.brown, { freq: 170, level: db(-28) }), run = gain(0, s.out), motor = filter('bandpass', 95, 1.1, run), rush = gain(0, s.out), shaft = filter('bandpass', 380, .5, rush);
        restless(s, bed(noise.brown, motor)); restless(s, bed(noise.pink, shaft)); s.speed = p => { const t = ac.currentTime; run.gain.setTargetAtTime(p > .01 ? db(-34 + 18 * p) : 0, t, .22); motor.frequency.setTargetAtTime(80 + 75 * p, t, .3); rush.gain.setTargetAtTime(p > .01 ? db(-46 + 15 * p) : 0, t, .25); };
        drift(s, cabin.g, db(-30), db(-26), [2, 5], 1.4);
      }),
      home: scene(s => {
        const tone = layer(s, noise.brown, { freq: 150, level: db(-34) }), trees = layer(s, noise.pink, { type: 'bandpass', freq: 900, q: .4, level: db(-38), second: ['lowpass', 2200] });
        drift(s, tone.g, db(-36), db(-32), [4, 9], 3); drift(s, trees.g, db(-44), db(-35), [2, 6], 1.8); drift(s, trees.f, 650, 1250, [2, 6], 1.8);
      })
    };
  }
  const loud = { land: () => 1, build: p => .55 + .45 * p, dusk: () => 1, water: () => 1, lobby: () => 1, lift: () => 1, home: () => 1 };

  function apply() {                        // send the wanted scene to the mixer
    if (!scenes) return; const t = ac.currentTime; lastSet = t;
    for (const [name, s] of Object.entries(scenes)) {
      const w = wanted?.name === name ? loud[name](wanted.p) : 0;
      if (Math.abs(w - s.want) > .004 || (w && s.p !== wanted.p)) {
        if (w && !s.want) for (const e of s.events) e.next = null;
        s.want = w; s.p = wanted?.p ?? 0; s.out.gain.setTargetAtTime(w, t, MELT); s.send.gain.setTargetAtTime(w, t, MELT);
        s.speed?.(w ? s.p : 0);
        s.work?.setTargetAtTime(db(-34 + 16 * s.p) * (s.p > .02 ? 1 : 0), t, .8);
      }
    }
  }
  function pump(horizon = AHEAD) {          // plan the next moment
    if (!scenes || !on) return; const t = ac.currentTime, end = t + horizon;
    for (const s of Object.values(scenes)) {
      if (!s.want) continue;
      for (const d of s.drifts) while (d.next < end) { const at = Math.max(t, d.next); d.param.setTargetAtTime(rnd(d.lo, d.hi), at, d.tau); d.next = at + rnd(...d.every); }
      for (const e of s.events) { if (e.next === null || e.next < t - 1) e.next = t + (e.first ?? 1) * rnd(.6, 1.4); while (e.next < end) { e.play(Math.max(e.next, t + .02), s.p); e.next += e.gap(s.p); } }
    }
  }

  // ------------------------------------------------------------------ cues
  const cues = {
    lights(t) { const n = 5; for (let i = 0; i < n; i++) { const at = t + i * .105 + rnd(-.008, .008), pan = -.5 + i / (n - 1), v = db(-23 - i * .7); puff(master, at, { from: rnd(1500, 1900), length: .035, attack: .0025, peak: v, q: .9, pan }); thump(master, at + .002, { freq: 145, peak: v * .3, length: .05, pan }); puff(room, at, { from: 1100, length: .05, attack: .004, peak: v * .5, pan }); } },
    door(t) { swell(master, t, { length: 1.5, peak: db(-21), from: 330, till: 760, q: .8, pan: -.3, drift: .6 }); swell(master, t + .06, { length: 1.35, peak: db(-28), from: 1500, till: 2300, q: .7, pan: -.3, drift: .6 }); swell(room, t + .1, { length: 1.3, peak: db(-27), from: 420, till: 640, pan: .1 }); thump(master, t + 1.36, { freq: 78, peak: db(-25), length: .18, pan: .3 }); },
    step(t) {
      const wood = wanted?.name === 'home', pan = rnd(-.12, .12), v = db(rnd(-27, -24)), k = rnd(.9, 1.1);
      if (wood) { thump(master, t, { freq: 92 * k, peak: v * .85, length: .11, pan }); puff(master, t, { from: 360 * k, length: .07, attack: .004, peak: v * 1.1, pan }); }
      else { thump(master, t, { freq: 74 * k, peak: v * .5, length: .08, pan }); puff(master, t, { from: 820 * k, length: .045, attack: .003, peak: v * .95, pan }); puff(room, t, { from: 700 * k, length: .06, attack: .004, peak: v * .8, pan }); }
      puff(master, t + .07 * k, { from: 520 * k, length: .06, attack: .012, peak: v * .4, pan });
    },
    'lift-close'(t) { swell(master, t, { length: .95, peak: db(-25), from: 260, till: 520, q: .9 }); swell(room, t + .1, { length: .8, peak: db(-31), from: 340, till: 460 }); thump(master, t + .84, { freq: 64, peak: db(-23), length: .2 }); puff(master, t + .85, { from: 300, length: .09, attack: .012, peak: db(-28) }); },
    'lift-arrive'(t) {                      // the cabin settles, and one soft, round tone: felt more than heard
      thump(master, t, { freq: 58, peak: db(-26), length: .3 });
      for (const [f, v, l] of [[523, -33, 1.1], [1047, -45, .55], [262, -39, .9]]) { const o = ac.createOscillator(), g = ac.createGain(), at = t + .12; o.frequency.value = f; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(db(v), at + .03); g.gain.setTargetAtTime(0, at + .03, l / 5); g.gain.linearRampToValueAtTime(0, at + l + .15); o.connect(g); g.connect(master); g.connect(room); o.start(at); o.stop(at + l + .17); }
    },
    'lift-open'(t) { puff(master, t, { from: 260, length: .1, attack: .014, peak: db(-29) }); swell(master, t + .04, { length: 1.25, peak: db(-25), from: 480, till: 240, q: .9 }); swell(room, t + .12, { length: 1.2, peak: db(-29), from: 420, till: 300 }); },
    select(t) { puff(master, t, { from: 2100, length: .022, attack: .002, peak: db(-29), q: .8 }); }
  };

  // ------------------------------------------------------------------ on and off
  const hidden = () => !context && document.hidden;
  function fade() {                         // the one place that decides whether anything is heard
    if (!ac) return; const up = on && !hidden(), t = ac.currentTime; clearTimeout(sleep); clearInterval(timer); timer = 0;
    if (up) {
      if (!context) ac.resume().catch(() => {});
      if (!level) { master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(1, t + .02, .55); }
      level = 1; apply(); pump(); if (!context) timer = setInterval(pump, 400);
    } else {
      if (level) { master.gain.cancelScheduledValues(t); master.gain.setTargetAtTime(0, t, .16); }
      level = 0; if (!context) sleep = setTimeout(() => { if (!level) ac.suspend().catch(() => {}); }, 1300);
    }
  }
  function start() {
    if (!ac) { const Make = window.AudioContext ?? window.webkitAudioContext; if (!context && !Make) return false; ac = context ?? new Make({ latencyHint: 'playback' }); build(); }
    return true;
  }
  const wake = new AbortController();
  /** Turn sound on. Call it from a click: browsers do not allow sound before one. */
  function enable() { wake.abort(); if (on) return true; if (!start()) return false; on = true; memory.set('on'); fade(); onChange?.(true); return true; }
  function disable() { wake.abort(); memory.set('off'); if (!on) return; on = false; fade(); onChange?.(false); }
  if (!context) {
    document.addEventListener('visibilitychange', () => { if (ac) fade(); }, { signal: stop.signal });
    // Chosen on an earlier visit: begin with the first click or key, when the browser allows it.
    // The page's own buttons go first, so a sound switch is never turned on and off by the same click.
    if (memory.get() === 'on') {
      addEventListener('click', () => enable(), { signal: wake.signal });
      addEventListener('keydown', e => { if (!e.target.closest?.('button,a,input,select,textarea,summary')) enable(); }, { signal: wake.signal });
    }
  }
  return {
    enable, disable,
    /** Scene name and progress from 0 to 1. Safe to call on every scroll. */
    scene(name, progress = 0) {
      if (!Object.hasOwn(loud, name) && name !== 'site') { console.warn(`[sound] no scene called ${name}`); return; }
      const p = clamp(Number(progress) || 0, 0, 1); let pick = name;
      if (name === 'site') pick = p < .12 ? 'land' : p < .76 ? 'build' : 'dusk';       // the whole film in one: land, building, evening
      const q = name === 'site' && pick === 'build' ? (p - .12) / .64 : p, fresh = wanted?.name !== pick;
      if (!fresh && Math.abs(q - wanted.p) < .01) return; wanted = { name: pick, p: q };
      if (!ac || !on) return;
      clearTimeout(late); if (fresh || ac.currentTime - lastSet > .1) { apply(); pump(); } else late = setTimeout(() => { if (on) apply(); }, 110);
    },
    cue(name) {
      if (!cues[name]) { console.warn(`[sound] no cue called ${name}`); return; }
      if (!ac || !on || !level) return; const t = ac.currentTime, gap = { lights: .7, door: 1.2, step: .16, select: .05 }[name] ?? .5;
      if (t - (lastCue[name] ?? -9) < gap) return; lastCue[name] = t; cues[name](t + .015);
    },
    /** true: someone is speaking, the room goes down gently. false: it comes back, more slowly. */
    duck(yes) { if (quiet === !!yes) return; quiet = !!yes; if (ac) { const t = ac.currentTime; talk.gain.cancelScheduledValues(t); talk.gain.setTargetAtTime(quiet ? SOFTER : 1, t, quiet ? .22 : .7); } },
    get ducked() { return quiet; },
    get enabled() { return on; },
    destroy() { stop.abort(); wake.abort(); clearTimeout(sleep); clearTimeout(late); clearInterval(timer); on = false; level = 0; if (ac && !context) ac.close().catch(() => {}); ac = scenes = null; },
    pump                                    // for measuring only
  };
}
