// Watches live stories for changes on Instagram, so a corrected or removed post gets corrected on the site too.
// Re-reads each candidate post's public embed (no login, no token), compares the caption with the one we last saw,
// and marks a story pending when the caption changed or the post is gone. The hourly loop (Website/IG_SYNC_LOOP.md)
// then adds a dated "Updated" note to the story and acknowledges it here.
//
// Candidates: stories synced from Instagram whose event is today or later, or that were posted in the last 21 days,
// and that haven't been replaced. Each run reads at most --limit posts, about a second apart: never-read posts first,
// then events in the next week not read for two hours, then the rest by oldest read.
//
// State lives in .ig-state.json (gitignored, this machine only), so scans never dirty the repo. The first time a post
// is read, its caption becomes the baseline and nothing is flagged.
//
// Run from _Pocket:
//   node scripts/check-updates.mjs --scan [--limit 12] [code...]   read a batch (or just these posts), print what changed
//   node scripts/check-updates.mjs --list                print pending changes with old and new captions
//   node scripts/check-updates.mjs --ack <code> [...]    accept the current caption as the new baseline, clear pending
//   node scripts/check-updates.mjs --related <file>      other stories that mention what this story is about
//   node scripts/check-updates.mjs --status              counts only
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import matter from 'gray-matter';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARTICLES = path.join(ROOT, 'content/articles');
const STATE = process.env.IG_STATE_FILE || path.join(ROOT, '.ig-state.json');
const CLI = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
const DAY = 86400000;
const REMOVED_READS = 2; // a post must read as removed this many times, an hour or more apart, before it's flagged

const load = () => { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch { return { posts: {} }; } };
const save = (s) => fs.writeFileSync(STATE, JSON.stringify(s, null, 1) + '\n');
const today = () => new Date(Date.now() - 6 * 3600000).toISOString().slice(0, 10); // Central time, near enough for dates
// Compare words only, so spacing, entities and link markup never count as a change.
// The embed sometimes appends a "View all N comments" link; it's not caption, so it never counts.
const COMMENTS = /\s*view all\s*[\d,.]*\s*comments?\s*$/i;
export const fingerprint = (t) => (t || '').replace(COMMENTS, '').toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const codeOf = (u) => (String(u || '').match(/\/(?:p|reel)\/([\w-]+)/) || [])[1];

// Stories worth watching: synced from Instagram, not replaced, event still ahead or posted recently.
export function candidates() {
  const t = today(), since = new Date(Date.now() - 21 * DAY).toISOString();
  return fs.readdirSync(ARTICLES).filter((f) => f.endsWith('.md')).flatMap((f) => {
    const d = matter(fs.readFileSync(path.join(ARTICLES, f), 'utf8')).data;
    if (d.replaced_by) return [];
    const ev = d.event_date ? String(d.event_date).slice(0, 10) : '';
    const posted = new Date(d.date || 0).toISOString();
    if (!(ev && ev >= t) && posted < since) return [];
    return [d.instagram, d.instagram_also].map(codeOf).filter(Boolean).map((code) => ({ code, file: f, event: ev, title: d.title }));
  });
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ' };
const unescape = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m);

// One post's caption from its public embed. { status: 'ok', caption } | { status: 'removed' } | { status: 'unknown', why }
export async function readPost(code) {
  let html;
  try {
    const r = await fetch(`https://www.instagram.com/p/${code}/embed/captioned/`, { headers: { 'user-agent': 'Mozilla/5.0' }, redirect: 'follow', signal: AbortSignal.timeout(8000) });
    if (!r.ok) return { status: 'unknown', why: `HTTP ${r.status}` };
    html = await r.text();
  } catch (e) { return { status: 'unknown', why: String(e.message || e) }; }
  const m = html.match(/<div class="Caption">([\s\S]*?)<\/div>/);
  if (m) {
    const caption = unescape(m[1].replace(/<a class="CaptionUsername"[\s\S]*?<\/a>/, '').replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, '')).replace(/\n{3,}/g, '\n\n').trim().replace(COMMENTS, '');
    return { status: 'ok', caption };
  }
  // Some live posts won't embed and show the same "may have been removed" notice, so the post page decides.
  const page = await readPage(code);
  if (page.status === 'ok') return page;
  // Removed only when both say so: the embed's deleted-post notice and a post page with no post on it.
  if (/may have been removed/i.test(html) && !/class="EmbeddedMedia/.test(html) && page.status === 'empty') return { status: 'removed' };
  return { status: 'unknown', why: page.why || 'no caption in embed' };
}

