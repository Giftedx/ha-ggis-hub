import { afterEach, describe, expect, it, vi } from 'vitest';
import { attachRecoveryActions, createStandaloneErrorShell } from './recovery';

class FakeElement {
  readonly children: Array<FakeElement | string> = [];
  readonly attributes = new Map<string, string>();
  readonly listeners = new Map<string, Array<() => void>>();
  className = '';
  id = '';
  textContent = '';
  href = '';
  rel = '';
  type = '';

  constructor(readonly tagName: string) {}

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  append(...nodes: Array<FakeElement | string>): void {
    this.children.push(...nodes);
  }

  addEventListener(type: string, listener: () => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  click(): void {
    for (const listener of this.listeners.get('click') ?? []) listener();
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubDocument(): void {
  vi.stubGlobal('document', {
    createElement(tag: string): FakeElement {
      return new FakeElement(tag);
    },
  });
}

function descendants(parent: FakeElement, tagName: string): FakeElement[] {
  return parent.children.flatMap((child) => {
    if (!(child instanceof FakeElement)) return [];
    return [...(child.tagName === tagName ? [child] : []), ...descendants(child, tagName)];
  });
}

function descendantWithClass(parent: FakeElement, className: string): FakeElement {
  const found = descendants(parent, 'a')
    .concat(descendants(parent, 'button'), descendants(parent, 'div'))
    .find((element) => element.className === className);
  expect(found).toBeInstanceOf(FakeElement);
  return found as FakeElement;
}

describe('recovery UI', () => {
  it('attaches playable registry links and an injected reload action once', () => {
    stubDocument();
    const reload = vi.fn();
    const fallback = new FakeElement('aside');

    attachRecoveryActions(fallback as unknown as HTMLElement, { reload });
    attachRecoveryActions(fallback as unknown as HTMLElement, { reload });

    expect(fallback.getAttribute('role')).toBe('alert');
    expect(descendants(fallback, 'a').map((link) => link.href)).toEqual([
      '/wild/',
      '/just-five-more-minutes/',
    ]);
    expect(descendants(fallback, 'a').map((link) => link.rel)).toEqual(['', '']);
    const reloadButton = descendantWithClass(fallback, 'scene-reload');
    expect(reloadButton.textContent).toBe('Reload the bothy');
    reloadButton.click();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('creates a standalone failure shell without canvas-only instructions', () => {
    stubDocument();
    const scene = createStandaloneErrorShell({ reload: vi.fn() }) as unknown as FakeElement;

    expect(scene.className).toBe('scene');
    expect(scene.getAttribute('data-state')).toBe('error');
    expect(scene.getAttribute('aria-busy')).toBe('false');
    expect(descendants(scene, 'aside')[0]?.getAttribute('role')).toBe('alert');
    expect(descendants(scene, 'h2')[0]?.textContent).toBe('The bothy wouldnae light');
    expect(descendants(scene, 'p')[0]?.textContent).toContain('choose a door');
    expect(descendants(scene, 'p')[0]?.textContent).not.toContain('WASD');
    expect(descendants(scene, 'a')).toHaveLength(2);
  });

  it('reloads the current page when no test callback is injected', () => {
    stubDocument();
    const reload = vi.fn();
    vi.stubGlobal('window', { location: { reload } });

    const scene = createStandaloneErrorShell() as unknown as FakeElement;
    descendantWithClass(scene, 'scene-reload').click();

    expect(reload).toHaveBeenCalledOnce();
  });
});
