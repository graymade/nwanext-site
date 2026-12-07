// Hub page bodies: this weekend (all of NWA and per town), the holiday hub and openings by town.
// The lists come from lib/hubs.ts (the same lists the metadata and JSON-LD use); these only turn them into the site's blocks.
import type { City } from '../content';
import type { Item } from '../data';
import { TODAY } from '../now';
import { PLACES } from '../taxonomy';
import { B, all, comingSoon, dayFromV, esc, openings, showDay, upcoming, type V } from './kit';
import { agendaRows, newsItem, pghead, secHead, spotCard, subButtons } from './blocks';
import { addDays } from '../now';
import { shell } from './shell';
import {
  HOLIDAY_PATH, holidayHub, hubTowns, isHubTown, longDate, openingsFor, rangeLabel, things,
  townWeekendHref, townWeekendIndexed, weekendByTown, weekendEvents, weekendSentence, weekendWindow,
} from '../hubs';

const byslug = () => new Map(all().map((v) => [v.slug, v]));
const views = (list: Item[]) => { const m = byslug(); return list.map((i) => m.get(i.slug)!).filter(Boolean); };
const updated = () => `<span class="small">Updated <time datetime="${TODAY}">${longDate(TODAY)}</time></span>`;
// On a weekend page an event that started earlier and still runs shows under the first day of the weekend.
const weekendDay = (from: string) => (v: V) => dayFromV(v, from);

// Links between the hub pages, so each one leads to the others.
function planLinks(skip: string) {
  const hol = holidayHub();
  const links: [string, string][] = [
    ['/this-weekend/', 'This weekend in NWA'],
    ...hubTowns().filter((c) => townWeekendIndexed(c.name)).map((c) => [`/cities/${c.slug}/this-weekend/`, `${c.name} this weekend`] as [string, string]),
    ['/events/', 'Everything coming up'],
    ['/calendar/', 'Events calendar'],
    ['/guides/free-things-to-do/', 'Free things to do'],
    ...(hol.indexed ? [[HOLIDAY_PATH, `Holiday events ${hol.season.year}`] as [string, string]] : []),
  ];
  return `<p class="chips">${links.filter(([h]) => h !== skip).map(([h, t]) => `<a href="${h}">${esc(t)}</a>`).join('')}</p>`;
}
const nextUp = (n = 6) => upcoming().filter((v) => v.date > weekendWindow().to).slice(0, n);

// ---------------------------------------------------------------- /this-weekend/
export function thisWeekend() {
  const list = weekendEvents();
  const { from, to } = weekendWindow();
  const groups = weekendByTown(list);
  const later = list.length ? [] : nextUp();
  return shell({ cur: '/events/', body: `${pghead('Things to do this weekend', `${esc(weekendSentence(list.length, 'Northwest Arkansas'))}<br>${updated()}`)}
${groups.length > 1 ? `<section class="wrap rv jump"><p class="chips" aria-label="Jump to a town">${groups.map((g) => `<a href="#${g.slug || 'town'}">${esc(g.name)} · ${g.items.length}</a>`).join('')}</p></section>` : ''}
${groups.map((g) => { const href = townWeekendHref(g.name);
  return `<section class="sec wrap rv tight" id="${g.slug || 'town'}">${secHead(g.name, href ? [href, 'Town page'] : undefined)}<div class="agenda solo">${agendaRows(views(g.items), weekendDay(from))}</div></section>`; }).join('')}
${list.length ? '' : `<section class="sec wrap rv tight"><p class="nothing">We add events as soon as we confirm them. ${B('Tell us about one', { cls: 'line sm', attrs: 'data-open="tip" data-kind="event"' })}</p></section>
${later.length ? `<section class="sec wrap rv tight">${secHead('Coming up after that', ['/events/', 'All events'])}<div class="agenda solo">${agendaRows(later)}</div></section>` : ''}`}
<section class="sec wrap rv tight">${secHead('Plan further ahead')}${planLinks('/this-weekend/')}<div class="subp"><h3>Every event, in your calendar</h3><p>Subscribe once and new events show up on their own.</p>${subButtons()}</div></section>` });
}

