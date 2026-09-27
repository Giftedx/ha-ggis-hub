export interface RuntimeErrorBoundary {
  destroy(): void;
}

export function installRuntimeErrorBoundary(
  target: Window,
  onFailure: (reason: unknown) => void
): RuntimeErrorBoundary {
  let failed = false;

  const fail = (event: Event, reason: unknown): void => {
    if (failed) return;
    failed = true;
    event.preventDefault();
    onFailure(reason);
  };
  const onError = (event: ErrorEvent): void => {
    fail(event, event.error ?? new Error(event.message));
  };
  const onUnhandledRejection = (event: PromiseRejectionEvent): void => {
    fail(event, event.reason);
  };

  target.addEventListener('error', onError);
  target.addEventListener('unhandledrejection', onUnhandledRejection);

  return {
    destroy(): void {
      target.removeEventListener('error', onError);
      target.removeEventListener('unhandledrejection', onUnhandledRejection);
    },
  };
}
