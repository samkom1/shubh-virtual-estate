// "Ask Meera": a small panel with written questions and answers. Everything runs in the browser. No libraries, no service.
// const ask = createAsk(document.querySelector('#ask'), { units, homes, settings, onAction });   ask.open();
import { createBrain } from './ask-brain.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

/**
 * units      from loadUnits() in units.js
 * homes      the contents of assets/plans/homes.json
 * settings   from loadSettings() in settings.js
 * onAction   gets { type, id, label, question?, visit? }. type is plan, homes, walk, penthouse, lobby, brochure, enquire, mine or compare (then with ids)
 * walk       homes with finished 360 pictures: Object.keys of assets/homes/index.json
 * portrait   a picture of Meera, or '' for none
 * passesQuestion   true once the enquiry form has a field for the question (see NOTES.md)
 * saved      from createSaved() in saved.js, so that "save this" works. Saving happens here and does not call onAction
 * here       gives the id of the home the visitor is looking at, or ''. Then "save this" needs no name
 */
export function createAsk(element, { units, homes, settings, facts = null, onAction = () => {}, walk = [], portrait = 'assets/guide/meera.webp', passesQuestion = false, saved = null, here, onUnknown, onOpen, onClose } = {}) {
  const brain = createBrain({ units, homes, settings, facts, walk, passesQuestion, saved, here }), stop = new AbortController(), on = (t, type, fn, o) => t.addEventListener(type, fn, { signal: stop.signal, ...o });
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, past = []; let open = false, opener = null, at = 0, timer = 0;
  element.classList.add('ask'); element.setAttribute('role', 'dialog'); element.setAttribute('aria-labelledby', 'ask-title'); element.hidden = true;

  const head = el('div', 'ask-head'), face = el('span', 'ask-face'), names = el('div'), title = el('h2', '', 'Ask Meera'), shut = el('button', 'ask-close', 'Close');
  title.id = 'ask-title'; title.tabIndex = -1; names.append(title, el('p', '', 'Automatic guide, not a person')); shut.type = 'button';
  if (portrait) { const i = el('img'); i.alt = ''; i.src = portrait; on(i, 'error', () => face.remove()); face.append(i); head.append(face); } head.append(names, shut);
  const log = el('div', 'ask-log'); log.setAttribute('role', 'log'); log.setAttribute('aria-label', 'Questions and answers'); log.tabIndex = 0;
  const ideas = el('div', 'ask-ideas'); ideas.setAttribute('role', 'group'); ideas.setAttribute('aria-label', 'Example questions');
  const form = el('form', 'ask-form'), input = el('input'), send = el('button', 'primary', 'Ask'); input.type = 'text'; input.name = 'ask-question'; input.maxLength = 300; input.autocomplete = 'off'; input.placeholder = 'For example: 2 bhk available hai?'; input.setAttribute('aria-label', 'Your question'); input.enterKeyHint = 'send'; form.append(input, send);
  const foot = el('p', 'ask-foot', `Answers come from this site${units.sample ? '. This is a demo project with sample data.' : ' and can be out of date. Only the contract counts.'}`);
  element.append(head, log, ideas, form, foot);

  function bubble(kind, a) {
    const b = el('div', 'ask-' + kind); b.append(el('span', 'ask-who', kind === 'you' ? 'You: ' : 'Meera: '), el('p', '', a.text));
    if (a.rows) { const t = el('table'); a.rows.forEach((cells, i) => { const r = el('tr'); cells.forEach((c, j) => { const x = el(i && j ? 'td' : 'th', '', c); if (!(i && j) && c) x.scope = i ? 'row' : 'col'; r.append(x); }); t.append(r); }); b.append(t); }
    if (a.action) { const go = el('button', 'ask-go', a.action.label); go.type = 'button'; go.onclick = () => a.action.type === 'save' ? (ask(`save ${a.action.id === 'PH' ? 'penthouse' : `floor ${+a.action.id.slice(1, 3)} flat ${a.action.id.slice(4)}`}`), input.focus({ preventScroll: true })) : onAction({ ...a.action }); b.append(go); }
    log.append(b); while (log.children.length > 60) log.firstChild.remove(); return b;
  }
  function show(b) { log.scrollTo({ top: Math.max(0, b.offsetTop - log.offsetTop - 8), behavior: calm ? 'auto' : 'smooth' }); }
  function reply(q) { try { return brain.ask(q); } catch (e) { console.error('[ask]', e); return { kinds: ['unknown'], text: 'I cannot answer that just now. The sales team can help you.', action: { type: 'enquire', id: '', label: 'Go to the enquiry form', question: q } }; } } // a missing list must not leave the visitor without an answer
  /** Asks a question as if the visitor had typed it. Gives the answer back. */
  function ask(text) {
    const question = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 300); if (!question) { input.focus(); return null; }
    past.push(question); at = past.length; const mine = bubble('you', { text: question }), answer = reply(question); bubble('her', answer); if (answer.kinds?.includes('unknown')) onUnknown?.(question); ideas.hidden = true; show(mine); return answer;
  }
  on(form, 'submit', e => { e.preventDefault(); if (ask(input.value)) input.value = ''; });
  on(ideas, 'click', e => { const b = e.target.closest('button'); if (b) { ask(b.textContent); input.focus({ preventScroll: true }); } });
  // Keys typed here must not turn the room or scroll the film. Tab goes through, so that the way out stays open.
  on(element, 'keydown', e => {
    if (e.key === 'Tab') return; e.stopPropagation(); if (e.isComposing) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.target === input && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && past.length) { e.preventDefault(); at = Math.min(past.length, Math.max(0, at + (e.key === 'ArrowUp' ? -1 : 1))); input.value = past[at] ?? ''; }
  });
  for (const t of ['wheel', 'pointerdown', 'touchstart']) on(element, t, e => e.stopPropagation(), { passive: true });
  on(shut, 'click', () => close());

  bubble('her', brain.ask('hello')); for (const q of brain.ideas()) { const b = el('button', '', q); b.type = 'button'; ideas.append(b); }
  function openIt(question) { clearTimeout(timer); if (!open) { opener = document.activeElement; open = true; element.hidden = false; void element.offsetWidth; element.classList.add('ask-in'); onOpen?.(); } input.focus({ preventScroll: true }); if (question) ask(question); }
  function close({ focus = true } = {}) { if (!open) return; open = false; element.classList.remove('ask-in'); timer = setTimeout(() => { element.hidden = true; }, calm ? 0 : 350); if (focus && opener?.isConnected) opener.focus({ preventScroll: true }); opener = null; onClose?.(); }
  return { open: openIt, close, toggle: () => open ? close() : openIt(), ask, get isOpen() { return open; }, destroy() { stop.abort(); clearTimeout(timer); element.replaceChildren(); element.classList.remove('ask', 'ask-in'); element.hidden = true; } };
}
