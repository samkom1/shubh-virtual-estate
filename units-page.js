// The page for the sales team. Everything happens in this browser. Nothing is uploaded.
import { loadUnits, readUnits, unitsText, statusWord, STATUSES } from './units.js';
import { loadSettings, applySettings } from './settings.js';

const $ = s => document.querySelector(s), pad = n => String(n).padStart(2, '0'), DRAFT = 'shubh-units-draft';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const settings = await loadSettings(); applySettings(settings); document.title = `Flats and prices, ${settings.project.name}`;
const PRICE = settings.prices.text; $('#price').placeholder = PRICE;

let head = {}, units = [], saved = new Map();      // saved: what the opened file said
let picked = new Set(), last = null, past = [], future = [], loaded = '';
const unit = id => units.find(u => u.id === id), mark = u => `${u.status}|${u.price}`;
const changed = () => units.filter(u => saved.get(u.id) !== mark(u));
const label = u => u.id === 'PH' ? 'Penthouse' : `Floor ${u.floor}, flat ${pad(u.number)}`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ---- the file
function take(data, text) {
  const { list, problems } = readUnits(data, PRICE);
  const { units: _, ...rest } = data; head = rest; units = list; saved = new Map(list.map(u => [u.id, mark(u)])); loaded = text ?? JSON.stringify([...saved]);
  picked.clear(); past = []; future = []; last = null; $('#sample').hidden = data.sample_data !== true; build(); draw();
  return problems;
}
const readyNote = problems => problems.length ? note(`${plural(problems.length, 'thing')} to check in this file: ${problems.slice(0, 3).join(' ')}${problems.length > 3 ? ' And more.' : ''}`) : note('');
function note(text, ...buttons) {
  const n = $('#notice'); n.replaceChildren(el('span', '', text), ...buttons.map(([name, fn]) => { const b = el('button', '', name); b.type = 'button'; b.onclick = fn; return b; })); n.hidden = !text;
}
function keep() {                                   // a draft in this browser, so nothing is lost if the page closes
  try { const c = changed(); c.length ? localStorage.setItem(DRAFT, JSON.stringify({ on: loaded, at: Date.now(), list: c.map(u => [u.id, u.status, u.price]) })) : localStorage.removeItem(DRAFT); } catch { /* storage is off */ }
}
function offerDraft() {
  let d; try { d = JSON.parse(localStorage.getItem(DRAFT)); } catch { /* none */ }
  if (!Array.isArray(d?.list)) return;
  d.list = d.list.filter(([id, status, price]) => { const u = unit(id); return u && (u.status !== status || u.price !== price); }); // already on the website
  if (!d.list.length) { try { localStorage.removeItem(DRAFT); } catch { /* storage is off */ } return; }
  const old = d.on !== loaded;
  note(`${plural(d.list.length, 'change')} from ${new Date(d.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} ${d.list.length === 1 ? 'was' : 'were'} not on the website yet.${old ? ' The website list has changed since then, so check them.' : ''}`,
    ['Continue with them', () => { note(''); change(d.list.map(([id, status, price]) => ({ id, status, price })), 'Earlier changes are back'); }],
    ['Forget them', () => { note(''); try { localStorage.removeItem(DRAFT); } catch { /* storage is off */ } }]);
}

// ---- changing
function change(list, words) {
  const before = [], after = [];
  for (const { id, ...to } of list) {
    const u = unit(id); if (Object.entries(to).every(([k, v]) => u[k] === v)) continue;
    before.push({ id, status: u.status, price: u.price }); Object.assign(u, to); after.push({ id, status: u.status, price: u.price });
  }
  if (!before.length) return say('Nothing to change.');
  past.push({ before, after, words }); future = []; keep(); draw(); say(words + '.');
}
function step(from, to, side) {
  const c = from.pop(); if (!c) return; to.push(c); for (const { id, ...v } of c[side]) Object.assign(unit(id), v);
  keep(); draw(); say(`${side === 'before' ? 'Undone' : 'Done again'}: ${c.words}.`);
}
const undo = () => step(past, future, 'before'), redo = () => step(future, past, 'after'), say = t => { $('#did').textContent = t; };
const chosen = () => units.filter(u => picked.has(u.id));
const crowd = () => { const c = chosen(); return c.length === 1 ? label(c[0]) : plural(c.length, 'flat'); };
const setStatus = s => picked.size && change(chosen().map(u => ({ id: u.id, status: s })), `${crowd()}: ${statusWord(s)}`);
const setPrice = () => { const v = $('#price').value.trim().replace(/\s+/g, ' ') || PRICE; picked.size && change(chosen().map(u => ({ id: u.id, price: v })), `${crowd()}: price “${v}”`); };

