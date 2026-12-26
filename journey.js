// Shubh Virtual Estate: from the tower into a home as one movement. No libraries.
// The page itself changes at once: address, focus and Back work from the first moment. This file only shows the way there, and it can be cut short at any time.
//
//   const journey = createJourney({ film: () => film, plan: planBox, room: roomBox, onEnd });
//   journey.toPlan(7)        the floor slides out of the tower and turns into the plan that is already on the page
//   journey.fromPlan(7)      the same way back, shorter
//   journey.toRoom(rect)     a door opens in the chosen flat; opened() lets the visitor in
//   journey.fromRoom(...)    back through the door
//   journey.toPenthouse(...) and journey.ground()
import { level } from './film.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k;
const soft = k => k * k * k * (k * (k * 6 - 15) + 10), part = (p, a, b) => soft(clamp((p - a) / (b - a)));   // one piece of the whole time, starting and ending gently
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const STAY = { dir: [0, -1, 0], reach: 0 }, OUT = 1600, HOME = 950, RATIO = 9 / 16;

// ---- how a floor stands in space: first turned on itself like a plate on a table, then tilted up to face the visitor (r: to the right of the camera, f: where it looks)
const stand = (r, f, spin, tilt) => {
  const a = Math.atan2(r[1], r[0]) * spin, b = Math.acos(clamp(-f[2], -1, 1)) * tilt, x = [Math.cos(a), Math.sin(a), 0], y = [-Math.sin(a), Math.cos(a), 0], c = Math.cos(b), s = Math.sin(b);
  const lean = v => { const k = dot(r, v), q = [r[1] * v[2] - r[2] * v[1], r[2] * v[0] - r[0] * v[2], r[0] * v[1] - r[1] * v[0]]; return v.map((m, i) => m * c + q[i] * s + r[i] * k * (1 - c)); };
  return [x, y, [0, 0, 1]].map(lean);
};

