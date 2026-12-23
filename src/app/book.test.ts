import { describe, expect, it } from 'vitest';
import { DOORS } from '../bothy/plan.ts';
import {
  BOOK_KEY,
  catchUp,
  createBookStore,
  dayOf,
  deedsFor,
  full,
  has,
  keepDay,
  readAll,
  throwStone,
  unread,
  write,
} from './book.ts';

const shelf = (was: Record<string, string> = {}) => {
  const kept = new Map(Object.entries(was));
  return {
    kept,
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
  };
};
const blank = createBookStore(null).load();
const DEEDS = deedsFor(DOORS);

describe('the bothy book', () => {
  it('has a line for every open door, and none for a shut one, so that it can be filled', () => {
    expect(DEEDS).toHaveLength(12);
    const [roll, ...others] = DOORS;
    const fewer = deedsFor([{ ...roll!, route: null }, ...others]);
    expect(fewer).toHaveLength(11);
    expect(fewer.some((d) => d.id === roll!.id)).toBe(false);
    expect(new Set(DEEDS.map((d) => d.id)).size).toBe(DEEDS.length);
  });

  it('writes a thing down once, with the day it was first done', () => {
    const once = write(blank, 'neep', '2026-12-23');
    expect(has(once, 'neep')).toBe(true);
    expect(has(blank, 'neep')).toBe(false);
    expect(write(once, 'neep', '2027-01-01')).toBe(once);
  });

  it('is full when everything is in it, and not before', () => {
    let book = blank;
    for (const d of DEEDS) {
      expect(full(book, DEEDS), d.id).toBe(false);
      book = write(book, d.id, '2026-12-23');
    }
    expect(full(book, DEEDS)).toBe(true);
  });

  it('counts the doors somebody had been through before there was a book', () => {
    const book = catchUp(blank, { 'wild-haggis-survivors': 4 });
    expect(book.deeds).toEqual({ 'wild-haggis-survivors': '' });
    expect(catchUp(book, { 'wild-haggis-survivors': 5 })).toBe(book);
  });

  it('knows what has been written since it was last read', () => {
    const one = readAll(write(blank, 'coo', '2026-12-23'));
    expect(unread(one)).toEqual([]);
    expect(unread(write(one, 'hot', '2026-12-24'))).toEqual(['hot']);
  });

  it('keeps the best stone and the last year of each day', () => {
    const red = throwStone(blank, 1);
    expect(red.stone).toBe(1);
    expect(throwStone(red, 2)).toBe(red);
    expect(throwStone(red, 0).stone).toBe(0);
    const yule = keepDay(blank, 'yule', 2026);
    expect(keepDay(yule, 'yule', 2026)).toBe(yule);
    expect(keepDay(yule, 'yule', 2027).days).toEqual({ yule: 2027 });
  });

  it('writes a day the way it is where the visitor is', () => {
    expect(dayOf(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('comes back from the shelf as it was put there, with things it has not heard of', () => {
    const s = shelf(),
      store = createBookStore(s);
    const book = keepDay(throwStone(write(blank, 'from-later', '2030-02-03'), 3), 'burns', 2030);
    store.save(book);
    expect(store.load()).toEqual(book);
    // These bytes are in visitors' browsers. If this fails, write a migration.
    expect(s.kept.get(BOOK_KEY)).toBe(
      '{"schema":1,"deeds":{"from-later":"2030-02-03"},"read":0,"stone":3,"days":{"burns":2030},"digest":"f6a85a0bf1e69923"}'
    );
  });

  it('is blank again if what is on the shelf makes no sense', () => {
    const good = { deeds: {}, read: 0, stone: null, days: {} };
    for (const bad of [
      { ...good, deeds: [] },
      { ...good, days: null },
      { ...good, read: -1 },
      { ...good, stone: 4 },
      { ...good, stone: 'red' },
      { ...good, deeds: { 'Not An Id': '' } },
      { ...good, deeds: { neep: 5 } },
      { ...good, deeds: { neep: 'yesterday' } },
      { ...good, days: { easter: 2026 } },
      { ...good, days: { yule: 'aye' } },
    ]) {
      const raw = JSON.stringify({ schema: 1, ...bad, digest: '0' });
      expect(createBookStore(shelf({ [BOOK_KEY]: raw })).load(), raw).toEqual(blank);
    }
  });
});
