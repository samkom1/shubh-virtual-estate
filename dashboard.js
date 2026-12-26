// Builder dashboard, demo: nobody signs in, and everything stays in this browser (demo.js). It shows how the real one would work.
import { loadSettings, applySettings } from './settings.js';
import { loadUnits, statusWord, STATUSES } from './units.js';
import { loadProject } from './project.js';
import { read, write, clear, onChange } from './demo.js';

const app = document.querySelector('#app'), q = (s, e = app) => e.querySelector(s), clean = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), pad = n => String(n).padStart(2, '0'), DAY = 864e5;
const settings = await loadSettings();
if (settings.demoDashboard !== true) { app.innerHTML = '<p class="wait">There is no dashboard on this website.</p>'; throw new Error('dashboard is switched off in settings.json'); }
applySettings(settings);
let units = await loadUnits(), facts = await loadProject() ?? {};

// ---- who may do what
const ROLES = {
  admin: { name: 'Anita Rao', role: 'Builder Admin', text: 'Everything: enquiries, homes, prices, project', see: ['enquiries', 'homes', 'project', 'questions', 'people'], status: true, price: true },
  sales: { name: 'Rohan Shetty', role: 'Sales Manager', text: 'Enquiries and which homes are available', see: ['enquiries', 'homes', 'questions'], status: true },
  content: { name: 'Kiran D’Souza', role: 'Content Manager', text: 'Texts, dates and shared spaces', see: ['project', 'questions'] },
  studio: { name: 'Shubh Studios', role: '3D and technical setup', text: 'Sees the homes and the project, but no names or phone numbers of buyers', see: ['homes', 'project', 'people'] }
};
const SALES = ['Rohan Shetty', 'Priya Nair', 'Anita Rao'], PAGES = { enquiries: 'Enquiries', homes: 'Homes', project: 'Project', questions: 'Questions', people: 'People and log' };
const STEPS = { new: 'New', called: 'Called', visit: 'Visit booked', booked: 'Home booked', closed: 'Closed' };
let me = ''; try { me = sessionStorage.getItem('sve-demo-role') ?? ''; } catch { /* storage is off */ } if (!ROLES[me]) me = '';

