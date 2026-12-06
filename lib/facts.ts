// Key facts worked out from each story's own words: is it an event, when, where, what it costs.
// Captions are written to a pattern ("Saturday, Oct. 10, from 3-7:30 PM"), so this reads them at build time.
// A story's `event_date` in the CMS always wins over the guess.
import type { Article } from './content';
import { PLACES, type Place } from './taxonomy';
import { TODAY, addDays } from './now';

export type Kind = 'event' | 'opening' | 'coming' | 'news';
export type Facts = {
  kind: Kind;
  start?: string; // YYYY-MM-DD
  end?: string; // YYYY-MM-DD, multi-day and running events: the last day
  next?: string; // a run's next date (today or later, else its last): the one date used for calendar links and Event schema
  select?: boolean; // runs on unstated "select dates" between start and end
  dates?: string[]; // YYYY-MM-DD, a run of separate days ("Fridays, Dec. 4, 11 and 18"); start and end are the first and last
  time?: string; // "3–9 PM", for display
  startTime?: string; // "15:00"
  endTime?: string; // "21:00"
  place?: { slug: string; name: string; city: string };
  address?: string;
  price?: string; // "Free", "$20"
  upcoming: boolean; // event that has not ended yet (a running event counts until its last day is over)
};

const MONTH: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const DATE_RE =
  /\b(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?,?\s+)?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?(?:,?\s+(20\d\d))?\b/i;
const MER = '(a\\.?m\\.?|p\\.?m\\.?)';
const RANGE_RE = new RegExp(`\\b(\\d{1,2})(?::(\\d{2}))?\\s*${MER}?\\s*(?:-|–|to)\\s*(\\d{1,2})(?::(\\d{2}))?\\s*${MER}`, 'i');
const ONE_RE = new RegExp(`\\b(\\d{1,2})(?::(\\d{2}))?\\s*${MER}`, 'i');
// A street address ("1600 S 52nd St, Suite 4"), or a numbered highway ("20201 E Hwy 12", "11333 W Arkansas Hwy 74", "123 US Highway 412, Suite B").
const ADDRESS_RE =
  /\b\d{2,5}\s+(?:(?:N|S|E|W|NE|NW|SE|SW)\.?\s+)?(?:(?:[A-Z0-9][A-Za-z0-9]*\.?\s+){0,3}(?:St|Street|Rd|Road|Dr|Drive|Blvd|Boulevard|Ave|Avenue|Ln|Lane|Pkwy|Parkway|Way)\b\.?|(?:(?:Arkansas|Ark\.|AR|US|U\.S\.|State)\s+)?(?:Hwy|Highway)\.?\s+\d{1,3}[A-Z]?\b)(?:,?\s+Suite\s+(?:\d+|[A-Z]\b))?/;

// Events and arts stories with a date are events even if the CMS gave them a status ("opening its doors").
// News and outdoors stories need no status as well, so a road closing date does not count.
const EVENT_TOPICS = ['Events', 'Arts & Music'];
const MAYBE_EVENT_TOPICS = ['Outdoors', 'News'];
// Announced but not open yet. Read from the headline when the CMS status is blank or "opening" (agents set "opening" on announcements too).
const COMING_RE = /\b(proposed|could be coming|coming soon|coming to|opening soon|set to open|plans? to open|will open|plans? (?:an? )?(?:\w+ )?opening|plans? (?:a|an) (?:new |second |third )?(?:\w+ )?(?:location|shop|spot|restaurant|café|cafe|lounge|store))\b/i;
const pad = (n: number) => String(n).padStart(2, '0');
const isPm = (m?: string) => !!m && m.toLowerCase().startsWith('p');

function to24(h: number, min: number, pm: boolean) {
  const hh = (h % 12) + (pm ? 12 : 0);
  return `${pad(hh)}:${pad(min)}`;
}
function clock(h: number, min: number) {
  return min ? `${h}:${pad(min)}` : `${h}`;
}

// "Doors at 6 PM" -> { time: "6 PM", startTime: "18:00" }. "3-9 PM" -> "3–9 PM".
function parseTime(text: string) {
  const r = text.match(RANGE_RE);
  if (r) {
    const [, h1, m1, mer1, h2, m2, mer2] = r;
    const a = Number(h1), b = Number(h2), am = Number(m1 || 0), bm = Number(m2 || 0);
    if (a <= 12 && b <= 12) {
      // "11-2 PM" starts in the morning; "3-9 PM" starts in the evening.
      const startPm = mer1 ? isPm(mer1) : isPm(mer2) && !(a > b && a !== 12);
      const endPm = isPm(mer2);
      const startLabel = mer1 && isPm(mer1) !== endPm ? `${clock(a, am)} ${startPm ? 'PM' : 'AM'}` : clock(a, am);
      return { time: `${startLabel}–${clock(b, bm)} ${endPm ? 'PM' : 'AM'}`, startTime: to24(a, am, startPm), endTime: to24(b, bm, endPm) };
    }
  }
  const o = text.match(ONE_RE);
  if (o) {
    const h = Number(o[1]), m = Number(o[2] || 0);
    if (h <= 12) return { time: `${clock(h, m)} ${isPm(o[3]) ? 'PM' : 'AM'}`, startTime: to24(h, m, isPm(o[3])) };
  }
  return {};
}

