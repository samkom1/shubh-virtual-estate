// Meera suggests the next home, when a visitor has seen enough of this one. No libraries.
// const pitch = createPitch(element, { units, homes, walk, onYes, onLater, onEnquire });
// pitch.seen('F01-02', 'kitchen-1');   if (pitch.leaving('F01-02')) return;   pitch.next('F01-02');

export const RULES = { rooms: 3, seconds: 25, roomsOnLeaving: 2, laterLimit: 2, settle: 1600 }; // settle: she does not speak in the moment a new room opens

// What Meera says while a video is missing. Say nothing here that is not in homes.json. One line for each home that can be suggested.
export const WORDS = {
  '2 BHK': 'If you would like one more room, come and see the 2 BHK. Its living room opens to the balcony through a wall of glass.',
  '3 BHK Premium': 'If this home feels right to you, have a look at the 3 BHK Premium as well. Its main bedroom has a wardrobe room, a bathroom and a balcony of its own.',
  Penthouse: 'There is one more home I would love to show you. The penthouse takes up two whole floors, with a pool on the terrace.',
  largest: 'You have now seen our largest home. Leave your number, and the sales team will call you at the time you choose.',
  noLarger: 'No larger home is available at the moment. Leave your number, and the sales team can tell you when that changes.',
  other: 'There is a larger home I would like to show you.'
};
export const STEPS = { '2 BHK': 'to-2bhk', '3 BHK Premium': 'to-3bhk', Penthouse: 'to-penthouse', largest: 'leave-number', noLarger: 'leave-number' }; // names for the videos

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'], NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth'];
const n0 = n => Math.round(n).toLocaleString('en-IN'), n1 = v => (Math.round(v * 10 + 1e-7) / 10).toLocaleString('en-IN', { minimumFractionDigits: 1 });
const isBedroom = r => /bedroom$/i.test(r.name) && r.counted_as === 'carpet', isBath = r => /\bbath(room)?$/i.test(r.name);

/** What the lists say about one flat. Rooms come from the plan of the same type, because not every flat has its own plan. */
export function homeFacts(id, units, homes) {
  const u = units.unit(id); if (!u) return null;
  const level = h => h.id === u.id || h.part_of === u.id; let plan = homes.filter(level), own = plan.length > 0;
  if (!own) { const twin = units.all.find(x => x.type === u.type && homes.some(h => h.id === x.id || h.part_of === x.id)); plan = twin ? homes.filter(h => h.id === twin.id || h.part_of === twin.id) : []; }
  const rooms = plan.flatMap(h => h.rooms), open = rooms.filter(r => r.counted_as === 'balcony');
  return {
    id: u.id, unit: u, type: u.type, own, plans: plan.map(h => h.plan), planOf: plan[0]?.part_of ?? plan[0]?.id ?? '', m2: u.carpet_m2, sqft: u.carpet_sqft, rooms,
    beds: rooms.filter(isBedroom).length, baths: rooms.filter(isBath).length, open, open_m2: plan.reduce((a, h) => a + (h.balcony_m2 || 0), 0), pool: rooms.some(r => /^pool/i.test(r.name)),
    largest: rooms.filter(r => r.counted_as === 'carpet' && r.id !== 'void').sort((a, b) => b.area_m2 - a.area_m2)[0] ?? null
  };
}

