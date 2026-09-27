import { describe, expect, it } from 'vitest';
import { HUB_GAME_REGISTRY } from '../games/registry';
import type { DecodedSnapshot } from '../wasm/snapshot-codec';
import { createDoorStatusAnnouncer, formatDoorStatus } from './door-status';

const BASE_SNAPSHOT: DecodedSnapshot = {
  playerX: 500,
  playerY: 500,
  playerHalfExtent: 80,
  worldWidth: 1000,
  worldHeight: 1000,
  interactionKind: 'none',
  interactionDoorIndex: 0,
  doors: [
    {
      id: 'wild-haggis-survivors',
      status: 'launchable',
      bounds: { minX: 760, minY: 380, maxX: 940, maxY: 620 },
    },
    {
      id: 'just-five-more-minutes',
      status: 'launchable',
      bounds: { minX: 60, minY: 380, maxX: 220, maxY: 620 },
    },
    {
      id: 'future-bothy',
      status: 'locked',
      bounds: { minX: 410, minY: 80, maxX: 590, maxY: 240 },
    },
  ],
};

function snapshotWithInteraction(
  interactionKind: DecodedSnapshot['interactionKind'],
  interactionDoorIndex: number
): DecodedSnapshot {
  return { ...BASE_SNAPSHOT, interactionKind, interactionDoorIndex };
}

describe('formatDoorStatus', () => {
  it('keeps the fallback text when no door is active', () => {
    expect(
      formatDoorStatus(BASE_SNAPSHOT, HUB_GAME_REGISTRY, 'reduced motion · the bothy bides quiet')
    ).toBe('reduced motion · the bothy bides quiet');
  });

  it('announces the launchable door without assuming the visitor input device', () => {
    expect(formatDoorStatus(snapshotWithInteraction('launchable', 0), HUB_GAME_REGISTRY)).toBe(
      'Wild Haggis Survivors door ready — chap or tap to enter.'
    );
  });

  it('announces a locked door without promising launch controls', () => {
    expect(formatDoorStatus(snapshotWithInteraction('locked', 2), HUB_GAME_REGISTRY)).toBe(
      "Comin' Wi' The Next Moon door — comin’ soon."
    );
  });

  it('falls back when the interaction points outside the snapshot doors', () => {
    expect(
      formatDoorStatus(snapshotWithInteraction('launchable', 99), HUB_GAME_REGISTRY, 'fallback')
    ).toBe('fallback');
  });

  it('uses the door id as the title when the registry has no matching game', () => {
    const snapshot: DecodedSnapshot = {
      ...BASE_SNAPSHOT,
      interactionKind: 'locked',
      interactionDoorIndex: 0,
      doors: [
        {
          id: 'unregistered-door',
          status: 'locked',
          bounds: { minX: 0, minY: 0, maxX: 100, maxY: 100 },
        },
      ],
    };
    expect(formatDoorStatus(snapshot, HUB_GAME_REGISTRY)).toBe(
      'unregistered-door door — comin’ soon.'
    );
  });
});

describe('createDoorStatusAnnouncer', () => {
  it('re-evaluates a time-aware idle fallback so transient copy can yield to guidance', () => {
    const status = { textContent: '' } as HTMLElement;
    const announce = createDoorStatusAnnouncer({
      status,
      registry: HUB_GAME_REGISTRY,
      fallbackText: (nowMs) => (nowMs < 4_000 ? 'back again' : ''),
    });

    announce(BASE_SNAPSHOT, 0);
    expect(status.textContent).toBe('back again');

    announce(BASE_SNAPSHOT, 4_000);
    expect(status.textContent).toBe('');
  });

  it('writes status text only when the announcement changes', () => {
    const writes: string[] = [];
    const status = {
      get textContent(): string {
        return writes.at(-1) ?? '';
      },
      set textContent(value: string) {
        writes.push(value);
      },
    } as HTMLElement;
    const announce = createDoorStatusAnnouncer({ status, registry: HUB_GAME_REGISTRY });

    announce(BASE_SNAPSHOT);
    announce(BASE_SNAPSHOT);
    announce(snapshotWithInteraction('launchable', 0));
    announce(snapshotWithInteraction('launchable', 0));
    announce(snapshotWithInteraction('locked', 2));

    expect(writes).toEqual([
      '',
      'Wild Haggis Survivors door ready — chap or tap to enter.',
      "Comin' Wi' The Next Moon door — comin’ soon.",
    ]);
  });

  it('exposes the active launchable game to the single semantic presentation surface', () => {
    const attributes = new Map<string, string>();
    const scene = {
      setAttribute(name: string, value: string): void {
        attributes.set(name, value);
      },
    } as HTMLElement;
    const status = { textContent: '' } as HTMLElement;
    const announce = createDoorStatusAnnouncer({
      status,
      registry: HUB_GAME_REGISTRY,
      scene,
    });

    announce(snapshotWithInteraction('launchable', 1));

    expect(attributes.get('data-interaction')).toBe('launchable');
    expect(attributes.get('data-door-id')).toBe('just-five-more-minutes');
    expect(attributes.get('data-message')).toBe('true');
  });

  it('hides the contextual action for locked and idle states', () => {
    const attributes = new Map<string, string>();
    const scene = {
      setAttribute(name: string, value: string): void {
        attributes.set(name, value);
      },
    } as HTMLElement;
    const options: Parameters<typeof createDoorStatusAnnouncer>[0] = {
      status: { textContent: '' } as HTMLElement,
      registry: HUB_GAME_REGISTRY,
      scene,
    };
    const announce = createDoorStatusAnnouncer(options);

    announce(snapshotWithInteraction('locked', 2));
    expect(attributes.get('data-interaction')).toBe('locked');

    announce(BASE_SNAPSHOT);
    expect(attributes.get('data-interaction')).toBe('none');
    expect(attributes.get('data-door-id')).toBe('none');
    expect(attributes.get('data-message')).toBe('false');
  });
});
