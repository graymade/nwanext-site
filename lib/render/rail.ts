// A long page with a sticky right rail (desktop) and a Sections button (phones and tablets).
// The rail holds "On this page" (scrollspy marks the current section), Back to top and a few helpful links.
// Used by the place guides; any long page can wrap its sections in it (the holiday hub next).
// Without JS everything is plain anchors: site.js only adds the scrollspy, smooth scrolling, focus and the button's timing.
import { B, esc } from './kit';

export type RailSection = { id: string; label: string };
export type RailLink = { href: string; text: string; note?: string };

const toc = (sections: RailSection[]) => `<ol class="toc">${sections.map((s) => `<li><a href="#${esc(s.id)}">${esc(s.label)}</a></li>`).join('')}</ol>`;

// `main` is the page's sections, each a <section id> whose first heading is its title. `top` is the id to go back to (the hero).
export function railPage({ main, sections, links = [], extra = '', top = 'top' }: { main: string; sections: RailSection[]; links?: RailLink[]; extra?: string; top?: string }) {
  const more = links.length ? `<h2>More for your plans</h2><ul class="rlinks">${links.map((l) => `<li><a href="${esc(l.href)}">${esc(l.text)}</a>${l.note ? `<span>${esc(l.note)}</span>` : ''}</li>`).join('')}</ul>` : '';
  return `<div class="prl" data-rail>
<div class="prlm">${main}</div>
<aside class="prla" aria-label="On this page"><div class="prlin">
<h2>On this page</h2>${toc(sections)}<a class="totop" href="#${esc(top)}">Back to top</a>
${more}${extra}
</div></aside>
${B('Sections', { cls: 'ink prlbtn', attrs: 'popovertarget="prl-pop"' })}
<div class="prlpop" id="prl-pop" popover aria-label="Sections"><h2>On this page</h2>${toc(sections)}<a class="totop" href="#${esc(top)}">Back to top</a></div>
</div>`;
}