/** Three facts about the larger home, compared with the one just seen. */
export function compareFacts(from, to) {
  const facts = [`${n0(to.sqft)} sq ft, ${n0(to.sqft - from.sqft)} more than this one`], beds = to.beds - from.beds, baths = to.baths - from.baths, nth = (n, w) => `A ${NTH[n] ?? n + 'th'} ${w}`;
  if (beds > 0) facts.push(beds === 1 ? nth(to.beds, 'bedroom') + (baths === 1 ? ` and a ${NTH[to.baths] ?? to.baths + 'th'} bathroom` : '') : `${COUNT[to.beds] ?? to.beds} bedrooms and ${(COUNT[to.baths] ?? String(to.baths)).toLowerCase()} bathrooms`);
  else if (baths > 0) facts.push(`${COUNT[to.baths] ?? to.baths} bathrooms`);
  if (to.open_m2 > from.open_m2) {
    const k = from.open_m2 ? to.open_m2 / from.open_m2 : 0, terrace = to.open.every(r => /terrace/i.test(r.name)), more = k >= 3 ? '' : k > 2 ? ', more than twice as large' : k === 2 ? ', twice as large' : `, ${n1(to.open_m2 - from.open_m2)} m² more`;
    facts.push(terrace ? `Terraces of ${n0(to.open_m2)} m²${to.pool ? ' and a pool' : ''}` : to.open.length > 1 ? `${COUNT[to.open.length] ?? to.open.length} balconies, together ${n1(to.open_m2)} m²${k > 2 ? more : ''}` : `Balcony of ${n1(to.open_m2)} m²${more}`);
  }
  return facts;
}

/** The rules without the card, so that they can be tested without a browser. `clock` gives milliseconds. */
export function createRules({ units, homes, walk = [], clock = () => performance.now(), memory = null }) {
  const smallest = t => Math.min(...units.all.filter(u => u.type === t).map(u => u.carpet_m2)), types = [...new Set(units.all.map(u => u.type))].sort((a, b) => smallest(a) - smallest(b));
  const been = new Map(), holds = new Set(), kept = memory?.get() ?? {}, offered = new Set(Array.isArray(kept.offered) ? kept.offered : []); let later = +kept.later || 0, sent = kept.sent === true, now = null;
  const keep = () => memory?.set({ offered: [...offered], later, sent }), time = b => b.ms + (b.since === null ? 0 : clock() - b.since), pause = () => { const b = been.get(now); if (b) { b.ms = time(b); b.since = null; } };

  /** { id, type, walk, reason, facts, step, free, total, price } or null. An empty id means: nothing larger, ask for the number. */
  function next(home) {
    const from = homeFacts(home, units, homes); if (!from?.rooms.length || units.ok === false) return null; // without the list nobody knows what is available
    const larger = types.slice(types.indexOf(from.type) + 1), free = t => units.count('available', { type: t });
    const type = larger.find(t => free(t) && !been.has(units.all.find(u => u.type === t && walk.includes(u.id))?.id)) // a home the visitor has walked through already is not suggested
    if (!type) { if (larger.some(free)) return null; const key = larger.length ? 'noLarger' : 'largest'; return { id: '', type: '', walk: false, reason: WORDS[key], facts: [], step: STEPS[key], free: 0, total: 0, price: '' }; }
    const same = units.all.filter(u => u.type === type), id = same.find(u => walk.includes(u.id))?.id ?? same.find(u => homes.some(h => h.id === u.id || h.part_of === u.id))?.id ?? same.find(u => u.status === 'available').id;
    const prices = [...new Set(same.filter(u => u.status === 'available').map(u => u.price))];
    return { id, type, walk: walk.includes(id), reason: WORDS[type] ?? WORDS.other, facts: compareFacts(from, homeFacts(id, units, homes)), step: STEPS[type] ?? '', free: free(type), total: same.length, price: prices.length === 1 ? prices[0] : 'The price depends on the flat' };
  }
  const quiet = () => sent || later >= RULES.laterLimit || holds.size > 0, may = home => !quiet() && !offered.has(home) && next(home) !== null;
  return {
    next,
    seen(home, room) {
      if (home !== now) { pause(); now = home; } if (!been.has(home)) been.set(home, { rooms: new Set(), ms: 0, since: null });
      const b = been.get(home); b.since ??= clock(); b.rooms.add(String(room).replace(/-\d+$/, '')); // two places in one room are one room
    },
    /** Milliseconds until she may speak, 0 for now, null for "not now". */
    due() { const b = been.get(now); return !b || b.since === null || b.rooms.size < RULES.rooms || !may(now) ? null : Math.max(0, RULES.seconds * 1000 - time(b)); },
    canOnLeaving: home => (been.get(home)?.rooms.size ?? 0) >= RULES.roomsOnLeaving && may(home),
    offered(home) { offered.add(home); keep(); }, saidLater() { later++; keep(); }, sent() { sent = true; keep(); }, pause, resume() { const b = been.get(now); if (b) b.since ??= clock(); },
    hold(on, why = 'voice') { on ? holds.add(why) : holds.delete(why); }, get home() { return now; }, get holds() { return [...holds]; }, get finished() { return sent || later >= RULES.laterLimit; }
  };
}

