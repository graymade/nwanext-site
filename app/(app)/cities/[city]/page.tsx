import Html from '@/components/Html';
import { getCities, getGuides, photo } from '@/lib/content';
import JsonLd from '@/components/JsonLd';
import { breadcrumbLd, pageMeta } from '@/lib/seo';
import { items } from '@/lib/data';
import { eventListLd } from '@/lib/hubs';
import { snapshotWeekend } from '@/lib/render/hubs';
import { inArea } from '@/lib/render/kit';
import * as P from '@/lib/render/pages';
import { getPhotos } from '@/lib/content';

export const dynamicParams = false;
// Every town keeps its address. Towns outside Benton and Washington counties point people to /cities/ (noindex, out of the sitemap).
export const generateStaticParams = () => getCities().map((c) => ({ city: c.slug }));

// A town with no stories yet is noindex and out of the sitemap (AGENTS.md, cities scale).
const hasStories = (name: string) => items().some((i) => i.city === name);

export async function generateMetadata({ params }: { params: Promise<{ city: string }> }) {
  const { city } = await params;
  const c = getCities().find((x) => x.slug === city);
  if (!c) return {};
  if (!inArea(c)) return { ...pageMeta({ title: c.name, description: 'NWA Next covers Benton and Washington counties.', path: '/cities/', noindex: true }) };
  const ph = getPhotos().find((p) => p.city === c.name);
  // A town with its own things-to-do guide leaves that search to the guide; the town page keeps what's new.
  const hasThingsGuide = getGuides().some((g) => g.slug === `things-to-do-${c.slug}`);
  return pageMeta({ title: hasThingsGuide ? `What’s new in ${c.name}, AR` : `Things to do and what’s new in ${c.name}, AR`, description: `Events, new restaurants and shops, and what’s changing in ${c.name}, Arkansas. ${c.intro}`, path: `/cities/${c.slug}/`, image: ph ? photo(ph.slug)?.src : undefined, noindex: !hasStories(c.name) });
}

export default async function Page({ params }: { params: Promise<{ city: string }> }) {
  const { city } = await params;
  const c = getCities().find((x) => x.slug === city)!;
  if (!inArea(c)) return <><meta httpEquiv="refresh" content="0; url=/cities/" /><Html html={P.outOfArea(c)} /></>;
  // ItemList for the snapshot's "This weekend" rows (the same events the page shows).
  const wk = hasStories(c.name) ? snapshotWeekend(c) : [];
  return <>{wk.length > 0 && <JsonLd data={eventListLd(`Things to do in ${c.name} this weekend`, wk)} />}<JsonLd data={breadcrumbLd([{ name: 'Home', href: '/' }, { name: 'Towns', href: '/cities/' }, { name: c.name, href: `/cities/${c.slug}/` }])} /><Html html={P.town(c)} /></>;
}
