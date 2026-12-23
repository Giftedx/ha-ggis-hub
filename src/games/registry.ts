export type HubGameStatus = 'playable' | 'coming-soon' | 'disabled';

export type HubGameLaunchTarget =
  | { readonly kind: 'route'; readonly target: string }
  | { readonly kind: 'external-url'; readonly target: string }
  | { readonly kind: 'none' };

export interface HubGameDefinition {
  readonly id: string;
  readonly title: string;
  readonly status: HubGameStatus;
  readonly launch: HubGameLaunchTarget;
}

export const WILD_HAGGIS_SURVIVORS_GAME_ID = 'wild-haggis-survivors';
export const JUST_FIVE_MORE_MINUTES_GAME_ID = 'just-five-more-minutes';
export const ROLL_N_HAGGIS_GAME_ID = 'roll-n-haggis';

export const HUB_GAME_REGISTRY: readonly HubGameDefinition[] = [
  {
    // Named for the game that was here first, which is now at /wild-survivors/ with no door of its
    // own. The id stays: it is in visitors' saves.
    id: WILD_HAGGIS_SURVIVORS_GAME_ID,
    title: 'Wild Haggis',
    status: 'playable',
    // Every game is a build of its own, copied under its route by scripts/build-all.mjs (ADR-0003).
    launch: { kind: 'route', target: '/wild/' },
  },
  {
    id: JUST_FIVE_MORE_MINUTES_GAME_ID,
    title: 'Just Five More Minutes',
    status: 'playable',
    launch: { kind: 'route', target: '/just-five-more-minutes/' },
  },
  {
    // To shut this door again, make it 'coming-soon' with launch 'none': the
    // bothy then freezes it over and answers knocks instead.
    id: ROLL_N_HAGGIS_GAME_ID,
    title: "Roll 'n' Haggis",
    status: 'playable',
    launch: { kind: 'route', target: '/roll/' },
  },
];

/** Canonical id rule for every game-shaped key (registry entries, room door
 *  ids, per-door progress tallies): lowercase kebab-case. */
export const GAME_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function getGameById(
  registry: readonly HubGameDefinition[],
  id: string
): HubGameDefinition | undefined {
  return registry.find((game) => game.id === id);
}

export function validateGameRegistry(registry: readonly HubGameDefinition[]): string[] {
  const errors: string[] = [];
  const seenIds = new Set<string>();

  for (const game of registry) {
    if (seenIds.has(game.id)) {
      errors.push(`Duplicate game id: ${game.id}`);
    }
    seenIds.add(game.id);

    if (!GAME_ID_PATTERN.test(game.id)) {
      errors.push(`Invalid game id "${game.id}": ids must be lowercase kebab-case`);
    }

    if (game.status === 'playable' && game.launch.kind === 'none') {
      errors.push(`Playable game ${game.id} must define a route or external-url launch target`);
    }

    if (game.status !== 'playable' && game.launch.kind !== 'none') {
      errors.push(`Non-playable game ${game.id} must not define a launch target`);
    }

    const launchTargetError = validateLaunchTarget(game.launch);
    if (launchTargetError !== null) {
      errors.push(`${game.id}: ${launchTargetError}`);
    }
  }

  return errors;
}

function validateLaunchTarget(launch: HubGameLaunchTarget): string | null {
  switch (launch.kind) {
    case 'none':
      return null;
    case 'route':
      if (!launch.target.startsWith('/') || launch.target[1] === '/' || launch.target[1] === '\\') {
        return `Route launch target must be a same-origin absolute path: ${launch.target}`;
      }
      return null;
    case 'external-url':
      return validateExternalUrl(launch.target);
  }
}

function validateExternalUrl(target: string): string | null {
  try {
    const url = new URL(target);
    if (url.protocol !== 'https:') {
      return `External launch target must use https: ${target}`;
    }
    return null;
  } catch (_error: unknown) {
    return `External launch target must be a valid URL: ${target}`;
  }
}
