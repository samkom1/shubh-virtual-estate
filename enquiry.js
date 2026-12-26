// Shubh Virtual Estate: enquiries that really arrive. No libraries.
// const enquiry = createEnquiry(document.querySelector('#enquire form'), { settings, units });
// enquiry.setHome('F14-02');
import { whatsappLink, isSampleNumber } from './settings.js';
import { nextDays, dayName, parts, canVisit } from './days.js';

const DRAFT = 'shubh-enquiry-draft', TIMES = ['Morning', 'Afternoon', 'Evening'], OVER = 'That day is over in India. Please choose another one.';
const el = (tag, cls, props) => Object.assign(document.createElement(tag), cls ? { className: cls } : null, props);
const store = { get() { try { return JSON.parse(sessionStorage.getItem(DRAFT)); } catch { return null; } }, set(v) { try { v ? sessionStorage.setItem(DRAFT, JSON.stringify(v)) : sessionStorage.removeItem(DRAFT); } catch { /* storage is off */ } } };
const newId = () => crypto.randomUUID?.() ?? [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');

/** Gives { phone: '+919876543210' } or { problem: 'what to change' }. The same rules are in enquiry/worker.js. */
export function readPhone(text) {
  let s = String(text ?? '').trim().replace(/[\u0966-\u096f]/g, c => c.charCodeAt(0) - 0x966); // Hindi digits
  if (!s) return { problem: 'Please enter your phone number.' };
  if (/[^\d\s+().\-\/]/.test(s)) return { problem: 'Please use only digits in the phone number.' };
  const abroad = /^\s*(\+|00)/.test(s); let d = s.replace(/\D/g, ''); if (/^\s*00/.test(s)) d = d.slice(2);
  if (abroad && !d.startsWith('91')) return d.length >= 8 && d.length <= 15 && !/^(\d)\1+$/.test(d) ? { phone: '+' + d } : { problem: 'Please check the number after the country code.' };
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2); else if (abroad) return { problem: 'Please check the number. After +91 there are 10 digits.' };
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length !== 10) return { problem: `Please check the number. Indian numbers have 10 digits, this one has ${d.length}. From another country, start with + and the country code.` };
  if (/^[01]/.test(d) || /^(\d)\1+$/.test(d)) return { problem: 'Please check the number. It does not look like a real one.' };
  return { phone: '+91' + d };
}
export function readName(text) {
  const s = String(text ?? '').trim().replace(/\s+/g, ' ');
  if (!s) return { problem: 'Please enter your name.' };
  if (!/\p{L}/u.test(s)) return { problem: 'Please enter your name in letters.' };
  if (s.length > 80) return { problem: 'Please use a shorter name.' };
  if (/https?:|www\.|[<>]/i.test(s)) return { problem: 'Please enter only your name here.' };
  return { name: s };
}

/** "Hello, I am interested in Floor 14, flat 02 (3 BHK Premium)." */
export function readyMessage(home, { name = '', time = '', project = '', visit = false, day = '', kind = visit ? 'visit' : 'call' } = {}) {
  const me = name ? ` My name is ${name}.` : '', about = home || (project ? `a home at ${project}` : 'a home'), when = day ? ` Would ${dayName(day)}${time ? `, in the ${time.toLowerCase()},` : ''} suit you?` : '';
  if (kind === 'video') return `Hello, I would like a video call about ${about}.${me}${when}`;
  if (kind === 'quote') return `Hello, please send me a quotation for ${about}.${me}`;
  if (visit) return `Hello, I would like to visit ${home || project || 'your project'}.${name ? ` My name is ${name}.` : ''}${day ? ` Would ${dayName(day)}${time ? `, in the ${time.toLowerCase()},` : ''} suit you?` : ''}`;
  return `Hello, I am interested in ${home || `a home at ${project || 'your project'}`}.${name ? ` My name is ${name}.` : ''}${time ? ` The best time to call me is the ${time.toLowerCase()}.` : ''}`;
}