// ---- filters
const wants = () => Object.fromEntries(new FormData($('#filters')));
const shows = u => { const w = wants(); return (!w.status || u.status === w.status) && (!w.type || u.type === w.type) && (!w.facing || u.facing === w.facing) && (!w.floor || (u.floors ?? [u.floor]).includes(+w.floor)); };

// ---- drawing
function build() {
  const t = $('#tower'); t.replaceChildren();
  const rows = [[units.find(u => u.id === 'PH')], ...Array.from({ length: 18 }, (_, i) => units.filter(u => u.floor === 18 - i))];
  for (const row of rows) {
    const f = row[0].floor, line = el('div', 'floor'); line.setAttribute('role', 'row');
    const no = el('button', 'no', row[0].id === 'PH' ? '19·20' : f); no.type = 'button'; no.dataset.floor = f; no.tabIndex = -1; no.setAttribute('aria-label', `Select floor ${row[0].id === 'PH' ? '19 and 20' : f}`); if (row[0].id === 'PH') no.style.setProperty('font-size', '15px', 'important');
    const head = el('div'); head.setAttribute('role', 'rowheader'); head.style.display = 'contents'; head.append(no); line.append(head);
    for (const u of row) {
      const b = el('button', 'flat'); b.type = 'button'; b.dataset.id = u.id; b.tabIndex = -1; b.setAttribute('role', 'gridcell'); b.style.setProperty('--s', 30 / row.length);
      b.append(el('b', '', u.id === 'PH' ? 'Penthouse' : `${pad(u.number)} · ${u.type.replace(' Premium', '')}`), el('small')); line.append(b);
    }
    t.append(line);
  }
  t.querySelector('.flat').tabIndex = 0;
  const fill = (name, list) => { const s = $(`[name=${name}]`), was = s.value; s.length = 1; for (const v of list) s.add(new Option(v, v)); s.value = [...s.options].some(o => o.value === was) ? was : ''; };
  fill('type', [...new Set(units.map(u => u.type))].sort()); fill('facing', [...new Set(units.map(u => u.facing))]); fill('floor', Array.from({ length: 20 }, (_, i) => 20 - i));
}
$('.status').append(...STATUSES.map(s => { const b = el('button', s, statusWord(s)); b.type = 'button'; b.dataset.status = s; return b; }));
function draw() {
  const now = new Set(changed().map(u => u.id));
  for (const b of document.querySelectorAll('.flat')) {
    const u = unit(b.dataset.id), on = picked.has(u.id);
    b.className = `flat ${u.status}${shows(u) ? '' : ' off'}${now.has(u.id) ? ' new' : ''}`; b.setAttribute('aria-selected', on);
    b.lastChild.textContent = statusWord(u.status) + (u.price !== PRICE ? ' · ' + u.price : ''); b.title = `${label(u)}, ${u.type}, ${u.facing}, ${u.carpet_m2} m² (${u.carpet_sqft.toLocaleString('en-IN')} sq ft). ${statusWord(u.status)}. ${u.price}`;
    b.setAttribute('aria-label', b.title + (now.has(u.id) ? ' Changed.' : ''));
  }
  $('#counts').replaceChildren(...[...STATUSES, ...(units.some(u => u.status === 'ask') ? ['ask'] : [])].map(s => { const e = el('span', s); e.append(el('b', '', units.filter(u => u.status === s).length), s === 'ask' ? 'Not set' : statusWord(s)); return e; }));
  const c = chosen(), one = c.length === 1 && c[0], away = c.filter(u => !shows(u)).length;
  $('#who').textContent = !c.length ? 'No flat selected' : one ? label(one) : `${c.length} flats selected`;
  $('#what').textContent = !c.length ? 'Click a flat. Click a floor number for the whole floor.' : one ? `${one.type}, facing ${one.facing.toLowerCase()}, ${one.carpet_sqft.toLocaleString('en-IN')} sq ft. ${one.price}.` : `${c.slice(0, 6).map(u => u.id).join(', ')}${c.length > 6 ? ` and ${c.length - 6} more` : ''}.${away ? ` ${away} of them ${away === 1 ? 'is' : 'are'} not in the filter.` : ''}`;
  $('#set').disabled = !c.length;
  for (const b of document.querySelectorAll('[data-status]')) b.setAttribute('aria-pressed', !!c.length && c.every(u => u.status === b.dataset.status));
  const prices = new Set(c.map(u => u.price)); if (document.activeElement !== $('#price')) $('#price').value = prices.size === 1 ? [...prices][0] : '';
  $('#undo').disabled = !past.length; $('#redo').disabled = !future.length;
  $('#get').textContent = now.size ? `Download units.json (${plural(now.size, 'change')})` : 'Download units.json';
}

