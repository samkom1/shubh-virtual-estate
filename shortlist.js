// "Your homes": the saved homes, side by side, on paper, for the family and for the enquiry form. No libraries, no service.
// const list = createShortlist(document.querySelector('#mine'), { saved, units, homes, settings, walk, onAction });   list.open();
import { homeFacts } from './pitch.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }, button = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = fn; return b; };
const pad = n => String(n).padStart(2, '0'), one = v => (Math.round(v * 10 + 1e-7) / 10).toLocaleString('en-IN', { minimumFractionDigits: 1 }), whole = n => Math.round(n).toLocaleString('en-IN'), cap = s => s[0].toUpperCase() + s.slice(1);
const PAGES = { '1 BHK': '1-bhk/', '2 BHK': '2-bhk/', '3 BHK Premium': '3-bhk-premium/', Penthouse: 'penthouse/' };

/** The lines of the comparison: [name, values, are they different, small text under each value]. Used on screen, on paper and in the test. */
export function compareRows(ids, { units, homes }) {
  const h = ids.map(id => homeFacts(id, units, homes)).filter(Boolean), least = Math.min(...h.map(x => x.sqft)), star = x => x.own ? '' : '\u00a0*', row = (name, f, small) => { const v = h.map(f); return { name, values: v, small: small ? h.map(small) : [], differs: new Set(v.map(s => s.replace(/\s\*$/, ''))).size > 1 }; };
  return [
    row('Carpet area', x => `${whole(x.sqft)} sq ft`, x => `${one(x.m2)} m²${h.length > 1 && x.sqft > least ? `, ${whole(x.sqft - least)} sq ft more` : ''}`),
    ...(h.length && h.every(x => x.unit.saleable_sqft) ? [row('Saleable area', x => `${whole(x.unit.saleable_sqft)} sq ft`)] : []),
    row('Bedrooms', x => String(x.beds)), row('Bathrooms', x => x.baths + (x.rooms.some(r => /powder/i.test(r.name)) ? ' and a powder room' : '') + star(x)),
    row('Balconies', x => (x.open.every(r => /terrace/i.test(r.name)) ? `${x.open.length} terraces` : String(x.open.length)) + star(x), x => `${one(x.open_m2)} m²`),
    row('Largest room', x => (x.largest ? `${x.largest.name}, ${one(x.largest.area_m2)} m²` : 'Not known') + star(x)),
    row('Floor', x => (x.unit.floors ?? [x.unit.floor]).join(' and ')), row('Side of the tower', x => x.unit.facing), row('Status', x => units.word(x.id)), row('Price', x => x.unit.price)
  ];
}
export const title = u => u.type === 'Penthouse' ? 'Penthouse' : u.type, place = u => u.floors ? `Floors ${u.floors.join(' and ')}` : `Floor ${u.floor}, flat ${pad(u.number)}`;

