// The part of the page that is there before any script has run: a button for every door, and what
// each game is for a search engine. Made from the floor plan when the page is built, so a door
// that is opened or shut in the registry is opened or shut here too.
import type { DoorPlan } from '../bothy/plan.ts';

export const HOME = 'https://ha.ggis.xyz';

const escape = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A way in for every door. A shut one is a button, and says so. */
export const waysIn = (doors: readonly DoorPlan[]): string =>
  doors
    .map(({ id, route, short, line, needsDesk }) => {
      const open = route !== null,
        what = `<img src="/src/doors/${id}.webp" alt="" width="132" height="168" /><span><b>${escape(short)}</b> <small>${open ? escape(line) : 'Shut for now'}</small>${needsDesk && open ? ' <em>Needs a computer</em>' : ''}</span>`;
      return open
        ? `<a class="${id}" data-door="${id}" href="${route}">${what}</a>`
        : `<button class="${id} shut" data-door="${id}" type="button">${what}</button>`;
    })
    .join('\n');

/** The site and its games, as schema.org has it. */
export const facts = (doors: readonly DoorPlan[], description: string): string =>
  JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'ha.ggis Hub',
    alternateName: ['ha.ggis', 'ha + ggis = haggis'],
    url: `${HOME}/`,
    description,
    inLanguage: 'en-GB',
    author: { '@type': 'Person', name: 'Michael McMillan' },
    license: 'https://opensource.org/licenses/MIT',
    hasPart: doors
      .filter((d) => d.route !== null)
      .map((d) => ({
        '@type': 'VideoGame',
        name: d.title,
        url: `${HOME}${d.route!}`,
        description: d.about,
        gamePlatform: 'Web browser',
        applicationCategory: 'Game',
        isAccessibleForFree: true,
      })),
  }).replace(/</g, '\\u003c');

/** Fills in the two places index.html keeps for them. */
export function frontPage(html: string, doors: readonly DoorPlan[]): string {
  const description = /<meta name="description" content="([^"]+)"/.exec(html)?.[1];
  if (description === undefined) throw new Error('index.html has no description');
  let page = html;
  for (const [place, what] of [
    ['<!-- the ways in -->', waysIn(doors)],
    [
      '<!-- the facts -->',
      `<script type="application/ld+json">${facts(doors, description)}</script>`,
    ],
  ] as const) {
    if (!page.includes(place)) throw new Error(`index.html has no place for ${place}`);
    page = page.replace(place, () => what);
  }
  return page;
}
