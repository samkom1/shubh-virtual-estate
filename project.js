// The part of the page about the project itself: stage of building, dates, surroundings, shared spaces, materials, builder. Everything comes from project.json.
//   const facts = await loadProject();   showProject(document.querySelector('#project'), facts, { settings, units });
import { changedProject } from './demo.js';
const clean = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), list = v => Array.isArray(v) ? v : [];

export const loadProject = (file = 'project.json') => fetch(file).then(r => r.ok ? r.json() : null).then(f => f?.sample_data === true ? changedProject(f) : f).catch(() => null);

export function showProject(box, facts, { settings, units, homes = [] }) {
  if (!box || !facts) { box?.remove(); return false; }
  const all = units.all, sizes = all.map(u => u.carpet_sqft).filter(Boolean), floors = Math.max(...all.flatMap(u => u.floors ?? [u.floor])), stages = list(facts.stages), now = Math.max(0, stages.findIndex(s => s.state === 'now')), marks = list(facts.location?.landmarks), num = n => n.toLocaleString('en-IN');
  const rows = [['Where', facts.location?.address || settings.project.city], ['Homes', `${all.length} on ${floors} floors`], sizes.length && ['Carpet area', `${num(Math.min(...sizes))} to ${num(Math.max(...sizes))} sq ft`], stages[now] && ['Stage today', stages[now].name], facts.completion && ['Ready', facts.completion]].filter(r => r && r[1]);
  const shared = list(facts.shared), shown = shared.filter(s => s.shown), later = shared.filter(s => !s.shown), specs = list(facts.specs), b = facts.builder ?? {}, item = s => `<li><b>${clean(s.name)}</b><span>${clean(s.text)}</span></li>`;
  box.innerHTML = `<div class="lead"><h2 id="project-h">${clean(facts.title)}</h2><p>${clean(facts.text)}</p></div>
  ${stages.length ? `<div class="p-stages"><figure class="p-view"><div class="p-pictures"></div><figcaption aria-live="polite"></figcaption></figure><ol class="p-steps">${stages.map((s, i) => `<li class="p-${clean(s.state)}"><button type="button" data-stage="${i}"><b>${clean(s.name)}</b><span>${clean(s.when)}</span></button></li>`).join('')}</ol></div>` : ''}
  <dl class="p-facts">${rows.map(([a, v]) => `<div><dt>${a}</dt><dd>${clean(v)}</dd></div>`).join('')}</dl>
  ${facts.sample_data && facts.sampleText ? `<p class="p-sample">${clean(facts.sampleText)}</p>` : ''}
  ${marks.length ? `<div class="p-around"><div class="p-map${facts.location.picture ? ' p-model' : ''}">${facts.location.picture ? model(facts.location.picture, marks, settings.project.name) : map(marks)}</div><div class="p-near"><h3>${clean(facts.location.title)}</h3><ol>${marks.map((m, i) => `<li><button type="button" data-mark="${i}"><i aria-hidden="true">${i + 1}</i><b>${clean(m.name)}</b><span>${clean([m.distance, m.time].filter(Boolean).join(', '))}</span></button></li>`).join('')}</ol><p>${clean(facts.location.text)}</p>${/^https:\/\//.test(facts.location.mapLink ?? '') ? `<a class="link" href="${clean(facts.location.mapLink)}" target="_blank" rel="noopener">Open in Maps</a>` : ''}</div></div>` : ''}
  <div class="p-lists">${shared.length ? `<div><h3>Shared by everyone</h3>${shown.length ? `<ul>${shown.map(item).join('')}</ul><button class="link" data-go="in-LOBBY">Walk through the lobby</button>` : ''}${later.length ? `${shown.length ? '<p class="p-later">Planned, not in the 3D model yet</p>' : ''}<ul>${later.map(item).join('')}</ul>` : ''}</div>` : ''}
  ${specs.length ? `<div><h3>What the homes are made with</h3><ul>${specs.map(item).join('')}</ul><p>Furniture in the rooms is only an example.</p></div>` : ''}</div>
  <div class="p-builder"><div><h3>${clean(b.name || b.title)}</h3><p>${clean(b.text)}</p>${/^https:\/\//.test(b.link ?? '') ? `<a class="link" href="${clean(b.link)}" target="_blank" rel="noopener">Website of the builder</a>` : ''}</div>
    <div><div class="actions"><button class="primary" data-go="enquire">Request a call back</button><button class="link" data-go="tower">Explore the tower in 3D</button></div>${homes.length ? `<p class="p-papers">Brochures with plans: ${homes.map(([id, name]) => `<button type="button" data-go="brochure-${clean(id)}">${clean(name)}</button>`).join('')}</p>` : ''}</div></div>
  ${list(b.projects).length ? `<ul class="p-past">${b.projects.map(p => `<li>${p.picture ? `<img src="${clean(p.picture)}" alt="${clean(p.name)}" loading="lazy">` : ''}<b>${clean(p.name)}</b><span>${clean(p.text)}</span></li>`).join('')}</ul>` : ''}`;

  // ---- the stages: one picture at a time, loaded when it is needed
  const pictures = box.querySelector('.p-pictures'), words = box.querySelector('.p-view figcaption'), steps = [...box.querySelectorAll('[data-stage]')], ready = new Map();
  function stage(i) {
    const s = stages[i]; if (!s) return; let img = ready.get(i); if (!img) { img = new Image(); img.alt = `${s.name}: ${s.text}`; img.decoding = 'async'; img.src = s.picture; pictures.append(img); ready.set(i, img); }
    steps.forEach((b, n) => n === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')); words.innerHTML = `<b>${clean(s.name)}</b><span>${clean(s.text)}</span>`;
    const show = () => { if (steps[i].hasAttribute('aria-current')) for (const [n, x] of ready) x.classList.toggle('on', n === i); }; img.decode().then(show, show);
  }
  steps.forEach((b, i) => b.addEventListener('click', () => stage(i)));
  if (steps.length) new IntersectionObserver((e, o) => { if (e.some(x => x.isIntersecting)) { o.disconnect(); stage(now); } }, { rootMargin: '600px' }).observe(pictures);

  // ---- the map: a landmark shows its way from the tower
  const buttons = [...box.querySelectorAll('[data-mark]')], pins = [...box.querySelectorAll('.p-pin')], ways = [...box.querySelectorAll('.p-way')];
  let kept = 0; const point = i => { buttons.forEach((b, n) => b.classList.toggle('on', n === i)); pins.forEach((p, n) => p.classList.toggle('on', n === i)); ways.forEach((w, n) => w.classList.toggle('on', n === i)); };
  buttons.forEach((b, i) => { b.addEventListener('pointerenter', () => point(i)); b.addEventListener('pointerleave', () => point(kept)); b.addEventListener('focus', () => point(kept = i)); b.addEventListener('click', () => point(kept = i)); });
  pins.forEach((p, i) => p.addEventListener('click', () => point(kept = i))); if (buttons.length) point(0);
  return true;
}

// The photographed model: a picture, and on it the ways, the numbers and the name of the chosen place.
function model(picture, marks, name) {
  const at = p => `${(p[0] * 1500).toFixed(1)} ${(p[1] * 1000).toFixed(1)}`, good = marks.filter(m => m.spot && m.path);
  const tag = m => { const far = [m.distance, m.time].filter(Boolean).join(', '), w = Math.max(m.name.length * 13.5, far.length * 10) + 44, [from, end] = m.path.slice(-2), low = end[1] - from[1] > .02, y = low ? 40 : -116, x = -w / 2; /* never on top of the way */ return `<g class="p-tag"><rect x="${x}" y="${y}" width="${w}" height="76"/><text x="${x + 22}" y="${y + 32}"><tspan class="p-tag-name">${clean(m.name)}</tspan><tspan x="${x + 22}" dy="27">${clean(far)}</tspan></text></g>`; };
  return `<img src="${clean(picture)}" width="2400" height="1600" loading="lazy" alt="Model of the neighbourhood from above, with the tower in the middle"><svg viewBox="0 0 1500 1000" aria-hidden="true">
  ${good.map(m => { const d = `M${m.path.map(at).join('L')}`; return `<g class="p-way"><path class="p-way-edge" pathLength="1" d="${d}"/><path pathLength="1" d="${d}"/></g>`; }).join('')}
  ${good.map((m, i) => `<g class="p-pin" transform="translate(${at(m.spot)})"><circle class="p-touch" r="44"/>${tag(m)}<circle r="25"/><text class="p-number" dy="8.5" text-anchor="middle">${i + 1}</text></g>`).join('')}</svg>`;
}

// The drawn map. Streets, a lake and the park are the same for every project; a real project should show its own (location.mapLink, or replace this drawing).
function map(marks) {
  const road = 'M0 210H800M0 380H800M400 0V520M180 380V520M700 0V520M255 0V210M560 380V520', small = 'M400 290H700M0 290H400M100 210V380M300 210V380M500 210V380M600 210V380M480 0V210M590 0V210M290 380V520M640 380V520M0 460H180M400 460H700M400 110H700';
  const blocks = [[20, 232, 62, 40], [118, 232, 64, 40], [204, 232, 78, 40], [20, 308, 62, 54], [118, 308, 164, 54], [318, 308, 40, 54], [518, 232, 66, 40], [618, 232, 66, 40], [518, 308, 66, 54], [618, 308, 66, 54], [420, 20, 46, 72], [498, 20, 78, 72], [606, 20, 78, 72], [420, 128, 46, 64], [498, 128, 78, 64], [606, 128, 78, 64], [722, 20, 60, 72], [722, 128, 60, 64], [722, 232, 60, 130], [20, 402, 142, 42], [20, 476, 142, 30], [198, 402, 76, 100], [308, 402, 76, 100], [420, 402, 124, 42], [420, 476, 124, 30], [578, 402, 46, 42], [578, 476, 46, 30], [656, 402, 30, 42], [722, 402, 60, 100], [274, 20, 110, 80]];
  return `<svg viewBox="0 0 800 520" role="img" aria-label="Drawn map: ${clean(marks.map(m => `${m.name} ${m.distance}`).join(', '))} from the tower"><rect width="800" height="520" fill="#e9e3d8"/>
  <path d="M0 0H238V194H0Z" fill="#cdd5bd"/><path d="M38 62C70 22 150 30 176 66S150 150 104 146 14 104 38 62Z" fill="#b5c8d2"/><path d="M12 176C70 158 130 178 226 120M196 12C206 60 196 110 214 190" fill="none" stroke="#e9e3d8" stroke-width="4"/>
  <g fill="#dbd3c4">${blocks.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`).join('')}</g>
  <path d="${small}" stroke="#f7f4ee" stroke-width="8" fill="none"/><path d="${road}" stroke="#fffdf9" stroke-width="17" fill="none"/>
  <path d="M0 210H800" stroke="#8d8471" stroke-width="2.5" stroke-dasharray="10 7" fill="none"/>
  ${marks.map(m => `<path class="p-way" pathLength="1" d="M${m.way.map(p => p.join(' ')).join('L')}"/>`).join('')}
  <g class="p-tower"><rect x="374" y="262" width="52" height="56" fill="#0d1826"/><path d="M388 308V284l10-6v30M400 308V276l12 7v25" fill="none" stroke="#e7cf9f" stroke-width="2.4"/></g>
  ${marks.map((m, i) => `<g class="p-pin" transform="translate(${m.at.join(' ')})"><circle r="17"/><text dy="6" text-anchor="middle">${i + 1}</text></g>`).join('')}</svg>`;
}
