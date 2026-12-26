// The RERA line, for the footer of the main site and for the home pages. No libraries.
// showRera(document.querySelector('#rera'), settings, units.sample);

/** What the line says. `link` is only given when it is a full, safe address. */
export function reraLine(settings, sample = false) {
  const number = String(settings?.legal?.rera ?? '').trim(), site = String(settings?.legal?.reraWebsite ?? '').trim(), link = /^https:\/\/[^\s"'<>]+$/.test(site) ? site : '';
  if (number) return { text: `RERA registration number ${number}`, link, linkText: link ? link.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '') : '' };
  return { text: sample ? 'Demo project, not for sale. A real project shows its RERA registration number here.' : 'RERA registration number: not filled in yet', link: '', linkText: '' };
}

export function showRera(element, settings, sample = false) {
  const { text, link, linkText } = reraLine(settings, sample); element.textContent = text;
  if (link) { const a = document.createElement('a'); a.href = link; a.target = '_blank'; a.rel = 'noopener'; a.textContent = linkText; element.append('. Details: ', a); }
}