// ---- sample enquiries, made once. Times count back from now, so the demo always looks fresh
const now = Date.now(), ago = (d, h) => now - d * DAY - h * 36e5, date = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }), ahead = d => date(now + d * DAY);
function samples() {
  const free = t => units.all.filter(u => u.type === t && u.status === 'available').map(u => u.id), gone = t => units.all.filter(u => u.type === t && u.status === 'booked').map(u => u.id), one = free('1 BHK'), two = free('2 BHK'), three = free('3 BHK Premium'), n = (text, by, at) => ({ text, by, at });
  const l = [
    ['Farhan Sheikh', '+971 00 000 0001', two[6], 0, 1.4, 'new', '', { time: 'Evening', question: 'I live in Dubai. Can someone show me the home on a video call?', seen: ['Lobby, 3 of 3 places', '2 BHK, 9 of 9 places', '3 BHK Premium, 4 of 9 places'] }],
    ['Meghana Pai', '+91 00000 00002', one[3], 0, 3.2, 'new', '', { time: 'Morning', seen: ['1 BHK, 5 of 5 places'] }],
    ['Suresh Kamath', '+91 00000 00003', three[4], 0, 6, 'new', '', { kind: 'visit', day: ahead(3), time: 'Morning', question: 'Is the third bedroom large enough for two children?', seen: ['3 BHK Premium, 9 of 9 places'] }],
    ['Lakshmi Hegde', '+91 00000 00004', 'PH', 1, 2, 'called', 'Anita Rao', { time: 'Afternoon', next: ahead(1), seen: ['Penthouse, 11 of 11 places'], notes: [n('Wants to come with her husband. Call again after they have talked.', 'Anita Rao', ago(0, 20))] }],
    ['Arjun Menon', '+91 00000 00005', two[12], 1, 5, 'visit', 'Rohan Shetty', { kind: 'visit', day: ahead(1), time: 'Afternoon', next: ahead(1), seen: ['1 BHK, 2 of 5 places', '2 BHK, 9 of 9 places'], notes: [n('Visit confirmed on the phone.', 'Rohan Shetty', ago(1, 1))] }],
    ['Nisha Fernandes', '+91 00000 00006', one[9], 2, 3, 'visit', 'Priya Nair', { kind: 'visit', day: ahead(2), time: 'Morning', next: ahead(2), seen: ['1 BHK, 5 of 5 places', 'Lobby, 3 of 3 places'] }],
    ['Vikram Bhat', '+91 00000 00007', three[11], 2, 8, 'called', 'Rohan Shetty', { time: 'Evening', next: ahead(0), question: 'Which floor has the best price?', seen: ['3 BHK Premium, 6 of 9 places'], notes: [n('Compares with a project near his office.', 'Rohan Shetty', ago(1, 6))] }],
    ['Omar Haddad', '+971 00 000 0008', three[2], 3, 4, 'called', 'Priya Nair', { time: 'Morning', next: ahead(4), seen: ['3 BHK Premium, 9 of 9 places', 'Penthouse, 5 of 11 places'], notes: [n('Sent the brochure and the plan.', 'Priya Nair', ago(2, 5))] }],
    ['Deepa Shenoy', '+91 00000 00009', gone('2 BHK')[0], 6, 2, 'booked', 'Rohan Shetty', { time: 'Afternoon', seen: ['2 BHK, 9 of 9 places'], notes: [n('Visited on Saturday, booking form signed.', 'Rohan Shetty', ago(3, 2))] }],
    ['Rahul Prabhu', '+91 00000 00010', gone('3 BHK Premium')[0], 9, 5, 'booked', 'Anita Rao', { time: 'Evening', seen: ['3 BHK Premium, 9 of 9 places'] }],
    ['Sneha Kulkarni', '+91 00000 00011', one[1], 8, 1, 'closed', 'Priya Nair', { time: 'Morning', seen: ['1 BHK, 3 of 5 places'], notes: [n('Needs a home this year. Our date is too late for her.', 'Priya Nair', ago(7, 3))] }]
  ];
  return l.map(([name, phone, unit, d, h, status, owner, more], i) => ({ id: 's' + i, at: ago(d, h), name, phone, units: [unit], status, owner, kind: 'call', day: '', question: '', from: 'Website', notes: [], ...more }));
}
function start() {
  if (read('begun', 0)) return; const mine = read('leads', []), asked = read('questions', []);
  write('leads', [...mine, ...samples()]);
  write('questions', [...asked, ...[['Is a home loan possible from Dubai?', 6, 0, 5], ['Can I combine two flats?', 3, 1, 4], ['What is the maintenance per month?', 9, 1, 9], ['Are pets allowed?', 4, 3, 2]].map(([text, times, d, h], i) => ({ id: 'q' + i, text, times, at: ago(d, h) }))]);
  write('log', [['Flat status: ' + units.name(units.all.find(u => u.type === '2 BHK' && u.status === 'booked').id) + ' is now Booked', 'Rohan Shetty', 3, 2], ['Expected completion confirmed: ' + facts.completion, 'Kiran D’Souza', 5, 3], ['New 360° pictures of the penthouse', 'Shubh Studios', 6, 6]].map(([text, by, d, h]) => ({ text, by, at: ago(d, h) }))); write('begun', 1);
}
start();
const log = text => write('log', [{ text, by: ROLES[me].name, at: Date.now() }, ...read('log', [])].slice(0, 200));
const leads = () => read('leads', []).sort((a, b) => b.at - a.at), lead = id => leads().find(l => l.id === id);
function change(id, what, text) { write('leads', read('leads', []).map(l => l.id === id ? { ...l, ...what } : l)); if (text) log(text); draw(); }