// The post page's og:description holds the whole caption: 4 likes, 0 comments - nwa_next on November 18, 2026: "caption".
async function readPage(code) {
  let html;
  try {
    const r = await fetch(`https://www.instagram.com/p/${code}/`, { headers: { 'user-agent': 'Mozilla/5.0' }, redirect: 'follow', signal: AbortSignal.timeout(8000) });
    if (!r.ok) return { status: 'unknown', why: `page HTTP ${r.status}` };
    html = await r.text();
  } catch (e) { return { status: 'unknown', why: String(e.message || e) }; }
  const m = html.match(/<meta property="og:description" content="([^"]*)"/);
  if (!m) return /<title>\s*Instagram\s*</.test(html) ? { status: 'empty' } : { status: 'unknown', why: 'post page changed' };
  const d = unescape(m[1]), q = d.match(/^[\s\S]*? on [A-Z][a-z]+ \d{1,2}, \d{4}: "([\s\S]*)"\.?\s*$/);
  return q ? { status: 'ok', caption: q[1].replace(COMMENTS, '').trim() } : { status: 'unknown', why: 'post page caption format changed' };
}

// Record a caption we already know (the importer calls this for each new post) so the first scan can't miss an edit.
export function remember(code, caption) {
  const s = load();
  if (!s.posts[code]) { s.posts[code] = { caption, checked: new Date().toISOString() }; save(s); }
}

// Read up to `limit` candidates, oldest-checked first. Returns { read, changed: [...], removed: [...], unknown: [...] }.
export async function scan({ limit = 12, gap = 900, only, budget = 30000, log = () => {} } = {}) {
  const started = Date.now();
  const s = load(), list = candidates().filter((c) => !only || only.includes(c.code));
  const seen = new Set();
  // Never-read posts first, then events in the next week not read for two hours, then everything by oldest read.
  const soon = new Date(Date.now() + 7 * DAY).toISOString().slice(0, 10), stale = new Date(Date.now() - 2 * 3600000).toISOString();
  const rank = (c) => { const ck = s.posts[c.code]?.checked; return !ck ? 0 : c.event && c.event <= soon && ck < stale ? 1 : 2; };
  const queue = list.filter((c) => !seen.has(c.code) && seen.add(c.code))
    .sort((a, b) => rank(a) - rank(b) || ((s.posts[a.code]?.checked || '') < (s.posts[b.code]?.checked || '') ? -1 : 1))
    .slice(0, limit);
  const out = { read: 0, changed: [], removed: [], unknown: [] };
  for (const [i, c] of queue.entries()) {
    if (Date.now() - started > budget) { log(`time budget reached after ${out.read}`); break; } // the hourly precheck has 60 s in all
    if (i) await new Promise((r) => setTimeout(r, gap));
    const res = await readPost(c.code), p = (s.posts[c.code] ||= {}), now = new Date().toISOString();
    out.read++;
    if (res.status === 'unknown') { out.unknown.push({ ...c, why: res.why }); log(`? ${c.code} ${res.why}`); continue; }
    if (res.status === 'removed') {
      const last = p.removedAt ? Date.parse(p.removedAt) : 0;
      if (!last || Date.now() - last >= 3600000) { p.removedReads = (p.removedReads || 0) + 1; p.removedAt = now; }
      // Once acknowledged, a removed post stays quiet until it reads normally again.
      if (p.removedReads >= REMOVED_READS && !p.pending && !p.removedAcked) p.pending = 'removed';
      if (p.pending === 'removed') out.removed.push(c);
      p.checked = now; save(s); log(`x ${c.code} reads as removed (${p.removedReads})`); continue;
    }
    p.removedReads = 0; delete p.removedAt; delete p.removedAcked;
    if (p.pending === 'removed') delete p.pending;
    if (p.caption === undefined) { p.caption = res.caption; p.checked = now; save(s); log(`= ${c.code} baseline`); continue; }
    if (fingerprint(p.caption) !== fingerprint(res.caption)) { p.pending = 'changed'; p.newCaption = res.caption; out.changed.push(c); log(`! ${c.code} caption changed`); }
    p.checked = now;
    save(s);
  }
  for (const [code, p] of Object.entries(s.posts)) if (p.pending === 'changed' && !out.changed.some((c) => c.code === code)) out.changed.push({ code, ...list.find((c) => c.code === code) });
  save(s);
  return out;
}

export const pending = () => {
  const s = load(), list = candidates();
  return Object.entries(s.posts).filter(([, p]) => p.pending).map(([code, p]) => ({ code, kind: p.pending, old: p.caption, now: p.newCaption, file: (list.find((c) => c.code === code) || findFile(code))?.file }));
};
const findFile = (code) => { for (const f of fs.readdirSync(ARTICLES)) { const d = matter(fs.readFileSync(path.join(ARTICLES, f), 'utf8')).data; if ([d.instagram, d.instagram_also].map(codeOf).includes(code)) return { file: f }; } };

