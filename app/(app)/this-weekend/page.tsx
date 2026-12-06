import Html from '@/components/Html';
import JsonLd from '@/components/JsonLd';
import { breadcrumbLd, pageMeta } from '@/lib/seo';
import { eventListLd, weekendByTown, weekendEvents, weekendSentence } from '@/lib/hubs';
import * as H from '@/lib/render/hubs';

// One fixed address that rebuilds every day (the site rebuilds daily), so "this weekend" stays right.
const TITLE = 'Things to do in Northwest Arkansas this weekend';

export function generateMetadata() {
  const list = weekendEvents();
  const towns = weekendByTown(list).map((t) => t.name);
  const where = towns.length ? ` Events in ${towns.length > 3 ? `${towns.slice(0, 3).join(', ')} and more` : towns.join(', ').replace(/, ([^,]+)$/, ' and $1')}, with times, places and links.` : ' See what’s coming up next and subscribe to the calendar.';
  return pageMeta({ title: TITLE, description: `${weekendSentence(list.length, 'Northwest Arkansas')}${where} Updated daily.`, path: '/this-weekend/' });
}

export default function Page() {
  return <>{weekendEvents().length > 0 && <JsonLd data={eventListLd(TITLE, weekendEvents())} />}<JsonLd data={breadcrumbLd([{ name: 'Home', href: '/' }, { name: 'What’s on', href: '/events/' }, { name: 'This weekend', href: '/this-weekend/' }])} /><Html html={H.thisWeekend()} /></>;
}
