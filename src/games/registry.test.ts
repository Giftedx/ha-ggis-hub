import { describe, expect, it } from 'vitest';
import {
  HUB_GAME_REGISTRY,
  getGameById,
  validateGameRegistry,
  validateRoomRegistryCoherence,
} from './registry';

describe('game registry', () => {
  it('keeps the canonical registry valid and maps Wild Haggis Survivors by stable id', () => {
    expect(validateGameRegistry(HUB_GAME_REGISTRY)).toEqual([]);

    const whs = getGameById(HUB_GAME_REGISTRY, 'wild-haggis-survivors');

    expect(whs).toMatchObject({
      id: 'wild-haggis-survivors',
      title: 'Wild Haggis Survivors',
      status: 'playable',
      launch: { kind: 'route', target: '/wild/' },
    });
  });

  it('keeps Just Five More Minutes launchable on the hub route', () => {
    const jfmm = getGameById(HUB_GAME_REGISTRY, 'just-five-more-minutes');

    expect(jfmm).toMatchObject({
      id: 'just-five-more-minutes',
      title: 'Just Five More Minutes',
      status: 'playable',
      launch: { kind: 'route', target: '/just-five-more-minutes/' },
    });
  });

  it("keeps Roll 'n' Haggis launchable on the hub route", () => {
    expect(getGameById(HUB_GAME_REGISTRY, 'roll-n-haggis')).toMatchObject({
      status: 'playable',
      launch: { kind: 'route', target: '/roll/' },
    });
  });

  it('rejects duplicate ids, invalid ids, playable games without launch targets, and future games with launch targets', () => {
    expect(
      validateGameRegistry([
        {
          id: 'wild-haggis-survivors',
          title: 'Wild Haggis Survivors',
          status: 'playable',
          launch: { kind: 'external-url', target: 'https://wild-haggis-survivors.pages.dev/' },
        },
        {
          id: 'wild-haggis-survivors',
          title: 'Duplicate',
          status: 'playable',
          launch: { kind: 'external-url', target: 'https://example.com/' },
        },
        {
          id: 'Bad Id',
          title: 'Bad Id',
          status: 'coming-soon',
          launch: { kind: 'none' },
        },
        {
          id: 'no-launch',
          title: 'No Launch',
          status: 'playable',
          launch: { kind: 'none' },
        },
        {
          id: 'future-with-launch',
          title: 'Future With Launch',
          status: 'coming-soon',
          launch: { kind: 'route', target: '/future/' },
        },
      ])
    ).toEqual([
      'Duplicate game id: wild-haggis-survivors',
      'Invalid game id "Bad Id": ids must be lowercase kebab-case',
      'Playable game no-launch must define a route or external-url launch target',
      'Non-playable game future-with-launch must not define a launch target',
    ]);
  });

  it('rejects unsafe launch targets', () => {
    expect(
      validateGameRegistry([
        {
          id: 'bad-route',
          title: 'Bad Route',
          status: 'playable',
          launch: { kind: 'route', target: '//evil.example/path' },
        },
        {
          id: 'bad-protocol',
          title: 'Bad Protocol',
          status: 'playable',
          launch: { kind: 'external-url', target: 'javascript:alert(1)' },
        },
        {
          id: 'bad-url',
          title: 'Bad URL',
          status: 'playable',
          launch: { kind: 'external-url', target: 'not a url' },
        },
      ])
    ).toEqual([
      'bad-route: Route launch target must be a same-origin absolute path: //evil.example/path',
      'bad-protocol: External launch target must use https: javascript:alert(1)',
      'bad-url: External launch target must be a valid URL: not a url',
    ]);
  });

  it('rejects a route target with a backslash after the leading slash', () => {
    expect(
      validateGameRegistry([
        {
          id: 'bad-backslash',
          title: 'Bad',
          status: 'playable',
          launch: { kind: 'route', target: '/\\evil.example/' },
        },
      ])
    ).toEqual([
      'bad-backslash: Route launch target must be a same-origin absolute path: /\\evil.example/',
    ]);
  });

  it('rejects a route target with a backslash-slash prefix', () => {
    expect(
      validateGameRegistry([
        {
          id: 'bad-backslash-slash',
          title: 'Bad',
          status: 'playable',
          launch: { kind: 'route', target: '/\\/evil.example/' },
        },
      ])
    ).toEqual([
      'bad-backslash-slash: Route launch target must be a same-origin absolute path: /\\/evil.example/',
    ]);
  });

  it('accepts the canonical first-room door table', () => {
    expect(
      validateRoomRegistryCoherence(
        [
          { id: 'wild-haggis-survivors', status: 'launchable' },
          { id: 'just-five-more-minutes', status: 'launchable' },
          { id: 'roll-n-haggis', status: 'launchable' },
        ],
        HUB_GAME_REGISTRY
      )
    ).toEqual([]);
  });

  it('rejects room doors missing from the registry or with mismatched launchability', () => {
    expect(
      validateRoomRegistryCoherence(
        [
          { id: 'wild-haggis-survivors', status: 'launchable' },
          { id: 'just-five-more-minutes', status: 'launchable' },
          { id: 'roll-n-haggis', status: 'launchable' },
          { id: 'missing-door', status: 'launchable' },
        ],
        HUB_GAME_REGISTRY
      )
    ).toEqual(['Room door "missing-door" has no registry entry']);

    expect(
      validateRoomRegistryCoherence(
        [
          { id: 'wild-haggis-survivors', status: 'launchable' },
          { id: 'just-five-more-minutes', status: 'launchable' },
          { id: 'roll-n-haggis', status: 'launchable' },
          { id: 'future-bothy', status: 'launchable' },
        ],
        [
          ...HUB_GAME_REGISTRY,
          { id: 'future-bothy', title: 'Later', status: 'coming-soon', launch: { kind: 'none' } },
        ]
      )
    ).toEqual(['Launchable room door "future-bothy" maps to non-playable registry entry']);

    expect(
      validateRoomRegistryCoherence(
        [
          { id: 'wild-haggis-survivors', status: 'locked' },
          { id: 'just-five-more-minutes', status: 'launchable' },
          { id: 'roll-n-haggis', status: 'launchable' },
        ],
        HUB_GAME_REGISTRY
      )
    ).toEqual(['Locked room door "wild-haggis-survivors" maps to playable registry entry']);
  });

  it('rejects a playable registry game that has no room door', () => {
    expect(validateRoomRegistryCoherence([], HUB_GAME_REGISTRY)).toContain(
      'Playable registry game "wild-haggis-survivors" has no room door'
    );
  });
});