// ---- words
const homeOf = l => l.units?.length ? l.units.map(id => id === 'PH' ? 'Penthouse' : `Floor ${+id.slice(1, 3)}, flat ${id.slice(4)}`).join('; ') : 'Any home', typeOf = l => l.units?.length === 1 ? units.unit(l.units[0])?.type ?? '' : '';
const day = d => { if (!d) return ''; const [y, m, n] = d.split('-').map(Number), k = Math.round((Date.UTC(y, m - 1, n) - Date.parse(date(Date.now()) + 'T00:00Z')) / DAY); return k === 0 ? 'Today' : k === 1 ? 'Tomorrow' : k === -1 ? 'Yesterday' : new Date(Date.UTC(y, m - 1, n)).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); };
const since = t => { const m = Math.max(0, Date.now() - t) / 6e4; return m < 2 ? 'Just now' : m < 60 ? `${Math.floor(m)} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : day(date(t)); };
const low = s => /^(Today|Tomorrow|Yesterday|Just now)/.test(s) ? s.toLowerCase() : s;
const say = t => { const e = document.querySelector('#say'); e.textContent = t; e.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => e.classList.remove('on'), 4200); };
const plural = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;

// ---- pages
const view = { tab: 'all', find: '', lead: '', type: '', status: '', home: '' };
const page = () => { const p = location.hash.replace(/^#\/?/, '').split('/')[0], see = ROLES[me].see; return see.includes(p) ? p : see[0]; };
const wants = l => l.kind === 'visit' || l.kind === 'video' ? `${l.kind === 'video' ? 'Video call' : 'Visit'}, ${low(day(l.day))}, ${l.time?.toLowerCase()}` : l.kind === 'quote' ? `Quotation, call ${l.time?.toLowerCase()}` : `Call, ${l.time?.toLowerCase()}`;

const DRAW = {
  enquiries() {
    const all = leads(), n = s => all.filter(l => l.status === s).length, f = view.find.trim().toLowerCase(), list = all.filter(l => (view.tab === 'all' || l.status === view.tab) && (!f || `${l.name} ${l.phone} ${homeOf(l)} ${typeOf(l)} ${l.owner}`.toLowerCase().includes(f))), cur = lead(view.lead), due = all.filter(l => l.next && l.next <= date(Date.now()) && !['booked', 'closed'].includes(l.status)).length;
    return `<div class="head"><div><h1>Enquiries</h1><p>${plural(n('new'), 'new enquiry', 'new enquiries')}, ${plural(n('visit'), 'visit')} booked${due ? `, ${due} to follow up today` : ''}</p></div><button class="line-button" data-do="csv">Download as a list</button></div>
    <div class="bar"><div class="tabs">${[['all', 'All'], ...Object.entries(STEPS)].map(([k, w]) => `<button data-tab="${k}" aria-pressed="${view.tab === k}">${w}<i>${k === 'all' ? all.length : n(k)}</i></button>`).join('')}</div><input type="search" id="find" placeholder="Search name, flat or person" aria-label="Search" value="${clean(view.find)}"></div>
    <div class="with-panel ${cur ? 'open' : ''}"><div class="table ${cur ? 'tight' : ''}">${list.length ? `<table><thead><tr><th>Name</th><th>Home</th><th class="opt">Would like</th><th>Next step</th><th class="opt">With</th><th>Status</th><th class="opt">Received</th></tr></thead><tbody>${list.map(l => `<tr data-lead="${clean(l.id)}" aria-selected="${l.id === view.lead}"><td><button>${clean(l.name)}</button><small>${clean(l.phone)}</small></td><td>${clean(homeOf(l))}<small>${clean(typeOf(l))}</small></td><td class="opt">${clean(wants(l))}</td><td>${l.next && l.status !== 'closed' ? clean(day(l.next)) : l.status === 'new' ? 'Call back' : ''}</td><td class="opt">${clean(l.owner) || 'Nobody yet'}</td><td><span class="tag s-${l.status}">${STEPS[l.status]}</span></td><td class="when opt">${since(l.at)}</td></tr>`).join('')}</tbody></table>` : `<p class="none">${f ? 'Nobody matches this search.' : 'No enquiry has this status.'}</p>`}</div>${cur ? this.lead(cur) : ''}</div>`;
  },
  lead(l) {
    const flats = (l.units ?? []).map(id => units.unit(id)).filter(Boolean);
    return `<aside class="panel" aria-label="Enquiry of ${clean(l.name)}"><div class="top"><div><h2>${clean(l.name)}</h2><p class="sub">${clean(l.phone)}</p></div><button class="x" data-do="shut" aria-label="Close">×</button></div>
    <div class="acts"><button class="main-button" data-do="call">Call</button><button class="line-button" data-do="whatsapp">WhatsApp</button></div>
    <div class="row2"><label>Status<select data-set="status">${Object.entries(STEPS).map(([k, w]) => `<option value="${k}"${k === l.status ? ' selected' : ''}>${w}</option>`).join('')}</select></label><label>Who follows up<select data-set="owner"><option value="">Nobody yet</option>${SALES.map(n => `<option${n === l.owner ? ' selected' : ''}>${n}</option>`).join('')}</select></label></div>
    <label>Next step on<input type="date" data-set="next" value="${clean(l.next)}"></label>
    <dl><dt>Would like</dt><dd>${clean(wants(l))}</dd>${l.question ? `<dt>Question</dt><dd>${clean(l.question)}</dd>` : ''}<dt>Received</dt><dd>${since(l.at)}, from the website</dd>${l.seen?.length ? `<dt>Walked through</dt><dd>${l.seen.map(clean).join('<br>')}</dd>` : ''}</dl>
    ${flats.map(u => `<div class="flat"><div><h3>${clean(units.name(u.id).replace(/^the /, ''))}</h3><span>${statusWord(u.status)}</span></div><div><span>${u.carpet_sqft.toLocaleString('en-IN')} sq ft, ${clean(u.price)}</span>${ROLES[me].status && u.status === 'available' ? `<button class="text-button" data-reserve="${u.id}">Reserve this home</button>` : ''}</div></div>`).join('')}
    <div class="write"><h3>Notes</h3>${l.notes?.length ? `<ul class="notes">${l.notes.map(n => `<li>${clean(n.text)}<small>${clean(n.by)}, ${low(since(n.at))}</small></li>`).join('')}</ul>` : ''}<textarea id="note" aria-label="New note" placeholder="What did you talk about?"></textarea><button class="line-button" data-do="note" style="justify-self:start">Add note</button></div></aside>`;
  },
  homes() {
    const can = ROLES[me], types = ['1 BHK', '2 BHK', '3 BHK Premium', 'Penthouse'], cur = units.unit(view.home), cell = (u, span) => `<button class="cell h-${u.status} ${view.type && u.type !== view.type || view.status && u.status !== view.status ? 'dim' : ''}" style="grid-column:span ${span}" data-home="${u.id}" aria-pressed="${u.id === view.home}" aria-label="${clean(units.name(u.id))}, ${statusWord(u.status)}">${u.id === 'PH' ? 'Penthouse' : pad(u.number)}<small>${u.id === 'PH' ? '' : clean(u.type.replace(' Premium', ''))}</small></button>`;
    const rows = Array.from({ length: 18 }, (_, i) => 18 - i).map(f => { const l = units.floor(f); return `<div class="floor"><span>${f}</span>${l.map(u => cell(u, 30 / l.length)).join('')}</div>`; }).join('');
    return `<div class="head"><div><h1>Homes</h1><p>${units.count('available')} of ${units.all.length} homes are available. ${can.status ? 'A change here is on the website at once.' : 'You can look, but only the builder changes a status.'}</p></div></div>
    <div class="bar"><div class="tabs">${STATUSES.map(s => `<button data-status="${s}" aria-pressed="${view.status === s}"><span class="swatch h-${s}"></span>${statusWord(s)}<i>${units.count(s)}</i></button>`).join('')}</div><div class="tabs">${types.map(t => `<button data-type="${t}" aria-pressed="${view.type === t}">${t}</button>`).join('')}</div></div>
    <div class="with-panel ${cur ? 'open' : ''}"><div><div class="tower"><div class="floor"><span>19</span>${cell(units.unit('PH'), 30)}</div>${rows}</div></div>${cur ? this.home(cur, can) : ''}</div>`;
  },
  home(u, can) {
    const about = me === 'admin' || me === 'sales' ? leads().filter(l => l.units?.includes(u.id)) : [];
    return `<aside class="panel" aria-label="${clean(units.name(u.id))}"><div class="top"><div><h2>${u.id === 'PH' ? 'Penthouse' : `Floor ${u.floor}, flat ${pad(u.number)}`}</h2><p class="sub">${clean(u.type)}, ${u.carpet_sqft.toLocaleString('en-IN')} sq ft</p></div><button class="x" data-do="shut" aria-label="Close">×</button></div>
    <fieldset class="pick"${can.status ? '' : ' disabled'}><legend>Status on the website</legend>${STATUSES.map(s => `<label><input type="radio" name="status" value="${s}"${s === u.status ? ' checked' : ''}>${statusWord(s)}</label>`).join('')}</fieldset>
    <label>Price shown on the website<input id="price" value="${clean(u.price)}" maxlength="40"${can.price ? '' : ' disabled'}></label>${can.price ? '<button class="main-button" data-do="price" style="justify-self:start">Save price</button>' : can.status ? '<p class="sub">Only the Builder Admin changes prices.</p>' : ''}
    ${about.length ? `<div class="flat"><h3>Enquiries about this home</h3>${about.map(l => `<div><button class="text-button" data-open="${clean(l.id)}">${clean(l.name)}</button><span class="tag s-${l.status}">${STEPS[l.status]}</span></div>`).join('')}</div>` : ''}
    <a class="line-button" style="justify-self:start" href="index.html#/${u.id === 'PH' ? 'penthouse' : 'plan/' + u.id}">See it on the website</a></aside>`;
  },
  project() {
    const s = facts.stages ?? [], cur = s.findIndex(x => x.state === 'now');
    return `<div class="head"><div><h1>Project</h1><p>What buyers read under “Project” on the website, and what Meera answers.</p></div><a class="line-button" href="index.html#/project">See it on the website</a></div>
    <form class="form" id="project-form"><section><h2>Building progress</h2><div class="stages" role="group" aria-label="Stage today">${s.map((x, i) => `<button type="button" data-stage="${i}" aria-pressed="${i === cur}">${clean(x.name)}</button>`).join('')}</div><label style="max-width:320px">Homes ready in<input name="completion" value="${clean(facts.completion)}" maxlength="40"></label></section>
    <section><h2>Text</h2><label>Headline<input name="title" value="${clean(facts.title)}" maxlength="70"></label><label>Description<textarea name="text" maxlength="260">${clean(facts.text)}</textarea></label></section>
    <section><h2>Shared by everyone</h2><div class="items" id="shared">${(facts.shared ?? []).map(item).join('')}</div><button type="button" class="line-button" data-do="more" style="justify-self:start">Add a shared space</button></section>
    <div class="save"><button class="main-button">Save and show on the website</button></div></form>`;
  },
  questions() {
    const l = read('questions', []).sort((a, b) => !!a.done - !!b.done || b.times - a.times);
    return `<div class="head"><div><h1>Questions</h1><p>Buyers asked Meera this, and she did not know. She never guesses, so the answers come from you.</p></div></div>${l.length ? `<ul class="qs">${l.map(x => `<li class="${x.done ? 'done' : ''}"><div><b>${clean(x.text)}</b><small>Asked ${x.times === 1 ? 'once' : `${x.times} times`}, last ${low(since(x.at))}${x.answer ? `. Answer: ${clean(x.answer)}` : ''}</small></div>${x.done ? '<span>Answered</span>' : `<button class="line-button" data-answer="${clean(x.id)}">Write the answer</button>`}</li>`).join('')}</ul><p style="margin-top:14px;color:var(--grey)">In this demo Meera does not learn the answer. In the real dashboard she uses it after the Builder Admin has approved it.</p>` : '<p class="none">No open questions.</p>'}`;
  },
  people() {
    const l = read('log', []), tick = (r, p) => ROLES[r].see.includes(p) ? 'Yes' : 'No';
    return `<div class="head"><div><h1>People and log</h1><p>Who may do what, and who changed what.</p></div></div><div class="two-col"><div><h2>People</h2><div class="table"><table><thead><tr><th>Name</th><th>Enquiries</th><th>Homes</th><th>Project</th></tr></thead><tbody>${Object.entries(ROLES).map(([k, r]) => `<tr><td><b>${r.name}</b><small>${r.role}</small></td><td>${tick(k, 'enquiries')}</td><td>${k === 'studio' ? 'Look only' : tick(k, 'homes')}</td><td>${tick(k, 'project')}</td></tr>`).join('')}</tbody></table></div></div>
    <div><h2>Log</h2><ol class="log">${l.slice(0, 40).map(x => `<li><time>${since(x.at)}</time><div>${clean(x.text)}<small>${clean(x.by)}</small></div></li>`).join('')}</ol></div></div>`;
  }
};
const item = (x = {}) => `<div data-shown="${x.shown ? 1 : 0}"><input aria-label="Name" value="${clean(x.name)}" placeholder="Name" maxlength="40"><input aria-label="Description" value="${clean(x.text)}" placeholder="Short description" maxlength="80"><button type="button" data-do="less">Remove</button></div>`;

function draw() {
  if (!me) { document.title = 'Builder dashboard, demo'; app.innerHTML = `<div class="who"><form><h1>Who is signing in?</h1><p>This is a demo, so there is no password. Choose a person and see what this person may do. The names, numbers and enquiries are invented.</p>${Object.entries(ROLES).map(([k, r]) => `<button type="button" data-role="${k}"><b>${r.role}</b><span>${r.text}</span><i aria-hidden="true">→</i></button>`).join('')}</form><div class="pic" aria-hidden="true"></div></div>`; return; }
  const p = page(), open = { enquiries: leads().filter(l => l.status === 'new').length, questions: read('questions', []).filter(x => !x.done).length }, old = q('.panel')?.scrollTop, tw = q('.table')?.scrollLeft;
  document.title = `${PAGES[p]}, builder dashboard (demo)`;
  app.innerHTML = `<div class="frame"><div class="side"><a class="brand" href="index.html"><b>${clean(settings.project.short)}</b><span>${clean(settings.project.second)}</span></a><nav aria-label="Dashboard">${ROLES[me].see.map(k => `<a href="#/${k}"${k === p ? ' aria-current="page"' : ''}>${PAGES[k]}${open[k] ? `<em>${open[k]}</em>` : ''}</a>`).join('')}</nav><div class="foot"><label>Signed in as<select id="role">${Object.entries(ROLES).map(([k, r]) => `<option value="${k}"${k === me ? ' selected' : ''}>${r.role}</option>`).join('')}</select></label><a href="index.html">Open the website</a><button data-do="reset">Reset the demo</button></div></div>
  <div><div class="demo">Demo with invented buyers. Changes stay in this browser and also show on the website here.</div><main>${DRAW[p]()}</main></div></div>`;
  if (old) { const e = q('.panel'); if (e) e.scrollTop = old; } if (tw) { const e = q('.table'); if (e) e.scrollLeft = tw; }
}
const again = sel => { draw(); q(sel)?.focus({ preventScroll: true }); };
async function setHome(id, what, text) { const c = read('homes', {}); c[id] = { ...c[id], ...what }; write('homes', c); log(text); units = await loadUnits(); draw(); }

// ---- what a click does
app.addEventListener('click', async e => {
  const b = e.target.closest('button, tr[data-lead]'); if (!b) return; const d = b.dataset, row = e.target.closest('[data-lead]');
  if (d.role) { me = d.role; try { sessionStorage.setItem('sve-demo-role', me); } catch { /* storage is off */ } draw(); scrollTo(0, 0); return; }
  if (d.tab) { view.tab = d.tab; return again(`[data-tab="${d.tab}"]`); }
  if (d.status) { view.status = view.status === d.status ? '' : d.status; return again(`[data-status="${d.status}"]`); }
  if (d.type) { view.type = view.type === d.type ? '' : d.type; return again(`[data-type="${d.type}"]`); }
  if (d.home) { view.home = d.home; return again(`[data-home="${d.home}"]`); }
  if (d.open) { view.lead = d.open; view.tab = 'all'; view.find = ''; location.hash = '#/enquiries'; return; }
  if (d.reserve) { await setHome(d.reserve, { status: 'reserved' }, `Flat status: ${units.name(d.reserve)} is now Reserved, for ${lead(view.lead).name}`); return say('Reserved. The website shows it too.'); }
  if (d.stage) { for (const x of b.parentElement.children) x.setAttribute('aria-pressed', x === b); return; }
  if (d.answer) { const li = b.closest('li'); b.remove(); li.insertAdjacentHTML('beforeend', `<form data-q="${d.answer}" class="write" style="grid-column:1/-1"><textarea aria-label="Answer" maxlength="300" required></textarea><button class="main-button" style="justify-self:start">Save answer</button></form>`); q('textarea', li).focus(); return; }
  if (row && !d.do) { view.lead = row.dataset.lead; draw(); q('.panel .x')?.focus({ preventScroll: true }); return; }
  const l = lead(view.lead);
  if (d.do === 'shut') { const id = view.lead, h = view.home; view.lead = view.home = ''; return again(page() === 'homes' ? `[data-home="${h}"]` : `[data-lead="${id}"] button`); }
  if (d.do === 'call' || d.do === 'whatsapp') return say(l.here ? 'In the real dashboard this opens the phone or WhatsApp.' : 'This number is invented. In the real dashboard this opens the phone or WhatsApp.');
  if (d.do === 'note') { const t = q('#note').value.trim(); if (!t) return q('#note').focus(); change(l.id, { notes: [...(l.notes ?? []), { text: t, by: ROLES[me].name, at: Date.now() }] }, `Note added to ${l.name}`); return say('Note saved.'); }
  if (d.do === 'price') { const u = units.unit(view.home), v = q('#price').value.trim() || settings.prices.text; await setHome(u.id, { price: v }, `Price text of ${units.name(u.id)}: ${v}`); return say('Saved. The website shows it too.'); }
  if (d.do === 'more') { q('#shared').insertAdjacentHTML('beforeend', item()); q('#shared>div:last-child input').focus(); return; }
  if (d.do === 'less') { b.parentElement.remove(); return; }
  if (d.do === 'csv') return csv();
  if (d.do === 'reset') { clear(); units = await loadUnits(); facts = await loadProject() ?? {}; Object.assign(view, { tab: 'all', find: '', lead: '', type: '', status: '', home: '' }); start(); draw(); say('The demo starts again from the beginning.'); }
});
app.addEventListener('change', async e => {
  const t = e.target, set = t.dataset.set;
  if (t.id === 'role') { me = t.value; view.lead = view.home = ''; try { sessionStorage.setItem('sve-demo-role', me); } catch { /* storage is off */ } return again('#role'); }
  if (t.name === 'status') { const u = units.unit(view.home); await setHome(u.id, { status: t.value }, `Flat status: ${units.name(u.id)} is now ${statusWord(t.value)}`); q(`[name=status][value=${t.value}]`)?.focus({ preventScroll: true }); return say(`${statusWord(t.value)}. The website shows it too.`); }
  if (set) { const l = lead(view.lead); change(l.id, { [set]: t.value }, set === 'status' ? `${l.name}: ${STEPS[t.value]}` : set === 'owner' ? `${l.name}: ${t.value || 'nobody'} follows up` : `${l.name}: next step ${low(day(t.value)) || 'removed'}`); q(`[data-set=${set}]`)?.focus({ preventScroll: true }); }
});
app.addEventListener('input', e => { if (e.target.id !== 'find') return; view.find = e.target.value; const at = e.target.selectionStart; draw(); const f = q('#find'); f.focus(); try { f.setSelectionRange(at, at); } catch { /* not for every kind of field */ } });
app.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target;
  if (f.dataset.q) { const t = q('textarea', f).value.trim(); if (!t) return; write('questions', read('questions', []).map(x => x.id === f.dataset.q ? { ...x, done: true, answer: t } : x)); log('Answered a question for Meera'); draw(); return say('Answer saved.'); }
  if (f.id !== 'project-form') return; const on = [...f.querySelectorAll('[data-stage]')].findIndex(b => b.getAttribute('aria-pressed') === 'true'), was = facts;
  const stages = was.stages.map((s, i) => ({ ...s, state: i < on ? 'done' : i === on ? 'now' : 'next', when: i === on ? 'Being built now' : i < on ? (s.state === 'done' ? s.when : 'Finished') : /now|finished/i.test(s.when) ? 'Next' : s.when })), done = f.completion.value.trim(); if (done && stages.at(-1).state !== 'now') stages.at(-1).when = done;
  const c = { title: f.title.value.trim() || was.title, text: f.text.value.trim(), completion: done, stages, shared: [...f.querySelectorAll('#shared>div')].map(r => ({ name: r.children[0].value.trim(), text: r.children[1].value.trim(), shown: r.dataset.shown === '1' })).filter(x => x.name) };
  write('project', c); facts = await loadProject(); if (was.stages.findIndex(s => s.state === 'now') !== on) log(`Stage of building: ${stages[on].name}`); if (was.completion !== done) log(`Homes ready in: ${done || 'removed'}`); if (was.title !== c.title || was.text !== c.text || JSON.stringify(was.shared) !== JSON.stringify(c.shared)) log('Project texts changed'); draw(); say('Saved. The website shows it too.');
});
app.addEventListener('keydown', e => { if (e.key === 'Escape' && (view.lead || view.home) && !e.target.matches('textarea')) q('.panel .x')?.click(); });
addEventListener('hashchange', () => { if (location.hash !== '#/enquiries') view.lead = ''; view.home = ''; draw(); scrollTo(0, 0); });
onChange(async () => { units = await loadUnits(); facts = await loadProject() ?? {}; if (!app.contains(document.activeElement) || !document.activeElement.matches('input, textarea')) draw(); });

function csv() {
  if (settings.preview) return say('The list can be downloaded in the copy on the Mac and on the finished website, not in this preview.');
  const cell = s => { s = String(s ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; }, rows = [['Received', 'Name', 'Phone', 'Home', 'Type', 'Would like', 'Status', 'Follows up', 'Next step', 'Question'], ...leads().map(l => [new Date(l.at).toLocaleString('en-IN'), l.name, l.phone, homeOf(l), typeOf(l), wants(l), STEPS[l.status], l.owner, l.next, l.question])];
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = 'enquiries.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
draw();
