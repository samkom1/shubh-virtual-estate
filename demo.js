// The demo dashboard keeps its changes in this browser only (localStorage). The website reads them, but only while the lists say "sample_data": true.
// So a real project can never show a status or a date from here.
const KEY = 'sve-demo-', memory = new Map();
export function read(name, or) { try { const t = localStorage.getItem(KEY + name); return t ? JSON.parse(t) : or; } catch { return memory.has(name) ? memory.get(name) : or; } }
export function write(name, value) { memory.set(name, value); try { localStorage.setItem(KEY + name, JSON.stringify(value)); return true; } catch { return false; } }
export function clear() { memory.clear(); try { for (const k of Object.keys(localStorage)) if (k.startsWith(KEY)) localStorage.removeItem(k); } catch { /* storage is off */ } }
/** Calls back when another page of this browser changed something. */
export const onChange = f => addEventListener('storage', e => { if (e.key === null || e.key.startsWith(KEY)) f(e.key?.slice(KEY.length) ?? ''); });

globalThis.sveDemo = read; // units.js reads the changed homes here
/** project.json with the changes of the dashboard. */
export function changedProject(facts) { const c = read('project', null); return c ? { ...facts, ...c } : facts; }

const newId = () => crypto.randomUUID?.() ?? String(Math.random()).slice(2);
/** An enquiry from the form of the website. */
export function addLead(body, seen = []) { write('leads', [{ id: newId(), at: Date.now(), name: body.name, phone: body.phone, time: body.time, kind: body.kind, day: body.day, units: body.homes?.length ? body.homes : body.unit ? [body.unit] : [], question: body.question, seen, from: 'Website', status: 'new', owner: '', notes: [], here: true }, ...read('leads', [])]); }
/** A question that Meera could not answer. The same question is counted, not repeated. */
export function addQuestion(text) { const l = read('questions', []), same = l.find(q => q.text.toLowerCase() === text.toLowerCase()); if (same) { same.times++; same.at = Date.now(); same.done = false; } else l.unshift({ id: newId(), text, times: 1, at: Date.now(), here: true }); write('questions', l); }
