import type { AppModel } from './app';
import { HUB_GAME_REGISTRY, type HubGameLaunchTarget } from '../games/registry';

export interface SceneElements {
  readonly scene: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  readonly status: HTMLElement;
  readonly fallback: HTMLElement;
  readonly fallbackTitle: HTMLElement;
  readonly guide: HTMLElement;
  readonly doorToggle: HTMLButtonElement;
  readonly doorIndex: HTMLElement;
  readonly sfxButton: HTMLButtonElement;
  readonly musicButton: HTMLButtonElement;
  readonly musicAudio: HTMLAudioElement;
}

export type SceneState = 'loading' | 'ready' | 'error';

const LOADING_STATUS = 'lighting the hearth…';
const FALLBACK_TITLE = 'Bothy help';
const ERROR_TITLE = 'The bothy wouldnae light';

export function createShell(model: AppModel): SceneElements {
  const scene = document.createElement('section');
  scene.className = 'scene';
  scene.setAttribute('aria-label', 'ha.ggis hub bothy');
  scene.setAttribute('data-state', 'loading');
  scene.setAttribute('aria-busy', 'true');

  const canvas = document.createElement('canvas');
  canvas.className = 'scene-canvas';
  canvas.setAttribute('aria-label', model.projectName);
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-describedby', 'scene-fallback-instructions');
  sizeCanvasToViewport(canvas);
  window.addEventListener(
    'resize',
    () => {
      sizeCanvasToViewport(canvas);
    },
    { passive: true }
  );

  const frame = document.createElement('div');
  frame.className = 'scene-frame';
  frame.append(canvas);

  // Domain wordmark — makes the ha + ggis = haggis pun visible on the
  // page itself, not just in the browser tab or address bar.
  const brand = document.createElement('h1');
  brand.className = 'scene-brand';
  const brandWordmark = document.createElement('span');
  brandWordmark.className = 'scene-brand-wordmark';
  brandWordmark.textContent = 'ha.ggis';
  const brandEquation = document.createElement('span');
  brandEquation.className = 'scene-brand-equation';
  brandEquation.textContent = 'ha + ggis = haggis';
  brand.append(brandWordmark, brandEquation);

  const guide = document.createElement('div');
  guide.className = 'scene-guide';
  guide.setAttribute('aria-hidden', 'true');
  const keyboardGuide = document.createElement('span');
  keyboardGuide.className = 'scene-guide-keyboard';
  keyboardGuide.textContent = 'WASD or arrows to walk · Enter, Space, or E at a door';
  const touchGuide = document.createElement('span');
  touchGuide.className = 'scene-guide-touch';
  touchGuide.textContent = 'Drag to walk · Tap a door to enter';
  guide.append(keyboardGuide, touchGuide);

  const { fallback, title: fallbackTitle } = createFallbackHelp();
  const doorIndex = createDoorIndex();
  const doorToggle = createDoorToggle(doorIndex);
  const sfxButton = createSfxButton();
  const musicButton = createMusicButton(model);
  const musicAudio = createMusicAudio(model);
  const controls = document.createElement('div');
  controls.className = 'scene-controls';
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Bothy sound controls');
  controls.append(sfxButton, musicButton);

  const status = document.createElement('p');
  status.className = 'scene-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-atomic', 'true');
  status.textContent = LOADING_STATUS;

  // Sounds pill sits visually left of music, so it precedes it in tab order.
  scene.append(frame, brand, controls, doorToggle, doorIndex, guide, fallback, musicAudio, status);
  return {
    scene,
    canvas,
    status,
    fallback,
    fallbackTitle,
    guide,
    doorToggle,
    doorIndex,
    sfxButton,
    musicButton,
    musicAudio,
  };
}

function createDoorIndex(): HTMLElement {
  const nav = document.createElement('nav');
  nav.className = 'scene-door-index';
  nav.id = 'scene-door-index';
  nav.setAttribute('aria-label', 'Bothy doors');

  const heading = document.createElement('span');
  heading.className = 'scene-door-index-heading';
  heading.textContent = 'Bothy doors';
  nav.append(heading);

  for (const game of HUB_GAME_REGISTRY) {
    const item = document.createElement(game.launch.kind === 'none' ? 'span' : 'a');
    item.className = 'scene-door-option';
    item.setAttribute('data-game-id', game.id);
    if (game.launch.kind !== 'none') {
      configureDoorLink(item as HTMLAnchorElement, game.launch);
    }
    const title = document.createElement('strong');
    title.textContent = game.title;
    const state = document.createElement('small');
    state.textContent = game.status === 'playable' ? 'Ready' : 'Coming soon';
    // Explicit text boundary keeps the computed link name from collapsing
    // "Survivors" and "Ready" into one spoken word.
    item.append(title, ' ', state);
    nav.append(item);
  }
  return nav;
}

