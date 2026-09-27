/**
 * Raw axis vector sampled from the keyboard. The host packs this into the
 * boundary's `InputSnapshot` bitfield via `main.ts` before each tick.
 */
export interface HubInputVector {
  readonly x: -1 | 0 | 1;
  readonly y: -1 | 0 | 1;
}

export interface KeyboardInputSampler {
  snapshot(): HubInputVector;
  /** True while any interact key (Enter / Space / E) is held. */
  interactHeld(): boolean;
  /**
   * Edge-triggered interact: returns true ONCE per fresh press of an
   * interact key (Enter / Space / E), even if the key is held. Returns
   * false until the key is released and pressed again. Lets the game
   * loop call this every tick without the launch firing repeatedly.
   */
  consumeInteract(): boolean;
  destroy(): void;
}

export interface KeyboardEventSource {
  addEventListener(type: 'keydown' | 'keyup' | 'blur', listener: EventListener): void;
  removeEventListener(type: 'keydown' | 'keyup' | 'blur', listener: EventListener): void;
}

interface PreventDefaultEvent {
  preventDefault(): void;
}

interface ClosestEventTarget {
  closest(selector: string): unknown;
}

const NATIVE_CONTROL_SELECTOR =
  'a[href], button, input, select, textarea, summary, [contenteditable]:not([contenteditable="false"])';

function isFromNativeControl(event: Event): boolean {
  const candidate = event.target as Partial<ClosestEventTarget> | null;
  return (
    candidate != null &&
    typeof candidate.closest === 'function' &&
    candidate.closest(NATIVE_CONTROL_SELECTOR) !== null
  );
}

function maybePreventDefault(event: Event, code: string): void {
  if (!HUB_KEYS.has(code)) return;
  // Test fakes may not implement preventDefault — feature-detect.
  const candidate = event as unknown as Partial<PreventDefaultEvent>;
  if (typeof candidate.preventDefault === 'function') {
    candidate.preventDefault();
  }
}

const LEFT_KEYS = new Set(['ArrowLeft', 'KeyA']);
const RIGHT_KEYS = new Set(['ArrowRight', 'KeyD']);
const UP_KEYS = new Set(['ArrowUp', 'KeyW']);
const DOWN_KEYS = new Set(['ArrowDown', 'KeyS']);
const INTERACT_KEYS = new Set(['Enter', 'Space', 'KeyE']);

// All keys the hub claims while the room owns keyboard input. Native controls
// keep their browser semantics when one of them is the event target.
const HUB_KEYS = new Set<string>([
  ...LEFT_KEYS,
  ...RIGHT_KEYS,
  ...UP_KEYS,
  ...DOWN_KEYS,
  ...INTERACT_KEYS,
]);

export function inputVectorFromPressedKeys(pressedKeys: ReadonlySet<string>): HubInputVector {
  return {
    x: axisValue(pressedKeys, LEFT_KEYS, RIGHT_KEYS),
    y: axisValue(pressedKeys, UP_KEYS, DOWN_KEYS),
  };
}

export function interactHeldFromPressedKeys(pressedKeys: ReadonlySet<string>): boolean {
  return hasAny(pressedKeys, INTERACT_KEYS);
}

export function createKeyboardInputSampler(target: KeyboardEventSource): KeyboardInputSampler {
  const pressedKeys = new Set<string>();
  // Interact keys that have been pressed AND already consumed by the
  // game loop. Cleared on keyup so the next press re-arms.
  const consumedInteractKeys = new Set<string>();
  let destroyed = false;

  const keydown: EventListener = (event) => {
    if (destroyed) {
      return;
    }
    if (isFromNativeControl(event)) {
      return;
    }
    const code = keyCodeFromEvent(event);
    pressedKeys.add(code);
    // Prevent page scroll and duplicate browser interaction only while the
    // room, rather than a native control, owns this keyboard event.
    maybePreventDefault(event, code);
  };

  const keyup: EventListener = (event) => {
    if (destroyed) {
      return;
    }
    const code = keyCodeFromEvent(event);
    pressedKeys.delete(code);
    consumedInteractKeys.delete(code);
    if (!isFromNativeControl(event)) {
      maybePreventDefault(event, code);
    }
  };

  // A browser delivers no keyup for keys still held when the window loses
  // focus (alt-tab, clicking another app, or locking the screen), so those
  // codes would stay pressed forever and the chieftain would walk off with
  // nothing held. Dropping the whole set on blur is the only place that
  // missing event can be observed.
  const blur: EventListener = () => {
    if (destroyed) {
      return;
    }
    pressedKeys.clear();
    consumedInteractKeys.clear();
  };

  target.addEventListener('keydown', keydown);
  target.addEventListener('keyup', keyup);
  target.addEventListener('blur', blur);

  return {
    snapshot(): HubInputVector {
      if (destroyed) {
        return { x: 0, y: 0 };
      }

      return inputVectorFromPressedKeys(pressedKeys);
    },
    interactHeld(): boolean {
      if (destroyed) {
        return false;
      }
      return interactHeldFromPressedKeys(pressedKeys);
    },
    consumeInteract(): boolean {
      if (destroyed) {
        return false;
      }
      for (const code of INTERACT_KEYS) {
        if (pressedKeys.has(code) && !consumedInteractKeys.has(code)) {
          consumedInteractKeys.add(code);
          return true;
        }
      }
      return false;
    },
    destroy(): void {
      if (destroyed) {
        return;
      }

      destroyed = true;
      pressedKeys.clear();
      consumedInteractKeys.clear();
      target.removeEventListener('keydown', keydown);
      target.removeEventListener('keyup', keyup);
      target.removeEventListener('blur', blur);
    },
  };
}

function axisValue(
  pressedKeys: ReadonlySet<string>,
  negativeKeys: ReadonlySet<string>,
  positiveKeys: ReadonlySet<string>
): -1 | 0 | 1 {
  const negative = hasAny(pressedKeys, negativeKeys);
  const positive = hasAny(pressedKeys, positiveKeys);

  if (negative === positive) {
    return 0;
  }

  return positive ? 1 : -1;
}

function hasAny(pressedKeys: ReadonlySet<string>, candidates: ReadonlySet<string>): boolean {
  for (const candidate of candidates) {
    if (pressedKeys.has(candidate)) {
      return true;
    }
  }

  return false;
}

function keyCodeFromEvent(event: Event): string {
  if ('code' in event && typeof event.code === 'string') {
    return event.code;
  }

  return '';
}
