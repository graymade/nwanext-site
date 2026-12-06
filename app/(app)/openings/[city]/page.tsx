import Html from '@/components/Html';
import JsonLd from '@/components/JsonLd';
import { getCities } from '@/lib/content';
import { breadcrumbLd, itemListLd, pageMeta } from '@/lib/seo';
import { hubTowns, openingsFor, openingsTitle } from '@/lib/hubs';
import * as H from '@/lib/render/hubs';

export const dynamicParams = false;
// Featured towns in Benton and Washington counties. A town with no openings yet is noindex, out of the sitemap and unlinked.
export const generateStaticParams = () => hubTowns().map((c) => ({ city: c.slug }));
const town = (slug: string) => getCities().find((c) => c.slug === slug)!;

export async function generateMetadata({ params }: { params: Promise<{ city: string }> }) {
  const c = town((await params).city);
  const list = openingsFor(c.name);
  return pageMeta({ title: openingsTitle(c.name), description: list.length ? `${list.length} new restaurants, shops and places in ${c.name}, Arkansas, newest first, with the date and address for each and a link to the story.` : `New restaurants and shops in ${c.name}, Arkansas, as they open.`, path: `/openings/${c.slug}/`, noindex: !list.length });
}

export default async function Page({ params }: { params: Promise<{ city: string }> }) {
  const c = town((await params).city);
  const list = openingsFor(c.name);
  return <>{list.length > 0 && <JsonLd data={itemListLd(openingsTitle(c.name), list)} />}<JsonLd data={breadcrumbLd([{ name: 'Home', href: '/' }, { name: 'New spots', href: '/openings/' }, { name: c.name, href: `/openings/${c.slug}/` }])} /><Html html={H.townOpenings(c)} /></>;
}
