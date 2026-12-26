// Shubh Virtual Estate: furnished plan viewer. No libraries.
// Loads homes.json and the plan SVGs from `base`, shows one at a time in `element`.

const cache = new Map();                    // url -> promise, shared by every viewer on the page
const NS = 'http://www.w3.org/2000/svg';
const STEPS = [1, 1.6, 2.5, 4];
const LEAVE = 140;                          // ms, so crossing a wall does not flicker

function load(url, as) {
  if (!cache.has(url)) {
    const job = fetch(url).then(r => { if (!r.ok) throw new Error(`${r.status} ${url}`); return r[as](); });
    job.catch(() => cache.delete(url));     // allow another try after a network error
    cache.set(url, job);
  }
  return cache.get(url);
}
const el = (tag, cls, props) => Object.assign(document.createElement(tag), cls ? { className: cls } : null, props);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const metres = v => v.toFixed(2).replace(/0$/, '');
const feet = m => { const i = Math.round(m / 0.0254); return `${Math.floor(i / 12)} ft ${i % 12} in`; };
const area = m2 => `${m2.toFixed(1)} m² / ${Math.round(m2 * 10.7639).toLocaleString('en-IN')} sq ft`;

export function createPlanViewer(element, options = {}) {
  const { base = 'assets/plans/', walkable = {}, onWalk, onRoom } = options;
  const root = base.endsWith('/') ? base : base + '/';
  const stop = new AbortController();
  const on = (target, type, fn, extra) => target.addEventListener(type, fn, { signal: stop.signal, ...extra });

  // ---- frame ----
  const pv = el('div', 'pv');
  pv.innerHTML = `
    <div class="pv-head">
      <p class="pv-title"></p>
      <div class="pv-level" role="group" aria-label="Penthouse level" hidden>
        <button type="button" data-id="PH-lower">Lower level</button><button type="button" data-id="PH-upper">Upper level</button>
      </div>
      <div class="pv-zoom" role="group" aria-label="Zoom">
        <button type="button" class="pv-out" aria-label="Zoom out"></button>
        <button type="button" class="pv-fit">Fit</button>
        <button type="button" class="pv-in" aria-label="Zoom in"></button>
      </div>
    </div>
    <div class="pv-stage">
      <p class="pv-wait">Loading the plan</p>
      <button type="button" class="pv-pill" tabindex="-1" aria-hidden="true">Step inside</button>
    </div>
    <div class="pv-foot">
      <span class="pv-scale"><i></i><span></span></span>
      <span class="pv-front">Front</span>
      <span class="pv-tip" aria-hidden="true">Drag to move</span>
    </div>
    <div class="pv-lists"></div>
    <div class="pv-info">
      <div class="pv-text" aria-live="polite"><b class="pv-name"></b><span class="pv-size"></span><span class="pv-area"></span></div>
      <button type="button" class="pv-walk" hidden>Step inside</button>
    </div>`;
  element.append(pv);
  const $ = s => pv.querySelector(s);
  const stage = $('.pv-stage'), wait = $('.pv-wait'), pill = $('.pv-pill'), walk = $('.pv-walk'), level = $('.pv-level');

  // ---- state ----
  const sheets = new Map();                 // home id -> { home, node, pan, svg, box, rooms, veils, list }
  let homes = null, listsReady = false, now = null, token = 0, gone = false;
  let hover = null, focus = null, pinned = null, shown = null, leaving = 0;
  let zoom = 1, px = 0, py = 0;

  const views = id => ({ ...(id.startsWith('PH') ? walkable.PH : null), ...walkable[id] });

  // ---- loading ----
  async function data() {
    homes ??= await load(root + 'homes.json', 'json');
    if (!listsReady && !gone) { listsReady = true; for (const h of homes) buildList(h); }
    return homes;
  }
  const lists = new Map();
  function buildList(home) {
    const box = el('div', 'pv-list'); box.dataset.home = home.id;
    box.setAttribute('role', 'toolbar'); box.setAttribute('aria-label', `Rooms, ${home.type}`);
    const can = views(home.id);
    home.rooms.filter(r => r.id !== 'void').forEach((r, i) => {
      const b = el('button', can[r.id] ? 'pv-can' : '', { type: 'button', textContent: r.name, tabIndex: i ? -1 : 0 });
      b.dataset.room = r.id; b.setAttribute('aria-pressed', 'false');
      if (can[r.id]) b.setAttribute('aria-label', `${r.name}, 360 view`);
      box.append(b);
    });
    $('.pv-lists').append(box); lists.set(home.id, box);
  }
  async function sheet(id) {
    if (sheets.has(id)) return sheets.get(id);
    const home = homes.find(h => h.id === id);
    const doc = new DOMParser().parseFromString(await load(root + home.plan, 'text'), 'image/svg+xml');
    if (sheets.has(id) || gone) return sheets.get(id);
    const svg = document.importNode(doc.documentElement, true);
    if (svg.localName !== 'svg') throw new Error(`${home.plan} is not a drawing`);
    svg.querySelector('title')?.remove();   // it would pop up as a browser tooltip
    svg.removeAttribute('id'); svg.removeAttribute('role'); svg.removeAttribute('aria-label');
    svg.setAttribute('aria-hidden', 'true'); // the room buttons say the same, in words
    svg.querySelectorAll('g[id]').forEach(g => { g.dataset.layer = g.id; g.removeAttribute('id'); });
    const [x, y, w, h] = svg.getAttribute('viewBox').split(/[ ,]+/).map(Number);
    const rooms = new Map([...svg.querySelectorAll('.room')].map(p => [p.dataset.room, p]));
    const veils = [0, 1].map(() => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', 'pv-veil'); svg.append(p); return p; });
    const node = el('div', 'pv-sheet'), pan = el('div', 'pv-pan');
    pan.append(svg); node.append(pan); node.inert = true; stage.insertBefore(node, pill);
    const s = { id, home, node, pan, svg, box: { x, y, w, h }, rooms, veils, veil: 0 };
    s.labels = [...svg.querySelectorAll('[data-layer=labels] > g')].map(g => ({ g, size: parseFloat(g.querySelector('text').getAttribute('font-size')), max: 1 }));
    sheets.set(id, s);
    place(s, 1, 0, 0); roomToGrow(s);      // also lays it out, so the first one fades in too
    return s;
  }

  // How far each name can grow before it would touch a wall, a door swing or furniture.
  function roomToGrow(s) {
    const own = s.svg.getBoundingClientRect(), k = own.width / s.box.w || 1;
    const rect = e => { const r = e.getBoundingClientRect(); return { l: (r.left - own.left) / k + s.box.x, t: (r.top - own.top) / k + s.box.y, r: (r.right - own.left) / k + s.box.x, b: (r.bottom - own.top) / k + s.box.y }; };
    const things = [...s.svg.querySelectorAll('[data-layer=furniture] > *')].map(rect), wall = s.svg.querySelector('.wall'), points = [];
    for (const p of s.svg.querySelectorAll('[data-layer=openings] path[d*=A]')) for (let i = 0, n = p.getTotalLength(); i <= 14; i++) points.push(p.getPointAtLength(n * i / 14));
    for (const l of s.labels) {
      l.max = 1;
      const all = l.g.getBBox(), ox = all.x + all.width / 2, oy = all.y + all.height * .45;
      const names = [...l.g.querySelectorAll('.n')].map(t => t.getBBox());
      const a = { l: Math.min(...names.map(b => b.x)), t: Math.min(...names.map(b => b.y)), r: Math.max(...names.map(b => b.x + b.width)), b: Math.max(...names.map(b => b.y + b.height)) };
      const grown = u => ({ l: ox + (a.l - ox) * u - 3, t: oy + (a.t - oy) * u, r: ox + (a.r - ox) * u + 3, b: oy + (a.b - oy) * u });
      const hit = (q, o) => q.l < o.r && q.r > o.l && q.t < o.b && q.b > o.t;
      const free = things.filter(o => !hit(grown(1), o)), pt = s.svg.createSVGPoint();
      const clear = q => {
        if (free.some(o => hit(q, o)) || points.some(p => p.x > q.l && p.x < q.r && p.y > q.t && p.y < q.b)) return false;
        for (let i = 0; i <= 6; i++) for (const y of [q.t, (q.t + q.b) / 2, q.b]) { pt.x = q.l + (q.r - q.l) * i / 6; pt.y = y; if (wall.isPointInFill(pt)) return false; }
        return true;
      };
      for (let u = 1.05; u < 1.36 && clear(grown(u)); u += .05) l.max = u;
    }
  }

  // ---- geometry: fit is centred in the stage, then zoomed and moved ----
  function fit(s = now) {
    const W = stage.clientWidth, H = stage.clientHeight, k = Math.min(W / s.box.w, H / s.box.h);
    return { W, H, k, left: (W - s.box.w * k) / 2, top: (H - s.box.h * k) / 2 };
  }
  function place(s = now, z = zoom, x = px, y = py) {
    if (!s) return;
    const f = fit(s), k = f.k * z;
    Object.assign(s.svg.style, { width: s.box.w * f.k + 'px', height: s.box.h * f.k + 'px', left: f.left + 'px', top: f.top + 'px' });
    s.pan.style.transform = z === 1 ? 'none' : `translate(${x}px,${y}px) scale(${z})`;
    for (const l of s.labels) {              // small views: names only, a little larger; the rest waits for zoom
      const size = l.size * k, up = clamp(11.5 / size, 1, l.max);
      l.g.classList.toggle('pv-short', size * .84 < 9); l.g.classList.toggle('pv-small', size * up < 7.5);
      l.g.style.transform = up > 1 ? `scale(${up.toFixed(3)})` : '';
    }
    if (s !== now) return;
    const m = [1, 2, 5, 10].find(v => v * 100 * k >= 56) ?? 10;
    $('.pv-scale i').style.width = m * 100 * k + 'px'; $('.pv-scale span').textContent = m + ' m';
    placePill();
  }
  const limit = () => { const f = fit(); px = clamp(px, f.W * (1 - zoom), 0); py = clamp(py, f.H * (1 - zoom), 0); };
  const spot = (x, y) => { const f = fit(); return [px + (f.left + (x - now.box.x) * f.k) * zoom, py + (f.top + (y - now.box.y) * f.k) * zoom]; };
  function centre(room) {                   // screen centre of a room, unzoomed
    const b = now.rooms.get(room).getBBox(), f = fit();
    return [f.left + (b.x + b.width / 2 - now.box.x) * f.k, f.top + (b.y + b.height / 2 - now.box.y) * f.k];
  }
  function setZoom(z) {
    if (!now) return;
    const f = fit(), old = zoom;
    let cx = (f.W / 2 - px) / old, cy = (f.H / 2 - py) / old;
    if (shown && old === 1) [cx, cy] = centre(shown);
    zoom = z; px = f.W / 2 - cx * z; py = f.H / 2 - cy * z; limit(); refreshZoom(); place();
  }
  function refreshZoom() {
    pv.classList.toggle('pv-zoomed', zoom > 1);
    $('.pv-out').disabled = $('.pv-fit').disabled = zoom === 1; $('.pv-in').disabled = zoom === STEPS.at(-1);
  }
  const step = d => { const i = STEPS.indexOf(zoom) + d; if (STEPS[i]) setZoom(STEPS[i]); };

  // ---- active room ----
  function placePill() {
    const can = shown && views(now.id)[shown];
    pill.classList.toggle('pv-on', !!can);
    if (!can) return;
    const r = now.rooms.get(shown).getBBox(), g = now.svg.querySelector(`[data-label="${shown}"]`)?.getBBox() ?? r;
    const [, top] = spot(0, g.y + g.height), [cx] = spot(g.x + g.width / 2, 0), [x0, y0] = spot(r.x, r.y), [x1, y1] = spot(r.x + r.width, r.y + r.height);
    const w = pill.offsetWidth / 2, h = pill.offsetHeight, f = fit();
    const x = clamp(clamp(cx, x0 + w + 4, Math.max(x0 + w + 4, x1 - w - 4)), w + 4, f.W - w - 4);
    const y = clamp(Math.min(top + 8, y1 - h - 6), Math.max(4, y0 + 4), f.H - h - 4);
    pill.style.transform = `translate(${Math.round(x - w)}px,${Math.round(y)}px)`;
  }
  function render() {
    if (!now) return;
    const id = hover ?? focus ?? pinned, changed = id !== shown;
    shown = id;
    const home = now.home, room = id && home.rooms.find(r => r.id === id), list = lists.get(now.id);
    for (const b of list.children) { b.classList.toggle('pv-on', b.dataset.room === id); b.setAttribute('aria-pressed', String(b.dataset.room === pinned)); }
    if (!changed) return;
    for (const [k, p] of now.rooms) p.classList.toggle('pv-on', k === id);
    now.veils[now.veil].classList.remove('pv-on');
    if (id) {
      now.veil ^= 1; const v = now.veils[now.veil], { x, y, w, h } = now.box;
      v.setAttribute('d', `M${x} ${y}h${w}v${h}h${-w}Z${now.rooms.get(id).getAttribute('d')}`); v.classList.add('pv-on');
    }
    const can = id && views(now.id)[id];
    walk.hidden = !can;
    if (can) walk.setAttribute('aria-label', `Step inside, ${room.name}`);
    if (room) {
      const whole = room.area_m2 > room.width_m * room.depth_m * .985;
      $('.pv-name').textContent = room.name;
      $('.pv-size').textContent = `${whole ? '' : 'Overall '}${metres(room.width_m)} x ${metres(room.depth_m)} m, ${feet(room.width_m)} x ${feet(room.depth_m)}`;
      $('.pv-area').textContent = area(room.area_m2);
    } else {
      $('.pv-name').textContent = ''; $('.pv-area').textContent = '';
      $('.pv-size').textContent = 'Choose a room to see its size.';
    }
    placePill();
    if (id) onRoom?.(now.id, id);
  }
  function clear() { clearTimeout(leaving); hover = focus = pinned = null; render(); }
  function leave() { clearTimeout(leaving); leaving = setTimeout(() => { hover = null; render(); }, LEAVE); }
  function enter(id) { clearTimeout(leaving); if (hover !== id) { hover = id; render(); } }
  function pin(id) { pinned = pinned === id ? null : id; if (!pinned) { focus = null; } render(); }
  function step_inside() { const v = shown && views(now.id)[shown]; if (v) onWalk?.(now.id, v); }
  function reveal(id) {                     // keep a room chosen by keyboard inside a zoomed view
    if (zoom === 1) return;
    const [cx, cy] = centre(id), f = fit(); px = f.W / 2 - cx * zoom; py = f.H / 2 - cy * zoom; limit(); place();
  }
  const roomAt = t => { const p = t.closest?.('.room'); return p && p.dataset.room !== 'void' && now?.svg.contains(p) ? p.dataset.room : null; };

  // ---- pointer ----
  let drag = null, dragged = false;
  on(stage, 'pointerover', e => {
    if (drag && !e.buttons) drop();
    if (drag?.moved || e.pointerType === 'touch') return;
    if (e.target === pill) return clearTimeout(leaving);
    const id = roomAt(e.target); id ? enter(id) : leave();
  });
  on(stage, 'pointerleave', leave);
  on(stage, 'pointerdown', e => {
    dragged = false;
    if (zoom === 1 || e.button || e.target === pill) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, px, py, moved: false };
  });
  on(stage, 'pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!e.buttons) return drop();          // released outside the window
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 5) return;
      drag.moved = dragged = true; stage.setPointerCapture(e.pointerId); pv.classList.add('pv-drag');
    }
    px = drag.px + dx; py = drag.py + dy; limit(); place();
  });
  const drop = () => { drag = null; pv.classList.remove('pv-drag'); };
  on(stage, 'pointerup', drop); on(stage, 'pointercancel', drop); on(stage, 'lostpointercapture', drop);
  on(stage, 'click', e => {
    if (dragged) { dragged = false; return; }
    if (e.target === pill) return step_inside();
    const id = roomAt(e.target); if (id) pin(id); else { pinned = focus = null; render(); }
  });
  on(walk, 'click', step_inside);

  // ---- room buttons ----
  const box = $('.pv-lists');
  on(box, 'pointerover', e => { if (e.pointerType !== 'touch' && e.target.dataset.room) enter(e.target.dataset.room); });
  on(box, 'pointerout', leave);
  on(box, 'click', e => { const id = e.target.dataset.room; if (id) pin(id); });
  on(box, 'focusin', e => {
    const b = e.target; if (!b.dataset.room) return;
    for (const c of b.parentNode.children) c.tabIndex = c === b ? 0 : -1;
    if (!b.matches(':focus-visible')) return;
    clearTimeout(leaving); hover = null; focus = b.dataset.room; render(); reveal(focus);
  });
  on(pv, 'focusout', e => { if (focus && !box.contains(e.relatedTarget) && e.relatedTarget !== walk) { focus = null; render(); } });
  on(box, 'keydown', e => {
    const all = [...e.target.parentNode.children], i = all.indexOf(e.target);
    const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined || !e.target.dataset.room) return;
    e.preventDefault(); all[(to + all.length) % all.length].focus();
  });
  on(pv, 'keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' && shown) { e.stopPropagation(); clear(); }
    else if (e.key === '+' || e.key === '=') step(1);
    else if (e.key === '-') step(-1);
    else if (e.key === '0') setZoom(1);
  });
  on($('.pv-in'), 'click', () => step(1)); on($('.pv-out'), 'click', () => step(-1)); on($('.pv-fit'), 'click', () => setZoom(1));
  on(level, 'click', e => { if (e.target.dataset.id) show(e.target.dataset.id); });

  const watch = new ResizeObserver(() => { if (now) { limit(); place(); } });
  watch.observe(stage);

  // ---- public ----
  async function show(homeId) {
    const mine = ++token;
    let id = homeId;
    if (id === 'PH') id = now?.id.startsWith('PH') ? now.id : 'PH-lower';
    if (now?.id === id) return true;
    try {
      if (!sheets.size) wait.textContent = 'Loading the plan';
      await data();
      if (!homes.some(h => h.id === id)) throw new Error(`No home called ${homeId}`);
      const next = await sheet(id);
      if (gone || mine !== token) return false; // a newer choice won
      clear();
      if (now) { now.node.classList.remove('pv-on'); now.node.inert = true; }
      now = next; shown = undefined; zoom = 1; px = py = 0;
      wait.hidden = true; refreshZoom(); place(); now.node.classList.add('pv-on'); now.node.inert = false;
      const ph = id.startsWith('PH'), h = now.home;
      level.hidden = !ph;
      for (const b of level.children) b.setAttribute('aria-pressed', String(b.dataset.id === id));
      $('.pv-title').textContent = `${h.type}, ${area(h.carpet_m2)}`;
      for (const [k, l] of lists) { l.classList.toggle('pv-on', k === id); l.inert = k !== id; }
      render();
      return true;
    } catch (err) {
      if (gone || mine !== token) return false;
      if (now) { clear(); now.node.classList.remove('pv-on'); now.node.inert = true; now = null; }
      for (const l of lists.values()) { l.classList.remove('pv-on'); l.inert = true; }
      $('.pv-title').textContent = ''; $('.pv-size').textContent = ''; level.hidden = true;
      wait.hidden = false; wait.textContent = 'This plan did not load. ';
      wait.append(el('button', '', { type: 'button', textContent: 'Try again', onclick: () => show(homeId) }));
      console.warn('[plan viewer]', err.message);
      return false;
    }
  }
  function destroy() { gone = true; token++; clearTimeout(leaving); stop.abort(); watch.disconnect(); pv.remove(); sheets.clear(); lists.clear(); now = null; }
  refreshZoom();
  return { show, destroy, get home() { return now?.id ?? null; } };
}