// The year is not always written. Assume the date falls within a few months after the post.
function inferYear(month: number, postIso: string, written?: string) {
  if (written) return Number(written);
  const post = new Date(postIso);
  const y = post.getUTCFullYear();
  return month < post.getUTCMonth() + 1 - 3 ? y + 1 : y;
}

function findDate(text: string, postIso: string) {
  const m = text.match(DATE_RE);
  if (!m || m.index === undefined) return undefined;
  const month = MONTH[m[1].slice(0, 3).toLowerCase()];
  const day = Number(m[2]);
  if (!month || day < 1 || day > 31) return undefined;
  const year = inferYear(month, postIso, m[4]);
  const start = `${year}-${pad(month)}-${pad(day)}`;
  const endDay = m[3] ? Number(m[3]) : undefined;
  const end = endDay && endDay > day ? `${year}-${pad(month)}-${pad(endDay)}` : undefined;
  const after = text.slice(m.index + m[0].length, m.index + m[0].length + 360);
  // "Open now through Dec. 8": the first date written is the last day, so it runs from the day of the post.
  if (/\b(?:through|thru|until)\s+$/i.test(text.slice(Math.max(0, m.index - 12), m.index)) && !end) {
    const posted = postIso.slice(0, 10);
    if (posted < start) return { start: posted, end: start, after };
  }
  return { start, end, after };
}

const MON_RE = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const WDAY_RE = '(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\\.?,?\\s+)?';
const monthNum = (m: string) => MONTH[m.slice(0, 3).toLowerCase()];
// A day number that is a date, not a year ("2026"), a clock time ("10 AM", "6:30") or the start of a time range ("6-8 PM", "5 to 10 PM").
const DAY = '(\\d{1,2})(?!\\d|\\s*(?::|[-–]|to\\s+\\d|a\\.?m\\b|p\\.?m\\b|am\\b|pm\\b))';
const SEP = '(?:\\s*,\\s*(?:and\\s+)?|\\s+and\\s+)';
const LIST_RE = new RegExp(`\\b(${MON_RE})\\.?\\s+${DAY}((?:${SEP}(?:(?:${MON_RE})\\.?\\s+)?\\d{1,2}(?!\\d|\\s*(?::|[-–]|to\\s+\\d|a\\.?m\\b|p\\.?m\\b|am\\b|pm\\b)))+)`, 'i');
const UNTIL_RE = new RegExp(`\\b(?:through|thru|until|to)\\s+${WDAY_RE}(${MON_RE})\\.?\\s+(\\d{1,2})(?!\\d)(?:,?\\s+(20\\d\\d))?`, 'i');
const key = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

// "Dec. 4, 11 and 18" or "Nov 28, Dec 5, 12, and 19": separate days, in order. Needs three or more, or two that are not back to back.
function findDateList(text: string, start: string) {
  const m = text.match(LIST_RE);
  if (!m) return undefined;
  let month = monthNum(m[1]), year = Number(start.slice(0, 4));
  if (month < Number(start.slice(5, 7))) year += 1;
  const out = [key(year, month, Number(m[2]))];
  for (const part of m[3].split(/\s*,\s*(?:and\s+)?|\s+and\s+/).filter(Boolean)) {
    const pm = part.match(new RegExp(`^(?:(${MON_RE})\\.?\\s+)?(\\d{1,2})$`, 'i'));
    if (!pm) return undefined;
    if (pm[1]) { const nm = monthNum(pm[1]); if (nm < month) year += 1; month = nm; }
    const k = key(year, month, Number(pm[2]));
    if (k <= out[out.length - 1]) return undefined;
    out.push(k);
  }
  return out;
}

// Lines that start with a weekday and a date, three or more in order, the first on the start day.
function dateLines(text: string, start: string) {
  const re = new RegExp(`^\\s*(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*\\.?,?\\s+(${MON_RE})\\.?\\s+(\\d{1,2})\\b`, 'gim');
  let year = Number(start.slice(0, 4)), prev = 0;
  const out: string[] = [];
  for (const m of text.matchAll(re)) {
    const mo = monthNum(m[1]); if (prev && mo < prev) year += 1; prev = mo;
    const k = key(year, mo, Number(m[2]));
    if (out.length && k <= out[out.length - 1]) return undefined;
    out.push(k);
  }
  return out.length >= 3 && out[0] === start ? out : undefined;
}

const WEEKDAYS = ['sun', 'mon', 'tues', 'wednes', 'thurs', 'fri', 'satur'];
function weekly(text: string, start: string, end: string) {
  const named = [...new Set([...text.matchAll(/\b(sun|mon|tues|wednes|thurs|fri|satur)days\b/gi)].map((m) => m[1].toLowerCase()))];
  if (named.length !== 1 || WEEKDAYS.indexOf(named[0]) !== new Date(`${start}T12:00:00Z`).getUTCDay()) return undefined;
  const out: string[] = [];
  for (let d = start; d <= end && out.length < 60; d = addDays(d, 7)) out.push(d);
  return out.length > 1 ? out : undefined;
}

