// Homes the visitor has saved, kept in this browser only. Also makes every button with data-save work. No libraries.
// <button data-save="F01-05">Save</button>    <span data-saved-count></span>    const saved = createSaved();   saved.add('F01-05');
export const LIMIT = 6; const KEY = 'shubh-homes', GOOD = /^(PH|F\d\d-\d\d)$/;

export function createSaved({ known = id => GOOD.test(id), name = id => id === 'PH' ? 'the penthouse' : `floor ${+id.slice(1, 3)}, flat ${id.slice(4)}`, onFull = null } = {}) {
  const fns = new Set(), stop = new AbortController(); let list = []; list = read();
  function read() { try { const l = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(l) ? [...new Set(l)].filter(i => typeof i === 'string' && known(i)).slice(0, LIMIT) : []; } catch { return list; } }
  function write(l) { list = l; try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* storage is off, then the homes stay until the page is closed */ } changed(); }
  function changed() { paint(); for (const f of fns) f([...list]); }
  /** Every Save button and every count on the page. Call it after new buttons were added. */
  function paint(root = document) {
    for (const b of root.querySelectorAll('[data-save]')) { const yes = list.includes(b.dataset.save), t = yes ? 'Saved' : 'Save'; if (b.textContent !== t) b.textContent = t; b.setAttribute('aria-label', yes ? `Saved: ${name(b.dataset.save)}. Press to remove it` : `Save ${name(b.dataset.save)}`); b.classList.toggle('is-saved', yes); b.hidden = !known(b.dataset.save); }
    for (const c of root.querySelectorAll('[data-saved-count]')) c.textContent = list.length ? `\u00a0(${list.length})` : '';
    for (const a of root.querySelectorAll('[data-saved-link]')) a.hidden = !list.length;
  }
  function beside(button) { let n = button.parentElement.querySelector('.save-full'); if (!n) { n = document.createElement('span'); n.className = 'save-full'; n.setAttribute('role', 'status'); button.after(n); } n.textContent = `You have saved ${LIMIT} homes already. Remove one first.`; setTimeout(() => n.remove(), 6000); }
  const api = {
    get ids() { return [...list]; }, has: id => list.includes(id), limit: LIMIT,
    /** 'added', 'already', 'full' or 'unknown' */
    add(id) { list = read(); if (!known(id)) return 'unknown'; if (list.includes(id)) return 'already'; if (list.length >= LIMIT) return 'full'; write([...list, id]); return 'added'; },
    remove(id) { list = read(); if (list.includes(id)) write(list.filter(x => x !== id)); },
    onChange(f) { fns.add(f); return () => fns.delete(f); }, paint, destroy: () => stop.abort()
  };
  document.addEventListener('click', e => { const b = e.target.closest?.('[data-save]'); if (!b) return; e.preventDefault(); if (list.includes(b.dataset.save)) api.remove(b.dataset.save); else if (api.add(b.dataset.save) === 'full') (onFull ?? beside)(b); }, { signal: stop.signal });
  addEventListener('storage', e => { if (e.key === KEY || e.key === null) { list = read(); changed(); } }, { signal: stop.signal }); // the same homes in every open tab
  addEventListener('pageshow', e => { if (e.persisted) { list = read(); changed(); } }, { signal: stop.signal });
  paint(); return api;
}
