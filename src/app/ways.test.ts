import { describe, expect, it } from 'vitest';
import { isHub, tooSmallFor, wayTo } from './ways.ts';

describe('where a door goes', () => {
  it('knows its own addresses, and nobody else’s that look like them', () => {
    for (const ours of [
      'ha.ggis.xyz',
      'ha-ggis-hub.pages.dev',
      'a-branch.ha-ggis-hub.pages.dev',
      'localhost',
      '127.0.0.1',
    ])
      expect(isHub(ours), ours).toBe(true);
    for (const theirs of [
      'ggis.xyz',
      'ha.ggis.xyz.example.com',
      'xha.ggis.xyz',
      'haxggis.xyz',
      'my-ha-ggis-hub.pages.dev',
      'claude.ai',
      '',
    ])
      expect(isHub(theirs), theirs).toBe(false);
  });

  it('is a path on the hub, and a link home from anywhere else', () => {
    expect(wayTo({ route: '/wild/' }, true)).toBe('/wild/');
    expect(wayTo({ route: '/wild/' }, false)).toBe('https://ha.ggis.xyz/wild/');
    expect(wayTo({ route: null }, true)).toBe('/');
    expect(wayTo({ route: null }, false)).toBe('https://ha.ggis.xyz/');
  });

  it('warns on a phone, a touch screen or a narrow window, but only for a game that needs a desk', () => {
    const desk = { needsDesk: true };
    expect(tooSmallFor(desk, false, 900)).toBe(false);
    expect(tooSmallFor(desk, false, 899)).toBe(true);
    expect(tooSmallFor(desk, true, 1400)).toBe(true);
    expect(tooSmallFor({ needsDesk: false }, true, 320)).toBe(false);
  });
});
