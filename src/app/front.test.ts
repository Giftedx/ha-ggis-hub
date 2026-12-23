import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DOORS, planDoors } from '../bothy/plan.ts';
import { HUB_GAME_REGISTRY } from '../games/registry.ts';
import { facts, frontPage, waysIn } from './front.ts';

const SHUT = planDoors(
  HUB_GAME_REGISTRY.map((g) =>
    g.id === 'just-five-more-minutes'
      ? { ...g, status: 'coming-soon' as const, launch: { kind: 'none' as const } }
      : g
  )
);

describe('the page before any script runs', () => {
  const page = frontPage(readFileSync('index.html', 'utf8'), DOORS);

  it('links every open door, and says what is behind it', () => {
    for (const d of DOORS) {
      expect(page, d.id).toContain(`data-door="${d.id}" href="${d.route!}"`);
      expect(page, d.id).toContain(d.line);
    }
    expect(page).not.toContain('<!-- the');
  });

  it('gives a shut door a button instead, and no address', () => {
    const html = waysIn(SHUT);
    expect(html).toMatch(/<button class="just-five-more-minutes shut"[^>]*>.*Shut for now/);
    expect(html).not.toContain('/just-five-more-minutes/"');
    expect(facts(SHUT, 'x')).not.toContain('Just Five More Minutes');
  });

  it('says which game a phone cannot play', () => {
    expect(page.match(/Needs a computer/g)).toHaveLength(1);
  });

  it('tells a search engine about every game', () => {
    const { hasPart, description } = JSON.parse(/ld\+json">(.+?)<\/script>/s.exec(page)![1]!) as {
      hasPart: { name: string; url: string }[];
      description: string;
    };
    expect(hasPart.map((g) => g.name)).toEqual(DOORS.map((d) => d.title));
    expect(hasPart[0]!.url).toBe('https://ha.ggis.xyz/roll/');
    expect(description).toContain('haggis');
  });

  it('will not build a page with nowhere to put them', () => {
    expect(() => frontPage('<p>', DOORS)).toThrow(/no description/);
    expect(() => frontPage('<meta name="description" content="x" />', DOORS)).toThrow(
      /no place for/
    );
  });
});
