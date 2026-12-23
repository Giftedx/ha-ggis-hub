// The bothy book. Real bothies have one on the table: whoever has been writes down what they did.
// This one knows what there is to do here, and keeps what has been done and on what day. It only
// decides. `src/book.ts` is the pages, and `src/answers.ts` does the writing.
import { GAME_ID_PATTERN } from '../games/registry.ts';
import { OCCASIONS, type Occasion } from './almanac.ts';
import {
  createStoredRecordStore,
  createVersionedRecordCodec,
  isRecord,
  type RecordStorage,
  type StoredRecordStore,
} from './versioned-record.ts';

export const BOOK_KEY = 'ggis_hub_book';

export interface Deed {
  readonly id: string;
  /** How it is written down. */
  readonly done: string;
  /** What is there in pencil until then. */
  readonly clue: string;
}

/** What there is to do in the room itself. */
const INDOORS = [
  {
    id: 'tattie',
    done: 'Clapped Tattie',
    clue: 'Somebody small by the fire would like her head clapped.',
  },
  { id: 'coo', done: 'Had a word with the coo', clue: 'She’s been at that window all this time.' },
  { id: 'neep', done: 'Cooked a neep', clue: 'There’s a fire. There are neeps.' },
  { id: 'hot', done: 'Nearly got cooked', clue: 'How close to the fire is too close?' },
  {
    id: 'plates',
    done: 'Rattled the good plates',
    clue: 'Nobody has run into the dresser. Not properly.',
  },
  { id: 'barrel', done: 'Chapped the barrel', clue: 'Is there anything in that barrel?' },
  {
    id: 'stone',
    done: 'Put a stone in the house',
    clue: 'There are rings on the floor, and a stone. Somebody plays here.',
  },
  { id: 'tune', done: 'Put the wireless on', clue: 'The wireless on the dresser still works.' },
  {
    id: 'rest',
    done: 'Sat by the fire and did nothing',
    clue: 'There’s a rug by the fire. Stay on it a while.',
  },
] as const satisfies readonly Deed[];

export type Indoors = (typeof INDOORS)[number]['id'];

/** Everything there is to do: through every open door first, then the room. */
export const deedsFor = (
  doors: readonly { id: string; route: string | null; went: string; clue: string }[]
): readonly Deed[] => [
  ...doors
    .filter((d) => d.route !== null)
    .map(({ id, went, clue }): Deed => ({ id, done: went, clue })),
  ...INDOORS,
];

/** A day as it is written down: 2026-12-31. Nothing, for what was done before there was a book. */
type Day = string;
export const dayOf = (d: Date): Day =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

export interface Book {
  /** What has been done and when, in the order it was done. */
  readonly deeds: Readonly<Record<string, Day>>;
  /** How many of those had been written when it was last opened. */
  readonly read: number;
  /** The nearest a stone has come: 0 is the button, 3 is the edge. */
  readonly stone: number | null;
  /** The last year each of the days was kept. */
  readonly days: Readonly<Partial<Record<Occasion, number>>>;
}

const blank = (): Book => ({ deeds: {}, read: 0, stone: null, days: {} });

const codec = createVersionedRecordCodec<Book>({
  schema: 1,
  defaults: blank,
  normalize,
  payloadOf: ({ deeds, read, stone, days }) => ({ deeds, read, stone, days }),
});
export const createBookStore = (storage?: RecordStorage | null): StoredRecordStore<Book> =>
  createStoredRecordStore(BOOK_KEY, codec, storage);

export const has = (book: Book, id: string): boolean => Object.hasOwn(book.deeds, id);
/** Writes something down, once. The same book comes back if it is there already. */
export const write = (book: Book, id: string, day: Day): Book =>
  has(book, id) ? book : { ...book, deeds: { ...book.deeds, [id]: day } };
/** Doors gone through before there was a book count too. */
export const catchUp = (book: Book, doorEntries: Readonly<Record<string, number>>): Book =>
  Object.keys(doorEntries).reduce((b, id) => write(b, id, ''), book);
export const throwStone = (book: Book, ring: number): Book =>
  book.stone !== null && book.stone <= ring ? book : { ...book, stone: ring };
export const keepDay = (book: Book, day: Occasion, year: number): Book =>
  book.days[day] === year ? book : { ...book, days: { ...book.days, [day]: year } };
/** Whoever has it open has read it to the end. */
export const readAll = (book: Book): Book => ({ ...book, read: Object.keys(book.deeds).length });
export const unread = (book: Book): readonly string[] => Object.keys(book.deeds).slice(book.read);
export const full = (book: Book, deeds: readonly Deed[]): boolean =>
  deeds.every((d) => has(book, d.id));

const whole = (v: unknown): v is number => Number.isSafeInteger(v) && Number(v) >= 0;

/** Things done that this version has never heard of are kept: a later one may have written them. */
function normalize(record: Record<string, unknown>): Book | null {
  const { deeds, read, stone, days } = record;
  if (!isRecord(deeds) || !isRecord(days) || !whole(read)) return null;
  if (stone !== null && !(whole(stone) && stone <= 3)) return null;
  for (const [id, day] of Object.entries(deeds))
    if (!GAME_ID_PATTERN.test(id) || typeof day !== 'string' || !/^(\d{4}-\d\d-\d\d)?$/.test(day))
      return null;
  for (const [day, year] of Object.entries(days))
    if (!OCCASIONS.some((o) => o === day) || !whole(year)) return null;
  return { deeds: deeds as Book['deeds'], read, stone, days: days };
}
