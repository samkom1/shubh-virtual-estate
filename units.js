// Shubh Virtual Estate: every flat with its status and price, read from units.json. No libraries.
// const units = await loadUnits();  units.unit('F14-02');  units.floor(14);  units.count('available');

export const STATUSES = ['available', 'reserved', 'booked', 'sold'];
const WORDS = { available: 'Available', reserved: 'Reserved', booked: 'Booked', sold: 'Sold', ask: 'Ask us' };
export const statusWord = s => WORDS[s] ?? WORDS.ask;

// The shape of the tower, the same numbers as in app.js: [left, right, bedrooms] in metres from the middle.
const LOW = [[-21, -11, 2], [-11, -5, 1], [-5, 5, 2], [5, 11, 1], [11, 21, 2], [-21, -11.5, 2], [-11.5, -6.5, 1], [.5, 5.5, 1], [5.5, 11.5, 1], [11.5, 21, 2]];
const HIGH = [[-21, -7, 3], [-7, 7, 3], [7, 21, 3], [-21, -6.5, 3], [.5, 10.75, 2], [10.75, 21, 2]];
/** Flats of a normal floor (1 to 18) with their place on the floor. */
export const layout = floor => floor < 1 || floor > 18 ? [] : (floor < 8 ? LOW : HIGH).map(([left, right, beds], i) => ({ number: i + 1, left, right, beds, front: i < (floor < 8 ? 5 : 3) }));

const pad = n => String(n).padStart(2, '0');
export const flatId = (floor, number) => floor > 18 ? 'PH' : `F${pad(floor)}-${pad(number)}`;
const DRAWN = { 'F01-02': 41.61, 'F01-05': 69.12, 'F14-02': 96.95 }; // measured from the plans
const feet = m2 => Math.round(m2 * 10.76391);

/** Every flat, without knowing its status. Used when units.json is missing, and to fill gaps in it. */
export function plainUnits() {
  const all = [];
  for (let floor = 1; floor < 19; floor++) for (const p of layout(floor)) {
    const id = flatId(floor, p.number), m2 = Math.round((DRAWN[id] ?? (p.right - p.left) * 8.75 * .79) * 100) / 100;
    all.push({ id, floor, number: p.number, type: `${p.beds} BHK${p.beds === 3 ? ' Premium' : ''}`, facing: p.front ? 'Front' : 'Back', carpet_m2: m2, carpet_sqft: feet(m2), status: 'ask', price: '' });
  }
  all.push({ id: 'PH', floor: 19, floors: [19, 20], number: 1, type: 'Penthouse', facing: 'All sides', carpet_m2: 756.49, carpet_sqft: 8143, status: 'ask', price: '' });
  return all;
}

/** Turns the contents of units.json into something safe to use. Also used by units.html. */
export function readUnits(data, priceText = 'Price on request') {
  const problems = [], given = new Map();
  if (!Array.isArray(data?.units)) throw new Error('there is no list called "units"');
  for (const u of data.units) {
    if (!u || typeof u.id !== 'string') { problems.push('One flat has no id and was left out.'); continue; }
    if (given.has(u.id)) problems.push(`${u.id} is in the list twice. The last one is used.`);
    given.set(u.id, u);
  }
  const plain = plainUnits(), known = new Set(plain.map(u => u.id));
  for (const id of given.keys()) if (!known.has(id)) problems.push(`${id} is not a flat in this tower and was left out.`);
  const list = plain.map(p => {
    const u = given.get(p.id);
    if (!u) { problems.push(`${p.id} is missing from the list, so it shows "Ask us".`); return { ...p, price: priceText }; }
    const status = String(u.status ?? '').trim().toLowerCase(), ok = STATUSES.includes(status);
    if (!ok) problems.push(`${p.id} has ${status ? `the status "${u.status}"` : 'no status'}. Use available, reserved, booked or sold.`);
    const m2 = Number(u.carpet_m2) > 0 ? Number(u.carpet_m2) : p.carpet_m2;
    return { ...u, id: p.id, floor: p.floor, number: p.number, ...(p.floors ? { floors: p.floors } : null), type: String(u.type || p.type), facing: String(u.facing || p.facing), carpet_m2: m2, carpet_sqft: Number(u.carpet_sqft) > 0 ? Number(u.carpet_sqft) : feet(m2), saleable_sqft: Number(u.saleable_sqft) > 0 ? Number(u.saleable_sqft) : 0, status: ok ? status : 'ask', price: String(u.price ?? '').trim() || priceText };
  });
  return { list, problems };
}