// "through Dec. 19", "to Jan. 3", "nightly through Jan 1": the last day, after the start (the next year when the month is earlier).
function findEnd(text: string, start: string) {
  const m = text.match(UNTIL_RE);
  if (!m) return undefined;
  const month = monthNum(m[1]), day = Number(m[2]);
  if (!month || day < 1 || day > 31) return undefined;
  let year = m[3] ? Number(m[3]) : Number(start.slice(0, 4));
  if (!m[3] && month < Number(start.slice(5, 7))) year += 1;
  const end = key(year, month, day);
  return end > start ? end : undefined;
}

// Plain text of the caption: links and handles become words.
const plainText = (md: string) => md.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_#>`]/g, '').replace(/\s+/g, ' ').trim();

export function placeFor(a: Article): Place | undefined {
  const hay = `${a.title} ${a.text}`;
  return PLACES.find((p) => p.match.some((re) => re.test(hay)));
}

export function factsFor(a: Article): Facts {
  const text = `${a.title}. ${plainText(a.text)}`;
  const place = placeFor(a);
  const address = text.match(ADDRESS_RE)?.[0].replace(/[.,]$/, '');
  const base = { place: place ? { slug: place.slug, name: place.name, city: place.city } : undefined, address };

  const guess = findDate(text.slice(0, 700), a.date);
  let found: { start: string; end?: string; after: string } | undefined;
  if (a.eventDate) {
    const start = a.eventDate.slice(0, 10);
    found = { start, end: guess?.start === start ? guess.end : undefined, after: guess?.after ?? text };
  } else if (EVENT_TOPICS.includes(a.category) || (MAYBE_EVENT_TOPICS.includes(a.category) && !a.status)) {
    found = guess;
  }

  if (found) {
    // Running and repeating events: the CMS "Event ends" wins, then a run of dates or a "through" date in the headline, summary or date lines.
    const scope = [a.title, a.summary, ...(a.text.match(/^\s*(?:[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]\uFE0F?).*$/gmu) || [])].join(' \n ');
    const list = findDateList(scope, found.start);
    const mine = list && list[0] === found.start ? list : undefined;
    // Back-to-back days ("Dec. 5 and 6") are a plain range; anything with gaps is a run of separate days.
    const backToBack = !!mine && mine.every((d, i) => i === 0 || d === addDays(mine[i - 1], 1));
    let dates = mine && !backToBack ? mine : undefined;
    const end = a.eventEnd && a.eventEnd > found.start ? a.eventEnd : mine ? mine[mine.length - 1] : found.end || findEnd(scope, found.start);
    // "Saturdays, Nov. 7 through March 20": one weekday named and the start falls on it, so it happens weekly, not every day.
    if (!dates && end) dates = weekly(scope, found.start, end);
    // A roundup that lists its dates one per line ("Sat, Nov 28, 6 PM: ...", "Fri, Dec 4: ...").
    if (!dates) { const lines = dateLines(a.text, found.start); if (lines && (!end || lines[lines.length - 1] === end)) dates = lines; }
    found = { ...found, end: end || (dates ? dates[dates.length - 1] : undefined) };
    // "on select dates Nov. 28 through Dec. 19": it runs until the end, but not every day, so it stays out of day-by-day windows.
    if (!dates && found.end && /\bselect (?:dates|nights|days|weekends)\b/i.test(scope)) (found as { select?: boolean }).select = true;
    if (dates) (found as { dates?: string[] }).dates = dates;
    // The caption's own clock or calendar line ("🕒 Sat Nov 21, 3 to 4:30 PM") says the time best; then the text after the date.
    const line = (a.text.match(/^\s*[\u{1F550}-\u{1F567}\u{1F5D3}\u{1F4C5}\u{23F0}].*$/mu) || [])[0] || '';
    const fromLine = parseTime(line);
    const t = fromLine.time ? fromLine : parseTime(found.after);
    const price = a.free ? 'Free' : text.match(/\$\d+(?:\.\d{2})?(?!,\d)/)?.[0];
    const last = found.end || found.start;
    const runDates = (found as { dates?: string[] }).dates;
    const select = (found as { select?: boolean }).select;
    const next = runDates ? runDates.find((d) => d >= TODAY) || runDates[runDates.length - 1] : undefined;
    return { kind: 'event', start: found.start, end: found.end, ...(runDates ? { dates: runDates, next } : {}), ...(select ? { select } : {}), ...t, price, upcoming: last >= TODAY, ...base };
  }
  if (a.status === 'coming-soon' || (a.status !== 'closing' && a.status !== 'changing' && COMING_RE.test(a.title)) || (a.status === 'building' && a.category !== 'Development')) return { kind: 'coming', upcoming: false, ...base };
  if (a.status === 'opening') return { kind: 'opening', upcoming: false, ...base };
  return { kind: 'news', upcoming: false, ...base };
}
