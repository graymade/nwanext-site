import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { marked } from 'marked';
import { NOW } from './now';

// Content lives in this repo (`content/`), edited in the CMS at /admin. Read-only from here.
const CONTENT = path.join(process.cwd(), 'content');
const C = (...p: string[]) => path.join(CONTENT, ...p);

export type Source = { name: string; url?: string };
export type Article = {
  slug: string;
  title: string;
  date: string;
  city: string;
  category: string;
  status: '' | 'opening' | 'closing' | 'building' | 'changing' | 'coming-soon';
  summary: string;
  eventDate?: string;
  // Last day of a multi-day or running event (CMS "Event ends"). The event counts as upcoming until this day is over.
  eventEnd?: string;
  instagram?: string;
  instagramAlso?: string;
  format: 'post' | 'reel';
  image?: string;
  graphic?: string;
  imageAlt?: string;
  showImage: boolean;
  credits: string[];
  sources: Source[];
  tags: string[];
  featured: boolean;
  free: boolean;
  html: string;
  text: string;
  // Corrections, newest first: shown as "Updated" notes at the top of the story (IG_SYNC_LOOP.md, corrections).
  updates: Update[];
  // When the Instagram post was removed and replaced by a newer story: that story's slug. Kept live, out of lists.
  replacedBy?: string;
  // 'site' when the story was written for the site before any Instagram post (CONTENT_AHEAD_PLAN.md).
  origin?: 'site';
  // The newest update date, or the posted date.
  modified: string;
};
export type Update = { date: string; note: string };

export type City = { slug: string; name: string; county: string; intro: string; lat: number; lon: number; featured: boolean };
export type Guide = {
  slug: string; title: string; summary: string; order: number; html: string; answer?: string; lastChecked?: string; rows: GuideRow[];
  // Place guides (where to eat, things to do): one town, a photo hero with a heading and one line, picks by situation, buckets in order, one row per place, short lists from tags and seasonal links.
  city?: string; intro?: string; heading?: string; heroPhoto?: string; picksTitle?: string;
  groups: GuideGroup[]; places: GuidePlace[]; picks: GuidePick[]; lists: GuideList[]; seeAlso: GuideLink[];
};
// A guide's listing rows (e.g. New Year's Eve by town): rendered as the list and as ItemList data, so the two never drift.
export type GuideRow = { town: string; name: string; venue: string; address?: string; date: string; start?: string; time: string; price?: string; audience?: string; url: string; story?: string };
// A place guide's row: one place in one bucket (group). `kind` is its schema.org type; `coming` places are not open yet and stay out of the search data.
export type GuidePlace = { group: string; name: string; kind?: string; type?: string; area?: string; address?: string; town?: string; why?: string; price?: string; hours?: string; url: string; story?: string; coming?: boolean; tags: string[] };
// A bucket: `short` names it in the jump links, `art` is an illustration in media/guides (no extension), `tint` its band colour (clay, moss, card, ink).
export type GuideGroup = { name: string; short?: string; intro?: string; art?: string; tint?: string; also: GuideAlso[] };
// A secondary place in a bucket ("Also check out"): name linked to its own site, a short tag ("Thai · SE Walton"). Open places only; `kind` is its schema.org type.
export type GuideAlso = { name: string; url: string; tag?: string; address?: string; kind?: string };
// A pick by situation ("Date night"), pointing at a place row by name.
export type GuidePick = { situation: string; name: string; line: string };
// A short list built from the rows that carry a tag (Free, Rainy day), linking to each row on the page.
export type GuideList = { tag: string; title: string; intro?: string; art?: string; tint?: string };
// A related link. `season` (MM-DD..MM-DD, may wrap the new year) shows it only inside that window each year.
export type GuideLink = { href: string; text: string; note?: string; season?: string };
export type ResourceLink = { name: string; url: string; city?: string; note?: string };
export type ResourceGroup = { title: string; blurb: string; links: ResourceLink[] };

export type Site = {
  name: string;
  url: string;
  tagline: string;
  description: string;
  instagram: string;
  instagramHandle: string;
  newsletter: { name: string; pitch: string; provider: string; action: string; emailField: string };
  tips: { action: string; pitch: string };
  analytics?: { googleId?: string };
};

const readJson = <T,>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8')) as T;

