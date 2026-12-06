import { searchEntries } from '@/lib/data';
import { HOLIDAY_PATH, holidayHub } from '@/lib/hubs';

export const dynamic = 'force-static';

// The whole search index as one small JSON file, loaded the first time someone opens search.
export function GET() {
  const h = holidayHub();
  const hol = h.indexed ? [{ t: `Christmas in NWA ${h.season.year}`, u: HOLIDAY_PATH, k: 'guide' as const, s: 'Christmas lights, parades, holiday markets and Santa visits, grouped by town.' }] : [];
  return Response.json([...searchEntries(), ...hol]);
}
