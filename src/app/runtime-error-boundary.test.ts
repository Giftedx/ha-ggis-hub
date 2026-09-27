import { describe, expect, it, vi } from 'vitest';
import { installRuntimeErrorBoundary } from './runtime-error-boundary';

interface FatalEvent {
  readonly error?: unknown;
  readonly message?: string;
  readonly reason?: unknown;
  preventDefault(): void;
}

class FakeWindow {
  readonly listeners = new Map<string, Set<(event: FatalEvent) => void>>();

  addEventListener(type: string, listener: (event: FatalEvent) => void): void {
    const listeners = this.listeners.get(type) ?? new Set();
    listeners.add(listener);
    this.listeners.set(type, listeners);
  }

  removeEventListener(type: string, listener: (event: FatalEvent) => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  dispatch(type: string, event: FatalEvent): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
}

function fatalEvent(fields: Omit<FatalEvent, 'preventDefault'> = {}): {
  readonly event: FatalEvent;
  readonly preventDefault: ReturnType<typeof vi.fn<() => void>>;
} {
  const preventDefault = vi.fn<() => void>();
  return { event: { ...fields, preventDefault }, preventDefault };
}

describe('runtime error boundary', () => {
  it('delivers the first runtime error once and suppresses cascade noise', () => {
    const target = new FakeWindow();
    const onFailure = vi.fn();
    const boundary = installRuntimeErrorBoundary(target as unknown as Window, onFailure);
    const cause = new Error('frame failed');
    const runtimeError = fatalEvent({ error: cause, message: cause.message });
    const laterRejection = fatalEvent({ reason: new Error('cascade') });

    target.dispatch('error', runtimeError.event);
    target.dispatch('unhandledrejection', laterRejection.event);

    expect(runtimeError.preventDefault).toHaveBeenCalledOnce();
    expect(laterRejection.preventDefault).not.toHaveBeenCalled();
    expect(onFailure).toHaveBeenCalledOnce();
    expect(onFailure).toHaveBeenCalledWith(cause);

    boundary.destroy();
    expect(target.listeners.get('error')).toHaveLength(0);
    expect(target.listeners.get('unhandledrejection')).toHaveLength(0);
  });

  it('normalizes a message-only ErrorEvent', () => {
    const target = new FakeWindow();
    const onFailure = vi.fn();
    installRuntimeErrorBoundary(target as unknown as Window, onFailure);

    target.dispatch('error', fatalEvent({ message: 'opaque runtime failure' }).event);

    expect(onFailure).toHaveBeenCalledOnce();
    expect(onFailure.mock.calls[0]?.[0]).toEqual(new Error('opaque runtime failure'));
  });

  it('forwards an unhandled rejection reason and stops listening after destroy', () => {
    const target = new FakeWindow();
    const onFailure = vi.fn();
    const boundary = installRuntimeErrorBoundary(target as unknown as Window, onFailure);
    const reason = { kind: 'rejected', detail: 42 };
    const rejection = fatalEvent({ reason });

    target.dispatch('unhandledrejection', rejection.event);
    boundary.destroy();
    target.dispatch('error', fatalEvent({ error: new Error('after destroy') }).event);

    expect(rejection.preventDefault).toHaveBeenCalledOnce();
    expect(onFailure).toHaveBeenCalledOnce();
    expect(onFailure).toHaveBeenCalledWith(reason);
  });
});
