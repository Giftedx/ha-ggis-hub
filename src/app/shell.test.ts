import { afterEach, describe, expect, it, vi } from 'vitest';
import { createShell, doorLinkRel, setSceneState, sizeCanvasToViewport } from './shell';
import type { AppModel } from './app';

class FakeElement {
  readonly children: Array<FakeElement | string> = [];
  readonly attributes = new Map<string, string>();
  readonly listeners = new Map<string, Array<(event: unknown) => void>>();
  className = '';
  id = '';
  textContent = '';
  href = '';
  rel = '';
  type = '';
  src = '';
  preload = '';
  width = 0;
  height = 0;
  disabled = false;
  focused = false;
  inert = false;

  constructor(readonly tagName: string) {}

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }

  append(...nodes: Array<FakeElement | string>): void {
    for (const node of nodes) {
      this.children.push(node);
      if (typeof node === 'string') {
        this.textContent += node;
      }
    }
  }

  addEventListener(type: string, listener: (event: unknown) => void): void {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  dispatch(type: string, event: unknown = {}): void {
    for (const listener of this.listeners.get(type) ?? []) {
      listener(event);
    }
  }

  focus(): void {
    this.focused = true;
  }

  /** Mirrors Node.contains: null is never contained, and identity decides. */
  contains(node: unknown): boolean {
    if (node === null || node === undefined) return false;
    return this.descendants().includes(node as FakeElement);
  }

  private descendants(): FakeElement[] {
    return this.children.flatMap((child) =>
      typeof child === 'string' ? [] : [child, ...child.descendants()]
    );
  }
}

describe('doorLinkRel', () => {
  it('protects external launches without changing same-origin route semantics', () => {
    expect(doorLinkRel('external-url')).toBe('noopener noreferrer');
    expect(doorLinkRel('route')).toBe('');
  });
});

const MODEL: AppModel = {
  projectName: 'ha.ggis Hub',
  directPlay: {
    label: 'Play Wild Haggis Survivors',
    target: '/wild/',
    title: 'Wild Haggis Survivors',
  },
  music: {
    tracks: [
      {
        title: 'Flower of Scotland',
        src: '/music/flower-of-scotland.mp3',
        midiSrc: '/music/flower-of-scotland.mid',
        sourceUrl: 'https://www.wario.style/s/7u0vk4ok',
      },
    ],
  },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubDom(devicePixelRatio = 1): {
  created: FakeElement[];
  resizeListeners: EventListenerOrEventListenerObject[];
} {
  const created: FakeElement[] = [];
  const resizeListeners: EventListenerOrEventListenerObject[] = [];
  vi.stubGlobal('document', {
    createElement(tag: string): FakeElement {
      const el = new FakeElement(tag);
      created.push(el);
      return el;
    },
  });
  vi.stubGlobal('window', {
    devicePixelRatio,
    addEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
      if (type === 'resize') resizeListeners.push(listener);
    },
  });
  return { created, resizeListeners };
}

function childWithClass(parent: FakeElement, className: string): FakeElement {
  const found = parent.children.find(
    (child) => child instanceof FakeElement && child.className === className
  );
  expect(found).toBeInstanceOf(FakeElement);
  return found as FakeElement;
}

function findDescendantWithClass(parent: FakeElement, className: string): FakeElement | undefined {
  for (const child of parent.children) {
    if (!(child instanceof FakeElement)) continue;
    if (child.className === className) return child;
    const nested = findDescendantWithClass(child, className);
    if (nested !== undefined) return nested;
  }
  return undefined;
}

function childByTag(parent: FakeElement, tagName: string): FakeElement {
  const found = parent.children.find(
    (child) => child instanceof FakeElement && child.tagName === tagName
  );
  expect(found).toBeInstanceOf(FakeElement);
  return found as FakeElement;
}

function descendantsByTag(parent: FakeElement, tagName: string): FakeElement[] {
  return parent.children.flatMap((child) => {
    if (!(child instanceof FakeElement)) return [];
    return [...(child.tagName === tagName ? [child] : []), ...descendantsByTag(child, tagName)];
  });
}

function recursiveText(node: FakeElement): string {
  return [
    node.textContent,
    ...node.children.map((child) => (typeof child === 'string' ? child : recursiveText(child))),
  ].join(' ');
}

