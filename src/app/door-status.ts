import { getGameById, type HubGameDefinition } from '../games/registry';
import type { DecodedSnapshot } from '../wasm/snapshot-codec';

export function formatDoorStatus(
  snapshot: DecodedSnapshot,
  registry: readonly HubGameDefinition[],
  fallbackText = ''
): string {
  if (snapshot.interactionKind === 'none') return fallbackText;

  const door = snapshot.doors[snapshot.interactionDoorIndex];
  if (door === undefined) return fallbackText;

  const title = getGameById(registry, door.id)?.title ?? door.id;
  if (snapshot.interactionKind === 'launchable') {
    return `${title} door ready — chap or tap to enter.`;
  }

  return `${title} door — comin’ soon.`;
}

export function createDoorStatusAnnouncer(options: {
  readonly status: HTMLElement;
  readonly registry: readonly HubGameDefinition[];
  readonly fallbackText?: string | ((nowMs: number) => string);
  readonly scene?: HTMLElement;
}): (snapshot: DecodedSnapshot, nowMs?: number) => void {
  let lastText: string | null = null;
  return (snapshot: DecodedSnapshot, nowMs = 0): void => {
    const fallbackText =
      typeof options.fallbackText === 'function'
        ? options.fallbackText(nowMs)
        : (options.fallbackText ?? '');
    const nextText = formatDoorStatus(snapshot, options.registry, fallbackText);
    const door =
      snapshot.interactionKind === 'none'
        ? undefined
        : snapshot.doors[snapshot.interactionDoorIndex];
    const interaction = door === undefined ? 'none' : snapshot.interactionKind;
    options.scene?.setAttribute('data-interaction', interaction);
    options.scene?.setAttribute('data-door-id', door?.id ?? 'none');
    options.scene?.setAttribute('data-message', nextText.length > 0 ? 'true' : 'false');

    if (nextText === lastText) return;
    options.status.textContent = nextText;
    lastText = nextText;
  };
}
