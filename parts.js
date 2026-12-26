// The tour menu: every part of the tour, to go to it directly. No libraries.
// parts: async () => [{ id, name, note, items: [{ go, name, tag, now, seen }] }]. onPick(go). onClose(picked)
export function createParts(box, { parts, onPick, onClose }) {
  box.className = 'parts'; box.setAttribute('aria-labelledby', 'parts-h');
  box.innerHTML = '<div class="parts-top"><h2 id="parts-h" tabindex="-1">Go to any part of the tour</h2><button type="button" class="parts-close" aria-label="Close">×</button></div><div class="parts-all"></div>';
  const all = box.querySelector('.parts-all'); let picked = null;
  const node = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  box.addEventListener('close', () => { const p = picked; picked = null; onClose?.(p); if (p) onPick(p); });
  box.addEventListener('click', e => { const b = e.target.closest('[data-part]'); if (b) picked = b.dataset.part; if (b || e.target === box || e.target.closest('.parts-close')) box.close(); });
  return { async open() {
    const list = await parts(); if (box.open) return;
    all.replaceChildren(...list.map(h => {
      const s = node('section', 'parts-home'); s.append(node('h3', '', h.name)); if (h.note) s.append(node('p', '', h.note)); const ul = node('ul');
      for (const i of h.items) { const li = node('li'), b = node('button', i.now ? 'parts-now' : i.seen ? 'parts-seen' : ''); b.type = 'button'; b.dataset.part = i.go; b.append(node('span', '', i.name)); if (i.now || i.tag) b.append(node('small', '', i.now ? 'You are here' : i.tag)); if (i.now) b.setAttribute('aria-current', 'location'); li.append(b); ul.append(li); }
      s.append(ul); return s;
    }));
    box.showModal(); box.scrollTop = 0; box.querySelector('h2').focus({ preventScroll: true });
  } };
}
