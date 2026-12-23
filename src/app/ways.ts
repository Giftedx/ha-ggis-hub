// Where a door goes. On the hub it is a path; anywhere else there is no game beside the page, so it
// is a link home.
import type { DoorPlan } from '../bothy/plan.ts';
import { HOME } from './front.ts';

/** The live site, the project's own addresses at the host, and a machine it is being worked on at. */
export const isHub = (hostname: string): boolean =>
  /^(ha\.ggis\.xyz|(.+\.)?ha-ggis-hub\.pages\.dev|localhost|127\.0\.0\.1)$/.test(hostname);

export const wayTo = (door: Pick<DoorPlan, 'route'>, onHub: boolean): string =>
  (onHub ? '' : HOME) + (door.route ?? '/');
