// "Who should show you around?": the choice of the presenter, with both of them alive on the screen. No libraries.
// The two short loops are cut from their films (assets/guide/who). To use other clips, replace the files: 960 x 1080, without sound.
const PEOPLE = [
  { go: 'tour', id: 'meera', name: 'Meera', line: 'Warm and calm. She shows you how it feels to live here.' },
  { go: 'tour-rahul', id: 'rahul', name: 'Rahul', line: 'Cheerful and curious. He turns every room into fun.' }];
export function createWho(box, { base = 'assets/guide/who/', onPick }) {
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  box.className = 'who'; box.setAttribute('aria-labelledby', 'who-h');
  box.innerHTML = `<h2 id="who-h">Who should show you around?</h2><div class="who-two">${PEOPLE.map(p => `<button type="button" class="who-one" data-who="${p.go}"><video muted loop playsinline disablepictureinpicture preload="none" tabindex="-1" aria-hidden="true"></video><span class="who-text"><b>${p.name}</b><span>${p.line}</span><i>Start the tour with ${p.name}</i></span></button>`).join('')}</div><button type="button" class="who-close" aria-label="Close">×</button>`;
  const films = [...box.querySelectorAll('video')];
  const stop = () => films.forEach(v => v.pause());
  box.addEventListener('close', stop);
  box.addEventListener('click', e => {
    const one = e.target.closest('.who-one'); if (!one) { if (e.target.closest('.who-close')) box.close(); return; }
    if (box.classList.contains('who-go')) return; one.classList.add('who-picked'); box.classList.add('who-go');
    const go = () => { box.close(); box.classList.remove('who-go'); one.classList.remove('who-picked'); }; onPick(one.dataset.who); setTimeout(go, calm ? 0 : 420);
  });
  return { open() {
    PEOPLE.forEach((p, i) => { const v = films[i]; if (!v.src) { v.poster = base + p.id + '.jpg'; v.src = base + p.id + '.mp4'; } if (!calm) v.play().catch(() => {}); });
    if (!box.open) box.showModal(); box.querySelector('.who-one').blur();
  } };
}
