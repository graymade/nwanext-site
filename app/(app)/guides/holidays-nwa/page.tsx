import Html from '@/components/Html';
import JsonLd from '@/components/JsonLd';
import { breadcrumbLd, itemListLd, pageMeta } from '@/lib/seo';
import { HOLIDAY_PATH, holidayHub, holidayTitle } from '@/lib/hubs';
import * as H from '@/lib/render/hubs';

// Same address every year; the year in the title follows the season (lib/hubs.ts holidaySeason).
export function generateMetadata() {
  const h = holidayHub();
  const n = h.up.length;
  const description = h.current
    ? `${n ? `${n} Christmas and holiday events still to come` : 'Christmas and holiday events'} across Northwest Arkansas in ${h.season.year}: lights, parades, holiday markets and Santa visits in Bentonville, Rogers, Springdale, Fayetteville and more, grouped by town.`
    : `Christmas lights, parades, holiday markets and Santa visits across Northwest Arkansas. We add ${h.season.year} events as they’re announced.`;
  return pageMeta({ title: holidayTitle(h.season.year), description, path: HOLIDAY_PATH, noindex: !h.indexed });
}

export default function Page() {
  const h = holidayHub();
  return <>{h.indexed && <JsonLd data={itemListLd(holidayTitle(h.season.year), h.all)} />}<JsonLd data={breadcrumbLd([{ name: 'Home', href: '/' }, { name: 'Guides', href: '/guides/' }, { name: `Holiday events ${h.season.year}`, href: HOLIDAY_PATH }])} /><Html html={H.holidays()} /></>;
}
