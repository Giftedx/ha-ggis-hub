// The room answers: what is heard, seen, felt and said for each thing that happens in it, and what
// of that is worth writing in the bothy book.
import { throwStone, type Indoors } from './app/book.ts';
import { recordLockedChap } from './app/progress.ts';
import { book, progress } from './attic.ts';
import type { Sound } from './bothy/audio.ts';
import type { Coo } from './bothy/coo.ts';
import type { Dog } from './bothy/dog.ts';
import type { Doors } from './bothy/doors.ts';
import type { Fire } from './bothy/fire.ts';
import type { Keepsakes } from './bothy/keepsakes.ts';
import type { DoorPlan } from './bothy/plan.ts';
import type { Room } from './bothy/sim.ts';
import type { Stir } from './bothy/stir.ts';
import { firstPad } from './hands.ts';
import { calm, say, touchy } from './page.ts';

export interface House {
  room: Room;
  sound: Sound;
  dog: Dog;
  coo: Coo;
  stir: Stir;
  mantel: Keepsakes;
  fire: Fire;
  doors: Doors;
  /** Something worth writing down. */
  did: (what: Indoors | DoorPlan['id']) => void;
  enter: (door: DoorPlan) => void;
  /** He has got no further than a shut door. */
  refused: () => void;
}

/** From the button out. */
const HOUSE_SAYS = [
  'On the button! The coo’s impressed.',
  'In the red. Bonny stone.',
  'In the white. No bad.',
  'Biting the blue. That counts.',
];
const chapped = new Map<string, number>();

/** Works through everything that has happened since it was last asked. */
export function answer(house: House): void {
  const { room, sound, dog, coo, stir, mantel, fire, doors, did } = house;
  for (const h of room.happenings) {
    switch (h.kind) {
      case 'hop':
        sound.hop();
        break;
      case 'land':
        sound.land(h.force);
        dog.hear(room.x, room.z, h.force * 0.6);
        if (h.force > 5) feel(12);
        stir.jolt(room.x, room.z, h.force, true);
        if (h.force > 5 && Math.hypot(room.x - 1.7, room.z + 3.2) < 1.8) coo.jump();
        break;
      case 'bump':
        sound.bump(h.force);
        dog.hear(room.x, room.z, h.force);
        if (h.force > 2.5) feel(Math.min(24, h.force * 4));
        stir.jolt(room.x, room.z, h.force, false);
        if (h.what === 'hearth') {
          stir.swing(h.force);
          mantel.shake(h.force);
          sound.kettle(h.force);
        } else if (h.what === 'dresser') {
          stir.clatter(h.force);
          sound.plates(h.force);
          if (h.force > 3) did('plates');
        } else if (h.what === 'barrel') {
          sound.barrel(h.force);
          say('Something sloshed. Best not to ask.', 2.6);
          did('barrel');
        }
        break;
      case 'house':
        say(HOUSE_SAYS[h.ring]!, 3.5);
        if (h.ring === 0) {
          coo.greet();
          sound.moo();
        }
        book.save(throwStone(book.load(), h.ring));
        did('stone');
        break;
      case 'knock':
        if (h.what === 'neep') sound.neep(h.force);
        else sound.stone(h.force);
        break;
      case 'burn':
        sound.burn();
        fire.feed();
        coo.jump();
        say('Neeps are done.', 2);
        did('neep');
        break;
      case 'hot':
        sound.bump(3);
        say('Careful. That’s how haggis gets cooked.');
        did('hot');
        break;
      case 'chap': {
        sound.knock(h.door.id === 'just-five-more-minutes' ? 1.25 : 0.9);
        doors.chap(h.door.id);
        const n = chapped.get(h.door.id) ?? 0;
        chapped.set(h.door.id, n + 1);
        say(h.door.says[n % h.door.says.length]!);
        progress.save(recordLockedChap(progress.load()));
        house.refused();
        break;
      }
      case 'enter':
        house.enter(h.door);
        break;
    }
  }
  room.happenings.length = 0;
}

/** A phone, or a pad that is being held, feels a knock. */
function feel(ms: number): void {
  if (calm) return;
  const it: Partial<Navigator> = navigator, // Not every browser can.
    pad: Partial<Gamepad> | null = firstPad();
  if (touchy) it.vibrate?.(ms);
  void pad?.vibrationActuator
    ?.playEffect('dual-rumble', {
      duration: ms * 4,
      strongMagnitude: 0.35,
      weakMagnitude: 0.2,
    })
    .catch(() => undefined);
}