function book(list, extra) {
  const byId = new Map(list.map(u => [u.id, u]));
  const tidy = id => { const s = String(id ?? '').toUpperCase(); return /^(PH|F?(19|20)\b)/.test(s) ? 'PH' : s; };
  return {
    all: list, ...extra,
    /** One flat, or null. 'F14-02', 'PH' and 'F20-01' all work. */
    unit: id => byId.get(tidy(id)) ?? null,
    /** The flats on a floor. 19 and 20 both give the penthouse. */
    floor: n => list.filter(u => (u.floors ?? [u.floor]).includes(+n)),
    /** How many flats have this status. Without a status, how many flats there are. Second value: a filter, such as { type: '2 BHK' }. */
    count: (status, where = {}) => list.filter(u => (!status || u.status === status) && Object.entries(where).every(([k, v]) => u[k] === v)).length,
    /** 'Available', 'Reserved', 'Booked', 'Sold', or 'Ask us' when it is not known. */
    word: id => statusWord(byId.get(tidy(id))?.status),
    /** 'Floor 14, flat 02 (3 BHK Premium)' */
    name: id => { const u = byId.get(tidy(id)); return !u ? '' : u.id === 'PH' ? 'the Penthouse, floors 19 and 20' : `Floor ${u.floor}, flat ${pad(u.number)} (${u.type})`; }
  };
}

/**
 * Loads the list. It never fails: if the file is missing or broken, every flat is still there,
 * its status reads "Ask us", `ok` is false and `problem` says why. It never guesses "Available".
 */
export async function loadUnits(url = 'units.json', { priceText = 'Price on request' } = {}) {
  try {
    const r = await fetch(url, { cache: 'no-cache' }); // always ask for the newest list
    if (!r.ok) throw new Error(`answer ${r.status}`);
    const data = await r.json(); if (data.sample_data === true && Array.isArray(data.units)) data.units = changed(data.units);
    const { list, problems } = readUnits(data, priceText);
    if (problems.length) console.warn('[units]', problems.join(' '));
    return book(list, { ok: true, problem: '', problems, sample: data.sample_data === true, updated: data.updated ?? '' });
  } catch (e) {
    console.warn('[units] units.json could not be read, so every flat shows "Ask us".', e.message);
    return book(plainUnits().map(u => ({ ...u, price: priceText })), { ok: false, problem: e.message, problems: [], sample: true, updated: '' });
  }
}

/** Only for a sample project: the changes of the demo dashboard in this browser, see demo.js. */
function changed(list) { let c = null; try { c = globalThis.sveDemo?.('homes', null) ?? JSON.parse(localStorage.getItem('sve-demo-homes')); } catch { /* storage is off */ } return c ? list.map(u => c[u?.id] ? { ...u, ...c[u.id] } : u) : list; }

/** The file as text: one flat on each line, so it is easy to read and compare. */
export function unitsText(data, list) {
  const { units, ...head } = data, clean = list.map(({ saleable_sqft, ...u }) => ({ ...u, ...(saleable_sqft ? { saleable_sqft } : null), status: STATUSES.includes(u.status) ? u.status : '' })); // an unknown status stays empty
  return JSON.stringify(head, null, 2).replace(/\n}$/, '') + ',\n  "units": [\n' + clean.map(u => '    ' + JSON.stringify(order(u))).join(',\n') + '\n  ]\n}\n';
}
const KEYS = ['id', 'floor', 'floors', 'number', 'type', 'facing', 'carpet_m2', 'carpet_sqft', 'saleable_sqft', 'status', 'price'];
const order = u => Object.fromEntries([...KEYS.filter(k => k in u), ...Object.keys(u).filter(k => !KEYS.includes(k))].map(k => [k, u[k]]));