export const getSite = (): Site => readJson<Site>(C('site.json'));
// Every city and town in the CMS, north to south. `featured` (default true) puts a city in the scope row
// and the nav; the rest are one tap away in "More towns". NWA_CITIES_FILE swaps the file for testing.
export const getCities = (): City[] =>
  readJson<(Omit<City, 'featured'> & { featured?: boolean })[]>(process.env.NWA_CITIES_FILE || C('cities.json'))
    .map((c) => ({ ...c, featured: c.featured !== false }))
    .sort((a, b) => b.lat - a.lat);
export const getResources = () => readJson<{ intro: string; groups: ResourceGroup[] }>(C('resources.json'));

export const slugify = (s: string) =>
  s.toLowerCase().replace(/&/g, 'and').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const HANDLES = (() => { try { return JSON.parse(fs.readFileSync(C('handles.json'), 'utf8')) as Record<string, string>; } catch { return {}; } })();
// Titles never show an @handle: the mapped name, else the handle without its @ (Sam, 2026-12-06)
export const deHandle = (t: string) => t.replace(/@([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)*)/g, (_, h: string) => HANDLES[h.toLowerCase()] || h);
export const handleName = (h: string): string | undefined => HANDLES[h.replace(/^@/, '').toLowerCase()];
const plain = (md: string) => md.replace(/\[@([^\]]+)\]\([^)]+\)/g, (_, h: string) => HANDLES[h.toLowerCase()] || h).replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_#>`]/g, '').replace(/\s+/g, ' ').trim();
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

