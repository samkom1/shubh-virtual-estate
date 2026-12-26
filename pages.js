// The home pages work without this file. It lights up rooms, and counts the free flats again from the newest units.json.
import { createSaved } from './saved.js'; createSaved();                                  // the Save button, the same list as on the main site
const $$ = (s, e = document) => [...e.querySelectorAll(s)];

for (const split of $$('.split')) {
  const parts = id => $$(`[data-room="${CSS.escape(id)}"]`, split), light = (id, on) => { if (id) for (const e of parts(id)) e.classList.toggle('lit', on); };
  let now = '';
  const move = e => { const id = e.target.closest?.('[data-room]')?.dataset.room ?? ''; if (id !== now) { light(now, false); light(now = id === 'void' ? '' : id, true); } };
  split.addEventListener('pointerover', move); split.addEventListener('pointerleave', () => { light(now, false); now = ''; });
}

try {
  const r = await fetch('../units.json', { cache: 'no-cache' }); if (!r.ok) throw 0;
  const data = await r.json(), type = document.body.dataset.type, same = data.units.filter(u => u.type === type), free = same.filter(u => u.status === 'available'), text = document.querySelector('[data-free]'), day = document.querySelector('[data-day]');
  if (same.length > 1) {
    text.textContent = free.length ? `${free.length} of ${same.length} are available.` : 'None is available at the moment.';
    for (const a of $$('[data-floor]')) { const f = free.filter(u => u.floor === +a.dataset.floor); a.classList.toggle('none', !f.length); a.querySelector('span').textContent = f.length ? `${f.length} available` : 'none'; if (f.length) a.href = '../#/plan/' + f[0].id; }
  } else if (same.length) text.textContent = free.length ? 'It is available.' : `Status: ${{ reserved: 'Reserved', booked: 'Booked', sold: 'Sold' }[same[0].status] ?? 'Ask us'}.`;
  if (day && /^\d{4}-\d\d-\d\d$/.test(data.updated ?? '')) day.textContent = `As of ${new Date(data.updated + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}.`;
} catch { /* the numbers written into the page stay */ }