function createDoorToggle(doorIndex: HTMLElement): HTMLButtonElement {
  const button = document.createElement('button');
  button.className = 'scene-door-toggle';
  button.type = 'button';
  button.textContent = 'Doors';
  button.setAttribute('aria-controls', doorIndex.id);
  button.setAttribute('aria-expanded', 'false');

  const setOpen = (open: boolean): void => {
    button.setAttribute('aria-expanded', String(open));
    doorIndex.className = open ? 'scene-door-index is-open' : 'scene-door-index';
  };

  button.addEventListener('click', () => {
    setOpen(button.getAttribute('aria-expanded') !== 'true');
  });
  // The stylesheet also reveals the closed ledger on `:focus-within`, so
  // tabbing into it slides the panel fully on-screen. Mirror that reveal in
  // `aria-expanded` — otherwise a screen-reader user is told the section is
  // collapsed while it is visibly open. focusin/focusout bubble, so one
  // handler each covers focus on the ledger and on every link inside it.
  doorIndex.addEventListener('focusin', () => {
    setOpen(true);
  });
  doorIndex.addEventListener('focusout', (event) => {
    // focusout fires before the new focus lands, so check relatedTarget to
    // see whether focus moved to another door inside the same ledger.
    // `contains` answers false for null, so no separate null guard is needed.
    const next = event.relatedTarget as Node | null;
    if (doorIndex.contains(next)) return;
    setOpen(false);
  });
  doorIndex.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    setOpen(false);
    button.focus();
  });

  return button;
}

function configureDoorLink(
  link: HTMLAnchorElement,
  launch: Exclude<HubGameLaunchTarget, { readonly kind: 'none' }>
): void {
  link.href = launch.target;
  link.rel = doorLinkRel(launch.kind);
}

export function doorLinkRel(kind: Exclude<HubGameLaunchTarget['kind'], 'none'>): string {
  return kind === 'external-url' ? 'noopener noreferrer' : '';
}

export function setSceneState(
  shell: Pick<SceneElements, 'scene' | 'status' | 'fallbackTitle'>,
  state: SceneState,
  message?: string
): void {
  shell.scene.setAttribute('data-state', state);
  shell.scene.setAttribute('aria-busy', state === 'loading' ? 'true' : 'false');
  shell.fallbackTitle.textContent = state === 'error' ? ERROR_TITLE : FALLBACK_TITLE;

  if (state === 'loading') {
    shell.status.textContent = message ?? LOADING_STATUS;
    return;
  }
  if (state === 'error') {
    shell.status.textContent = message ?? 'the bothy wouldnae load — choose a door below or reload';
    return;
  }
  if (shell.status.textContent === LOADING_STATUS) {
    shell.status.textContent = '';
  }
}

function createSfxButton(): HTMLButtonElement {
  // Bare element only: text, aria-label, and toggling belong to the sfx
  // controller (src/app/sfx.ts), which renders as soon as the app starts.
  const button = document.createElement('button');
  button.className = 'scene-sfx';
  button.type = 'button';
  return button;
}

function createMusicButton(model: AppModel): HTMLButtonElement {
  const button = document.createElement('button');
  const firstTrack = model.music.tracks[0];
  button.className = 'scene-music';
  button.type = 'button';
  button.textContent = 'music off';
  button.disabled = firstTrack === undefined;
  button.setAttribute(
    'aria-label',
    firstTrack === undefined ? 'Music off — unavailable' : `Music off — play ${firstTrack.title}`
  );
  return button;
}

function createMusicAudio(model: AppModel): HTMLAudioElement {
  const audio = document.createElement('audio');
  audio.className = 'scene-music-audio';
  audio.preload = 'none';
  const firstTrack = model.music.tracks[0];
  if (firstTrack !== undefined) {
    audio.src = firstTrack.src;
  }
  return audio;
}

function createFallbackHelp(): {
  fallback: HTMLElement;
  title: HTMLElement;
} {
  const fallback = document.createElement('aside');
  fallback.className = 'scene-fallback';
  fallback.setAttribute('aria-labelledby', 'scene-fallback-title');

  const title = document.createElement('h2');
  title.id = 'scene-fallback-title';
  title.textContent = FALLBACK_TITLE;

  const instructions = document.createElement('p');
  instructions.id = 'scene-fallback-instructions';
  instructions.textContent =
    'Walk wi’ arrows or WASD, then press Enter, Space, or E tae chap a door. On touch, drag tae walk or tap a door.';

  fallback.append(title, instructions);
  return { fallback, title };
}

export function sizeCanvasToViewport(canvas: HTMLCanvasElement): void {
  // Internal canvas resolution. The hub is a small intimate Highland
  // bothy, not a stadium — we lock the playfield to a 3:2 aspect ratio
  // (540×360) so any viewport wider than 3:2 gets letterboxed via CSS
  // (object-fit:contain) instead of stretching the room sideways. The
  // previous code adapted internal width to viewport aspect which gave
  // a billiard-table feel on widescreens.
  const dpr = Math.round(window.devicePixelRatio || 1);
  const w = 540 * dpr;
  const h = 360 * dpr;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}
