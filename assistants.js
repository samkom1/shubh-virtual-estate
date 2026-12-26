// "Your sales team that never sleeps": Meera and Rahul as AI assistants, side by side. No libraries. The words stand in index.html, the look in assistants.css.
//   const team = createAssistants(document.querySelector('#assistants'), { duck, onTalk });   team.hush() stops whoever speaks
// assets/guide/assistants: <name>.mp4 the film with sound, <name>-loop.mp4 the silent loop, <name>.jpg its first picture. All 864 x 1080, cut from the middle of the 16:9 films.
// [second, words, number of the job in the list that she or he is talking about]
const LINES = {
  meera: [[1.55, 'Hi! I’m Meera, your AI assistant.'], [4.95, 'It’s midnight, and a buyer has a question.', 0], [8.1, 'Everyone’s asleep... except me!', 0], [10.9, 'A video tour? I’ll show them around.', 1], [13.6, 'Their calls? I’ll pick up.', 2], [15.42, 'Their visit? Booked!', 3], [17.45, 'Then I follow up, and hand them to your team.', 4], [20.5, 'Day or night, I’m here.'], [23.4, 'So... put me to work!'], [26.9, '']],
  rahul: [[.5, 'Hey! I’m Rahul, your AI assistant.'], [4.4, 'Midnight. A buyer wants to see a home.', 0], [7.7, 'Your team? Fast asleep.', 0], [10.65, 'Me? Wide awake!', 0], [13.45, 'I show them around, on video.', 1], [16.1, 'I take the calls,', 2], [17.32, 'I book the visit.', 3], [18.6, 'I follow up, and hand them to your team.', 4], [21.65, 'Day or night, I’m on it.'], [23.75, 'And I don’t even need chai!'], [26, 'Come on, put me to work!'], [28.2, '']] };

export function createAssistants(box, { base = 'assets/guide/assistants/', duck, onTalk } = {}) {
  if (!box) return null;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, jobs = [...box.querySelectorAll('.as-jobs li')]; let talking = null, near = false, seen = false;
  const people = [...box.querySelectorAll('.as-one')].map(el => {
    const id = el.dataset.as, [loop, film] = el.querySelectorAll('video'), button = el.querySelector('button'), words = el.querySelector('.as-words'), name = el.querySelector('b').textContent;
    return { id, el, loop, film, button, words, name, line: -1, begun: false };
  });
  const label = p => { p.button.textContent = talking === p ? 'Pause' : p.begun ? 'Continue' : 'Hear ' + p.name; p.button.setAttribute('aria-label', talking === p ? 'Pause ' + p.name : p.begun ? 'Continue with ' + p.name : 'Hear ' + p.name); };
  const job = n => jobs.forEach((l, i) => l.classList.toggle('as-now', i === n));
  const loops = () => people.forEach(p => { if (!calm && seen && !p.begun && !document.hidden) p.loop.play().catch(() => {}); else p.loop.pause(); });
  function say(p) { let i = LINES[p.id].length - 1; while (i >= 0 && LINES[p.id][i][0] > p.film.currentTime) i--; if (i === p.line) return; p.line = i; const l = LINES[p.id][i]; p.words.textContent = l?.[1] ?? ''; if (talking === p) job(l?.[2] ?? -1); }
  function rest(p) { p.begun = false; p.line = -1; p.words.textContent = ''; p.el.classList.remove('as-film'); }      // back to the silent loop
  function pause(quietly) { const p = talking; if (!p) return; talking = null; p.film.pause(); box.classList.remove('as-talk'); p.el.classList.remove('as-on'); job(-1); label(p); if (!quietly) { duck?.(false); onTalk?.(false); } }
  async function hear(p) {
    const go = !talking; if (talking) { const old = talking; pause(true); rest(old); label(old); } people.forEach(o => { if (o !== p && o.begun) { rest(o); label(o); } });
    if (!p.begun) { p.film.currentTime = 0; p.line = -1; } p.begun = true; talking = p; box.classList.add('as-talk'); p.el.classList.add('as-on'); label(p); if (go) { duck?.(true); onTalk?.(true); }
    p.film.preload = 'auto';
    try { await p.film.play(); } catch (e) { if (talking !== p || e.name === 'AbortError') return; pause(); rest(p); label(p); p.words.textContent = 'This film did not load. Please try again.'; p.film.load(); return loops(); }
    if (p.begun) p.el.classList.add('as-film'); say(p); loops();
  }
  people.forEach(p => {
    p.button.addEventListener('click', e => { e.stopPropagation(); talking === p ? pause() : hear(p); });
    p.el.addEventListener('click', () => talking === p ? pause() : hear(p));
    p.film.addEventListener('timeupdate', () => { if (p.begun) say(p); });
    p.film.addEventListener('ended', () => { if (talking === p) pause(); rest(p); label(p); loops(); });
  });
  new IntersectionObserver(l => { if (near || !l.some(e => e.isIntersecting)) return; near = true; people.forEach(p => { p.loop.poster = p.film.poster = base + p.id + '.jpg'; if (!calm) p.loop.src = base + p.id + '-loop.mp4'; p.film.preload = 'metadata'; p.film.src = base + p.id + '.mp4'; }); loops(); }, { rootMargin: '900px' }).observe(box);
  new IntersectionObserver(l => { seen = l.at(-1).isIntersecting; if (!seen) pause(); loops(); }).observe(box.querySelector('.as-two'));
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); loops(); });
  addEventListener('popstate', () => pause());
  return { hush: () => pause(), get talking() { return talking?.id ?? null; } };
}
