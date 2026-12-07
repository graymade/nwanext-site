// Page metadata and structured data, so every page has a clear title, a canonical URL and the right schema.
import type { Metadata } from 'next';
import { absoluteUrl, getSite, mediaInfo, type Article, type Guide } from './content';
import type { Facts } from './facts';
import type { Item } from './data';

const site = () => getSite();
const ogImage = (src?: string) => (src && mediaInfo(src) ? src : undefined);

// One call per page: title, description, canonical, Open Graph. Thin pages pass noindex.
export function pageMeta({ title, description, path, image, noindex, type = 'website' }: { title: string; description: string; path: string; image?: string; noindex?: boolean; type?: 'website' | 'article' }): Metadata {
  const img = ogImage(image);
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type, title, description, url: path, siteName: site().name, images: img ? [{ url: img, width: 1200 }] : [{ url: '/open-graph-share.png', width: 1200, height: 630, alt: 'NWA Next' }] },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

export type Crumb = { name: string; href: string };
export const breadcrumbLd = (crumbs: Crumb[]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: absoluteUrl(c.href) })),
});

export const orgLd = () => {
  const s = site();
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'NewsMediaOrganization', '@id': `${s.url}/#org`, name: s.name, url: s.url, logo: `${s.url}/brand/nwa-next-avatar.png`, sameAs: [s.instagram], areaServed: 'Northwest Arkansas' },
      {
        '@type': 'WebSite',
        '@id': `${s.url}/#site`,
        name: s.name,
        url: s.url,
        publisher: { '@id': `${s.url}/#org` },
        potentialAction: { '@type': 'SearchAction', target: `${s.url}/search/?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
      },
    ],
  };
};

// Central time offset on that day: -05:00 in summer, -06:00 in winter.
function chicagoOffset(key: string) {
  const name = new Date(`${key}T12:00:00Z`).toLocaleString('en-US', { timeZone: 'America/Chicago', timeZoneName: 'shortOffset' });
  const h = Number(name.match(/GMT([+-]\d+)/)?.[1] ?? -6);
  return `${h < 0 ? '-' : '+'}${String(Math.abs(h)).padStart(2, '0')}:00`;
}
const iso = (key: string, time?: string) => (time ? `${key}T${time}:00${chicagoOffset(key)}` : key);

// A story about an event also gets Event schema, so it can show in Google's event listings.
export function eventLd(a: Pick<Article, 'title' | 'summary' | 'city' | 'image' | 'showImage' | 'slug'>, f: Facts) {
  if (f.kind !== 'event' || !f.start) return undefined;
  const img = a.showImage ? ogImage(a.image) : undefined;
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: a.title,
    description: a.summary || undefined,
    // A run of separate days: the next one (a span would claim every day in between).
    startDate: iso(f.dates ? f.next || f.start : f.start, f.startTime),
    endDate: f.dates ? (f.endTime ? iso(f.next || f.start, f.endTime) : undefined) : f.end ? iso(f.end, f.endTime) : f.endTime ? iso(f.start, f.endTime) : undefined,
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: {
      '@type': 'Place',
      name: f.place?.name || a.city,
      address: { '@type': 'PostalAddress', ...(f.address ? { streetAddress: f.address } : {}), addressLocality: f.place?.city || a.city, addressRegion: 'AR', addressCountry: 'US' },
    },
    isAccessibleForFree: f.price === 'Free' || undefined,
    ...(f.price && f.price !== 'Free' ? { offers: { '@type': 'Offer', price: f.price.replace('$', ''), priceCurrency: 'USD', url: absoluteUrl(`/news/${a.slug}/`) } } : {}),
    ...(img ? { image: [absoluteUrl(img)] } : {}),
    url: absoluteUrl(`/news/${a.slug}/`),
  };
}

export function articleLd(a: Article, f: Facts) {
  const s = site();
  const img = a.showImage ? ogImage(a.image) : undefined;
  return {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: a.title,
    description: a.summary || undefined,
    datePublished: a.date,
    dateModified: a.modified,
    articleSection: a.category,
    ...(img ? { image: [absoluteUrl(img)] } : {}),
    author: { '@id': `${s.url}/#org` },
    publisher: { '@id': `${s.url}/#org` },
    mainEntityOfPage: absoluteUrl(`/news/${a.slug}/`),
    contentLocation: { '@type': 'Place', name: f.place?.name || `${a.city}, Arkansas` },
  };
}

// A list page (events, a city, a topic) as an ordered list of its stories.
export const itemListLd = (name: string, list: Item[]) => ({
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  name,
  itemListElement: list.slice(0, 30).map((i, n) => ({ '@type': 'ListItem', position: n + 1, url: absoluteUrl(i.href), name: i.title })),
});

// A guide's listing rows as an ItemList of Events (the same rows the page shows). Each links to our story when there is one.
// Place guides list the places that are open, each as its own schema.org type, with only the name, the address as printed and the place's own site.
const PLACE_TYPES = new Set(['Restaurant', 'CafeOrCoffeeShop', 'BarOrPub', 'Brewery', 'Bakery', 'IceCreamShop', 'FoodEstablishment', 'Museum', 'Park', 'TouristAttraction', 'Library', 'BookStore', 'SportsActivityLocation', 'LandmarksOrHistoricalBuildings', 'PlaceOfWorship', 'ArtGallery', 'MovieTheater', 'Store', 'BikeStore', 'TouristInformationCenter']);
function placeItemListLd(g: Guide) {
  // Open places in page order: each band's featured places, then its "Also check out" list.
  const seen = new Set<string>();
  const order = [...g.groups.map((x) => x.name), ...g.places.map((p) => p.group)].filter((x, i, a) => a.indexOf(x) === i);
  const open = order.flatMap((name) => [...g.places.filter((p) => p.group === name && !p.coming), ...(g.groups.find((x) => x.name === name)?.also || []).map((a) => ({ ...a, town: undefined as string | undefined, price: undefined as string | undefined }))])
    .filter((p) => !seen.has(p.name) && seen.add(p.name));
  if (!open.length) return undefined;
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: g.title,
    numberOfItems: open.length,
    itemListElement: open.map((p, n) => ({
      '@type': 'ListItem',
      position: n + 1,
      item: {
        '@type': p.kind && PLACE_TYPES.has(p.kind) ? p.kind : 'TouristAttraction',
        name: p.name,
        ...(p.address ? { address: { '@type': 'PostalAddress', streetAddress: p.address, addressLocality: p.town || g.city, addressRegion: 'AR', addressCountry: 'US' } } : {}),
        ...(/^free\b/i.test(p.price || '') ? { isAccessibleForFree: true } : {}),
        url: p.url,
      },
    })),
  };
}

export function guideItemListLd(g: Guide) {
  if (!g.rows.length) return g.places.length ? placeItemListLd(g) : undefined;
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: g.title,
    itemListElement: g.rows.map((r, n) => ({
      '@type': 'ListItem',
      position: n + 1,
      item: {
        '@type': 'Event',
        name: r.name,
        startDate: iso(r.date, r.start),
        eventStatus: 'https://schema.org/EventScheduled',
        eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
        location: { '@type': 'Place', name: r.venue, address: { '@type': 'PostalAddress', ...(r.address ? { streetAddress: r.address } : {}), addressLocality: r.town, addressRegion: 'AR', addressCountry: 'US' } },
        ...(r.price === 'Free' ? { isAccessibleForFree: true } : {}),
        url: r.story ? absoluteUrl(`/news/${r.story}/`) : r.url,
      },
    })),
  };
}