export function createJourney({ film: getFilm, plan: planBox, room: roomBox, onEnd = () => {} }) {
  const html = document.documentElement, calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let now = null, id = 0;                   // now: { kind, step(p), end(), p, dir, ms, floor }

  // ---- the clock. A journey has a place p between 0 (the tower, the plan) and 1 (the plan, the room)
  function run(j) {
    const me = j.me = ++id; now = j; j.since = performance.now(); let last = j.since;
    const f = n => {
      if (now !== j || j.me !== me) return; const dt = Math.min(110, Math.max(0, n - last)); last = n;   // keeps real time on a slow screen too; only a long pause makes it wait
      if (!j.wait?.()) j.p = clamp(j.p + j.dir * dt / j.ms); j.step(j.p, n);
      if (j.dir > 0 ? j.p >= 1 : j.p <= 0) finish(); else requestAnimationFrame(f);
    };
    requestAnimationFrame(f); return j;
  }
  function finish() { const j = now; if (!j) return; now = null; id++; j.end(); if (!now) onEnd(j.kind); }
  /** Go to the end at once. Answers false while a room is still loading: then there is nothing to show yet. */
  function skip() { if (!now) return true; if (now.wait?.()) return false; finish(); return true; }

  // ---- the hands of the visitor: any click or key ends it early, another floor changes the way
  const mine = e => now && performance.now() - now.since > 160;
  addEventListener('click', e => { if (!now) return; if (e.target.closest?.('[data-floor]')) return; if (mine(e)) { if (skip() || now?.kind === 'room') { e.preventDefault(); e.stopPropagation(); } } }, true);
  addEventListener('keydown', e => { if (!now || e.repeat || /^(Shift|Control|Alt|Meta|Escape)$/.test(e.key) || !mine(e)) return; if (/^( |Arrow|Page|Home|End)/.test(e.key)) e.preventDefault(); skip(); }, true);   // the key only ends the journey, it does not scroll the page as well
  addEventListener('wheel', e => { if (now && now.kind !== 'ground') e.preventDefault(); }, { passive: false, capture: true });
  addEventListener('resize', () => { if (now && now.kind !== 'ground') { if (!skip()) now.resize?.(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) skip(); });

  // ====================================================================== the tower
  // Where a point of the world lies on the page, as [x*z, y*z, z], so straight lines stay straight when it is drawn
  const seen = (v, b, p) => { const d = add(p, v.pos, -1), z = dot(d, v.f); return [(b.ox + (.5 - v.sx) * b.W) * z + dot(d, v.r) * v.k * b.W, (b.oy + b.H / 2 + v.sy * b.W) * z - dot(d, v.u) * v.k * b.W, z]; };
  const flat = ([x, y, z]) => [x / z, y / z], PIC = { ox: 0, oy: 0, W: 1, H: RATIO };
  const inPicture = (v, p) => { const [x, y, z] = seen(v, PIC, p); return [x, y / RATIO, z]; };

  /** One floor, or two together, as a solid: half width, half depth, height, middle. */
  function solid(floor, top = floor) { const [lo] = level(floor), [, hi] = level(top); return { hx: hi[0], hy: hi[1], h: hi[2] - lo[2], mid: (hi[2] + lo[2]) / 2 }; }
  function bounds(v, b, s, at = [0, 0]) {   // the rectangle of a floor on the page, or of its drawer
    const q = [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z => flat(seen(v, b, [at[0] + x * s.hx, at[1] + y * s.hy, s.mid + z * s.h / 2]))))), xs = q.map(p => p[0]), ys = q.map(p => p[1]);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }
  // The picture grows around the floor, but only as far as it stays sharp. It always covers the window.
  function nearBox(film, v, s, towards) {
    const b = film.box(), w = innerWidth, h = b.oy * 2 + b.H, r = bounds(v, b, s), x = r.x + r.w / 2, y = r.y + r.h / 2, dpr = Math.min(devicePixelRatio || 1, 2);
    const most = clamp(film.width * 1.15 / (b.W * dpr), 1.2, 1.9), k = Math.min(most, w * .74 / r.w), W = b.W * k, H = b.H * k, qx = mix(x, towards[0], .6), qy = mix(y, towards[1], .75);
    film.near(k); return { W, H, ox: clamp(qx - (x - b.ox) * k, w - W, 0), oy: clamp(qy - (y - b.oy) * k, h - H, 0) };
  }
  const boxAt = (a, b, e) => { const W = a.W * (b.W / a.W) ** e, k = Math.abs(b.W - a.W) < 1 ? e : (W - a.W) / (b.W - a.W); return { W, H: mix(a.H, b.H, k), ox: mix(a.ox, b.ox, k), oy: mix(a.oy, b.oy, k) }; };

  // the six sides of a solid. st: left to right, then down
  const SIDES = [
    { n: [0, -1, 0], c: (a, b, z) => [[-a, -b, z], [a, -b, z], [-a, -b, -z], [a, -b, -z]] }, { n: [1, 0, 0], c: (a, b, z) => [[a, -b, z], [a, b, z], [a, -b, -z], [a, b, -z]] },
    { n: [0, 1, 0], c: (a, b, z) => [[a, b, z], [-a, b, z], [a, b, -z], [-a, b, -z]] }, { n: [-1, 0, 0], c: (a, b, z) => [[-a, b, z], [-a, -b, z], [-a, b, -z], [-a, -b, -z]] },
    { n: [0, 0, -1], c: (a, b, z) => [[-a, -b, -z], [a, -b, -z], [-a, b, -z], [a, b, -z]] }, { n: [0, 0, 1], c: (a, b, z) => [[-a, b, z], [a, b, z], [-a, -b, z], [a, -b, z]] }
  ];
  /** Which way the drawer opens, and how far, so that it stays in the window: towards the visitor when there is room, a little shorter or to the other side when not. */
  function runOf(v, box, s) {
    const w = innerWidth, h = innerHeight, d = Math.hypot(v.pos[0], v.pos[1]); let best = null, cost = 1e9;
    for (const dir of [[0, Math.sign(v.pos[1]) || -1, 0], [Math.sign(v.pos[0]) || 1, 0, 0]]) for (const k of [1, .84, .7]) {
      const L = (dir[1] ? s.hy : s.hx) * 2, reach = Math.min(L * 1.12, 25) * k, r = bounds(v, box, s, [dir[0] * reach, dir[1] * reach]), over = Math.max(0, -r.x) + Math.max(0, r.x + r.w - w) + Math.max(0, -r.y) + Math.max(0, r.y + r.h - h);
      const c = over / w * 6 + (1 - (dir[0] * v.pos[0] + dir[1] * v.pos[1]) / d) * .7 + (1 - k) * .9 + (dir[1] ? 0 : .12); if (c < cost) { cost = c; best = { dir, reach }; }
    }
    return best;
  }
  /** Everything that is drawn for a floor. out: how far the drawer is open, 0 to 1. turned: how far on the way from the tower to its place on the page. Answers the sides for the film and the place of its top. */
  function drawer(v, box, s, { out: open, turned: way = 0, glow, target, run }) {
    const { dir, reach } = run, front = dir[1] !== 0, L = (front ? s.hy : s.hx) * 2, quads = [];
    const out = open * reach, turned = part(way, .08, 1), spin = part(way, 0, .8), tilt = part(way, .12, .96), free = Math.max(Math.min(L, out), L * part(way, 0, .2)); // a long floor comes out of its own end, so its front stays in the window
    const home = [0, 0, s.mid], toward = c => (n => dot(n, add(v.pos, c, -1)))
    for (const f of SIDES.slice(0, 4)) {    // the sides one can see in the picture
      const c = add(home, [f.n[0] * s.hx, f.n[1] * s.hy, 0]); if (toward(c)(f.n) <= 0) continue; const pts = f.c(s.hx, s.hy, s.h / 2).map(p => add(p, home)), P = pts.map(p => seen(v, box, p));
      if (out <= 0) quads.push({ P, T: pts.map(p => inPicture(v, p)), kind: 0, glow, alpha: 1 }); else quads.push({ P, T: P, kind: 3, glow: Math.min(1, glow), alpha: Math.min(1, out / 1.5) });
    }
    if (out <= 0) return { quads, top: null };
    // where it is and how it stands
    const w = s.hx * 2, z = w * v.k * box.W / target.w, cx = target.x + target.w / 2, cy = target.y + target.h / 2, x = ((cx - box.ox) / box.W - .5 + v.sx) * z / v.k, y = (v.sy - (cy - box.oy - box.H / 2) / box.W) * z / v.k;
    const far = add(add(add(v.pos, v.f, z + s.h / 2), v.r, x), v.u, y), R = stand(v.r, v.f, spin, tilt), C = add(home, dir, out).map((k, i) => mix(k, far[i], turned));
    const place = p => add(add(add(C, R[0], p[0]), R[1], p[1]), R[2], p[2]), shown = free, lo = [-s.hx, -s.hy], hi = [s.hx, s.hy], ax = front ? 1 : 0;
    if (shown < L) { if (dir[ax] > 0) lo[ax] = hi[ax] - shown; else hi[ax] = lo[ax] + shown; }           // what is still inside the tower is not drawn
    const cut = p => [clamp(p[0], lo[0], hi[0]), clamp(p[1], lo[1], hi[1]), p[2]];
    for (const f of SIDES) {
      const N = [0, 1, 2].map(i => R[0][i] * f.n[0] + R[1][i] * f.n[1] + R[2][i] * f.n[2]), pts = f.c(s.hx, s.hy, s.h / 2).map(cut), c = place(pts[0]); if (dot(N, add(v.pos, c, -1)) <= 0) continue;
      const side = f.n[2] === 0, was = side && toward(add(home, [f.n[0] * s.hx, f.n[1] * s.hy, 0]))(f.n) > 0, turnRound = side && !was ? p => [f.n[0] ? -p[0] : p[0], f.n[1] ? -p[1] : p[1], p[2]] : p => p;   // a side that was never seen borrows the one across
      quads.push({ P: pts.map(p => seen(v, box, place(p))), T: pts.map(p => inPicture(v, add(turnRound(p), home))), kind: side ? 0 : f.n[2] < 0 ? 1 : 2, glow: glow * (1 - turned * .6), shade: side ? 1 : .75 + .25 * turned, alpha: 1 });
    }
    const up = R[2], top = place([0, 0, s.h / 2]); return { quads, top: dot(up, add(v.pos, top, -1)) > 0 ? { at: (a, b) => seen(v, box, place([a, b, s.h / 2])), shown, L, dir, ax } : null };
  }
  /** Lays an element of the page onto the top of the floor. depth: half the depth the element stands for. */
  function lay(el, r, top, hx, hy) {
    if (!top) { el.style.opacity = 0; return; }
    const o = top.at(-hx, hy), a = top.at(hx, hy), b = top.at(-hx, -hy), X = a.map((v, i) => (v - o[i]) / r.w), Y = b.map((v, i) => (v - o[i]) / r.h), s = o[2], m = v => [(v[0] - r.x * v[2]) / s, (v[1] - r.y * v[2]) / s, 0, v[2] / s];
    el.style.opacity = 1; el.style.transform = `matrix3d(${[...m(X), ...m(Y), 0, 0, 1, 0, ...m(o)].map(v => +v.toPrecision(9)).join()})`;
    if (top.shown < top.L) { const k = (1 - top.shown / top.L) * 100, [left, up_] = top.ax ? [0, top.dir[1] > 0] : [1, top.dir[0] > 0]; el.style.clipPath = left ? (up_ ? `inset(0 0 0 ${k}%)` : `inset(0 ${k}% 0 0)`) : (up_ ? `inset(0 0 ${k}% 0)` : `inset(${k}% 0 0 0)`); } else el.style.clipPath = '';
  }

  // ---- 1. a floor becomes the plan
  const paper = document.createElement('div'); paper.className = 'j-paper';
  const place = e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
  function planJourney(floor, film) {
    const q = s => planBox.querySelector(s); film.hold(); film.live(true); html.classList.add('j-on', 'j-tower'); planBox.classList.add('j-plan', 'j-still'); planBox.prepend(paper);
    const plate = q('.plate'), sheet = q('.paper'), info = [...q('.info').children], small = [q('.head'), q('.front')], target = place(plate), full = place(sheet), s = solid(floor), hy = s.hx * target.h / target.w, own = [plate, ...info, ...small].map(e => [e, e.getAttribute('style')]);
    Object.assign(paper.style, { left: full.x + 'px', top: full.y + 'px', width: full.w + 'px', height: Math.max(full.h, innerHeight - full.y) + 'px' });
    const j = {
      kind: 'plan', floor, p: 0, dir: 1, ms: OUT, base: film.seen(), old: null,
      step(p) {
        const v = film.view(), near = j.near ??= nearBox(film, v, s, [full.x + full.w / 2, innerHeight / 2]), run = j.run ??= runOf(v, near, s), zoom = part(p, 0, .56), box = boxAt(j.base0 ?? j.base, near, zoom), out = part(p, .18, .56), turned = clamp((p - .46) / .46), glow = 1.15 * part(p, .02, .26);
        const { quads, top } = drawer(v, box, s, { out, turned, glow, target, run });
        const dim = mix(.72 * part(p, .04, .5), 1, part(p, .6, .95)); film.pose({ box, dim: Math.max(dim, j.dim0 ? j.dim0 * (1 - part(p, 0, .3)) : 0), quads: [...j.leaving?.(v, box, p) ?? [], ...quads] });
        lay(plate, target, top, s.hx, hy);
        const open = part(p, .87, 1); paper.style.opacity = p > .87 ? 1 : 0; paper.style.clipPath = `inset(${mix(target.y - full.y, 0, open)}px ${mix(full.x + full.w - target.x - target.w, 0, open)}px ${mix(Math.max(full.h, innerHeight - full.y) + full.y - target.y - target.h, 0, open)}px ${mix(target.x - full.x, 0, open)}px)`;
        info.forEach((e, i) => { const k = part(p, .74 + i * .02, .94 + i * .01); e.style.opacity = k; e.style.transform = k < 1 ? `translateX(${-26 * (1 - k)}px)` : ''; }); small.forEach(e => { e.style.opacity = part(p, .93, 1); });
        html.classList.toggle('j-away', p > .42);
      },
      end() {
        planBox.classList.remove('j-plan'); paper.remove(); html.classList.remove('j-on', 'j-tower', 'j-away'); for (const [e, style] of own) style === null ? e.removeAttribute('style') : e.setAttribute('style', style); film.pose(null);
        if (j.dir < 0) { planBox.hidden = true; film.near(1); }
      }
    };
    return j;
  }
  /** The plan of this floor is already on the page. Shows how it got there. */
  function toPlan(floor) {
    const film = getFilm(); if (calm || !film) return false; const was = now;
    if (was?.kind === 'plan') {                 // another floor before this one has arrived
      if (was.floor === floor && was.dir > 0) return finish(), true; const v = film.view(), s0 = solid(was.floor), near = was.near, base = was.base0 ?? was.base, zoom = part(was.p, 0, .56), box = boxAt(base, near, zoom), out0 = part(was.p, .18, .56), dim = .72 * part(was.p, .04, .5), p0 = was.p;
      now = null; id++; was.end(); planBox.hidden = false; const j = planJourney(floor, film); if (was.floor === floor) { j.p = p0; j.base0 = was.base0; j.step(p0); run(j); return true; } j.base0 = box; j.dim0 = dim;
      if (p0 < .5) j.leaving = (v1, b, p) => { const k = 1 - part(p, 0, .3); return k <= 0 ? [] : drawer(v1, b, s0, { out: out0 * k, turned: 0, glow: k, target: { x: 0, y: 0, w: 1000, h: 480 }, run: was.run }).quads; };
      j.step(0); run(j); return true;
    }
    if (was) finish(); const j = planJourney(floor, film); j.step(0); run(j); return true;
  }
  /** Back into the tower. planBox may already be hidden. */
  function fromPlan(floor) {
    const film = getFilm(); if (calm || !film) return false;
    if (now?.kind === 'plan' && now.floor === floor) { planBox.hidden = false; now.dir = -1; now.ms = HOME; now.since = performance.now(); return true; }      // turned back on the way
    if (now) finish(); planBox.hidden = false; planBox.scrollTop = 0; const j = planJourney(floor, film); j.p = 1; j.dir = -1; j.ms = HOME; j.step(1); run(j); return true;
  }

  // ---- 2. the penthouse has its own end: the top of the house turns into the picture of its terrace
  function toPenthouse({ picture, land }) {
    const film = getFilm(); if (calm || !film || !picture?.getClientRects().length) return false; if (now) finish(); picture.loading = 'eager';
    film.hold(); film.live(true); html.classList.add('j-on', 'j-tower'); const s = solid(19, 20), img = new Image(); img.src = picture.currentSrc || picture.src; img.alt = ''; img.className = 'j-picture';
    const r0 = picture.getBoundingClientRect(), y = land.top(), target = { x: r0.left, y: r0.top + scrollY - y, w: r0.width, h: r0.height }, base = film.seen(); let landed = false;
    Object.assign(img.style, { left: target.x + 'px', top: target.y + 'px', width: target.w + 'px', height: target.h + 'px' }); document.body.append(img);
    const j = {
      kind: 'penthouse', floor: 19, p: 0, dir: 1, ms: OUT,
      step(p) {
        if (landed) { img.style.opacity = 1; return; }
        const v = film.view(), near = j.near ??= nearBox(film, v, s, [target.x + target.w / 2, innerHeight / 2]), run = j.run ??= runOf(v, near, s), box = boxAt(base, near, part(p, 0, .56)), turned = clamp((p - .46) / .48);
        const { quads, top } = drawer(v, box, s, { out: part(p, .18, .56), turned, glow: 1.15 * part(p, .02, .26), target, run }); film.pose({ box, dim: mix(.72 * part(p, .04, .5), 1, part(p, .6, .94)), quads });
        lay(img, target, top, s.hx, s.hx * target.h / target.w); html.classList.toggle('j-away', p > .42);
        if (p >= .95) { landed = true; img.style.transform = img.style.clipPath = ''; land.go(); }
      },
      end() { if (!landed) land.go(); img.remove(); film.pose(null); film.near(1); html.classList.remove('j-on', 'j-tower', 'j-away'); }
    };
    j.step(0); run(j); return true;
  }
  // ---- 3. the lobby is not a drawer: its lamps glow, and the film flies in
  function ground() {
    const film = getFilm(); if (calm || !film || Math.abs(Math.sin(film.angle() / 2)) > .02) return false; if (now) finish(); film.hold(); const s = solid(0), base = film.seen();
    const j = { kind: 'ground', floor: 0, p: 0, dir: 1, ms: 1150, step(p) { const v = film.view(), e = film.state().go > .0004 ? 0 : part(p, 0, .3) * (1 - part(p, .5, 1)); if (p > .3 && !e) return film.pose(null); film.pose({ box: base, dim: .4 * e, quads: drawer(v, base, s, { out: 0, turned: 0, glow: 1.1 * e, target: base, run: STAY }).quads }); }, end() { film.pose(null); } };
    j.step(0); run(j); return true;
  }

  // ====================================================================== the door
  // Drawn on a canvas over the page: frame, leaf, light. The room itself is only cut to the opening.
  const sheet = document.createElement('canvas'), x = sheet.getContext('2d'); sheet.className = 'j-door'; sheet.setAttribute('aria-hidden', 'true');
  function ready() { const d = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight; if (sheet.width !== Math.round(w * d) || sheet.height !== Math.round(h * d)) { sheet.width = Math.round(w * d); sheet.height = Math.round(h * d); } x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); return [w, h]; }
  const rects = (a, b, k) => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), w: mix(a.w, b.w, k), h: mix(a.h, b.h, k) });
  const doorPlace = from => { const h = innerHeight * .72, w = Math.min(h * .46, innerWidth * .5); return { x: clamp(mix(from.x + from.w / 2, innerWidth / 2, .45) - w / 2, 24, innerWidth - w - 24), y: innerHeight * .14, w, h }; };
  /** dark: the page around it. light: how full of light the opening is. angle: of the leaf, 0 shut. leaf, frame: how solid they are. picture: a still of the room, on the way back. */
  function paint(D, { dark, light, angle, leaf, frame, picture, spill = 0 }) {
    const [w, h] = ready(), pathD = () => { x.beginPath(); x.rect(D.x, D.y, D.w, D.h); };
    if (dark > 0) { x.fillStyle = `rgba(9,18,32,${dark})`; x.beginPath(); x.rect(0, 0, w, h); x.rect(D.x, D.y, D.w, D.h); x.fill('evenodd'); }
    if (spill > 0) {                        // light on the floor in front, and around the frame
      x.save(); x.beginPath(); x.rect(0, 0, w, h); x.rect(D.x, D.y, D.w, D.h); x.clip('evenodd'); x.globalCompositeOperation = 'lighter';
      const cx = D.x + D.w * .6, cy = D.y + D.h * .55, g = x.createRadialGradient(cx, cy, D.w * .2, cx, cy, D.h * 1.05); g.addColorStop(0, `rgba(255,184,106,${.34 * spill})`); g.addColorStop(1, 'rgba(255,184,106,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      const b = D.y + D.h, f = x.createLinearGradient(0, b, 0, Math.min(h, b + D.h * .3)); f.addColorStop(0, `rgba(255,205,150,${.42 * spill})`); f.addColorStop(1, 'rgba(255,205,150,0)'); x.fillStyle = f; x.beginPath(); x.moveTo(D.x + D.w * (1 - .75 * Math.min(1, angle)), b); x.lineTo(D.x + D.w, b); x.lineTo(D.x + D.w * 1.5, b + D.h * .3); x.lineTo(D.x + D.w * .3, b + D.h * .3); x.fill(); x.restore();
    }
    x.save(); pathD(); x.clip();
    if (picture) x.drawImage(picture, 0, 0, w, h);
    if (light > 0) { const g = x.createLinearGradient(D.x, D.y, D.x + D.w, D.y + D.h); g.addColorStop(0, `rgba(255,214,164,${light})`); g.addColorStop(.55, `rgba(255,190,118,${light})`); g.addColorStop(1, `rgba(222,142,74,${light})`); x.fillStyle = g; x.fillRect(D.x, D.y, D.w, D.h); }
    if (leaf > 0) {                         // the leaf turns away from the visitor on its left side
      const s = 1 / (1 + Math.sin(angle) * D.w / (D.h * 2.1)), at = (a, b) => { const k = 1 / (1 + Math.sin(angle) * a * D.w / (D.h * 2.1)); return [D.x + a * D.w * Math.cos(angle) * k, D.y + D.h * .5 + (b - .5) * D.h * k]; }, quad = (a0, b0, a1, b1) => { x.beginPath(); x.moveTo(...at(a0, b0)); x.lineTo(...at(a1, b0)); x.lineTo(...at(a1, b1)); x.lineTo(...at(a0, b1)); x.closePath(); };
      x.globalAlpha = leaf; const g = x.createLinearGradient(D.x, 0, D.x + D.w * Math.cos(angle) * s + 1, 0), k = 1 - .45 * Math.sin(angle), c = (r, gr, b) => `rgb(${r * k | 0},${gr * k | 0},${b * k | 0})`; g.addColorStop(0, c(46, 32, 22)); g.addColorStop(.5, c(66, 46, 31)); g.addColorStop(1, c(54, 37, 25)); quad(0, 0, 1, 1); x.fillStyle = g; x.fill();
      x.lineWidth = Math.max(.75, D.w * .005); for (const [a0, b0, a1, b1] of [[.13, .07, .87, .46], [.13, .53, .87, .93]]) { quad(a0, b0, a1, b1); x.fillStyle = 'rgba(0,0,0,.16)'; x.fill(); x.strokeStyle = 'rgba(198,161,91,.5)'; x.stroke(); }
      const [hx, hy] = at(.93, .5), [, hy2] = at(.93, .58); x.strokeStyle = '#e7cf9f'; x.lineCap = 'round'; x.lineWidth = Math.max(1, D.w * .016 * Math.max(.3, Math.cos(angle))); x.beginPath(); x.moveTo(hx, hy); x.lineTo(hx, hy2); x.stroke(); x.globalAlpha = 1;
    }
    x.restore();
    if (frame > 0) { const a = Math.min(7, D.w * .03) * 1, b = Math.max(1, a * .28); x.globalAlpha = frame; x.lineWidth = a; x.strokeStyle = '#2a1c12'; x.strokeRect(D.x - a / 2, D.y - a / 2, D.w + a, D.h + a); x.lineWidth = b; x.strokeStyle = '#c6a15b'; x.strokeRect(D.x - a - b / 2, D.y - a - b / 2, D.w + 2 * a + b, D.h + 2 * a + b); x.globalAlpha = 1; }
  }
  const whole = () => ({ x: 0, y: 0, w: innerWidth, h: innerHeight });
  const push = (box, from, D, k) => { const s = mix(1, Math.min(3.2, D.h / from.h * .8), k), cx = from.x + from.w / 2, cy = from.y + from.h / 2; box.style.transformOrigin = '0 0'; box.style.transform = k ? `translate(${D.x + D.w / 2 - cx * s}px,${D.y + D.h / 2 - cy * s}px) scale(${s})` : ''; };
  const showBehind = (box, yes) => { if (!box) return; if (box !== planBox) return; if (yes) box.hidden = false; else if (!roomBox.hidden) box.hidden = true; box.classList.toggle('j-behind', yes); if (!yes) { box.style.transform = box.style.transformOrigin = ''; } };

  /** A door opens in the flat at `from` (a rectangle on the page). The room box is already shown and loads behind it. */
  function toRoom(from, behind) {
    if (calm || !from) return null; if (now) finish(); let let_in = false, waited = 0, opened = 0; const door = doorPlace(from); document.body.append(sheet); showBehind(behind, true); html.classList.add('j-on'); roomBox.classList.add('j-still');
    const j = {
      kind: 'room', p: 0, dir: 1, ms: 1500,
      wait: () => j.p >= .47 && !let_in,    // the door stands a little open until the picture is there
      step(p, n = performance.now()) {
        const grow = part(p, 0, .4), open = part(p, .47, 1), D = rects(rects(from, door, grow), whole(), open), breath = j.wait() ? .5 + .5 * Math.sin((n - (waited ||= n)) / 520) : 0;
        const ajar = part(p, .3, .47) * .3, angle = ajar + breath * .035 + part(p, .47, .84) * 1.2, lit = part(p, 0, .12);
        paint(D, { dark: .93 * part(p, .04, .42) * (1 - part(p, .9, 1) * 0), light: p < .47 ? lit * (1 - .12 * breath) : 1 - part(p, .5, .8), angle, leaf: part(p, .08, .24) * (1 - part(p, .72, .9)), frame: part(p, .06, .26) * (1 - part(p, .84, .98)), spill: part(p, .28, .5) * (1 - part(p, .62, .95)) * (.8 + .2 * breath) });
        roomBox.style.opacity = p < .13 ? 0 : 1; roomBox.style.clipPath = `inset(${D.y}px ${innerWidth - D.x - D.w}px ${innerHeight - D.y - D.h}px ${D.x}px)`; if (behind) push(behind, from, D, grow);
      },
      end() { roomBox.style.clipPath = roomBox.style.opacity = ''; sheet.remove(); showBehind(behind, false); html.classList.remove('j-on'); },
      resize() { Object.assign(door, doorPlace(from)); }
    };
    j.step(0); run(j);
    return { opened() { let_in = true; }, get going() { return now === j; } };
  }
  /** Back out. `picture`: a still of the room. to: 'floor' with the number of a floor, or a rectangle, or nothing for a quiet fade. */
  function fromRoom(picture, { rect = null, floor = null, behind = null } = {}) {
    if (calm || !picture) return false; if (now) finish(); const film = floor !== null ? getFilm() : null; document.body.append(sheet); html.classList.add('j-on'); let s, base, near;
    if (film) { film.hold(); film.live(true); html.classList.add('j-tower', 'j-away'); s = floor > 18 ? solid(19, 20) : solid(floor); base = film.seen(); } if (behind) showBehind(behind, true);
    const j = {
      kind: 'back', p: 1, dir: -1, ms: film ? 1050 : rect ? 900 : 380,
      step(p) {
        if (film) {                         // the room becomes one lit floor of the tower
          const v = film.view(); near ??= nearBox(film, v, s, [innerWidth / 2, innerHeight / 2]); const box = boxAt(base, near, part(p, 0, .75)), r = bounds(v, box, s), k = part(p, .42, 1), glow = 1.1 * part(p, .05, .5);
          film.pose({ box, dim: .72 * part(p, .02, .6), quads: drawer(v, box, s, { out: 0, turned: 0, glow, target: box, run: STAY }).quads }); html.classList.toggle('j-away', p > .3);
          const D = rects(r, whole(), k); paint(D, { dark: 0, light: 1 - part(p, .5, .82), angle: 0, leaf: 0, frame: .9 * part(p, .44, .6) * (1 - part(p, .9, 1)), picture: p > .5 ? picture : null }); sheet.style.opacity = part(p, .34, .46);
        } else if (rect) {
          const door = doorPlace(rect), D = p > .45 ? rects(door, whole(), part(p, .45, 1)) : rects(rect, door, part(p, 0, .45)), shut = 1 - part(p, .32, .72);
          paint(D, { dark: .93 * part(p, .04, .5), light: 1 - part(p, .4, .66), angle: 1.5 * (1 - shut), leaf: part(p, .06, .2) * (1 - part(p, .66, .84)), frame: part(p, .06, .24) * (1 - part(p, .86, 1)), picture: p > .38 ? picture : null, spill: part(p, .25, .4) * (1 - part(p, .6, .9)) }); sheet.style.opacity = part(p, 0, .1); if (behind) push(behind, rect, D, part(p, 0, .45));
        } else { paint(whole(), { dark: 0, light: 0, angle: 0, leaf: 0, frame: 0, picture }); sheet.style.opacity = part(p, 0, 1); }
      },
      end() { sheet.remove(); sheet.style.opacity = ''; html.classList.remove('j-on', 'j-tower', 'j-away'); if (film) { film.pose(null); film.near(1); } if (behind) { behind.classList.remove('j-behind'); behind.style.transform = behind.style.transformOrigin = ''; } }
    };
    j.step(1); run(j); return true;
  }

  return { toPlan, fromPlan, toPenthouse, ground, toRoom, fromRoom, skip,
    /** Stop where it is and show the page as it should be. */
    finish, get busy() { return !!now; }, get kind() { return now?.kind ?? ''; }, get floor() { return now?.floor ?? null; }, get p() { return now?.p ?? null; }, get film() { return !!now && now.kind !== 'room' && !(now.kind === 'back' && !html.classList.contains('j-tower')); }, calm,
    _at(p) { if (now) { now.p = p; now.wait = () => true; now.step(p); } } };      // for tests: stand still at one moment
}
