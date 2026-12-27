// The bothy book, open on the table: what there is to do here and what has been done.
import { OCCASIONS, type Occasion } from './app/almanac.ts';
import { dayOf, deedsFor, has, readAll, unread, type Book } from './app/book.ts';
import { book, forget, progress } from './attic.ts';
import { DOORS } from './bothy/plan.ts';
import { $, breath, touchy } from './page.ts';
import { postcard } from './postcard.ts';

export const DEEDS = deedsFor(DOORS);

/** A stamp for each, drawn with one line. */
const STAMPS: Readonly<Record<string, string>> = {
  'roll-n-haggis': 'M3 19 9.5 7l4 7 2-3 5.5 8zM7.5 11l2 1.5 1.7-2',
  'wild-haggis-survivors':
    'M4 20h16M6.5 20l1-4h9l1 4M9 16l1-3h4l1 3M12 11c-3-3 .5-5 0-8 3 3 3 6 0 8z',
  'just-five-more-minutes': 'M4 4h16v12H4zM8 20h8M12 16v4M7 8h5M7 11.5h8',
  tattie: 'M6 10 5 4l4 2.5h6L19 4l-1 6v4a6 6 0 0 1-12 0zM10 11v.1M14 11v.1M10.5 15h3',
  coo: 'M3 4c.5 4 3 5 5 5h8c2 0 4.5-1 5-5M7 9v6c0 3.5 2 5.5 5 5.5s5-2 5-5.5V9M10.3 16.5v.1M13.7 16.5v.1M9.5 9l.7 4M12 9v4.5M14.5 9l-.7 4',
  neep: 'M12 21c-5-2-8-5-6.5-9C6.5 9.5 9 9 12 9s5.5.5 6.5 3c1.5 4-1.5 7-6.5 9zM12 9V3.5M11 8 7.5 4M13 8l3.5-4M5.5 13h13',
  hot: 'M12 21c-4 0-6-2.8-6-6 0-4.5 4.5-6 4.5-12 4 2.5 3.5 6 5 8 .8-.7 1.2-1.7 1.2-2.8C19 10.5 19 13 18.5 16c-.6 3.2-3.3 5-6.5 5z',
  plates: 'M12 3.5a8.5 8.5 0 1 0 .01 0M12 8a4 4 0 1 0 .01 0',
  barrel: 'M7 3h10c2.3 6 2.3 12 0 18H7C4.7 15 4.7 9 7 3zM5.6 8h12.8M5.6 16h12.8',
  stone: 'M3.5 15c0-2.3 3.5-3.5 8.5-3.5s8.5 1.2 8.5 3.5-3.5 4-8.5 4-8.5-1.7-8.5-4zM9.5 11.5V7.5H17',
  tune: 'M8.5 17V6L19 4v11M8.5 17a2.8 2.2 0 1 1-5.6 0 2.8 2.2 0 0 1 5.6 0zM19 15a2.8 2.2 0 1 1-5.6 0 2.8 2.2 0 0 1 5.6 0z',
  rest: 'M4.5 10.5h11V17a3.5 3.5 0 0 1-3.5 3.5H8A3.5 3.5 0 0 1 4.5 17zM15.5 12.5H18a2.3 2.3 0 0 1 0 4.6h-2.5M8 7.5c-1.2-1.3 1.2-2.2 0-4M12 7.5c-1.2-1.3 1.2-2.2 0-4',
};
const BEST = ['on the button', 'in the red', 'in the white', 'on the edge'];
const KEPT: Readonly<Record<Occasion, string>> = {
  andrew: 'St Andrew’s Day',
  yule: 'Yule',
  hogmanay: 'Hogmanay',
  burns: 'Burns Night',
};

const el = (tag: string, cls: string, ...inside: (Node | string)[]): HTMLElement => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...inside);
  return e;
};
const stamp = (id: string): SVGElement => {
  const NS = 'http://www.w3.org/2000/svg',
    s = document.createElementNS(NS, 'svg'),
    p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', STAMPS[id]!);
  s.append(p);
  return s;
};
/** The day, as somebody would write it. */
const inWords = (day: string): string =>
  day === ''
    ? 'before there was a book'
    : new Date(`${day}T12:00`).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });

const line = (id: string, done: string, clue: string, b: Book, fresh: boolean): HTMLElement => {
  const day = b.deeds[id];
  return day === undefined
    ? el('li', '', stamp(id), el('span', '', el('i', '', clue)))
    : el(
        'li',
        fresh ? 'done fresh' : 'done',
        stamp(id),
        el('span', '', el('b', '', done), ' ', el('small', '', inWords(day)))
      );
};

/** One light on the button for as long as there is something in the book that has not been read. */
export const light = (): void => {
  $('book').classList.toggle('new', unread(book.load()).length > 0);
};

const dialog = $('ledger') as HTMLDialogElement;
export const reading = (): boolean => dialog.open;

let opener: HTMLElement | null = null;
dialog.addEventListener('close', () => {
  const focus = document.activeElement;
  const target = opener?.isConnected ? opener : $('book');
  opener = null;
  if (focus === document.body || focus === null || dialog.contains(focus)) {
    target.focus({ preventScroll: true });
  }
});

export const shutBook = (): void => {
  dialog.close();
};

const button = (cls: string, text: string, press: () => void): HTMLButtonElement => {
  const e = el('button', cls, text) as HTMLButtonElement;
  e.type = 'button';
  e.onclick = press;
  return e;
};
const closer = (): HTMLButtonElement => button('shut-book', 'Close', shutBook);