/** The words for the family, with the address of the page of each home. A flat that has no page of its own opens on its floor. */
export function familyText(ids, { units, homes, settings, base }) {
  const root = base.replace(/[^/]*$/, ''), own = u => homes.some(h => (h.part_of ?? h.id) === u.id) && PAGES[u.type];
  return [`Homes I like at ${settings.project.name}${units.sample ? ' (demo project)' : ''}:`, ...ids.map(id => units.unit(id)).filter(Boolean).map(u => `${title(u)}, ${place(u).toLowerCase()}, ${whole(u.carpet_sqft)} sq ft\n${root}${own(u) || `#/plan/${u.id}`}`)].join('\n\n');
}
export const familyLink = text => 'https://wa.me/?text=' + encodeURIComponent(text); // no number: WhatsApp asks whom to send it to

/**
 * element    a <dialog>. saved: from createSaved() in saved.js
 * onAction   gets { type: 'plan' | 'walk', id } or { type: 'enquire', ids }, for a visit with visit: {}
 * reload     gives a fresh book of flats, so that the availability is the one of today: () => loadUnits(...)
 */
export function createShortlist(element, { saved, units, homes, settings, walk = [], plans = 'assets/plans/', onAction = () => {}, onOpen, onClose, reload = null } = {}) {
  const stop = new AbortController(), on = (t, type, fn) => t.addEventListener(type, fn, { signal: stop.signal }), info = () => ({ units, homes }); let view = 'list', picked = null, sheet = null;
  element.classList.add('sl'); element.setAttribute('aria-labelledby', 'sl-title');
  const base = () => { const w = String(settings.project.website ?? '').trim(); return /^https?:\/\//.test(w) ? w.replace(/\/*$/, '/') : new URL('.', location.href).href.split('#')[0]; };
  const chosen = () => { const ids = saved.ids; picked = (picked ?? ids).filter(i => ids.includes(i)).slice(0, 3); return ids.filter(i => picked.includes(i)); };
  const picture = (id, cls) => { const f = homeFacts(id, units, homes); if (!f?.plans[0]) return el('span', cls); const i = el('img', cls); i.src = plans + f.plans[0]; i.alt = f.own ? `Plan, ${title(f.unit)}` : `Plan of a similar home, ${title(f.unit)}`; i.decoding = 'async'; return i; };
  const go = (type, id) => { close(); onAction({ type, id }); };
  const link = (ids, text) => { const a = el('a', 'sl-quiet', text); a.href = familyLink(familyText(ids, { units, homes, settings, base: base() })); a.target = '_blank'; a.rel = 'noopener'; return a; };
  function head(text, back) { const h = el('div', 'sl-head'), t = el('h2', '', text); t.id = 'sl-title'; t.tabIndex = -1; const left = el('div'); if (back) left.append(button('sl-back', 'Back to the list', () => show('list'))); left.append(t); h.append(left, button('sl-close', 'Close', close)); return h; }
  const day = () => /^\d{4}-\d\d-\d\d$/.test(units.updated ?? '') ? ` Availability as of ${new Date(units.updated + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}.` : '';

  function list() {
    const ids = saved.ids, body = el('div', 'sl-body'), out = [head('Your homes'), body];
    if (!ids.length) { body.append(el('p', 'sl-empty', 'Nothing saved yet. Press “Save” at a home you like, and it waits for you here.')); return out; }
    const now = chosen(), ul = el('ul', 'sl-list');
    for (const id of ids) {
      const u = units.unit(id), li = el('li', 'sl-home'), text = el('div', 'sl-text'), name = `${title(u)}, ${place(u).toLowerCase()}`; li.dataset.id = id;
      const word = el('span', `sl-status sl-${u.status}`, units.word(id)), facts = el('p', '', `${place(u)}. ${whole(u.carpet_sqft)} sq ft, ${one(u.carpet_m2)} m². `); facts.append(word); text.append(el('h3', '', title(u)), facts);
      const acts = el('div', 'sl-acts'), open = button('sl-quiet', walk.includes(id) ? 'Walk inside' : 'Open the plan', () => go(walk.includes(id) ? 'walk' : 'plan', id)), off = button('sl-quiet', 'Remove', () => { const at = saved.ids.indexOf(id); saved.remove(id); const rest = element.querySelectorAll('.sl-remove'); (rest[Math.min(at, rest.length - 1)] ?? element.querySelector('h2')).focus(); }); off.classList.add('sl-remove');
      open.setAttribute('aria-label', `${open.textContent}: ${name}`); off.setAttribute('aria-label', `Remove: ${name}`); acts.append(open, off);
      if (ids.length > 1) { const l = el('label', 'sl-pick'), c = el('input'); c.type = 'checkbox'; c.checked = now.includes(id); c.onchange = () => { picked = c.checked ? [...chosen(), id] : chosen().filter(x => x !== id); foot(); }; l.append(c, 'Compare'); c.setAttribute('aria-label', `Compare: ${name}`); acts.prepend(l); }
      text.append(acts); li.append(picture(id, 'sl-plan'), text); ul.append(li);
    }
    body.append(ul); const bar = el('div', 'sl-foot'), cmp = button('primary', 'Compare', () => show('compare')), hint = el('p', 'sl-hint');
    const ask = button('sl-line', ids.length > 1 ? 'Ask about these homes' : 'Ask about this home', () => { close(); onAction({ type: 'enquire', ids: saved.ids }); });
    if (ids.length > 1) bar.append(cmp); bar.append(ask, button('sl-quiet', 'Ask for a visit', () => { close(); onAction({ type: 'enquire', ids: saved.ids, visit: {} }); }), link(ids, 'Send to my family'), hint);
    function foot() { const n = chosen().length; cmp.disabled = n < 2; for (const c of ul.querySelectorAll('input')) c.disabled = !c.checked && n >= 3; hint.textContent = `${ids.length > 1 ? n < 2 ? 'Tick two or three homes to compare them. ' : ids.length > 3 && n >= 3 ? 'Three homes fit side by side. ' : '' : ''}Kept in this browser only.${units.sample ? ' Sample data.' : ''}${day()}`; }
    foot(); out.push(bar); return out;
  }
  function table(ids) {
    const rows = compareRows(ids, info()), t = el('table', 'sl-table'), h = el('tr'), th = el('thead'), tb = el('tbody'); h.append(el('td'));
    for (const id of ids) { const u = units.unit(id), c = el('th'); c.scope = 'col'; c.append(picture(id, 'sl-plan'), el('b', '', title(u)), el('span', '', place(u))); h.append(c); } th.append(h);
    for (const r of rows) { const tr = el('tr', r.differs ? 'sl-differs' : ''), n = el('th', '', r.name); n.scope = 'row'; if (r.differs) n.append(el('span', 'sl-only-read', ' (different)')); tr.append(n); r.values.forEach((v, i) => { const d = el('td', '', v); if (r.small[i]) d.append(el('small', '', r.small[i])); tr.append(d); }); tb.append(tr); }
    t.append(th, tb); return { t, star: rows.some(r => r.values.some(v => /\s\*$/.test(v))) };
  }
  const notes = star => `A gold mark shows where the homes differ.${star ? ' * From the furnished plan of the same kind of home, because this flat is not drawn yet.' : ''}${units.sample ? ' This is a demo project with sample data.' : ''}${day()}`;
  function compare() {
    const ids = chosen(), body = el('div', 'sl-body'), { t, star } = table(ids), wrap = el('div', 'sl-scroll'), status = el('p', 'sl-hint'); wrap.tabIndex = 0; wrap.setAttribute('role', 'region'); wrap.setAttribute('aria-label', 'Comparison'); wrap.append(t); body.append(wrap, el('p', 'sl-hint', notes(star))); status.setAttribute('role', 'status');
    const bar = el('div', 'sl-foot'); bar.append(button('primary', 'Ask about these homes', () => { close(); onAction({ type: 'enquire', ids }); }), button('sl-line', 'Print', () => settings.preview ? status.textContent = 'Printing works on the finished website. This private preview blocks it.' : print(ids)), link(ids, 'Send to my family'), status);
    return [head('Side by side', true), body, bar];
  }
  function print(ids) {
    sheet?.remove(); sheet = el('div', 'sl-sheet'); const { t, star } = table(ids), when = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    sheet.append(el('p', 'sl-sheet-name', settings.project.name), el('h1', '', 'Homes side by side'), t, el('p', 'sl-hint', `${notes(star)} Printed on ${when}.${settings.legal?.rera ? ` RERA ${settings.legal.rera}.` : ''}`)); if (settings.legal?.disclaimer) sheet.append(el('p', 'sl-hint', settings.legal.disclaimer)); document.body.append(sheet);
    const root = document.documentElement, end = () => { root.classList.remove('sl-printing'); sheet?.remove(); sheet = null; }; addEventListener('afterprint', end, { once: true }); root.classList.add('sl-printing');
    Promise.all([...sheet.querySelectorAll('img')].map(i => i.decode?.().catch(() => {}))).then(() => window.print());
  }
  function show(v, focus = true) { view = v === 'compare' && chosen().length > 1 ? 'compare' : 'list'; const top = element.querySelector('.sl-body')?.scrollTop ?? 0; element.classList.toggle('sl-wide', view === 'compare'); element.replaceChildren(...(view === 'compare' ? compare() : list())); if (focus) element.querySelector('h2').focus({ preventScroll: true }); else element.querySelector('.sl-body').scrollTop = top; }
  function open(v = 'list') { const was = element.open; if (!was) { onOpen?.(); show(v, false); element.showModal(); } show(v); if (reload && !was) Promise.resolve(reload()).then(u => { if (!u || u.ok === false) return; units = u; if (element.open) show(view, false); }).catch(() => {}); }
  function close() { if (element.open) element.close(); }
  on(element, 'close', () => onClose?.()); on(element, 'click', e => { if (e.target === element) close(); });
  on(element, 'keydown', e => { if (e.key !== 'Tab') e.stopPropagation(); });             // Escape closes this list, not the room behind it
  stop.signal.addEventListener('abort', saved.onChange(() => { if (element.open) show(view, false); }));
  return { open: () => open('list'), /** Two or three ids. Homes that are not saved yet are left out. */ compare(ids) { if (ids?.length) picked = [...ids]; open('compare'); }, close, toggle: () => element.open ? close() : open(), get isOpen() { return element.open; }, print: ids => print(ids ?? chosen()), destroy() { stop.abort(); close(); element.replaceChildren(); element.classList.remove('sl'); } };
}
