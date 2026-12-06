import Html from '@/components/Html';
import JsonLd from '@/components/JsonLd';
import { getCities } from '@/lib/content';
import { breadcrumbLd, pageMeta } from '@/lib/seo';
import { eventListLd, hubTowns, townWeekendIndexed, weekendEvents, weekendSentence } from '@/lib/hubs';
import * as H from '@/lib/render/hubs';

export const dynamicParams = false;
// Featured towns in Benton and Washington counties only.
export const generateStaticParams = () => hubTowns().map((c) => ({ city: c.slug }));
const town = (slug: string) => getCities().find((c) => c.slug === slug)!;
const title = (name: string) => `Things to do in ${name}, AR this weekend`;

export async function generateMetadata({ params }: { params: Promise<{ city: string }> }) {
  const c = town((await params).city);
  const n = weekendEvents(c.name).length;
  // Noindex when nothing is on and nothing was posted from the town lately (lib/hubs.ts RECENT_DAYS).
  return pageMeta({ title: title(c.name), description: `${weekendSentence(n, c.name)} ${n ? 'Times, places and links for each, updated daily.' : 'Updated daily, with what’s on elsewhere in Northwest Arkansas.'}`, path: `/cities/${c.slug}/this-weekend/`, noindex: !townWeekendIndexed(c.name) });
}

export default async function Page({ params }: { params: Promise<{ city: string }> }) {
  const c = town((await params).city);
  return <>{weekendEvents(c.name).length > 0 && <JsonLd data={eventListLd(title(c.name), weekendEvents(c.name))} />}<JsonLd data={breadcrumbLd([{ name: 'Home', href: '/' }, { name: 'Towns', href: '/cities/' }, { name: c.name, href: `/cities/${c.slug}/` }, { name: 'This weekend', href: `/cities/${c.slug}/this-weekend/` }])} /><Html html={H.townWeekend(c)} /></>;
}
