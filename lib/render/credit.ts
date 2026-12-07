import { handleName } from '../content';

// The photo credit under a story photo. Sam, 2026-12-06: never a long link as the credit.
// A photo from Instagram says "Instagram" and links to the account; a photo from a website says the
// organization's name and links to the source. Named credits ("Experience Fayetteville") stay as they are.
// Render only: the stored credits are left alone (live stories are never rewritten).
type Src = { name: string; url?: string };
export type Credit = { label: string; url?: string };

// Names for credited sites that are not in a story's sources list.
const SITE_NAMES: Record<string, string> = {
  'nwadaily.com': 'NWA Daily', 'rockdocumented.com': 'Rock Documented', 'creativetalentbooking.com': 'Creative Talent Booking',
  'menucounty.com': 'Menu County', 'consequence.net': 'Consequence', 'weraddicted.com': 'We’re Addicted', 'onlyinark.com': 'Only in Ark',
  'batchcity.com': 'Batch City', 'thetexpats.com': 'The Texpats', 'press.wbd.com': 'Warner Bros. Discovery', 'opry.com': 'Opry',
};
const DOMAIN = /\b((?:[\w-]+\.)+(?:com|org|net|co|us|edu|gov|bar|events|art))\b/i;
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
const isIg = (u?: string) => !!u && /(^|\.)instagram\.com$/.test(host(u));
const igHandle = (u?: string) => (isIg(u) ? new URL(u!).pathname.split('/').filter(Boolean)[0]?.toLowerCase() : undefined);
const nameOf = (s: Src) => s.name.replace(/\s+on Instagram$/i, '').trim();
const looksLikeHandle = (s: string) => /^@?[a-z0-9._]+$/.test(s) && !DOMAIN.test(s);

export function creditLink(raw: string, sources: Src[]): Credit | undefined {
  const c = raw.trim();
  if (!c) return undefined;
  const site = (d: string): Credit => {
    const h = d.toLowerCase().replace(/^www\./, '');
    const s = sources.find((x) => x.url && (host(x.url) === h || host(x.url).endsWith('.' + h)));
    if (s) return { label: nameOf(s), url: s.url };
    return { label: SITE_NAMES[h] || handleName(h.split('.')[0]) || h, url: `https://${h}` };
  };
  // a bare Instagram account (with or without @)
  if (looksLikeHandle(c)) {
    const h = c.replace(/^@/, '').toLowerCase();
    const s = sources.find((x) => igHandle(x.url) === h);
    return { label: 'Instagram', url: s?.url || `https://www.instagram.com/${h}/` };
  }
  const d = (c.match(DOMAIN) || [])[1];
  if (d) {
    // "Name (site.com)", "Name via site.com", "Name (via Site.com)": keep the name when there is a real one
    const before = c.slice(0, c.toLowerCase().indexOf(d.toLowerCase())).replace(/\(?\s*(via)?\s*$/i, '').replace(/[\s(,]+$/, '').trim();
    const link = site(d), by = (c.match(/photo by ([^)]+)/i) || [])[1];
    if (by) link.label += `, photo by ${by.trim()}`;
    if (!before || looksLikeHandle(before)) return link;
    return { label: before, url: link.url };
  }
  // a named credit: trim it to the organization ("Image via X. Photo: Y" -> X, "poster via ozarkmusichall" -> Ozark Music Hall)
  const compact = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, '');
  const bySrc = (t: string) => { const k = compact(t); return k ? sources.find((x) => compact(nameOf(x)) === k || (x.url && compact(host(x.url)).startsWith(k)) || igHandle(x.url) === t.toLowerCase()) : undefined; };
  let n = c.replace(/^(event\s+)?(art|image|images|photo|photos)\s*(via\b|:)\s*/i, '').split(/\.\s|;\s/)[0].replace(/\s*\([^)]*\)/g, '').trim();
  const via = (n.match(/\bvia\s+(.+)$/i) || [])[1]?.trim();
  if (looksLikeHandle(n)) return creditLink(n, sources);
  if (via) { const s = bySrc(via); n = s ? nameOf(s) : looksLikeHandle(via) ? handleName(via) || via : via; }
  const named = bySrc(n) || sources.find((x) => x.url && compact(nameOf(x)).includes(compact(n)) && compact(n).length > 4);
  // a sentence pasted in as a credit: fall back to the source's name
  if (n.length > 40) { const s = named || sources.find((x) => x.url); if (s) return { label: nameOf(s), url: s.url }; }
  return { label: n, url: (named || sources.find((x) => x.url))?.url }; // no named match: the story's first source, as before
}