// ---- choosing flats
function pick(ids, more) {
  if (!more) picked.clear();
  const all = ids.every(i => picked.has(i)); for (const i of ids) all && more ? picked.delete(i) : picked.add(i);
  last = ids[0]; draw(); say('');
}
const order = () => [...document.querySelectorAll('.flat')].map(b => b.dataset.id);
$('#tower').addEventListener('click', e => {
  const several = $('#several').checked || e.ctrlKey || e.metaKey, no = e.target.closest('.no'), b = e.target.closest('.flat');
  if (no) return pick(units.filter(u => u.floor === +no.dataset.floor).map(u => u.id), several);
  if (!b) return;
  if (e.shiftKey && last) { const o = order(), [x, y] = [o.indexOf(last), o.indexOf(b.dataset.id)].sort((p, q) => p - q), keepLast = last; if (!several) picked.clear(); o.slice(x, y + 1).filter(i => shows(unit(i))).forEach(i => picked.add(i)); last = keepLast; focusFlat(b); return draw(); }
  focusFlat(b); pick([b.dataset.id], several);
});
function focusFlat(b) { for (const x of document.querySelectorAll('.flat[tabindex="0"]')) x.tabIndex = -1; b.tabIndex = 0; b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }); }
$('#tower').addEventListener('keydown', e => {
  const b = e.target.closest('.flat'); if (!b) return;
  const row = b.parentNode, i = [...row.children].indexOf(b), near = r => { const c = r && [...r.querySelectorAll('.flat')], w = b.offsetLeft + b.offsetWidth / 2; return c?.sort((p, q) => Math.abs(p.offsetLeft + p.offsetWidth / 2 - w) - Math.abs(q.offsetLeft + q.offsetWidth / 2 - w))[0]; };
  const to = { ArrowLeft: () => i > 1 && row.children[i - 1], ArrowRight: () => row.children[i + 1], ArrowUp: () => near(row.previousElementSibling), ArrowDown: () => near(row.nextElementSibling), Home: () => row.children[1], End: () => row.lastElementChild }[e.key];
  if (to) { e.preventDefault(); const n = to(); if (n) focusFlat(n); }
});

// ---- buttons
$('.status').addEventListener('click', e => e.target.dataset.status && setStatus(e.target.dataset.status));
$('#save').onclick = setPrice; $('#price').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); setPrice(); } });
$('#undo').onclick = undo; $('#redo').onclick = redo; $('#clear').onclick = () => { picked.clear(); draw(); };
$('#filters').addEventListener('change', draw); $('#filters').addEventListener('reset', () => setTimeout(draw)); $('#filters').addEventListener('submit', e => e.preventDefault());
$('#all').onclick = () => { picked = new Set(units.filter(shows).map(u => u.id)); draw(); };
addEventListener('keydown', e => {
  if (e.target.matches('input:not([type=checkbox])')) return; const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); k === 'y' || e.shiftKey ? redo() : undo(); } else if (e.key === 'Escape' && picked.size) { picked.clear(); draw(); }
});
$('#get').onclick = () => {
  const now = new Date(), day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const a = el('a'), url = URL.createObjectURL(new Blob([unitsText({ ...head, updated: day }, units)], { type: 'application/json' })); a.href = url; a.download = 'units.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  done = JSON.stringify(units.map(mark)); say('Downloaded. Now follow the two steps below.');
};
let done = '';
addEventListener('beforeunload', e => { if (changed().length && done !== JSON.stringify(units.map(mark))) e.preventDefault(); });
$('#file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  if (changed().length && !confirm('Open this file and leave your changes?')) return;
  try { const p = take(JSON.parse(await f.text())); try { localStorage.removeItem(DRAFT); } catch { /* storage is off */ } readyNote(p); say(`Opened ${f.name}.`); }
  catch (x) { note(`${f.name} could not be opened: ${x instanceof SyntaxError ? 'it is not a units.json file' : x.message}. Nothing was changed.`); }
};

// ---- start
try {
  const r = await fetch('units.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(`answer ${r.status}`);
  const p = take(await r.json()); readyNote(p); offerDraft();
} catch (e) {
  const u = await loadUnits('units.json', { priceText: PRICE }); take({ sample_data: true, units: [] }); units = u.all; build(); draw();
  note('The list on the website (units.json) could not be read. No flat has a status yet. Open a saved units.json, or set each status and download a new file.');
}