/** How many times it has been opened. */
let opened = 0;

/** The postcard, laid over the book, with what can be done with it. */
async function showPostcard(picture: () => HTMLCanvasElement, back: () => void): Promise<void> {
  const now = opened;
  await breath(); // So that the button can say so first.
  const b = book.load(),
    file = await postcard(
      picture(),
      inWords(dayOf(new Date())),
      DEEDS.filter((d) => has(b, d.id)).map((d) => STAMPS[d.id]!)
    ),
    card = el('img', '') as HTMLImageElement,
    keep = el('a', 'go', 'Keep it') as HTMLAnchorElement,
    send = button('go', 'Send it', () => {
      // They can change their mind while they choose who to.
      navigator.share({ files: [file] }).catch(() => undefined);
    }),
    title = el('h2', '', 'A postcard');
  // They may have shut the book by now, or opened it again.
  if (now !== opened || !dialog.open) return;
  title.id = 'ledger-title';
  card.alt = 'The bothy as it is now, the day, and a stamp for each thing in the book.';
  card.src = keep.href = URL.createObjectURL(file);
  keep.download = file.name;
  dialog.addEventListener(
    'close',
    () => {
      URL.revokeObjectURL(card.src);
    },
    { once: true }
  );
  const ways = (navigator as Partial<Navigator>).canShare?.({ files: [file] })
    ? [send, keep]
    : [keep];
  dialog.replaceChildren(
    closer(),
    el(
      'section',
      'card',
      title,
      card,
      el('p', '', ...ways, button('quiet', 'Back to the book', back))
    )
  );
  ways[0]!.focus();
}

/** `torn` is called if they tear everything out. `picture` takes one of the room. `night` brings it on. */
export function openBook(
  torn: () => void,
  picture: () => HTMLCanvasElement,
  night: () => void
): void {
  opened++;
  if (!dialog.open) {
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : $('book');
    dialog.showModal();
  }
  const b = book.load(),
    { visits, doorEntries } = progress.load(),
    fresh = new Set(unread(b)),
    done = DEEDS.filter((d) => has(b, d.id)).length,
    trips = Object.values(doorEntries).reduce((a, n) => a + n, 0),
    kept = OCCASIONS.flatMap((o) => (b.days[o] === undefined ? [] : [`${KEPT[o]} ${b.days[o]}`]));
  const facts: [string, string][] = [
    ['Times here', String(visits)],
    ['Times through a door', String(trips)],
    ['Best stone', b.stone === null ? 'not yet' : BEST[b.stone]!],
    ...(kept.length > 0 ? ([['Was here for', kept.join(', ')]] as [string, string][]) : []),
  ];
  const close = closer(),
    who = el('a', '', 'Michael McMillan') as HTMLAnchorElement;
  who.href = 'https://github.com/Giftedx/ha-ggis-hub';
  who.rel = 'noopener';
  let sure = false;
  const tear = button('quiet', 'Start a clean book', () => {
    if (!sure) {
      sure = true;
      tear.textContent = 'Tear out every page? This can’t be undone.';
      return;
    }
    forget();
    shutBook();
    torn();
  });
  const make = button('go', 'Make a postcard', () => {
    if (make.ariaDisabled) return;
    make.ariaDisabled = 'true';
    make.textContent = 'Painting it';
    void showPostcard(picture, () => {
      openBook(torn, picture, night);
    }).catch(() => {
      make.ariaDisabled = null;
      make.textContent = 'It won’t come out. Try again?';
    });
  });
  // For whoever has filled it, as often as they like.
  const again = button('go', 'Bring on the night', () => {
    shutBook();
    night();
  });
  const title = el('h2', '', 'The Bothy Book');
  title.id = 'ledger-title';
  const half = Math.ceil(DEEDS.length * 0.55),
    page = (from: number, to: number): HTMLElement =>
      el(
        'ul',
        '',
        ...DEEDS.slice(from, to).map((d) => line(d.id, d.done, d.clue, b, fresh.has(d.id)))
      );
  dialog.replaceChildren(
    close,
    el(
      'div',
      'spread',
      el(
        'section',
        '',
        title,
        el('p', '', 'Every bothy has one. If you’ve been, write down what you did.'),
        page(0, half)
      ),
      el(
        'section',
        '',
        el(
          'p',
          'tally',
          done < DEEDS.length
            ? `${done} of ${DEEDS.length} written in`
            : 'Every line written in. That’s him got his festival partyhat.'
        ),
        page(half, DEEDS.length),
        el('dl', '', ...facts.map(([k, v]) => el('div', '', el('dt', '', k), el('dd', '', v)))),
        el('p', '', make, ...(done < DEEDS.length ? [] : [again])),
        el(
          'footer',
          '',
          touchy
            ? ''
            : el(
                'p',
                '',
                'Arrow keys or WASD to roll, Space to hop, E for whatever he’s beside, B for this book.'
              ),
          el('p', '', 'This book is kept in your browser and nowhere else. ', tear),
          el('p', '', 'The bothy was built by ', who, '.')
        )
      )
    )
  );
  dialog.scrollTop = 0;
  close.focus({ preventScroll: true });
  book.save(readAll(b));
  light();
}
// A click outside the pages shuts it.
// Not a drag that only ends there, as when somebody marks some words.
let outside = false;
dialog.addEventListener('pointerdown', (e) => {
  outside = e.target === dialog;
});
dialog.addEventListener('click', (e) => {
  if (e.target === dialog && outside) shutBook();
});
