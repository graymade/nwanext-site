// Event dates, calendar links and directions. Client-safe (no fs), so client components can use it too.
import type { Facts } from './facts';

const TZ = 'America/Chicago';
const at = (key: string) => new Date(`${key}T12:00:00Z`);
const fmt = (key: string, opts: Intl.DateTimeFormatOptions) => at(key).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts });

// Parts for a date block: { weekday: "Fri", day: "25", month: "Sep" }.
export const dateParts = (key: string) => ({
  weekday: fmt(key, { weekday: 'short' }),
  day: fmt(key, { day: 'numeric' }),
  month: fmt(key, { month: 'short' }),
});

// "Friday, September 25"
export const dayHeading = (key: string) => fmt(key, { weekday: 'long', month: 'long', day: 'numeric' });

const md = (key: string) => fmt(key, { month: 'short', day: 'numeric' });
// A run of separate days: "Dec 6, 13 and 20", "Nov 28, Dec 4, 5, 10 and 12", "Saturdays, Nov 7 to Mar 20".
export function runLabel(dates: string[]) {
  const first = dates[0], last = dates[dates.length - 1];
  if (dates.length > 5 && new Set(dates.map((d) => at(d).getUTCDay())).size === 1) return `${fmt(first, { weekday: 'long' })}s, ${md(first)} to ${md(last)}`;
  if (dates.length > 6) return `${dates.length} dates, ${md(first)} to ${md(last)}`;
  const parts = dates.map((d, i) => (i && d.slice(0, 7) === dates[i - 1].slice(0, 7) ? fmt(d, { day: 'numeric' }) : md(d)));
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
}
// The single day a calendar link or Event schema uses: a run's next date, otherwise the start.
export const occurrence = (f: Pick<Facts, 'start' | 'dates' | 'next'>) => (f.dates ? f.next || f.start : f.start);

// "Sep 16–19", "Fri, Sep 25", "Sep 29", "Dec 6, 13 and 20", "Nov 28–Dec 19, select dates"
export function eventDateLabel(f: Pick<Facts, 'start' | 'end' | 'dates' | 'select'>, withWeekday = true) {
  if (!f.start) return '';
  if (f.dates) return runLabel(f.dates);
  if (f.end) {
    const sameMonth = f.start.slice(0, 7) === f.end.slice(0, 7);
    return `${fmt(f.start, { month: 'short', day: 'numeric' })}–${sameMonth ? fmt(f.end, { day: 'numeric' }) : fmt(f.end, { month: 'short', day: 'numeric' })}${f.select ? ', select dates' : ''}`;
  }
  return fmt(f.start, withWeekday ? { weekday: 'short', month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric' });
}

// "Tuesday, September 29, 7 PM"
export const whenLong = (f: Facts) => (f.start ? `${f.end || f.dates ? eventDateLabel(f) : fmt(f.start, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}${f.time ? `, ${f.time}` : ''}` : '');

const compact = (key: string, time?: string) => `${key.replace(/-/g, '')}${time ? `T${time.replace(':', '')}00` : ''}`;

// Google Calendar link. Without a time it is an all-day event.
export function googleCalendarUrl(title: string, f: Facts, details: string, location: string) {
  if (!f.start) return '';
  // A run of separate days adds its next date only; a span adds the whole span.
  const start = occurrence(f)!, end = f.dates ? undefined : f.end;
  let dates: string;
  if (f.startTime && !end) {
    const endTime = f.endTime || `${String(Math.min(23, Number(f.startTime.slice(0, 2)) + 2)).padStart(2, '0')}:${f.startTime.slice(3)}`;
    dates = `${compact(start, f.startTime)}/${compact(start, endTime)}`;
  } else {
    const endKey = new Date(at(end || start).getTime() + 86400000).toISOString().slice(0, 10);
    dates = `${compact(start)}/${compact(endKey)}`;
  }
  const q = new URLSearchParams({ action: 'TEMPLATE', text: title, dates, ctz: TZ, details, location });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

// Opens the place in the visitor's maps app or Google Maps.
export function directionsUrl(f: Facts, city: string) {
  const where = f.address ? `${f.address}, ${city}, AR` : f.place ? `${f.place.name}, ${f.place.city}, AR` : '';
  return where ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where)}` : '';
}

// Directions to a guide place: name plus a street address when there is one (a house number), else name plus town.
// Intersections and trail descriptions ("North of NW A St") make bad map pins, so they fall back to the name.
export function placeDirectionsUrl(name: string, address: string | undefined, city: string) {
  const q = address && /\d+\s+\S/.test(address) ? `${name}, ${address}, ${city}, AR` : `${name}, ${city}, AR`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

// "Fermentation Hall at the Momentary, Bentonville" style line for lists.
export const whereLine = (f: Facts, city: string) => (f.place ? `${f.place.name}, ${f.place.city}` : city);