// The caption usually opens with the headline. Don't repeat it as the summary.
function cleanSummary(title: string, summary: string, body: string) {
  const t = norm(title);
  const paras = body.split(/\n\s*\n/).map(plain).filter(Boolean);
  const candidates = [plain(summary), ...paras];
  for (const c of candidates) {
    let rest = c;
    if (norm(c).startsWith(t.slice(0, Math.max(12, Math.floor(t.length * 0.8))))) {
      const m = c.match(/^.+?[.!?](\s+|$)(?=[A-Z“"]|$)/);
      rest = m ? c.slice(m[0].length).trim() : '';
    }
    if (rest.length > 30) return rest.length > 200 ? rest.slice(0, rest.lastIndexOf(' ', 200)).replace(/[,;:]$/, '') + '…' : rest;
  }
  return '';
}

// Captions open with the headline. On the site the headline is the h1, so drop that first sentence from the body.
function dropLeadSentence(title: string, md: string) {
  const t = norm(title);
  const [first, ...rest] = md.split(/\n\s*\n/);
  if (!first || !norm(plain(first)).startsWith(t.slice(0, Math.max(12, Math.floor(t.length * 0.8))))) return md;
  const m = first.match(/^.+?[.!?](\s+|$)(?=[A-Z“"\[]|$)/s);
  const remainder = m ? first.slice(m[0].length).trim() : '';
  return [remainder, ...rest].filter(Boolean).join('\n\n');
}

// Bare domains in captions ("Details: gusanos.pizza/menu") become links.
function linkify(md: string) {
  return md.replace(/(^|[\s:])((?:[a-z0-9-]+\.)+(?:com|org|net|pizza|gov|edu|us|co|io|art|events|coffee)(?:\/[^\s)\]]*)?)(?=[\s.,;]|$)/gim, (m, pre, url) => `${pre}[${url}](https://${url.replace(/[.,;]$/, '')})`);
}

export type StoryLite = Pick<Article, 'slug' | 'title' | 'city' | 'category' | 'status' | 'date' | 'summary' | 'free' | 'eventDate'> & { image?: string; credit?: string };
export const lite = (a: Article): StoryLite => ({
  slug: a.slug, title: a.title, city: a.city, category: a.category, status: a.status, date: a.date, summary: a.summary, free: a.free, eventDate: a.eventDate,
  image: a.showImage ? a.image : undefined, credit: a.showImage ? shortCredit(a.credits) : undefined,
});

// "Photo: Kathy Tran / The Momentary. Logo: The Momentary." -> "Kathy Tran / The Momentary"
export function shortCredit(credits: string[]) {
  const c = credits.find((x) => !/^logo/i.test(x)) || credits[0];
  if (!c) return undefined;
  return c.replace(/^(Photos?|Images?|Artwork|Poster|Photo and logo|Photo\/video)\s*:\s*/i, '').replace(/^Photo by\s*/i, '').replace(/\.\s*Logo:.*$/i, '').replace(/[.]$/, '').trim();
}

export type Photo = { slug: string; src: string; width: number; height: number; city: string; caption: string; author: string; license: string; license_url: string; source: string; title: string };
export const getPhotos = (): Photo[] => readJson<Photo[]>(C('photos.json'));
export const photo = (slug: string) => getPhotos().find((p) => p.slug === slug);
export const photoCredit = (p: Photo) => `${p.author}, ${p.license}`;

let cache: Article[] | null = null;
export function getArticles(): Article[] {
  if (cache && process.env.NODE_ENV === 'production') return cache;
  const dir = C('articles');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md'));
  const seen = new Set<string>();
  const list = files.map((f) => {
    const { data, content } = matter(fs.readFileSync(path.join(dir, f), 'utf8'));
    let slug = f.replace(/\.md$/, '').replace(/^\d{4}-\d{2}-\d{2}-/, '');
    if (seen.has(slug)) slug = f.replace(/\.md$/, '');
    seen.add(slug);
    const text = content.trim();
    const bodyMd = linkify(dropLeadSentence(String(data.title || ''), text));
    const hay = `${data.title} ${text}`.toLowerCase();
    const updates: Update[] = (Array.isArray(data.updates) ? data.updates : [])
      .filter((u: any) => u && u.date && u.note)
      .map((u: any) => ({ date: String(u.date instanceof Date ? u.date.toISOString().slice(0, 10) : u.date).slice(0, 10), note: String(u.note).trim() }))
      .sort((a: Update, b: Update) => (a.date < b.date ? 1 : -1));
    return {
      slug,
      title: String(data.title || 'Untitled'),
      date: new Date(data.date || Date.now()).toISOString(),
      city: String(data.city || 'Northwest Arkansas'),
      category: String(data.category || 'News'),
      status: (data.status || '') as Article['status'],
      summary: cleanSummary(String(data.title || ''), String(data.summary || ''), text),
      eventDate: data.event_date ? String(data.event_date) : undefined,
      eventEnd: data.event_end ? String(data.event_end instanceof Date ? data.event_end.toISOString() : data.event_end).slice(0, 10) : undefined,
      instagram: data.instagram || undefined,
      instagramAlso: data.instagram_also || undefined,
      format: data.format === 'reel' ? 'reel' : 'post',
      image: data.image || undefined,
      graphic: data.graphic || undefined,
      imageAlt: data.image_alt || '',
      // Sam, 2026-11-01: sourced images show with a small credit unless hidden in the CMS.
      showImage: data.show_image !== false && !!data.image,
      credits: Array.isArray(data.credits) ? data.credits : [],
      sources: Array.isArray(data.sources) ? data.sources : [],
      tags: Array.isArray(data.tags) ? data.tags : [],
      featured: data.featured === true,
      free: data.free === true || /\bfree\b/.test(hay),
      html: marked.parse(bodyMd, { async: false }) as string,
      text,
      updates,
      replacedBy: data.replaced_by ? String(data.replaced_by) : undefined,
      origin: data.origin === 'site' ? 'site' : undefined,
      modified: updates[0] ? new Date(`${updates[0].date}T12:00:00-06:00`).toISOString() : new Date(data.date || Date.now()).toISOString(),
    } satisfies Article;
  });
  // replaced_by only counts when it names a real story; otherwise the story would vanish from lists with nothing to point to.
  const slugs = new Set(list.map((a) => a.slug));
  for (const a of list) if (a.replacedBy && (!slugs.has(a.replacedBy) || a.replacedBy === a.slug)) { console.warn(`replaced_by "${a.replacedBy}" on ${a.slug} names no story; ignored`); a.replacedBy = undefined; }
  // Stories dated after "now" are left out, so NWA_NOW previews the site as it was on that day.
  const visible = list.filter((a) => new Date(a.date) <= NOW);
  visible.sort((a, b) => (a.date < b.date ? 1 : -1));
  cache = visible;
  return visible;
}

// Site-first event listings (origin: site with an event date) are added in batches that share one posted time.
// They stay on every events page, calendar and town page, but stay out of the feed and "latest" lists so a batch never pushes out news.
export const isSiteListing = (a: Pick<Article, 'origin' | 'eventDate'>) => a.origin === 'site' && !!a.eventDate;

export const getArticle = (slug: string) => getArticles().find((a) => a.slug === slug);

export function getLead(articles = getArticles()) {
  return articles.find((a) => a.featured) || articles[0];
}

export function getGuides(): Guide[] {
  const dir = C('guides');
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => {
      const { data, content } = matter(fs.readFileSync(path.join(dir, f), 'utf8'));
      return {
        slug: f.replace(/\.md$/, ''),
        title: String(data.title),
        summary: String(data.summary || ''),
        order: Number(data.order || 99),
        html: marked.parse(content, { async: false }) as string,
        answer: data.answer ? String(data.answer).trim() : undefined,
        lastChecked: data.last_checked ? String(data.last_checked instanceof Date ? data.last_checked.toISOString() : data.last_checked).slice(0, 10) : undefined,
        rows: (Array.isArray(data.rows) ? data.rows : [])
          .filter((r: any) => r && r.name && r.town && r.url && r.date)
          .map((r: any) => ({ ...r, date: String(r.date instanceof Date ? r.date.toISOString() : r.date).slice(0, 10), start: r.start ? String(r.start) : undefined })) as GuideRow[],
        city: data.city ? String(data.city) : undefined,
        intro: data.intro ? String(data.intro).trim() : undefined,
        heading: data.heading ? String(data.heading).trim() : undefined,
        heroPhoto: data.hero_photo ? String(data.hero_photo) : undefined,
        picksTitle: data.picks_title ? String(data.picks_title) : undefined,
        groups: (Array.isArray(data.groups) ? data.groups : []).filter((x: any) => x && x.name).map((x: any) => ({ name: String(x.name), short: x.short ? String(x.short) : undefined, intro: x.intro || x.note ? String(x.intro || x.note) : undefined, art: x.art ? String(x.art) : undefined, tint: x.tint ? String(x.tint) : undefined, also: (Array.isArray(x.also) ? x.also : []).filter((a: any) => a && a.name && a.url).map((a: any) => ({ name: String(a.name), url: String(a.url), tag: a.tag ? String(a.tag) : undefined, address: a.address ? String(a.address) : undefined, kind: a.kind ? String(a.kind) : undefined })) })),
        places: (Array.isArray(data.places) ? data.places : [])
          .filter((r: any) => r && r.name && r.group && r.url)
          .map((r: any) => ({ ...r, coming: !!r.coming, tags: Array.isArray(r.tags) ? r.tags.map(String) : [] })) as GuidePlace[],
        picks: (Array.isArray(data.picks) ? data.picks : []).filter((x: any) => x && x.situation && x.name).map((x: any) => ({ situation: String(x.situation), name: String(x.name), line: String(x.line || '') })),
        // `lists` (older guides kept tag lists under `picks`, with a `note`).
        lists: [...(Array.isArray(data.lists) ? data.lists : []), ...(Array.isArray(data.picks) ? data.picks : []).filter((x: any) => x && x.tag)].filter((x: any) => x && x.tag && x.title).map((x: any) => ({ tag: String(x.tag), title: String(x.title), intro: x.intro || x.note ? String(x.intro || x.note) : undefined, art: x.art ? String(x.art) : undefined, tint: x.tint ? String(x.tint) : undefined })),
        seeAlso: (Array.isArray(data.see_also) ? data.see_also : []).filter((x: any) => x && x.href && x.text) as GuideLink[],
      };
    })
    .sort((a, b) => a.order - b.order);
}

export const STATUS_WORDS = ['opening', 'closing', 'building', 'changing'] as const;

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) {
  return new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/Chicago', ...opts });
}

export function citySlug(name: string) {
  return getCities().find((c) => c.name === name)?.slug;
}

export const absoluteUrl = (p: string) => new URL(p, getSite().url).toString();

// What client components get for each story: the lite shape plus the photo's real size.
import media from './media.json';
export type MediaInfo = { w: number; h: number; widths: number[] };
export const mediaInfo = (src?: string) => (src ? (media as Record<string, MediaInfo>)[src] : undefined);
export type Story = StoryLite & { w?: number; h?: number };
export const story = (a: Article): Story => {
  const s = lite(a);
  const m = mediaInfo(s.image);
  return m ? { ...s, w: m.w, h: m.h } : s;
};