export function ack(codes) {
  const s = load();
  for (const code of codes) {
    const p = s.posts[code]; if (!p) continue;
    if (p.pending === 'changed' && p.newCaption !== undefined) p.caption = p.newCaption;
    if (p.pending === 'removed') p.removedAcked = true;
    delete p.newCaption; delete p.pending; p.acked = new Date().toISOString();
  }
  save(s);
}

// Other stories that mention the same thing as `file`: for a new post that postpones, cancels or changes something
// older stories already covered. Matches multi-word names from the headline (Lights of the Ozarks Parade) in other
// stories' headlines and text. Agents judge each hit; this only narrows the search.
const JOIN = new Set(['of', 'the', 'and', '&']);
export function related(file) {
  const read = (f) => matter(fs.readFileSync(path.join(ARTICLES, f), 'utf8'));
  const me = read(file).data;
  const words = String(me.title || '').replace(/[.,:;!?()]/g, ' ').split(/\s+/).filter(Boolean);
  const names = [];
  for (let i = 0; i < words.length; i++) {
    if (!/^[A-Z][\w’'-]/.test(words[i])) continue;
    let j = i + 1;
    const cap = (w) => /^[A-Z][\w’'-]/.test(w || '');
    for (;;) {
      if (cap(words[j])) { j++; continue; }
      let k = j; while (JOIN.has(words[k])) k++; // "of the" inside a name, only if a capitalized word follows
      if (k > j && cap(words[k])) { j = k; continue; }
      break;
    }
    if (j - i >= 2) names.push(words.slice(i, j).join(' '));
    i = j - 1;
  }
  const keys = names.filter((n) => !/^(Dec|Nov|Jan|Feb|March|April|May|June|July|Aug|Sept|Oct)\b/.test(n)).map(fingerprint);
  if (!keys.length) return { names, hits: [] };
  const hits = fs.readdirSync(ARTICLES).filter((f) => f.endsWith('.md') && f !== file).flatMap((f) => {
    const { data, content } = read(f), hay = fingerprint(`${data.title}\n${content}`);
    const hit = keys.filter((k) => hay.includes(k));
    return hit.length ? [{ file: f, title: data.title, replaced: !!data.replaced_by, matched: hit }] : [];
  });
  return { names, hits };
}

// Lines in b that aren't in a, and the reverse: enough for an agent to see what moved.
const diff = (a = '', b = '') => { const A = new Set(a.split('\n').map((l) => l.trim()).filter(Boolean)), Bs = new Set(b.split('\n').map((l) => l.trim()).filter(Boolean)); return { added: [...Bs].filter((l) => !A.has(l)), removed: [...A].filter((l) => !Bs.has(l)) }; };

if (CLI) {
  const args = process.argv.slice(2), flag = (n) => args.includes(n);
  if (flag('--scan')) {
    const i = args.indexOf('--limit'), limit = i >= 0 ? +args[i + 1] : 12;
    const only = args.filter((a, n) => !a.startsWith('--') && args[n - 1] !== '--limit');
    const r = await scan({ limit, only: only.length ? only : undefined, log: console.log });
    console.log(`Scanned ${r.read}: ${r.changed.length} changed, ${r.removed.length} removed, ${r.unknown.length} unreadable.`);
  } else if (flag('--list')) {
    const list = pending();
    if (!list.length) console.log('No pending Instagram changes.');
    for (const p of list) {
      console.log(`\n### ${p.kind.toUpperCase()} ${p.code}  ${p.file || '(no story file)'}`);
      if (p.kind === 'changed') { const d = diff(p.old, p.now); console.log('Added lines:'); d.added.forEach((l) => console.log(`+ ${l}`)); console.log('Removed lines:'); d.removed.forEach((l) => console.log(`- ${l}`)); }
      else console.log('The post is gone from Instagram (read as removed at least twice, an hour or more apart).');
    }
  } else if (flag('--ack')) {
    const codes = args.filter((a) => !a.startsWith('--')); ack(codes); console.log(`Acknowledged: ${codes.join(' ') || 'none'}`);
  } else if (flag('--related')) {
    const file = path.basename(args.find((a) => !a.startsWith('--')) || '');
    const { names, hits } = related(file);
    console.log(`Names from the headline: ${names.join(', ') || 'none'}`);
    if (!hits.length) console.log('No other stories mention them.');
    for (const h of hits) console.log(`- ${h.file}${h.replaced ? ' (replaced)' : ''}: ${h.title}`);
  } else if (flag('--status')) {
    const s = load(); console.log(`${candidates().length} candidates, ${Object.keys(s.posts).length} posts known, ${pending().length} pending.`);
  } else console.log('Usage: --scan [--limit n] | --list | --ack <code...> | --related <file> | --status');
}
