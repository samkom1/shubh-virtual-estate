// Shubh Virtual Estate: one settings file for everything a new builder would change. No libraries.
// const settings = await loadSettings();  applySettings(settings);

/** Used when settings.json is missing, broken, or leaves something out. */
export const DEFAULTS = {
  project: { name: 'Shubh Virtual Estate', short: 'Shubh', second: 'Virtual Estate', city: '', tagline: '', description: '', website: '' },
  contact: { phone: '', whatsapp: '', email: '' },
  studio: { name: 'Shubh Studios', link: 'https://shubhstudios.com' },
  legal: { company: 'Shubh Studios', address: '', rera: '', reraWebsite: '', disclaimer: 'This is a demo project. The design is proposed, the interiors are illustrative, and all areas, plans and availability are sample data.', keepEnquiries: '12 months' },
  prices: { text: 'Price on request' },
  enquiry: { address: '', waitSeconds: 15 },
  brochure: { picture: 'assets/art/arrival.webp', pictureText: 'The tower entrance at dusk' },
  colours: { night: '#0d1826', deep: '#091220', ivory: '#f3f0ea', brass: '#c6a15b', glow: '#ffc98a', mute: '#c9ced3' }
};
const isBox = v => v && typeof v === 'object' && !Array.isArray(v);
const merge = (base, more) => {
  const out = { ...base };
  for (const [k, v] of Object.entries(isBox(more) ? more : {})) {
    if (isBox(base[k])) out[k] = merge(base[k], v);
    else if (v !== null && v !== undefined && (!(k in base) || typeof v === typeof base[k])) out[k] = v;
  }
  return out;
};

/** Always gives usable settings. `settings.problem` says what went wrong, or is empty. */
export async function loadSettings(url = 'settings.json') {
  try {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`answer ${r.status}`);
    return { ...merge(DEFAULTS, await r.json()), problem: '' };
  } catch (e) {
    console.warn('[settings] settings.json could not be read, using the built-in values.', e.message);
    return { ...merge(DEFAULTS, {}), problem: e.message };
  }
}

/** Reads 'project.name' from the settings. */
export const setting = (settings, path) => path.split('.').reduce((v, k) => v?.[k], settings) ?? '';

/** Sets the site colours, and fills every element that has data-setting="project.name" (and so on). */
export function applySettings(settings, root = document) {
  const style = (root.documentElement ?? root).style;
  for (const [name, value] of Object.entries(settings.colours)) if (/^#[0-9a-f]{6}$/i.test(value)) style.setProperty('--' + name, value);
  for (const e of root.querySelectorAll('[data-setting]')) { const v = setting(settings, e.dataset.setting); if (v) e.textContent = v; }
  for (const e of root.querySelectorAll('a[data-setting-link]')) { const v = String(setting(settings, e.dataset.settingLink)); if (/^https?:\/\//.test(v)) e.href = v; }
}

/** True for the dummy number +91 00000 00000, and for an empty one. */
export const isSampleNumber = number => { const d = String(number ?? '').replace(/\D/g, ''); return d.length < 8 || /^0+$/.test(d.slice(-8)); };
/** wa.me wants the full number with country code, digits only. */
export const whatsappLink = (settings, text = '') => `https://wa.me/${String(settings.contact.whatsapp).replace(/\D/g, '')}${text ? '?text=' + encodeURIComponent(text) : ''}`;
export const phoneLink = settings => 'tel:' + String(settings.contact.phone).replace(/[^\d+]/g, '');
