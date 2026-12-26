// Shubh Virtual Estate: a two page A4 brochure for one home, made in the browser and saved through its print window.
// On the website:   openBrochure('F14-02')      opens brochure.html#F14-02 in a new tab
// brochure.html:    brochurePage({...})         draws it and offers to print
import { loadSettings, applySettings, isSampleNumber } from './settings.js';
import { loadUnits, layout } from './units.js';

const ID = /^(PH|F(0[1-9]|1[0-8])-(0[1-9]|10))$/;
export const openBrochure = id => window.open(`brochure.html#${ID.test(id) ? id : 'F01-05'}`, '_blank');

const NS = 'http://www.w3.org/2000/svg', MM = 178;                       // width inside the margins
const text = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad = n => String(n).padStart(2, '0'), metres = v => v.toFixed(2), tenth = v => (Math.round(v * 10 + 1e-7) / 10).toFixed(1), sqft = v => Math.round(v * 10.76391).toLocaleString('en-IN');
const feet = m => { const i = Math.round(m / .0254); return `${Math.floor(i / 12)} ft ${i % 12} in`; };
const title = u => u.id === 'PH' ? 'Penthouse' : `Floor ${u.floor}, flat ${pad(u.number)}`;
const get = async (url, as) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: answer ${r.status}`); return r[as](); };

/** Draws both pages into `into`. Returns the title for the PDF. */
export async function drawBrochure(into, id, { settings, units, base = 'assets/plans/', today = new Date() }) {
  const u = units.unit(id); if (!u) throw new Error(`There is no home called ${id}.`);
  const homes = await get(base + 'homes.json', 'json');
  const plans = homes.filter(h => h.id === u.id || h.part_of === u.id), day = today.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const shown = (await get('assets/rooms/pictures.json', 'json').catch(() => ({ homes: [] }))).homes.find(h => h.home === u.id || units.unit(h.home)?.type === u.type), like = shown && shown.home !== u.id ? units.unit(shown.home) : null; // pictures of this home, or of one of the same kind
  const sheets = await Promise.all(plans.map(async h => ({ home: h, svg: await get(base + h.plan, 'text') })));
  const p = settings.project, c = settings.contact, l = settings.legal, rera = l.rera ? `RERA registration ${l.rera}${l.reraWebsite ? `, ${l.reraWebsite}` : ''}. ` : '';
  const brand = `<div class="br-brand"><div><b>${text(p.short)}</b><span>${text(p.second)}</span></div><span>${text(p.city)}</span></div>`;
  const contact = `<div><b>${text(c.phone)}</b>${isSampleNumber(c.phone) ? 'Sample number<br>' : ''}${c.email ? text(c.email) + '<br>' : ''}${text((p.website || settings.studio.link).replace(/^https?:\/\//, '').replace(/\/$/, ''))}</div>`;
  const small = `<p>${text(rera + l.disclaimer)}</p>`;

  const area = u.id === 'PH' && plans.length ? plans.reduce((a, h) => a + h.carpet_m2, 0) : plans[0]?.carpet_m2 ?? u.carpet_m2, open = plans.reduce((a, h) => a + (h.balcony_m2 || 0), 0);
  const points = u.id === 'PH' && plans.length > 1 ? [plans[0].highlights[0], plans[0].highlights[1], plans[1].highlights[0]] : plans[0]?.highlights.slice(0, 3) ?? ownPoints(u);
  const one = document.createElement('section'); one.className = 'br-page br-one';
  one.innerHTML = `<div class="br-photo${shown ? ' br-three' : ''}"><img alt="${text(shown?.large.text ?? settings.brochure.pictureText)}">${brand}<div class="br-title"><h1>${text(title(u))}</h1><p>${text(u.id === 'PH' ? 'Two floors, one home' : u.type)}</p></div></div>${shown ? `<div class="br-more">${shown.more.slice(0, 2).map(x => `<img alt="${text(x.text)}">`).join('')}</div><p class="br-seen">${like ? `The pictures show a similar ${text(u.type)}, floor ${like.floor}, flat ${pad(like.number)}, and the lobby.` : 'The pictures show this home and the lobby.'} Furniture and view are examples.</p>` : ''}
  <div class="br-below"><dl class="br-facts"><div><dt>Floor</dt><dd>${u.id === 'PH' ? '19 and 20' : u.floor}</dd></div><div><dt>Facing</dt><dd>${text(u.facing)}</dd></div>
  <div><dt>Carpet area</dt><dd>${tenth(area)} m² / ${sqft(area)} sq ft${open ? `<small>${u.id === 'PH' ? 'Terraces' : 'Balcony'}: ${tenth(open)} m² / ${sqft(open)} sq ft more</small>` : ''}</dd></div>
  <div><dt>Status</dt><dd>${text(units.word(u.id))}<small>on ${day}</small></dd></div></dl>
  <div class="br-mid"><ul class="br-points">${points.map(t => `<li>${text(t)}</li>`).join('')}</ul><div class="br-price"><b>${text(u.price)}</b><span>${isSampleNumber(c.phone) ? 'Sample number ' : 'Call '}${text(c.phone)}</span></div></div>
  <div class="br-foot">${small}</div></div>`;

  const two = document.createElement('section'); two.className = 'br-page br-two' + (sheets.length > 1 ? ' br-dense' : '');
  const caption = u.id === 'PH' ? 'Penthouse' : `${title(u)}, ${u.type}`;
  if (sheets.length) {
    const scale = scaleFor(sheets), numbered = sheets.length > 1; let n = 0;
    two.innerHTML = `<div class="br-head"><h2>${numbered ? 'The two floors' : 'The furnished plan'}</h2><span>${text(caption)}</span></div>`;
    const tables = document.createElement('div'); tables.className = 'br-rooms' + (numbered ? ' two' : '');
    for (const { home, svg } of sheets) {
      const rooms = home.rooms.filter(r => !numbered || r.id !== 'void'), numbers = numbered ? new Map(rooms.map(r => [r.id, ++n])) : null, fig = document.createElement('figure'); fig.className = 'br-plan';
      const drawing = readPlan(svg, scale, numbers); fig.append(drawing); two.append(fig, under(scale, numbered ? home.type.replace(/^Penthouse, /, '').replace(/^./, x => x.toUpperCase()) + `, floor ${home.floor}` : 'Front of the home'));
      tables.insertAdjacentHTML('beforeend', roomTable(home, rooms, numbers));
    }
    two.append(tables); if (numbered) two.insertAdjacentHTML('beforeend', '<p class="br-note">* Not counted in the carpet area.</p>');
  } else {
    two.innerHTML = `<div class="br-head"><h2>Where it is on floor ${u.floor}</h2><span>${text(caption)}</span></div>`;
    const fig = document.createElement('figure'); fig.className = 'br-plan'; fig.append(floorPlan(u, 250)); two.append(fig, under(250, 'Front of the tower'));
    const t = document.createElement('div'); t.className = 'br-rooms'; t.innerHTML = floorTable(u, units); two.append(t);
    const like = homes.find(h => h.type === u.type && !h.part_of); two.insertAdjacentHTML('beforeend', `<p style="margin-top:4mm;color:var(--soft)">Room sizes for this flat are not drawn yet.${like ? ` The brochure of floor ${like.floor}, flat ${like.id.slice(4)} shows a similar ${text(like.type)} with furniture and room sizes.` : ''}</p>`);
  }
  two.insertAdjacentHTML('beforeend', `<div class="br-foot">${contact}${small}</div>`);
  into.replaceChildren(one, two);
  const wanted = shown ? [shown.large, ...shown.more.slice(0, 2)].map((x, i) => [`assets/rooms/${x.name}${i ? '-s' : ''}.webp`, x.position]) : [[settings.brochure.picture]];
  await Promise.all([...one.querySelectorAll('img')].map((img, i) => { img.src = wanted[i][0]; if (wanted[i][1]) img.style.objectPosition = wanted[i][1]; return img.decode().catch(() => { img.style.visibility = 'hidden'; }); })); // without a picture a calm blue remains
  await Promise.all(['400 40px "Bodoni Moda"', '500 14px Manrope', '700 14px Manrope'].map(f => document.fonts.load(f))).catch(() => {});
  return `${p.name}, ${title(u)}`;
}

function ownPoints(u) {                                                   // only what the layout itself tells us
  const all = layout(u.floor), me = all[u.number - 1], corner = Math.abs(me.left) === 21 || Math.abs(me.right) === 21;
  return [corner ? 'A corner home at the end of the floor' : 'A home in the middle of the floor', `One of ${all.length} homes on floor ${u.floor}`, `${u.type}, facing the ${u.facing.toLowerCase()}`];
}
/** The largest usual scale at which every plan fits the page. One unit in the drawings is one centimetre. */
function scaleFor(sheets) {
  const sizes = sheets.map(s => /viewBox="([^"]+)"/.exec(s.svg)[1].split(/[ ,]+/).map(Number)), room = sheets.length > 1 ? 137 : 136;
  return [50, 75, 100, 125, 150, 200, 250, 300, 400, 500].find(k => sizes.every(b => b[2] * 10 / k <= MM) && sizes.reduce((a, b) => a + b[3] * 10 / k, 0) <= room) ?? 500;
}
function readPlan(source, scale, numbers) {
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml'); if (doc.documentElement.localName !== 'svg') throw new Error('The plan is not a drawing.');
  const svg = document.importNode(doc.documentElement, true), [, , w, h] = svg.getAttribute('viewBox').split(/[ ,]+/).map(Number), mm = scale / 10; // mm: drawing units in one printed millimetre
  svg.setAttribute('width', w / mm + 'mm'); svg.setAttribute('height', h / mm + 'mm'); svg.querySelector('title')?.remove(); svg.removeAttribute('id'); svg.style.setProperty('--room', '#fbfaf7');
  for (const g of svg.querySelectorAll('g[id]')) { g.dataset.layer = g.id; g.removeAttribute('id'); }
  for (const t of svg.querySelectorAll('[data-layer=labels] .d')) t.remove();                       // the sizes are in the table
  for (const g of svg.querySelectorAll('[data-layer=labels] > g')) {
    const names = [...g.querySelectorAll('.n')], id = g.dataset.label, xs = +names[0].getAttribute('x'), ys = names.map(t => +t.getAttribute('y')), mid = (ys[0] + ys.at(-1)) / 2;
    if (numbers) {
      if (!numbers.has(id)) { if (id === 'void') { names[0].setAttribute('font-size', 2.1 * mm); names[0].textContent = 'Open to below'; } else if (id) g.remove(); else names.forEach(t => t.setAttribute('font-size', 1.7 * mm)); continue; }
      const r = 2.05 * mm, dot = document.createElementNS(NS, 'circle'), t = names[0]; for (const [k, v] of Object.entries({ cx: xs, cy: mid - r * .2, r, fill: '#0d1826' })) dot.setAttribute(k, v);
      names.slice(1).forEach(x => x.remove()); t.textContent = numbers.get(id); t.setAttribute('y', mid + r * .17); t.setAttribute('font-size', 2.5 * mm); t.setAttribute('style', 'fill:#f3f0ea;font-weight:700'); g.prepend(dot);
    } else {
      const old = +names[0].getAttribute('font-size'), size = Math.max(old, 2.3 * mm), step = size * 1.15;   // never smaller than about 6.5 pt
      names.forEach((t, i) => { t.setAttribute('font-size', size); t.setAttribute('y', mid + (i - (names.length - 1) / 2) * step); });
    }
  }
  return svg;
}
function under(scale, words) {
  const m = scale > 150 ? 5 : 2, d = document.createElement('div'); d.className = 'br-under';
  d.innerHTML = `<span class="br-scale"><i style="width:${m * 1000 / scale}mm"></i>${m} m</span><b>${text(words)}</b><span>Scale 1:${scale} on A4, printed at 100 %</span>`; return d;
}
function roomTable(home, rooms, numbers) {
  const odd = r => r.counted_as !== 'carpet', dense = !!numbers, name = r => (numbers ? numbers.get(r.id) + '  ' : '') + r.name + (odd(r) && !dense ? ' (not in carpet area)' : odd(r) ? ' *' : '');
  return `<table>${dense ? `<caption>${text(home.type.replace(/^Penthouse, /, '').replace(/^./, x => x.toUpperCase()))}</caption>` : ''}<thead><tr><th>Room</th><th>Metres</th><th>Feet</th>${dense ? '' : '<th>Area</th>'}</tr></thead><tbody>${rooms.map(r => `<tr><td>${text(name(r))}</td><td>${metres(r.width_m)} x ${metres(r.depth_m)}</td><td>${feet(r.width_m)} x ${feet(r.depth_m)}</td>${dense ? '' : `<td>${tenth(r.area_m2)} m²</td>`}</tr>`).join('')}
  <tr class="sum"><td>Carpet area</td>${dense ? '' : '<td></td>'}<td>${tenth(home.carpet_m2)} m²</td><td>${sqft(home.carpet_m2)} sq ft</td></tr></tbody></table>`;
}
function floorTable(u, units) {
  return `<table><thead><tr><th>Homes on floor ${u.floor}</th><th>Type</th><th>Facing</th><th>Carpet area</th><th></th></tr></thead><tbody>${units.floor(u.floor).map(f => `<tr${f.id === u.id ? ' class="here"' : ''}><td>Flat ${pad(f.number)}${f.id === u.id ? ', this home' : ''}</td><td>${text(f.type)}</td><td>${text(f.facing)}</td><td>${tenth(f.carpet_m2)} m²</td><td>${sqft(f.carpet_m2)} sq ft</td></tr>`).join('')}</tbody></table>`;
}
/** The whole floor, 42 by 20 metres, with one flat marked. */
function floorPlan(u, scale) {
  const mm = scale / 10, W = 4200, H = 2000, D = 875, all = layout(u.floor), f = (n, s) => `font-size="${n * mm}" ${s ?? ''}`; let out = '';
  for (const p of all) {
    const x = (p.left + 21) * 100, w = (p.right - p.left) * 100, y = p.front ? H - D : 0, me = p.number === u.number, ink = me ? '#f3f0ea' : '#0d1826';
    out += `<rect x="${x}" y="${y}" width="${w}" height="${D}" fill="${me ? '#0d1826' : '#fbfaf7'}" stroke="#0d1826" stroke-width="8"/>${me ? `<rect x="${x}" y="${y + D - 45}" width="${w}" height="45" fill="#c6a15b"/>` : ''}<text x="${x + w / 2}" y="${y + D * .47}" text-anchor="middle" fill="${ink}" font-family="Bodoni Moda" ${f(6)}>${pad(p.number)}</text><text x="${x + w / 2}" y="${y + D * .63}" text-anchor="middle" fill="${ink}" font-family="Manrope" font-weight="500" ${f(2.6)}>${p.beds} BHK</text>`;
  }
  const box = document.createElement('div');
  box.innerHTML = `<svg xmlns="${NS}" viewBox="-20 -20 ${W + 40} ${H + 40}" width="${(W + 40) / mm}mm" height="${(H + 40) / mm}mm" role="img" aria-label="Floor ${u.floor} with flat ${pad(u.number)} marked"><defs><pattern id="br-lines" width="50" height="50" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V50" stroke="#b9b2a6" stroke-width="8"/></pattern></defs>${out}
  <rect x="1450" y="0" width="700" height="${D}" fill="url(#br-lines)" stroke="#0d1826" stroke-width="8"/><rect x="1560" y="${D / 2 - 75}" width="480" height="150" fill="#f3f0ea"/><text x="1800" y="${D / 2 + 25}" text-anchor="middle" fill="#0d1826" font-family="Manrope" font-weight="500" ${f(2.6)}>Lifts, stairs</text><text x="2100" y="1025" text-anchor="middle" fill="#4d5661" font-family="Manrope" font-weight="500" ${f(2.6)}>Corridor</text><rect x="0" y="0" width="${W}" height="${H}" fill="none" stroke="#0d1826" stroke-width="20"/></svg>`;
  return box.firstChild;
}

/** Runs brochure.html. */
export async function brochurePage({ into, state, print, close }) {
  const settings = await loadSettings(), units = await loadUnits('units.json', { priceText: settings.prices.text }); applySettings(settings);
  const id = () => { try { return decodeURIComponent(location.hash.slice(1)).toUpperCase(); } catch { return ''; } };
  async function show() {
    print.disabled = true; state.textContent = 'Preparing the brochure';
    try { document.title = await drawBrochure(into, id() || 'F01-05', { settings, units }); print.disabled = false; state.textContent = 'In the print window choose “Save as PDF”, paper A4, scale 100 %, and background graphics on.'; return true; }
    catch (e) { console.error(e); into.replaceChildren(); state.textContent = ID.test(id() || 'F01-05') ? 'The brochure could not be prepared. Check your connection and reload the page.' : 'There is no home with this number.'; return false; }
  }
  print.onclick = () => window.print();
  close.onclick = () => { window.close(); setTimeout(() => { location.href = 'index.html'; }, 200); };      // a tab opened by hand cannot close itself
  addEventListener('hashchange', show); await show();
}