describe('createShell', () => {
  it('creates the playable scene shell with a named canvas and direct-play link', () => {
    const { resizeListeners } = stubDom();

    const shell = createShell(MODEL) as unknown as {
      scene: FakeElement;
      canvas: FakeElement;
      status: FakeElement;
    };

    expect(shell.scene.tagName).toBe('section');
    expect(shell.scene.className).toBe('scene');
    expect(shell.scene.getAttribute('aria-label')).toBe('ha.ggis hub bothy');
    expect(shell.scene.getAttribute('data-state')).toBe('loading');
    expect(shell.scene.getAttribute('aria-busy')).toBe('true');
    expect(shell.canvas.className).toBe('scene-canvas');
    expect(shell.canvas.getAttribute('role')).toBe('img');
    expect(shell.canvas.getAttribute('aria-label')).toBe('ha.ggis Hub');
    expect(shell.canvas.getAttribute('aria-describedby')).toBe('scene-fallback-instructions');
    expect(shell.canvas.width).toBe(540);
    expect(shell.canvas.height).toBe(360);
    expect(resizeListeners).toHaveLength(1);

    const frame = childWithClass(shell.scene, 'scene-frame');
    expect(frame.children).toContain(shell.canvas);

    const brand = childWithClass(shell.scene, 'scene-brand');
    expect(childWithClass(brand, 'scene-brand-wordmark').textContent).toBe('ha.ggis');
    expect(childWithClass(brand, 'scene-brand-equation').textContent).toBe('ha + ggis = haggis');

    expect(shell.status.getAttribute('role')).toBe('status');
    expect(shell.status.textContent).toBe('lighting the hearth…');
  });

  it('orders keyboard controls before the canonical door ledger', () => {
    stubDom();

    const shell = createShell(MODEL) as unknown as {
      scene: FakeElement;
      musicButton: FakeElement;
      musicAudio: FakeElement;
    };

    const doorIndex = shell.scene.children.findIndex(
      (child) => child instanceof FakeElement && child.className === 'scene-door-index'
    );
    const controlsIndex = shell.scene.children.findIndex(
      (child) => child instanceof FakeElement && child.className === 'scene-controls'
    );
    const controls = childWithClass(shell.scene, 'scene-controls');
    const musicIndex = controls.children.findIndex(
      (child) => child instanceof FakeElement && child.className === 'scene-music'
    );

    expect(controlsIndex).toBeGreaterThan(-1);
    expect(doorIndex).toBeGreaterThan(controlsIndex);
    expect(musicIndex).toBeGreaterThan(-1);
    expect(controls.getAttribute('aria-label')).toBe('Bothy sound controls');
    expect(shell.musicButton.tagName).toBe('button');
    expect(shell.musicButton.type).toBe('button');
    expect(shell.musicButton.textContent).toBe('music off');
    expect(shell.musicButton.getAttribute('aria-label')).toBe(
      'Music off — play Flower of Scotland'
    );
    expect(shell.musicAudio.tagName).toBe('audio');
    expect(shell.musicAudio.preload).toBe('none');
    expect(shell.musicAudio.src).toBe('/music/flower-of-scotland.mp3');
  });

  it('provides separate guidance without loading failure-only actions', () => {
    stubDom();

    const shell = createShell(MODEL) as unknown as { scene: FakeElement };
    const guide = childWithClass(shell.scene, 'scene-guide');
    expect(childWithClass(guide, 'scene-guide-keyboard').textContent).toContain('WASD');
    expect(childWithClass(guide, 'scene-guide-touch').textContent).toContain('Drag');

    const fallback = childWithClass(shell.scene, 'scene-fallback');
    expect(recursiveText(fallback)).not.toContain('choose a door');
    expect(descendantsByTag(fallback, 'a')).toEqual([]);
    expect(findDescendantWithClass(fallback, 'scene-reload')).toBeUndefined();
  });

  it('exposes a truthful native disclosure for the canonical door ledger', () => {
    stubDom();

    const shell = createShell(MODEL) as unknown as {
      scene: FakeElement;
      doorToggle: FakeElement;
      doorIndex: FakeElement;
    };

    expect(shell.doorToggle.tagName).toBe('button');
    expect(shell.doorToggle.className).toBe('scene-door-toggle');
    expect(shell.doorToggle.type).toBe('button');
    expect(shell.doorToggle.textContent).toBe('Doors');
    expect(shell.doorToggle.getAttribute('aria-controls')).toBe('scene-door-index');
    expect(shell.doorToggle.getAttribute('aria-expanded')).toBe('false');
    expect(shell.doorIndex.id).toBe('scene-door-index');

    shell.doorToggle.dispatch('click');
    expect(shell.doorToggle.getAttribute('aria-expanded')).toBe('true');
    expect(shell.doorIndex.className).toBe('scene-door-index is-open');

    const ignoredKey = { key: 'Enter', preventDefault: vi.fn() };
    shell.doorIndex.dispatch('keydown', ignoredKey);
    expect(ignoredKey.preventDefault).not.toHaveBeenCalled();
    expect(shell.doorToggle.getAttribute('aria-expanded')).toBe('true');

    shell.doorIndex.dispatch('keydown', {
      key: 'Escape',
      preventDefault: vi.fn(),
    });
    expect(shell.doorToggle.getAttribute('aria-expanded')).toBe('false');
    expect(shell.doorIndex.className).toBe('scene-door-index');
    expect(shell.doorToggle.focused).toBe(true);
  });

  it('mirrors the focus-within reveal in aria-expanded', () => {
    // The stylesheet reveals the closed ledger on `:focus-within`. Without
    // this sync the panel is visibly open while a screen reader is still told
    // it is collapsed.
    stubDom();
    const shell = createShell(MODEL) as unknown as {
      doorToggle: FakeElement;
      doorIndex: FakeElement;
    };

    expect(shell.doorToggle.getAttribute('aria-expanded')).toBe('false');

    shell.doorIndex.dispatch('focusin');
    expect(shell.doorToggle.getAttribute('aria-expanded')).toBe('true');
    expect(shell.doorIndex.className).toBe('scene-door-index is-open');

    shell.doorIndex.dispatch('focusout', { relatedTarget: null });
    expect(shell.doorToggle.getAttribute('aria-expanded')).toBe('false');
    expect(shell.doorIndex.className).toBe('scene-door-index');
  });

  it('keeps the ledger open when focus moves between its own door links', () => {
    stubDom();
    const shell = createShell(MODEL) as unknown as {
      doorToggle: FakeElement;
      doorIndex: FakeElement;
    };
    // A real door link inside the ledger, so `contains` answers from the
    // stub's own tree rather than a hand-written override.
    const child = new FakeElement('a');
    shell.doorIndex.append(child);

    shell.doorIndex.dispatch('focusin');
    shell.doorIndex.dispatch('focusout', { relatedTarget: child });

    expect(shell.doorToggle.getAttribute('aria-expanded')).toBe('true');
    expect(shell.doorIndex.className).toBe('scene-door-index is-open');
  });

  it('builds the portrait door ledger from the canonical game registry', () => {
    stubDom();

    const shell = createShell(MODEL) as unknown as { scene: FakeElement };
    const index = childWithClass(shell.scene, 'scene-door-index');
    expect(index.getAttribute('aria-label')).toBe('Bothy doors');
    const text = recursiveText(index);
    expect(text).toContain('Wild Haggis Survivors');
    expect(text).toContain('Just Five More Minutes');
    expect(text).toContain("Comin' Wi' The Next Moon");
    expect(text).toContain('Ready');
    expect(text).toContain('Coming soon');

    const links = index.children.filter(
      (child) => child instanceof FakeElement && child.tagName === 'a'
    ) as FakeElement[];
    expect(links.map((link) => link.href)).toEqual(['/wild/', '/just-five-more-minutes/']);
    expect(links.map((link) => link.getAttribute('data-game-id'))).toEqual([
      'wild-haggis-survivors',
      'just-five-more-minutes',
    ]);
    expect(links.map((link) => link.children[1])).toEqual([' ', ' ']);
  });

  it('creates the sounds toggle ahead of the music control in tab order', () => {
    stubDom();

    const shell = createShell(MODEL) as unknown as {
      scene: FakeElement;
      sfxButton: FakeElement;
    };

    const controls = childWithClass(shell.scene, 'scene-controls');
    const sfxIndex = controls.children.findIndex(
      (child) => child instanceof FakeElement && child.className === 'scene-sfx'
    );
    const musicIndex = controls.children.findIndex(
      (child) => child instanceof FakeElement && child.className === 'scene-music'
    );

    // The sounds pill sits visually left of music, so it must precede it in
    // DOM tab order too. Text + aria-label are owned by the sfx controller.
    expect(sfxIndex).toBeGreaterThan(-1);
    expect(musicIndex).toBe(sfxIndex + 1);
    expect(shell.sfxButton.tagName).toBe('button');
    expect(shell.sfxButton.type).toBe('button');
  });

  it('moves the shell through loading, ready, and error presentation states', () => {
    stubDom();
    const shell = createShell(MODEL) as unknown as {
      scene: FakeElement;
      status: FakeElement;
      fallbackTitle: FakeElement;
    };

    expect(shell.fallbackTitle.textContent).toBe('Bothy help');

    setSceneState(shell as never, 'loading', 'banking the embers…');
    expect(shell.scene.getAttribute('data-state')).toBe('loading');
    expect(shell.scene.getAttribute('aria-busy')).toBe('true');
    expect(shell.status.textContent).toBe('banking the embers…');

    setSceneState(shell as never, 'loading');
    expect(shell.status.textContent).toBe('lighting the hearth…');

    setSceneState(shell as never, 'ready');
    expect(shell.scene.getAttribute('data-state')).toBe('ready');
    expect(shell.scene.getAttribute('aria-busy')).toBe('false');
    expect(shell.status.textContent).toBe('');

    setSceneState(shell as never, 'error');
    expect(shell.scene.getAttribute('data-state')).toBe('error');
    expect(shell.scene.getAttribute('aria-busy')).toBe('false');
    expect(shell.status.textContent).toBe(
      'the bothy wouldnae load — choose a door below or reload'
    );
    expect(shell.fallbackTitle.textContent).toBe('The bothy wouldnae light');

    setSceneState(shell as never, 'ready');
    expect(shell.status.textContent).toBe(
      'the bothy wouldnae load — choose a door below or reload'
    );
    expect(shell.fallbackTitle.textContent).toBe('Bothy help');
  });

  it('renders the music button disabled and audio without a src when no tracks are available', () => {
    stubDom();

    const emptyModel: AppModel = {
      ...MODEL,
      music: { tracks: [] },
    };
    const shell = createShell(emptyModel) as unknown as {
      musicButton: FakeElement;
      musicAudio: FakeElement;
    };

    expect(shell.musicButton.disabled).toBe(true);
    expect(shell.musicButton.getAttribute('aria-label')).toBe('Music off — unavailable');
    expect(shell.musicAudio.src).toBe('');
  });

  it('triggers sizeCanvasToViewport via the captured resize listener', () => {
    const { resizeListeners } = stubDom(2);
    const shell = createShell(MODEL) as unknown as { canvas: FakeElement };
    expect(resizeListeners).toHaveLength(1);
    // Canvas should already be at DPR=2 resolution after createShell.
    expect(shell.canvas.width).toBe(1080);
    // Stub DPR back to 1, fire the resize listener, verify canvas shrinks.
    vi.stubGlobal('window', { devicePixelRatio: 1 });
    (resizeListeners[0] as (event: Event) => void)(new Event('resize'));
    expect(shell.canvas.width).toBe(540);
    expect(shell.canvas.height).toBe(360);
  });

  it('exposes persistent semantic fallback instructions without duplicating the direct link', () => {
    stubDom();

    const shell = createShell(MODEL) as unknown as { scene: FakeElement; fallback: FakeElement };
    const fallback = childWithClass(shell.scene, 'scene-fallback');
    expect(shell.fallback).toBe(fallback);
    expect(fallback.tagName).toBe('aside');
    expect(fallback.getAttribute('aria-hidden')).toBeNull();
    expect(fallback.getAttribute('aria-labelledby')).toBe('scene-fallback-title');

    const heading = childByTag(fallback, 'h2');
    expect(heading.id).toBe('scene-fallback-title');
    expect(heading.textContent).toBe('Bothy help');

    const text = recursiveText(fallback);
    expect(text).toContain('arrows');
    expect(text).toContain('WASD');
    expect(text).toContain('Enter');
    expect(text).toContain('Space');
    expect(text).toContain('chap a door');
    expect(text).not.toContain('No canvas controls?');
  });
});

describe('sizeCanvasToViewport', () => {
  it('locks the internal canvas resolution to the 3:2 playfield scaled by DPR', () => {
    stubDom(2);
    const canvas = new FakeElement('canvas') as unknown as HTMLCanvasElement;

    sizeCanvasToViewport(canvas);

    expect(canvas.width).toBe(1080);
    expect(canvas.height).toBe(720);
  });

  it('skips the resize when the canvas already has the correct internal resolution', () => {
    stubDom(1);
    const canvas = new FakeElement('canvas') as unknown as HTMLCanvasElement;
    (canvas as unknown as { width: number; height: number }).width = 540;
    (canvas as unknown as { width: number; height: number }).height = 360;

    sizeCanvasToViewport(canvas);

    expect(canvas.width).toBe(540);
    expect(canvas.height).toBe(360);
  });

  it('falls back to DPR=1 when devicePixelRatio is falsy', () => {
    stubDom(0);
    const canvas = new FakeElement('canvas') as unknown as HTMLCanvasElement;

    sizeCanvasToViewport(canvas);

    expect(canvas.width).toBe(540);
    expect(canvas.height).toBe(360);
  });
});