// ---------------------------------------------------------------- /cities/<town>/this-weekend/
export function townWeekend(c: City) {
  const list = weekendEvents(c.name);
  const { from, to } = weekendWindow();
  const rest = weekendEvents().filter((i) => i.city !== c.name);
  const later = upcoming().filter((v) => v.city === c.name && v.date > to).slice(0, 4);
  const places = PLACES.filter((p) => p.city === c.name && all().filter((v) => v.a && p.match.some((re) => re.test(`${v.a.title} ${v.a.text}`))).length >= 2);
  const ops = openingsFor(c.name);
  const about: [string, string][] = [
    [`/cities/${c.slug}/`, `Everything in ${c.name}`],
    ...(ops.length ? [[`/openings/${c.slug}/`, `New in ${c.name}`] as [string, string]] : []),
    ...places.map((p) => [`/places/${p.slug}/`, p.name] as [string, string]),
    [`/calendar/`, 'Events calendar'],
  ];
  return shell({ cur: '/cities/', body: `${pghead(`${c.name} this weekend`, `${esc(weekendSentence(list.length, c.name))}<br>${updated()}`)}
${list.length ? `<section class="sec wrap rv tight"><div class="agenda solo">${agendaRows(views(list), weekendDay(from))}</div></section>` : `<section class="sec wrap rv tight"><p class="nothing">We add events as soon as we confirm them. ${B('Tell us about one', { cls: 'line sm', attrs: 'data-open="tip" data-kind="event"' })}</p></section>`}
${later.length ? `<section class="sec wrap rv tight">${secHead(`Later in ${c.name}`, ['/events/', 'All events'])}<div class="agenda solo">${agendaRows(later)}</div></section>` : ''}
${rest.length ? `<section class="sec wrap rv tight">${secHead('Elsewhere in NWA this weekend', ['/this-weekend/', `All ${rest.length + list.length}`])}<p class="lede">${esc(`${things(rest.length)} in other towns, ${rangeLabel(from, to)}.`)}</p></section>` : ''}
<section class="sec wrap rv tight">${secHead(`More in ${c.name}`)}<p class="chips">${about.map(([h, t]) => `<a href="${h}">${esc(t)}</a>`).join('')}</p></section>
<section class="sec wrap rv tight">${secHead('Plan further ahead')}${planLinks(`/cities/${c.slug}/this-weekend/`)}</section>` });
}

// ---------------------------------------------------------------- holiday hub
const byTown = (list: V[]) => { const names = [...new Set(list.map((v) => v.city))]; return names.map((n) => ({ name: n, list: list.filter((v) => v.city === n) })).sort((a, b) => b.list.length - a.list.length); };
export function holidays() {
  const h = holidayHub();
  const y = h.season.year;
  // Coming up: by the day each shows under (today for one already running), then by start time.
  const key = (v: V) => `${showDay(v)}${v.startRaw.slice(8)}`;
  const up = views(h.up).sort((a, b) => (key(a) < key(b) ? -1 : 1)), past = views(h.past), other = views(h.other);
  const n = up.length;
  // One short factual line, no prose.
  const lede = h.current
    ? n ? `${n} still to come, soonest first, by town.${past.length ? ` ${past.length} earlier this season.` : ''}` : `${past.length + other.length} from this season, by town.`
    : h.showingLast ? `We add ${y} events as they’re announced. Below: last season.` : `Nothing posted for ${y} yet. We add events as they’re announced.`;
  // One h2 per town. Coming up lists days as h3 (as on /this-weekend/); earlier ones are cards with the story's own date.
  const earlier = h.showingLast ? 'Last season in' : 'Earlier in';
  const note = '<p class="small">Some of these run for weeks or repeat; open the story for every date.</p>';
  const townSecs = (list: V[], upcomingList: boolean) => byTown(list).map((g, i) => `<section class="sec wrap rv tight">${upcomingList ? `${secHead(g.name)}<div class="agenda solo">${agendaRows(g.list)}</div>` : `${secHead(`${earlier} ${g.name}`)}${i === 0 ? note : ''}<div class="spots">${g.list.map((v) => spotCard(v, '30vw', '', '')).join('')}</div>`}</section>`).join('');
  return shell({ cur: '/guides/', body: `${pghead(`Christmas in NWA ${y}`, `${esc(lede.trim())}<br>${updated()}`)}
${n ? townSecs(up, true) : ''}
${other.length ? `<section class="sec wrap rv">${secHead(h.showingLast ? 'Last season’s shops and pop-ups' : 'Holiday shops and pop-ups')}<div class="spots">${other.map((v) => spotCard(v, '30vw', '', h.showingLast ? '' : 'New spot')).join('')}</div></section>` : ''}
${past.length ? townSecs(past, false) : ''}
${!h.indexed ? `<section class="sec wrap rv tight"><p class="nothing">Know about a parade, market or lights display? ${B('Send a tip', { cls: 'clay sm', attrs: 'data-open="tip" data-kind="event"' })}</p></section>` : ''}
<section class="sec wrap rv tight">${secHead('Plan further ahead')}${planLinks(HOLIDAY_PATH)}</section>` });
}

