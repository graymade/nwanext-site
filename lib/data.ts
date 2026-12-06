// Every list the pages need, in one place. Server only (reads content through lib/content).
import { getArticles, getCities, getGuides, story, type Article, type Story } from './content';
import { factsFor, type Facts } from './facts';
import { PLACES, TOPICS, topicByName } from './taxonomy';
import { TODAY, addDays } from './now';

// What list components get for each story: the lite shape, the photo's size and its key facts.
export type Item = Story & { href: string; facts: Facts };
export const item = (a: Article): Item => ({ ...story(a), href: `/news/${a.slug}/`, facts: factsFor(a) });

// Duplicate guard: two event stories on the same day in the same town with near-identical headlines are one event.
// The newest stays in lists; the older one keeps its URL. The fix that sticks is `replaced_by` on the older story (IG_SYNC_LOOP.md 4b).
// The town and the day's own words ("New Year's Eve", "downtown") say nothing about which event it is: two NYE parties in Bentonville are not one event.
const STOP = new Set(['the', 'a', 'an', 'in', 'on', 'at', 'to', 'of', 'and', 'its', 'for', 'with', 'returns', 'return', 'hosts', 'host', 'holds', 'comes', 'brings', 'dec', 'nov', 'oct', 'sept', 'jan', 'new', 'year', 'years', 'eve', 'downtown']);
const words = (t: string, town = '') => { const T = new Set(town.toLowerCase().split(/\s+/)); return new Set(t.toLowerCase().replace(/['’]s\b/g, '').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w) && !T.has(w) && !/^\d+$/.test(w))); };
export function sameEvent(a: Item, b: Item) {
  if (a.facts.kind !== 'event' || b.facts.kind !== 'event' || a.city !== b.city || a.facts.start !== b.facts.start) return false;
  const x = words(a.title, a.city), y = words(b.title, b.city), both = [...x].filter((w) => y.has(w)).length;
  if (!x.size || !y.size) return false;
  return both / Math.min(x.size, y.size) >= 0.6;
}
export function dropDuplicates(list: Item[]) {
  const kept: Item[] = [], dupes: [Item, Item][] = [];
  for (const i of list) { const twin = kept.find((k) => sameEvent(k, i)); if (twin) dupes.push([i, twin]); else kept.push(i); }
  return { kept, dupes };
}
let warned = false;
// Stories replaced by a newer post (and duplicates the guard finds) stay reachable at their URL but leave every list, calendar and count.
export const items = () => {
  const { kept, dupes } = dropDuplicates(getArticles().filter((a) => !a.replacedBy).map(item));
  if (dupes.length && !warned) { warned = true; for (const [d, k] of dupes) console.warn(`Duplicate event hidden from lists: ${d.slug} (same day, town and headline as ${k.slug}). Set replaced_by: ${k.slug} on it.`); }
  return kept;
};
export const hiddenDuplicates = () => new Set(dropDuplicates(getArticles().filter((a) => !a.replacedBy).map(item)).dupes.map(([d]) => d.slug));
const byStart = (a: Item, b: Item) => (a.facts.start! < b.facts.start! ? -1 : a.facts.start! > b.facts.start! ? 1 : (a.facts.startTime || '') < (b.facts.startTime || '') ? -1 : 1);

// Events that have not ended, soonest first. A multi-day event counts from today while it runs.
export const upcoming = (list = items()) =>
  list.filter((i) => i.facts.kind === 'event' && i.facts.upcoming).sort((a, b) => { const x = `${showDay(a)}${a.facts.startTime || ''}`, y = `${showDay(b)}${b.facts.startTime || ''}`; return x < y ? -1 : x > y ? 1 : 0; });
// Events that are over, most recent first.
export const pastEvents = (list = items()) => list.filter((i) => i.facts.kind === 'event' && !i.facts.upcoming).sort((a, b) => -byStart(a, b));
export const openings = (list = items()) => list.filter((i) => i.facts.kind === 'opening');
// The place an announcement names: the headline up to "is coming", "plans", "brings" and so on.
export const placeOf = (title: string) =>
  title.replace(/[’‘]/g, "'").split(/\s+(?:is |are )?(?:coming|plans?|brings|could|is building|is proposed|soda and)\b/i)[0].replace(/'s$/i, '').trim().toLowerCase();
// Announced, then a later story in the same town leads with the same place (it opened, reopened or is hosting events): no longer coming.
export const hasOpened = (c: { title: string; city: string; date: string }, list: { title: string; city: string; date: string; coming: boolean }[]) => {
  const name = placeOf(c.title);
  return name.length >= 4 && list.some((o) => !o.coming && o.city === c.city && o.date > c.date && o.title.replace(/[’‘]/g, "'").toLowerCase().startsWith(name));
};
export const comingSoon = (list = items()) => {
  const flat = list.map((i) => ({ title: i.title, city: i.city, date: i.date, coming: i.facts.kind === 'coming' }));
  return list.filter((i) => i.facts.kind === 'coming' && !hasOpened(i, flat));
};

// The first day on or after `from` that an event happens: the next date of a run ("Fridays, Dec. 4, 11 and 18"),
// or `from` itself for a running event that started earlier.
export const dayFrom = (i: Item, from: string) =>
  i.facts.dates ? i.facts.dates.find((d) => d >= from) || i.facts.dates[i.facts.dates.length - 1]
  : i.facts.select ? (i.facts.start! >= from ? i.facts.start! : i.facts.end!) // unstated dates: only the first and last are known
  : i.facts.start! < from && i.facts.end ? from : i.facts.start!;
// The day an event shows under in a calendar: its start, the next date of a run, or today if it started already and still runs.
export const showDay = (i: Item) => dayFrom(i, TODAY);

// Upcoming events grouped by day: [{ day: '2026-09-25', items: [...] }].
export function byDay(list: Item[]) {
  const map = new Map<string, Item[]>();
  for (const i of list) {
    const d = showDay(i);
    map.set(d, [...(map.get(d) || []), i]);
  }
  return [...map.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, items]) => ({ day, items }));
}

// This Friday to Sunday in Central time. Monday to Thursday look ahead to the coming weekend;
// on Saturday it is Saturday and Sunday, on Sunday just Sunday.
export function weekendOf(day: string) {
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay(); // 0 Sun .. 6 Sat
  if (dow === 0) return { from: day, to: day };
  if (dow === 6) return { from: day, to: addDays(day, 1) };
  const fri = addDays(day, 5 - dow);
  return { from: fri, to: addDays(fri, 2) };
}
export const weekend = () => weekendOf(TODAY);
// Does the event happen between from and to? A run of dates counts only on its own days.
export const inRange = (i: Item, from: string, to: string) =>
  i.facts.dates ? i.facts.dates.some((d) => d >= from && d <= to)
  : i.facts.select ? [i.facts.start!, i.facts.end!].some((d) => d >= from && d <= to) // unstated dates: only the first and last day are known
  : i.facts.start! <= to && (i.facts.end || i.facts.start!) >= from;

export function cityStats() {
  const list = items();
  // Benton and Washington counties only (Sam, 2026-11-21); cities.json keeps every town for the sync.
  return getCities().filter((c) => /Benton|Washington/.test(c.county)).map((c) => {
    const mine = list.filter((i) => i.city === c.name);
    return { ...c, href: `/cities/${c.slug}/`, count: mine.length, upcoming: upcoming(mine).length, latest: mine[0] };
  });
}

export function topicStats() {
  const list = items();
  return TOPICS.map((t) => ({ ...t, count: list.filter((i) => i.category === t.name).length }));
}

export const itemsForPlace = (slug: string) => items().filter((i) => i.facts.place?.slug === slug);

// Places with two or more stories get their own page.
export function placeStats() {
  const list = items();
  return PLACES.map((p) => {
    const mine = list.filter((i) => i.facts.place?.slug === p.slug);
    return { ...p, match: undefined, href: `/places/${p.slug}/`, count: mine.length, upcoming: upcoming(mine).length };
  }).filter((p) => p.count >= 2);
}

// Up to n related stories: same place, then same city, then same topic. Upcoming events first.
export function related(a: Item, n = 3) {
  const others = items().filter((x) => x.slug !== a.slug);
  const score = (x: Item) =>
    (a.facts.place && x.facts.place?.slug === a.facts.place.slug ? 4 : 0) + (x.city === a.city ? 2 : 0) + (x.category === a.category ? 1 : 0) + (x.facts.upcoming ? 0.5 : 0);
  return others.map((x) => ({ x, s: score(x) })).filter((r) => r.s >= 1).sort((p, q) => q.s - p.s).slice(0, n).map((r) => r.x);
}

// The next older story, wrapping around to the newest.
export function nextStory(slug: string) {
  const list = items();
  const i = list.findIndex((x) => x.slug === slug);
  return list[(i + 1) % list.length];
}

export const cityHref = (name: string) => {
  const c = getCities().find((x) => x.name === name);
  return c ? `/cities/${c.slug}/` : undefined;
};
export const topicHref = (name: string) => topicByName(name)?.href;

// The search index: every story, place, city, topic and guide. Small enough to load whole.
export type SearchEntry = { t: string; u: string; k: 'story' | 'place' | 'city' | 'topic' | 'guide'; s?: string; m?: string; d?: string; img?: string };
export function searchEntries(): SearchEntry[] {
  const list = items();
  return [
    ...list.map((i) => ({
      t: i.title,
      u: i.href,
      k: 'story' as const,
      s: i.summary,
      m: [i.city, i.category, i.facts.place?.name, i.free ? 'Free' : '', i.facts.kind === 'opening' ? 'Opening new restaurant shop' : '', i.facts.kind === 'event' ? 'Event things to do' : ''].filter(Boolean).join(' · '),
      d: i.facts.start || i.date.slice(0, 10),
      img: i.image,
    })),
    ...placeStats().map((p) => ({ t: p.name, u: p.href, k: 'place' as const, s: p.blurb, m: `${p.city} · ${p.count} stories` })),
    ...cityStats().map((c) => ({ t: c.name, u: c.href, k: 'city' as const, s: c.intro, m: `${c.county} · ${c.count} stories` })),
    ...topicStats().filter((t) => t.count).map((t) => ({ t: t.h1, u: t.href, k: 'topic' as const, s: t.blurb, m: `${t.count} stories` })),
    ...getGuides().map((g) => ({ t: g.title, u: `/guides/${g.slug}/`, k: 'guide' as const, s: g.summary })),
    { t: 'Things to do this weekend', u: '/this-weekend/', k: 'guide' as const, s: 'Everything on across Northwest Arkansas this weekend, town by town.' },
    ...getCities().filter((c) => c.featured && /Benton|Washington/.test(c.county)).flatMap((c) => [
      { t: `${c.name} this weekend`, u: `/cities/${c.slug}/this-weekend/`, k: 'guide' as const, s: `Things to do in ${c.name} this weekend.` },
      ...(openings(list).some((i) => i.city === c.name) ? [{ t: `New in ${c.name}`, u: `/openings/${c.slug}/`, k: 'guide' as const, s: `New restaurants and openings in ${c.name}, newest first.` }] : []),
    ]),
    { t: 'Free things to do', u: '/guides/free-things-to-do/', k: 'guide' as const, s: 'Free outings and events we have covered.' },
    { t: 'Events calendar', u: '/calendar/', k: 'guide' as const, s: 'Every event by month. Subscribe in Apple, Google or Outlook.' },
  ];
}