const KEY = 'shubh-pitch', visit = { get() { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } }, set(v) { try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage is off, then only this page remembers */ } } };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

/**
 * units, homes   from loadUnits() and assets/plans/homes.json
 * walk           homes with finished 360 pictures: Object.keys of assets/homes/index.json
 * onYes(id, { walk, from })       walk is false when only the plan can be shown
 * onLater(id, { leaving, from })  leaving is true when the card came because the visitor pressed Leave. Then leave now.
 * onEnquire(id)                   "Leave your number". id is the home just seen
 * onShow(step, id)                the card has opened. step is to-2bhk, to-3bhk, to-penthouse or leave-number: play the video of this name.
 *                                 Return true when the video plays. The card then leaves out the written sentence, because her captions show it
 */
export function createPitch(element, { units, homes, walk = [], onYes = () => {}, onLater = () => {}, onEnquire = () => {}, onShow = () => {}, portrait = 'assets/guide/meera.webp', memory = visit, clock } = {}) {
  const rules = createRules({ units, homes, walk, memory, ...(clock ? { clock } : {}) }), stop = new AbortController(), on = (t, type, fn, o) => t.addEventListener(type, fn, { signal: stop.signal, ...o });
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches; let open = false, now = null, from = '', leaving = false, timer = 0, gone = 0, before = null;
  element.classList.add('pitch'); element.setAttribute('role', 'region'); element.setAttribute('aria-label', 'Meera suggests a home'); element.hidden = true;
  const news = el('p', 'pitch-news'); news.setAttribute('role', 'status'); const card = el('div', 'pitch-card'); element.append(news, card);

  function draw(p) {
    const say = el('div', 'pitch-say'), title = el('h2', 'pitch-name', p.type || 'Shall we call you?'); title.tabIndex = -1;
    if (portrait) { const f = el('span', 'pitch-face'), i = el('img'); i.alt = ''; i.src = portrait; i.onerror = () => f.remove(); f.append(i); say.append(f); } say.append(el('p', '', p.reason));
    const list = el('ul', 'pitch-facts'); list.append(...p.facts.map(f => el('li', '', f)));
    const free = el('p', 'pitch-free', p.type ? `${p.total === 1 ? 'It is available' : `${p.free} of ${p.total} are available`}. ${p.price}.` : ''), yes = el('button', 'primary pitch-yes', !p.type ? 'Leave your number' : p.walk ? 'Yes, show me' : 'See the plan'), no = el('button', 'pitch-later', 'Maybe later');
    yes.type = no.type = 'button'; yes.onclick = accept; no.onclick = decline; const buttons = el('div', 'pitch-buttons'); buttons.append(yes, no);
    card.replaceChildren(say, title, ...(p.facts.length ? [list] : []), ...(p.type ? [free] : []), buttons);
  }
  // The card stands above the name of the room and the list of rooms, so that both stay usable.
  function place() { const box = element.parentElement?.getBoundingClientRect(), low = element.parentElement?.querySelector('.tour-low')?.getBoundingClientRect(); if (!box) return; const lift = low?.height ? box.bottom - low.top + 18 : 28; element.style.bottom = `${box.height - lift - card.offsetHeight > 84 ? lift : 20}px`; }
  function openCard(home, bye) {
    const p = rules.next(home); if (!p) return false; clearTimeout(timer); clearTimeout(gone); now = p; from = home; leaving = bye; before = document.activeElement; draw(p); open = true; element.hidden = false; place(); void element.offsetWidth; element.classList.add('pitch-in');
    rules.offered(home); if (bye) card.querySelector('h2').focus({ preventScroll: true }); else news.textContent = `Meera suggests: ${p.type || 'leave your number'}. The buttons are at the end of this page.`; if (onShow(p.step, p.id) === true) { card.querySelector('.pitch-say')?.remove(); place(); } return true;
  }
  function closeCard() { clearTimeout(timer); if (!open) return; const back = element.contains(document.activeElement); open = false; element.classList.remove('pitch-in', 'pitch-parked'); news.textContent = ''; gone = setTimeout(() => { element.hidden = true; }, calm ? 0 : 400); if (back && before?.isConnected) before.focus({ preventScroll: true }); }
  function accept() { const p = now, f = from; closeCard(); rules.pause(); p.type ? onYes(p.id, { walk: p.walk, from: f }) : onEnquire(f); }
  function decline() { const p = now, f = from, l = leaving; closeCard(); rules.saidLater(); onLater(p.id, { leaving: l, from: f }); }
  function look() { clearTimeout(timer); if (open || !element.isConnected) return; const ms = rules.due(); if (ms !== null) timer = setTimeout(() => { if (rules.due() === 0) openCard(rules.home, false); else look(); }, Math.max(ms, RULES.settle)); }

  on(document, 'keydown', e => { if (e.key === 'Escape' && open && !element.classList.contains('pitch-parked') && !document.querySelector('dialog[open]')) { e.preventDefault(); e.stopPropagation(); decline(); } }, { capture: true });
  on(element, 'keydown', e => { if (e.key !== 'Tab') e.stopPropagation(); });              // keys on the card must not turn the room
  for (const t of ['wheel', 'pointerdown', 'touchstart']) on(element, t, e => e.stopPropagation(), { passive: true });
  on(window, 'resize', () => open && place()); on(document, 'visibilitychange', () => { if (document.hidden) { clearTimeout(timer); rules.pause(); } else if (!element.hidden || rules.home) { rules.resume(); look(); } });

  return {
    /** Call at every new room. */
    seen(home, room) { if (open && home !== from) closeCard(); rules.seen(home, room); if (open) place(); else look(); },
    /** Call when the visitor presses Leave. True: a suggestion is shown now, so do not leave yet. */
    leaving(home) { return !open && rules.canOnLeaving(home) && openCard(home, true); },
    next: home => rules.next(home),
    /** Shows the card at once, whatever the visitor has seen. For your own buttons and for trying it out. */
    show(home) { return open || openCard(home, false); },
    /** Closes the card and stops the clock. Call it when the visitor leaves the rooms. It does not count as "Maybe later", and Meera is taken to be silent again. */
    hide() { closeCard(); rules.pause(); rules.hold(false); },
    /** true: not now. A second word keeps reasons apart: hold(true, 'ask'), hold(false, 'ask'). Without it: Meera speaks. */
    hold(yes, why = 'voice') { rules.hold(yes, why); const covered = rules.holds.some(w => w !== 'voice'); if (open) { element.classList.toggle('pitch-parked', covered); element.inert = covered; } else { clearTimeout(timer); if (!yes) look(); } },
    /** An enquiry was sent: no more suggestions in this visit. */
    sent() { rules.sent(); closeCard(); },
    get isOpen() { return open; }, destroy() { stop.abort(); clearTimeout(timer); clearTimeout(gone); element.replaceChildren(); element.classList.remove('pitch', 'pitch-in', 'pitch-parked'); element.hidden = true; }
  };
}
