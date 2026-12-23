// What is kept in this browser, and nowhere else: the switches, the visits, the bothy book, and two
// notes that only last as long as the tab. A browser that will not keep anything stops nothing.
import { BOOK_KEY, catchUp, createBookStore, readAll } from './app/book.ts';
import {
  HUB_PROGRESS_KEY,
  createDefaultHubProgress,
  createHubProgressStore,
} from './app/progress.ts';
import { createHubSettingsStore } from './app/settings.ts';

/** Somewhere to keep things. If the browser will not have it, that is only until the page is shut. */
const open = (which: 'localStorage' | 'sessionStorage'): Pick<Storage, 'getItem' | 'setItem'> => {
  try {
    const s = window[which];
    s.getItem('ggis_hub_book');
    return s;
  } catch {
    const kept = new Map<string, string>();
    return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) };
  }
};
const attic = open('localStorage'),
  pocket = open('sessionStorage');

export const progress = createHubProgressStore(attic),
  settings = createHubSettingsStore(attic),
  book = createBookStore(attic);

book.save(catchUp(book.load(), progress.load().doorEntries));

/** Forgets who has been and what they did. The switches stay as they are. */
export const forget = (): void => {
  for (const key of [HUB_PROGRESS_KEY, BOOK_KEY]) attic.setItem(key, ''); // Even what a later version wrote.
  progress.save(createDefaultHubProgress());
  book.save(readAll({ deeds: {}, read: 0, stone: null, days: {} }));
};

/** A note that lasts as long as the tab does. */
export const note = (key: 'ggis_hub_last_door' | 'ggis_hub_pace') => ({
  read(): string | null {
    return pocket.getItem(key) || null;
  },
  write(what: string | null): void {
    try {
      pocket.setItem(key, what ?? '');
    } catch {
      // Full. It was only a note.
    }
  },
});
