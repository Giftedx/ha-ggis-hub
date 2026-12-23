import { describe, expect, it } from 'vitest';
import {
  HUB_GAME_REGISTRY,
  validateRoomRegistryCoherence,
  type HubGameDefinition,
} from '../games/registry.ts';
import { DOOR, DOORS, HOUSE, SOLIDS, planDoors, roofY } from './plan.ts';
import { Room, push } from './sim.ts';

describe('the floor plan', () => {
  it('has a door for every game that can be played, and no others open', () => {
    const doors = DOORS.map((d) => ({
      id: d.id,
      status: d.route === null ? ('locked' as const) : ('launchable' as const),
    }));
    expect(validateRoomRegistryCoherence(doors, HUB_GAME_REGISTRY)).toEqual([]);
    expect(DOORS.map((d) => d.route)).toEqual(['/roll/', '/wild/', '/just-five-more-minutes/']);
  });

  it('shuts a door when its game is not ready', () => {
    const games: HubGameDefinition[] = HUB_GAME_REGISTRY.map((g) =>
      g.id === 'roll-n-haggis' ? { ...g, status: 'coming-soon', launch: { kind: 'none' } } : g
    );
    const roll = planDoors(games).find((d) => d.id === 'roll-n-haggis');
    expect(roll?.route).toBeNull();
    expect(roll?.says.length).toBeGreaterThan(0);
  });

  it('will not hang a door with no game behind it', () => {
    expect(() => planDoors([])).toThrow(/No game behind the door/);
  });

  it('keeps every doorway clear of the furniture and of the other doors', () => {
    for (const d of DOORS) {
      for (const s of SOLIDS)
        expect(push(s, d.x + d.wall.nx, d.z + d.wall.nz, 0.56), `${d.id} is blocked`).toBeNull();
      expect(d.u - DOOR.half).toBeGreaterThan(0.3);
      expect(d.u + DOOR.half).toBeLessThan(d.wall.len - 0.3);
      for (const o of DOORS)
        if (o !== d && o.wall === d.wall)
          expect(Math.abs(o.u - d.u)).toBeGreaterThan(DOOR.half * 2 + 0.4);
    }
  });

  it('says what every game is', () => {
    for (const d of DOORS) expect(d.about.length).toBeGreaterThan(20);
  });

  it('paints the curling house on clear floor', () => {
    const edge = HOUSE.rings[3];
    expect([...HOUSE.rings]).toEqual([...HOUSE.rings].sort((a, b) => a - b));
    for (const s of SOLIDS) expect(push(s, HOUSE.x, HOUSE.z, edge), s.is).toBeNull();
    for (const t of new Room().loose)
      expect(Math.hypot(t.homeX - HOUSE.x, t.homeZ - HOUSE.z), t.kind).toBeGreaterThan(edge + t.r);
  });

  it('puts the roof over the doors', () => {
    for (const d of DOORS) expect(roofY(d.x)).toBeGreaterThan(DOOR.spring + DOOR.half + 0.7);
  });
});