// ---------------------------------------------------------------- /openings/<town>/
export function townOpenings(c: City) {
  const list = views(openingsFor(c.name));
  const meta = (v: V) => `Posted ${v.posted}${v.address ? ` · ${esc(v.address)}` : ''}`;
  const others = hubTowns().filter((x) => x.slug !== c.slug && openingsFor(x.name).length);
  return shell({ cur: '/openings/', body: `${pghead(`New in ${c.name}`, `${list.length ? `${list.length} ${list.length === 1 ? 'opening' : 'openings'}, newest first.` : `No openings posted from ${esc(c.name)} yet.`}<br>${updated()}`)}
<section class="wrap newsgrid rv">${list.map((v, i) => newsItem(v, i === 0, meta(v))).join('')}${list.length ? '' : `<p class="nothing">We add new spots as soon as we confirm them. ${B('Tell us about one', { cls: 'line sm', attrs: 'data-open="tip" data-kind="opening"' })}</p>`}</section>
${comingSoonBlock(comingSoon().filter((v) => v.city === c.name), `Coming soon to ${c.name}`)}
<section class="sec wrap rv tight">${secHead('More new spots', ['/openings/', 'All of NWA'])}<p class="chips">${others.map((x) => `<a href="/openings/${x.slug}/">${esc(x.name)}</a>`).join('')}<a href="/cities/${c.slug}/">Everything in ${esc(c.name)}</a>${hubTowns().some((x) => x.slug === c.slug) ? `<a href="/cities/${c.slug}/this-weekend/">${esc(c.name)} this weekend</a>` : ''}</p></section>` });
}

// ---------------------------------------------------------------- coming soon (announced, not open yet)
// Newest first, announcements from the last 180 days only, so a place that has since opened doesn't linger. Short list, no prose.
export const COMING_DAYS = 180;
export const recentComing = (list: V[]) => list.filter((v) => v.postedIso.slice(0, 10) >= addDays(TODAY, -COMING_DAYS)).sort((a, b) => (a.postedIso < b.postedIso ? 1 : -1));
export function comingSoonBlock(list: V[], h = 'Coming soon', withTown = false, n = 6) {
  const shown = recentComing(list).slice(0, n);
  return shown.length ? `<section class="sec wrap rv tight">${secHead(h)}<div class="around">${shown.map((v) => `<a href="${v.href}"><h3>${esc(v.title)}</h3><span>${withTown ? esc(v.city) : v.posted}</span></a>`).join('')}</div></section>` : '';
}

// ---------------------------------------------------------------- town page snapshot
// What's happening, at a glance: this weekend (or what's coming up), new spots that are open, and what's coming soon.
export const SNAP_EVENTS = 4;
export function townSnapshot(c: City) {
  const hub = isHubTown(c.name);
  const { from } = weekendWindow();
  const wk = views(weekendEvents(c.name));
  const next = upcoming().filter((v) => v.city === c.name).slice(0, SNAP_EVENTS);
  const sp = openings().filter((v) => v.city === c.name);
  const events = wk.length
    ? `<section class="sec wrap rv">${secHead('This weekend', [hub ? `/cities/${c.slug}/this-weekend/` : '/this-weekend/', hub ? `All ${wk.length} this weekend` : 'All of NWA'])}<div class="agenda solo">${agendaRows(wk.slice(0, SNAP_EVENTS), weekendDay(from))}</div></section>`
    : next.length
      ? `<section class="sec wrap rv">${secHead('Coming up', ['/events/', 'All events'])}<div class="agenda solo">${agendaRows(next)}</div></section>`
      : `<section class="sec wrap rv">${secHead('Coming up')}<p class="nothing">Nothing on the calendar in ${esc(c.name)} yet. We add events as soon as we confirm them. ${B('Tell us about one', { cls: 'line sm', attrs: 'data-open="tip" data-kind="event"' })}</p></section>`;
  const spots = sp.length ? `<section class="sec wrap rv tight">${secHead('New spots', hub ? [`/openings/${c.slug}/`, `All ${sp.length}`] : ['/openings/', 'All of NWA'])}<div class="spots">${sp.slice(0, 3).map((v) => spotCard(v)).join('')}</div></section>` : '';
  return `${events}${spots}${comingSoonBlock(comingSoon().filter((v) => v.city === c.name), 'Coming soon', false, 4)}`;
}
// The events the snapshot shows, for its ItemList (markup matches what's on the page).
export const snapshotWeekend = (c: City) => weekendEvents(c.name).slice(0, SNAP_EVENTS);
