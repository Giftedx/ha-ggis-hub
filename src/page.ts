// Everything on the page that is not the picture: the buttons for the doors, what the bothy says,
// the card at the far end of a door, and fetching a game before he gets to it.
import { isHub, tooSmallFor, wayTo } from './app/ways.ts';
import { DOORS, type DoorPlan } from './bothy/plan.ts';

export const $ = (id: string): HTMLElement => document.getElementById(id)!;
export const query = new URLSearchParams(location.search);
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const touchy = matchMedia('(pointer: coarse)').matches;

export const onHub = isHub(location.hostname);
export const hrefOf = (d: DoorPlan): string => wayTo(d, onHub);
/** A copy of the bothy shown somewhere else can link home, but not to a game that is not there yet. */
const NOT_LIVE_YET: readonly string[] = onHub ? [] : ['roll-n-haggis'];
const noUse = (d: DoorPlan): boolean => tooSmallFor(d, touchy, innerWidth);

/** The door buttons, which index.html had in it all along (app/front.ts). */
export const chips = new Map<string, HTMLElement>();
for (const e of document.querySelectorAll<HTMLElement>('#doors > *')) chips.set(e.dataset.door!, e);
for (const d of DOORS) {
  const e = chips.get(d.id);
  if (!(e instanceof HTMLAnchorElement)) continue;
  e.href = hrefOf(d);
  e.classList.toggle('desk', noUse(d));
}

/** What the bothy says. */
export const say = ((): ((text: string, secs?: number) => void) => {
  const p = $('say');
  let off = 0;
  return (text, secs = 2.2 + text.length * 0.045) => {
    p.textContent = text;
    p.classList.toggle('up', inTheWay);
    p.classList.add('on');
    clearTimeout(off);
    off = window.setTimeout(hush, secs * 1000);
  };
})();
/** A word in the corner that something has been written in the book. */
export const slip = ((): ((what: string) => void) => {
  const p = $('slip');
  let off = 0;
  return (what) => {
    p.textContent = `In the book: ${what}`;
    p.classList.add('on');
    document.body.classList.add('slipped');
    clearTimeout(off);
    off = window.setTimeout(() => {
      p.classList.remove('on');
      document.body.classList.remove('slipped');
    }, 4200);
  };
})();
export const hush = (): void => {
  $('say').classList.remove('on');
};
let inTheWay = false;
/** He is standing where words are put, so they have to go somewhere else. */
export const makeRoom = (yes: boolean): void => {
  inTheWay = yes;
};

/** Takes the name from the middle of the page to its corner, once there is something to look at. */
export const settleTitle = (): void => {
  document.body.classList.remove('title');
};

/** Lets the browser paint, and answer a tap, before going on. */
export function breath(): Promise<void> {
  return new Promise((go) => {
    const next = (): void => {
      window.setTimeout(go, 0);
    };
    if (document.hidden) next();
    else requestAnimationFrame(next);
  });
}

/** Whether he can go straight into the game, or has to stop at the card first. */
export const straightIn = (d: DoorPlan): boolean => onHub && d.route !== null && !noUse(d);

/**
 * The card at the far end of a door. `leaving` is called if they go on to the game. `late`: they have
 * asked for it already, and it has not come.
 */
export function showCard(d: DoorPlan, leaving: () => void, late = false): void {
  const early = NOT_LIVE_YET.includes(d.id),
    small = noUse(d),
    note = $('arrive-note'),
    play = $('play') as HTMLAnchorElement;
  $('arrive-title').textContent = d.title;
  note.textContent = early
    ? 'This one opens when the new bothy goes live.'
    : small
      ? 'It needs a mouse, a keyboard and a wide screen.'
      : late
        ? 'It’s taking its time to answer.'
        : '';
  note.hidden = note.textContent === '';
  play.hidden = early;
  play.href = hrefOf(d);
  play.textContent = small ? 'Go anyway' : late ? 'Try again' : 'Play it on ha.ggis.xyz';
  play.onclick = leaving;
  $('arrive').hidden = false;
  (early ? $('back') : play).focus({ preventScroll: true });
}

/** Games already sent for. */
const fetched = new Set<string>();
/** It takes a few seconds to roll through a door, which is long enough to have the game half there. */
export function fetchAhead(d: DoorPlan): void {
  const link = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (!straightIn(d) || d.route === null || fetched.has(d.id) || link.connection?.saveData) return;
  fetched.add(d.id);
  const base = new URL(d.route, location.href);
  void fetch(base)
    .then((r) => (r.ok ? r.text() : ''))
    .then((html) => {
      const page = new DOMParser().parseFromString(html, 'text/html');
      for (const e of page.querySelectorAll(
        'script[src], link[rel=stylesheet], link[rel=modulepreload]'
      )) {
        const l = document.createElement('link');
        l.rel = 'prefetch';
        l.href = new URL((e.getAttribute('src') ?? e.getAttribute('href'))!, base).href;
        document.head.append(l);
      }
    })
    .catch(() => undefined);
}