export function createEnquiry(form, { settings, units = null, privacy = 'privacy.html', onSent, demo = null } = {}) {
  const field = n => form.elements[n], project = settings.project.name, button = form.querySelector('button.primary, button[type=submit], button:not([type])');
  const stop = new AbortController(), on = (t, type, fn) => t.addEventListener(type, fn, { signal: stop.signal });
  let id = newId(), begun = 0, busy = false, sent = false, triedOnce = false, tried = '';
  form.noValidate = true; form.classList.add('enq');
  for (const n of ['name', 'phone', 'time', 'unit']) if (!field(n)) throw new Error(`The form needs a field called "${n}".`);

  // ---- parts the form does not have yet
  const errors = new Map();
  for (const n of ['name', 'phone']) {
    const f = field(n), e = el('span', 'enq-error', { id: `enq-${n}-error` });
    f.closest('label').after(e); f.setAttribute('aria-describedby', e.id); f.removeAttribute('pattern'); f.removeAttribute('title'); f.maxLength = n === 'name' ? 80 : 24; errors.set(n, e);
  }
  const trap = el('div', 'enq-trap', { innerHTML: '<label>Leave this empty<input name="enq_extra" tabindex="-1" autocomplete="off"></label>' }); trap.setAttribute('aria-hidden', 'true');
  const agree = el('label', 'enq-agree'), tick = el('input', '', { type: 'checkbox', name: 'agree', required: true });
  const words = el('span'); words.append(`${project} may call or message me about this enquiry. `, el('a', '', { href: privacy, target: '_blank', rel: 'noopener', textContent: 'How we use your details' }));
  agree.append(tick, words); const agreeError = el('span', 'enq-error', { id: 'enq-agree-error' }); tick.setAttribute('aria-describedby', agreeError.id); errors.set('agree', agreeError);
  const asked = el('label', '', { textContent: 'Your question' }); asked.append(el('input', '', { name: 'enq_question', maxLength: 300, autocomplete: 'off' })); asked.hidden = true; button.before(asked);
  // What the visitor wants. A visit and a video call have a day, and the list of times then means the part of that day
  const wish = el('fieldset', 'enq-wish'), dayLabel = el('label', '', { textContent: 'Preferred day' }), days = el('select', '', { name: 'enq_day' }), dayError = el('span', 'enq-error', { id: 'enq-day-error' }), promise = el('p', 'enq-promise', { id: 'enq-promise', textContent: 'This is a wish. The sales team confirms the time.' }), timeLabel = field('time').closest('label'), timeText = [...timeLabel.childNodes].find(n => n.nodeType === 3 && n.data.trim()), callText = timeText?.data;
  wish.append(el('legend', '', { textContent: 'What would you like?' })); for (const [v, t] of [['call', 'Call me'], ['visit', 'I would like to visit'], ['video', 'Video call'], ['quote', 'Quotation']]) { const l = el('label'); l.append(el('input', '', { type: 'radio', name: 'enq_kind', value: v, checked: v === 'call' }), t); wish.append(l); }
  days.setAttribute('aria-describedby', 'enq-day-error enq-promise'); dayLabel.append(days); errors.set('day', dayError); const before = field('time').closest('.two') ?? timeLabel; before.before(wish, dayLabel, dayError); before.after(promise);
  let dayOver = false; const kind = () => field('enq_kind').value, visiting = () => ['visit', 'video'].includes(kind());      // visiting: a day is needed
  /** The next 14 days in India. Made again whenever the form is used, because midnight can pass while the page is open. */
  function fillDays() {
    const list = nextDays(), now = days.value; if (days.options.length !== list.length + 1 || days.options[1]?.value !== list[0]) { days.replaceChildren(new Option('Choose a day', ''), ...list.map(d => new Option(dayName(d), d))); days.value = list.includes(now) ? now : ''; if (now && !days.value && visiting()) { dayOver = true; mark('day', OVER); } }
    if (days.value) dayOver = false;
    const left = visiting() && days.value ? parts(days.value) : TIMES; for (const o of field('time').options) o.disabled = !left.includes(o.value); if (!left.includes(field('time').value)) field('time').value = left[0];
  }
  const sendWord = () => kind() === 'quote' ? 'Ask for a quotation' : kind() === 'video' ? 'Ask for a video call' : visiting() ? 'Send my wish' : 'Send enquiry';
  function showWish() { const v = visiting(), k = kind(); dayLabel.hidden = dayError.hidden = !v; promise.hidden = k === 'call'; promise.textContent = k === 'quote' ? 'The sales team prepares the quotation for this home and calls you about it.' : k === 'video' ? 'This is a wish. The sales team confirms the time and sends you the link.' : 'This is a wish. The sales team confirms the time.'; if (timeText) timeText.data = v ? 'Time of day' : callText; if (!v) mark('day'); fillDays(); if (!sent) label(sendWord()); }
  const several = el('div', 'enq-homes'), theirs = el('span'), drop = el('button', '', { type: 'button', textContent: 'Remove' }); several.append(theirs, drop); several.hidden = true; button.before(several); let homes = [];
  button.before(trap, agree, agreeError);
  const box = form.querySelector('#saved') ?? form.appendChild(el('p')); box.className = 'enq-say'; box.setAttribute('role', 'status');
  const help = el('div', 'enq-help', { hidden: true }), wa = el('a', 'enq-wa', { target: '_blank', rel: 'noopener', textContent: 'Send it on WhatsApp instead' }), sample = el('span', 'enq-sample', { textContent: 'Sample number. It is not connected yet.', hidden: !isSampleNumber(settings.contact.whatsapp) });
  help.append(wa, sample); box.after(help); button.type = 'submit';
  const label = t => { button.textContent = t; }; label('Send enquiry');

  // ---- what the visitor chose
  function homeName() {
    if (homes.length) return homes.length === 1 ? units?.name(homes[0]) || homes[0] : `${homes.length} homes: ${homes.map(i => i === 'PH' ? 'Penthouse' : `floor ${+i.slice(1, 3)} flat ${i.slice(4)}`).join(', ')}`;
    const v = field('unit').value, o = field('unit').selectedOptions[0];
    if (!v || /^any/i.test(v)) return '';
    return units?.name(v) || o?.textContent.trim() || v;
  }
  /** Chooses a flat such as 'F14-02'. Adds it to the list when it is not there yet. An empty id means any home. */
  function setHome(unitId) {
    if (homes.length) showHomes([]);
    const s = field('unit'), list = [...s.options];
    if (!unitId) s.selectedIndex = 0;
    else { if (!list.some(o => o.value === unitId)) s.add(new Option(units?.name(unitId).replace(/^the /, '') || unitId, unitId)); s.value = unitId; }
    if (sent) again(); keep(); link();
  }
  /** Several homes at once, from the saved list. An empty list takes them out again. */
  function setHomes(ids = []) {
    const good = [...new Set(ids)].filter(i => /^(PH|F\d\d-\d\d)$/.test(i)).slice(0, 6); if (sent) again();
    if (good.length === 1) { showHomes([]); return setHome(good[0]); }
    field('unit').selectedIndex = 0; showHomes(good); keep(); link();
  }
  function showHomes(l) { homes = l; several.hidden = !l.length; theirs.textContent = l.length ? `About ${homeName()}.` : ''; const box = field('unit').closest('label'); if (box) box.hidden = l.length > 0; form.classList.toggle('enq-several', l.length > 0); }
  /** Chooses "I would like to visit". A day such as '2026-12-27' and a time such as 'Morning' are filled in when they can still be chosen. setVisit(null) goes back to "Call me". { kind: 'video' } and { kind: 'quote' } choose a video call or a quotation. */
  function setVisit(v = {}) {
    if (sent) again(); field('enq_kind').value = v ? ['video', 'quote'].includes(v.kind) ? v.kind : 'visit' : 'call'; fillDays();
    if (v) { days.value = v.day && canVisit(v.day) ? v.day : ''; fillDays(); if (TIMES.includes(v.time) && (!days.value || parts(days.value).includes(v.time))) field('time').value = v.time; }
    showWish(); keep(); link();
  }
  on(drop, 'click', () => { if (sent) again(); setHomes([]); field('unit').focus(); });
  const link = () => { wa.href = whatsappLink(settings, readyMessage(homeName(), { name: readName(field('name').value).name, time: field('time').value, project, kind: kind(), day: visiting() ? days.value : '' })); };

  // ---- a draft for this visit, so a reload or a lost connection loses nothing
  const keep = () => { if (!sent) store.set({ name: field('name').value, phone: field('phone').value, time: field('time').value, kind: field('enq_kind').value, day: days.value, unit: field('unit').value, homes, question: field('enq_question').value, id, tried }); };
  const old = store.get();
  if (old) { field('name').value ||= old.name ?? ''; field('phone').value ||= old.phone ?? ''; if (TIMES.includes(old.time)) field('time').value = old.time; if (old.unit && !/^any/i.test(old.unit) && /^(PH|F\d\d-\d\d)$/.test(old.unit)) setHome(old.unit); if (Array.isArray(old.homes) && old.homes.length > 1) setHomes(old.homes.map(String)); if (old.question) { field('enq_question').value = String(old.question).slice(0, 300); asked.hidden = false; } if (old.id) { id = old.id; tried = old.tried ?? ''; } }

  if (['visit', 'video', 'quote'].includes(old?.kind)) setVisit({ kind: old.kind, day: old.day, time: old.time }); else showWish();

  // ---- checking
  const checks = { name: () => readName(field('name').value).problem, phone: () => readPhone(field('phone').value).problem, agree: () => tick.checked ? '' : 'Please tick this box so that we may contact you.', day: () => !visiting() ? '' : !days.value ? dayOver ? OVER : 'Please choose a day.' : canVisit(days.value, field('time').value) ? '' : 'That time is over in India. Please choose another one.' };
  function mark(n, problem = '') { errors.get(n).textContent = problem; const f = n === 'agree' ? tick : n === 'day' ? days : field(n); problem ? f.setAttribute('aria-invalid', 'true') : f.removeAttribute('aria-invalid'); return !problem; }
  const check = n => mark(n, checks[n]() || '');
  on(form, 'focusin', () => { begun ||= performance.now(); if (visiting() && !sent) fillDays(); });
  on(form, 'input', e => { begun ||= performance.now(); if (sent) again(); const n = e.target.name === 'enq_day' ? 'day' : e.target.name; if (n === 'enq_kind') showWish(); else if (n === 'day') fillDays(); if (triedOnce && checks[n] || errors.get(n)?.textContent) check(n); keep(); link(); });
  on(form, 'focusout', e => { const n = e.target.name; if (['name', 'phone'].includes(n) && e.target.value.trim()) check(n); });

  // ---- sending
  function say(text, kind = '') { box.textContent = text; box.dataset.kind = kind; help.hidden = kind !== 'error'; if (kind === 'error') link(); if (text) (kind === 'error' ? help : box).scrollIntoView({ block: 'nearest' }); } // the answer must be seen, also in a low window
  function fail(text) { label('Try again'); say(`${text} Nothing you typed is lost.`, 'error'); }
  async function send() {
    if (busy || sent) return;
    triedOnce = true; const bad = ['name', 'phone', 'day', 'agree'].filter(n => !check(n));
    if (bad.length) { say(''); (bad[0] === 'agree' ? tick : bad[0] === 'day' ? days : field(bad[0])).focus(); return; }
    const local = !settings.enquiry.address && demo; // demo: the enquiry goes to the demo dashboard in this browser
    if (!settings.enquiry.address && !local) return fail('The enquiry service is not connected yet, so nothing was sent.');
    if (navigator.onLine === false && !local) return fail('You seem to be offline.');
    busy = true; form.setAttribute('aria-busy', 'true'); button.disabled = true; label('Sending'); say('');
    const choice = field('unit').value, body = { id, name: readName(field('name').value).name, phone: readPhone(field('phone').value).phone, time: field('time').value, kind: field('enq_kind').value, day: visiting() ? days.value : '', unit: /^any/i.test(choice) ? '' : choice, home: homes.length ? '' : homeName(), homes, agree: true, extra: field('enq_extra').value, question: field('enq_question').value.trim().slice(0, 300), spent: Math.round(performance.now() - (begun || performance.now())), page: location.origin + location.pathname };
    const same = JSON.stringify([body.name, body.phone, body.time, body.unit, body.question, homes.join(), body.kind, body.day]);
    if (tried && tried !== same) body.id = id = newId();          // corrected details are a new enquiry, a plain retry is not
    tried = same; keep();
    if (local) { busy = false; form.removeAttribute('aria-busy'); button.disabled = false; local(body); done(); return say(`Thank you, ${body.name}. This is a demo: your enquiry was saved only in this browser, and nobody was contacted. You find it in the builder dashboard.`, 'good'); }
    const slow = new AbortController(), timer = setTimeout(() => slow.abort(), settings.enquiry.waitSeconds * 1000);
    try {
      const r = await fetch(settings.enquiry.address, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: slow.signal });
      const a = await r.json().catch(() => null);
      if (r.ok && a?.ok === true) done();                       // only a clear yes from the service counts
      else if (r.status === 429) fail('We already have several enquiries from this connection. Please wait a few minutes.');
      else if (a?.fields) { for (const [n, p] of Object.entries(a.fields)) if (errors.has(n)) mark(n, String(p)); label('Try again'); say('Please check the marked lines.', 'error'); }
      else if (a?.error === 'spam') fail('This enquiry looked automatic, so it was stopped. Please wait a moment.');
      else fail('Your enquiry could not be sent just now.');
    } catch (e) { fail(e.name === 'AbortError' ? 'The answer is taking too long.' : 'Your enquiry could not be sent. Please check your connection.'); }
    finally { clearTimeout(timer); busy = false; form.removeAttribute('aria-busy'); button.disabled = false; }
  }
  function done() {
    const name = readName(field('name').value).name, home = homeName(), time = field('time').value.toLowerCase();
    sent = true; store.set(null); label('Send another enquiry');
    const about = homes.length ? `${homes.length} homes` : home || 'our homes';
    if (kind() === 'quote') say(`Thank you, ${name}. Your request for a quotation for ${about} has arrived. The sales team will call you in the ${time}.`, 'good');
    else if (kind() === 'video') say(`Thank you, ${name}. Your wish for a video call about ${about} on ${dayName(days.value)}, in the ${time}, has arrived. It is not a fixed appointment yet. The sales team will confirm the time.`, 'good');
    else if (visiting()) say(`Thank you, ${name}. Your wish to visit ${homes.length ? `${homes.length} homes` : home || 'us'} on ${dayName(days.value)}, in the ${time}, has arrived. It is not a fixed appointment yet. The sales team will call you and confirm the time.`, 'good');
    else say(`Thank you, ${name}. Your enquiry about ${homes.length ? `${homes.length} homes` : home || 'our homes'} has arrived. You asked for a call in the ${time}.`, 'good');
    onSent?.({ home });
  }
  function again() { sent = false; triedOnce = false; tried = ''; id = newId(); begun = performance.now(); label(sendWord()); say(''); for (const n of errors.keys()) mark(n); }
  on(form, 'submit', e => { e.preventDefault(); if (sent) { again(); field('name').focus(); return; } send(); });
  link();
  const setQuestion = t => { if (sent) again(); field('enq_question').value = String(t ?? '').slice(0, 300); asked.hidden = !t; keep(); };
  return { setHome, setHomes, setQuestion, setVisit, send, message: () => readyMessage(homeName(), { project, kind: kind(), day: visiting() ? days.value : '', time: visiting() ? field('time').value : '' }), whatsapp: unitId => whatsappLink(settings, readyMessage(unitId ? units?.name(unitId) || unitId : homeName(), { project, kind: kind(), day: visiting() ? days.value : '', time: visiting() ? field('time').value : '' })), destroy: () => stop.abort() };
}
