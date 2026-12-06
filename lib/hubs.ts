// Data for the hub pages that answer town and time questions: this weekend (all of NWA and per town),
// the holiday hub, openings by town and the answer block on city pages. Server only.
// Page bodies (lib/render/hubs.ts) and metadata and JSON-LD (app/**/page.tsx) both read from here,
// so the answer sentence, the list and the structured data always agree.
import { absoluteUrl, getCities, type City } from './content';
import { items, openings, upcoming, inRange, weekendOf, type Item } from './data';
import { eventLd } from './seo';
import { TODAY, addDays } from './now';

const inArea = (c: City) => /Benton|Washington/.test(c.county);
// Featured towns in Benton and Washington counties get their own weekend and openings pages.
export const hubTowns = () => getCities().filter((c) => c.featured && inArea(c));
export const isHubTown = (name: string) => hubTowns().some((c) => c.name === name);
const cityByName = (name: string) => getCities().find((c) => c.name === name);

const fmt = (key: string, o: Intl.DateTimeFormatOptions) => new Date(`${key}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
// "Dec 12 to 14", "Dec 31 to Jan 2", or one day: "Dec 6".
export function rangeLabel(from: string, to: string) {
  if (from === to) return fmt(from, { month: 'short', day: 'numeric' });
  return `${fmt(from, { month: 'short', day: 'numeric' })} to ${from.slice(5, 7) === to.slice(5, 7) ? fmt(to, { day: 'numeric' }) : fmt(to, { month: 'short', day: 'numeric' })}`;
}
// "December 5, 2026"
export const longDate = (key: string) => fmt(key, { month: 'long', day: 'numeric', year: 'numeric' });
export const things = (n: number) => `${n} ${n === 1 ? 'thing' : 'things'} to do`;

// ---------------------------------------------------------------- this weekend
// Friday to Sunday in Central time. Monday to Thursday look ahead to the coming weekend; on Saturday and Sunday it is the rest of it.
export const weekendWindow = () => weekendOf(TODAY);
// The day an event shows under on a weekend page: its start, or the first day of the window if it started earlier and still runs.
export const dayIn = (i: Item, from: string) => (i.facts.start! < from ? from : i.facts.start!);

export function weekendEvents(city?: string) {
  const { from, to } = weekendWindow();
  return upcoming(items())
    .filter((i) => inRange(i, from, to) && (!city || i.city === city))
    .sort((a, b) => (dayIn(a, from) < dayIn(b, from) ? -1 : dayIn(a, from) > dayIn(b, from) ? 1 : (a.facts.startTime || '') < (b.facts.startTime || '') ? -1 : 1));
}

// Towns with events this weekend, the most events first (ties north to south).
export function weekendByTown(list = weekendEvents()) {
  const order = getCities().map((c) => c.name);
  const names = [...new Set(list.map((i) => i.city))];
  return names
    .map((name) => ({ name, slug: cityByName(name)?.slug || '', items: list.filter((i) => i.city === name) }))
    .sort((a, b) => b.items.length - a.items.length || order.indexOf(a.name) - order.indexOf(b.name));
}

// Where a town heading links: its own weekend page, else its city page.
export const townWeekendHref = (name: string) => {
  const c = cityByName(name);
  if (!c || !inArea(c)) return undefined;
  return isHubTown(name) ? `/cities/${c.slug}/this-weekend/` : `/cities/${c.slug}/`;
};

// A town's weekend page is noindex when nothing is on that weekend and nothing was posted from the town in the last 30 days.
export const RECENT_DAYS = 30;
export const recentStories = (city: string) => items().filter((i) => i.city === city && i.date.slice(0, 10) >= addDays(TODAY, -RECENT_DAYS));
export const townWeekendIndexed = (city: string) => weekendEvents(city).length > 0 || recentStories(city).length > 0;

export function weekendSentence(n: number, where: string) {
  const { from, to } = weekendWindow();
  return n ? `${things(n)} in ${where} this weekend, ${rangeLabel(from, to)}.` : `Nothing is posted for ${where} this weekend, ${rangeLabel(from, to)}, yet.`;
}

// ItemList whose items are the events themselves (Event schema, as on each story).
const evLd = (i: Item) => {
  const { '@context': _ctx, ...rest } = eventLd({ ...i, showImage: !!i.image }, i.facts)!;
  return rest;
};
export const eventListLd = (name: string, list: Item[]) => ({
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  name,
  numberOfItems: list.length,
  itemListElement: list.slice(0, 50).map((i, n) => ({ '@type': 'ListItem', position: n + 1, item: evLd(i) })),
});

// ---------------------------------------------------------------- holiday hub (same URL every year)
// The season runs Nov 1 to Jan 6. From January to June the page still shows the season just past; from July it turns to the coming one.
export function holidaySeason(day = TODAY) {
  const y = Number(day.slice(0, 4)), m = Number(day.slice(5, 7));
  const year = m <= 6 ? y - 1 : y;
  return { year, from: `${year}-11-01`, to: `${year + 1}-01-06` };
}
// Matched on the headline only, with whole words, so "self-pour" or "lights" in a caption don't count.
const HOLIDAY_RE =
  /\b(christmas|xmas|holiday|holidays|holidaze|santa|jingle|tree lighting|nutcracker|grinch|hanukkah|menorah|kwanzaa|la posada|gingerbread|hot cocoa|cocoa crawl|carriage rides?|candy cane|winterfest|winter wonderland|winter (?:holiday )?(?:arts? |makers |holiday )?market|smells like snow|lights of the ozarks|giving machine|festival of trees|reindeer|pajama train|polar express|nativity|carols?|caroling|frozen movie)\b/i;
const seasonDay = (i: Item) => (i.facts.kind === 'event' ? i.facts.start! : i.date.slice(0, 10));
const inSeason = (i: Item, s: { from: string; to: string }) => seasonDay(i) >= s.from && seasonDay(i) <= s.to;
const holidayIn = (s: { from: string; to: string }) => items().filter((i) => i.facts.kind !== 'coming' && HOLIDAY_RE.test(i.title) && inSeason(i, s));

export function holidayHub() {
  const season = holidaySeason();
  const list = holidayIn(season);
  // Before this season's first story lands, show last season's, clearly labelled.
  const last = list.length ? [] : holidayIn(holidaySeason(`${season.year - 1}-12-01`));
  const shown = list.length ? list : last;
  const up = upcoming(shown);
  const past = shown.filter((i) => i.facts.kind === 'event' && !i.facts.upcoming).sort((a, b) => (a.facts.start! < b.facts.start! ? 1 : -1));
  const other = shown.filter((i) => i.facts.kind !== 'event');
  return { season, current: list.length > 0, showingLast: !list.length && last.length > 0, up, past, other, all: [...up, ...other, ...past], indexed: shown.length > 0 };
}
export const holidayTitle = (year: number) => `Christmas lights and holiday events in Northwest Arkansas ${year}`;
export const HOLIDAY_PATH = '/guides/holidays-nwa/';

// ---------------------------------------------------------------- openings by town
export const openingsFor = (city: string) => openings(items()).filter((i) => i.city === city).sort((a, b) => (a.date < b.date ? 1 : -1));
export const openingsTitle = (town: string) => `New restaurants and openings in ${town}, AR`;

// ---------------------------------------------------------------- answer block on city pages
// Two plain sentences and up to three questions, built from the stories. Every clause is optional, so a town with no openings
// never says "0 openings". The FAQPage JSON-LD uses the same text as the page.
export type QA = { q: string; html: string };
export function cityAnswer(c: City) {
  const mine = items().filter((i) => i.city === c.name);
  const year = TODAY.slice(0, 4);
  const thisYear = mine.filter((i) => i.date.startsWith(year));
  const op = openingsFor(c.name);
  const opYear = op.filter((i) => i.date.startsWith(year));
  const next = upcoming(mine)[0];
  const hub = isHubTown(c.name);
  const wk = weekendEvents(c.name);
  const { from, to } = weekendWindow();
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const link = (href: string, t: string) => `<a href="${href}">${esc(t)}</a>`;
  const posted = (i: Item) => fmt(i.date.slice(0, 10), { month: 'short', day: 'numeric' });
  const nextWhen = (i: Item) => (i.facts.start! < TODAY && i.facts.end ? `now through ${fmt(i.facts.end, { month: 'short', day: 'numeric' })}` : fmt(i.facts.start!, { weekday: 'long', month: 'short', day: 'numeric' }));
  const list3 = (xs: string[]) => (xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  const short = (t: string) => (t.length > 80 ? t.slice(0, t.lastIndexOf(' ', 80)).replace(/[,;:]$/, '') + '…' : t);

  const n = thisYear.length || mine.length;
  const s1 = `NWA Next has posted ${n} ${n === 1 ? 'story' : 'stories'} from ${c.name}${thisYear.length ? ` so far in ${year}` : ''}${opYear.length ? `, including ${opYear.length} new ${opYear.length === 1 ? 'opening' : 'openings'}` : ''}.`;
  const s2 = next ? `Next on the calendar, ${nextWhen(next)}: ${short(next.title)}.` : `Nothing in ${c.name} is on the calendar right now. We add events as soon as we confirm them.`;
  const s2html = next ? `Next on the calendar, ${nextWhen(next)}: ${link(next.href, short(next.title))}.` : esc(s2);

  const qa: QA[] = [];
  const latest = mine[0];
  if (latest) {
    const ops = op.slice(0, 3);
    qa.push({
      q: `What’s new in ${c.name}?`,
      html: `The latest story from ${esc(c.name)} is ${link(latest.href, short(latest.title))} (${posted(latest)}).${ops.length ? ` Recent openings include ${list3(ops.map((i) => link(i.href, short(i.title))))}.` : ''}`,
    });
  }
  const wkHref = hub ? `/cities/${c.slug}/this-weekend/` : '/this-weekend/';
  const range = rangeLabel(from, to);
  qa.push({
    q: `What’s on in ${c.name} this weekend?`,
    html: wk.length
      ? `${things(wk.length)} in ${esc(c.name)} this weekend, ${range}, including ${list3(wk.slice(0, 2).map((i) => link(i.href, short(i.title))))}. ${link(wkHref, hub ? `See all ${wk.length} on the ${c.name} weekend page` : 'See everything on across Northwest Arkansas this weekend')}.`
      : `Nothing is posted for ${esc(c.name)} this weekend, ${range}, yet. ${link('/this-weekend/', 'See what’s on across Northwest Arkansas this weekend')}.`,
  });
  if (op.length) {
    const opHref = hub ? `/openings/${c.slug}/` : '/openings/';
    qa.push({
      q: `Where are the newest openings in ${c.name}?`,
      html: `${list3(op.slice(0, 3).map((i) => `${link(i.href, short(i.title))}${i.facts.address ? ` (${esc(i.facts.address)})` : ''}`))}. ${link(opHref, hub ? `Every new opening in ${c.name}` : 'Every new opening across Northwest Arkansas')}.`,
    });
  }
  return { s1, s2, s2html, qa, indexed: mine.length > 0 };
}

export const faqLd = (qa: QA[]) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  // Google allows links in answer text; make them absolute.
  mainEntity: qa.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.html.replace(/href="\//g, `href="${absoluteUrl('/')}`) } })),
});
