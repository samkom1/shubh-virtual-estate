// Days in India time: the next 14 days, their names, and the day a visitor means with "Sunday" or "kal". No libraries.
// The computer of the visitor can stand in Dubai or London. A visit takes place in India, so the day there counts.
export const DAYS = 14, PARTS = ['Morning', 'Afternoon', 'Evening']; const ENDS = [12, 16, 19]; // on the same day: after this hour the part can no longer be chosen
const two = n => String(n).padStart(2, '0'), utc = d => new Date(d + 'T00:00:00Z'), iso = t => t.toISOString().slice(0, 10);

/** The day and the hour in India: { day: '2026-12-31', hour: 23 } */
export function india(now = new Date()) { const t = new Date(+now + 330 * 60000); return { day: iso(t), hour: t.getUTCHours() }; } // India has no summer time: always 5 hours 30 minutes ahead
export function plus(day, n) { const t = utc(day); t.setUTCDate(t.getUTCDate() + n); return iso(t); }
/** 'Sunday, 27 December'. With the year when it is a different one, or when asked for. */
export function dayName(day, { year = false, now } = {}) { return utc(day).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', ...(year || day.slice(0, 4) !== india(now).day.slice(0, 4) ? { year: 'numeric' } : {}), timeZone: 'UTC' }).replace(/^(\w+) (\d)/, '$1, $2'); }
/** Parts of this day that are not over yet. */
export function parts(day, now) { const i = india(now); return day < i.day ? [] : day > i.day ? [...PARTS] : PARTS.filter((_, k) => i.hour < ENDS[k]); }
/** The days that can be chosen: 14 days from today, or from tomorrow when today is over. */
export function nextDays(now) { const { day } = india(now), first = parts(day, now).length ? 0 : 1; return Array.from({ length: DAYS }, (_, i) => plus(day, i + first)); }
export const canVisit = (day, part, now) => nextDays(now).includes(day) && (!part || parts(day, now).includes(part));

const WEEK = [/^(sun|sunday|sundays|sundy|ravivar|raviwar|itwar|itwaar)$/, /^(mon|monday|mondy|somwar|somvar)$/, /^(tue|tues|tuesday|mangalwar|mangalvar|mangal)$/, /^(wed|wednesday|wensday|budhwar|budhvar)$/, /^(thu|thur|thurs|thursday|guruwar|guruvar|brihaspativar|veerwar|virvar)$/, /^(fri|friday|shukrawar|shukravar|shukrwar)$/, /^(sat|saturday|satuday|shaniwar|shanivar|shanivaar)$/];
const MONTH = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

/**
 * The day in a sentence, only when it is clear. { day: '2026-12-27', part: 'Morning' }
 * day is '' when none is named or when it is not clear, and `why` says: 'unclear', 'past' or 'far'.
 */
export function findDay(text, now) {
  const { day: today } = india(now), s = ` ${String(text).toLowerCase().replace(/good (morning|afternoon|evening)/g, ' ').replace(/(\d)(st|nd|rd|th)\b/g, '$1th').replace(/[^a-z0-9/]+/g, ' ')} `, found = new Set(); let why = '', loose = false;
  const take = d => { if (d < today) why = 'past'; else if (d > plus(today, DAYS)) why = 'far'; found.add(d); }, real = (y, m, d) => { const x = `${y}-${two(m)}-${two(d)}`; return m > 0 && m < 13 && d > 0 && d < 32 && iso(utc(x)) === x ? x : null; };
  const date = (d, m, y) => { const year = +today.slice(0, 4), all = (y ? [+y < 100 ? 2000 + +y : +y] : [year, year + 1]).map(z => real(z, m, d)).filter(Boolean); if (!all.length) { why = 'unclear'; return; } const next = all.find(x => x >= today); take(next && (y || next <= plus(today, 180)) ? next : all[0]); };
  if (new RegExp(` \\d{1,2}(?:th)? (?:${MON} )?(?:to|till|until|se|and|or|ya|aur) \\d{1,2}(?:th)? (?:of )?${MON} `).test(s) || / (between|from) .*\d.* (and|to|till) \d/.test(s)) return { day: '', part: '', why: 'unclear', any: true }; // "28 to 30 December"
  let rest = s.replace(new RegExp(` (\\d{1,2})(?:th)? (?:of )?${MON}(?: (20\\d\\d))?(?= )`, 'g'), (_, d, m, y) => (date(+d, MONTH.indexOf(m.slice(0, 3)) + 1, y), ' ')).replace(new RegExp(` ${MON} (\\d{1,2})(?:th)?(?: (20\\d\\d))?(?= )(?! bhk)`, 'g'), (_, m, d, y) => (date(+d, MONTH.indexOf(m.slice(0, 3)) + 1, y), ' ')).replace(/ (\d{1,2})\/(\d{1,2})(?:\/(\d{2}|20\d\d))?(?= )(?! (?:bhk|bath))/g, (_, d, m, y) => (date(+d, +m, y), ' '));
  rest = rest.replace(/ (\d{1,2})(?:th)? (?:tarikh|tareekh|date)(?= )| on (?:the )?(\d{1,2})th(?= )(?! (?:floor|flor|manzil|flat))/g, (_, a, b) => { const n = +(a ?? b); loose = !a; let d = today; for (let i = 0; i <= 31; i++, d = plus(d, 1)) if (+d.slice(8) === n) { take(d); return ' '; } why = 'unclear'; return ' '; });
  if (/ (day after tomorrow|day after tmrw|parso|parson|parsu) /.test(rest)) { take(plus(today, 2)); rest = rest.replace(/ day after (tomorrow|tmrw) /, ' '); }
  if (/ (aaj|today|tonight|2day) /.test(rest)) take(today); if (/ (kal|tomorrow|tomorow|tommorow|tommorrow|tmrw|tmr|tomo|2moro) /.test(rest)) take(plus(today, 1));
  const start = utc(today).getUTCDay(), named = [...new Set(rest.trim().split(' ').map(w => WEEK.findIndex(r => r.test(w))).filter(i => i >= 0))];
  if (found.size === 1 && named.length === 1) { if (utc([...found][0]).getUTCDay() !== named[0]) why = 'unclear'; }  // "Sunday 26 December" when that is a Saturday
  else for (const w of named) { const n = (w - start + 7) % 7; if (!n || / next (sun|mon|tue|wed|thu|fri|sat)| agle | agli /.test(rest)) why = 'unclear'; found.add(plus(today, n || 7)); } // today's own weekday, and "next Sunday", can mean two days
  if (/ weekend /.test(rest) && !found.size) { found.add(''); why = 'unclear'; }
  if (found.size > 1 || / (not|except|nahi|nahin) /.test(rest) && found.size) why = 'unclear';
  const clock = / (\d{1,2})(?: \d\d)? ?(am|pm) /.exec(rest), hour = clock && (+clock[1] % 12) + (clock[2] === 'pm' ? 12 : 0), said = [/ (morning|subah|subha|savere) /.test(rest) && 0, / (afternoon|noon|dopahar|dopeher|dupahar) /.test(rest) && 1, / (evening|shaam|sham|tonight) /.test(rest) && 2].filter(x => x !== false), part = said.length === 1 ? PARTS[said[0]] : !said.length && clock ? hour < 12 ? PARTS[0] : hour < 17 ? PARTS[1] : PARTS[2] : '';
  const day = found.size === 1 && !why ? [...found][0] : ''; if (day && !nextDays(now).includes(day)) return { day: '', part, why: day === today ? 'past' : 'far' };
  if (day && part && !parts(day, now).includes(part)) return { day: '', part: '', why: 'past', any: true };
  return { day, part, why: day ? '' : why, any: found.size > 0, loose }; // loose: only "on the 10th", which can also be a floor
}
