export interface PreviewProcess {
  readonly exitCode: number | null;
  readonly signalCode: NodeJS.Signals | null;
  once(
    event: 'exit',
    listener: (code: number | null, signal: NodeJS.Signals | null) => void
  ): unknown;
  off(
    event: 'exit',
    listener: (code: number | null, signal: NodeJS.Signals | null) => void
  ): unknown;
}

export interface PreviewReadyOptions {
  readonly timeoutMs?: number;
  readonly pollIntervalMs?: number;
  readonly requestTimeoutMs?: number;
}

export const DEFAULT_PREVIEW_READY_TIMEOUT_MS: number;

export function previewReadyTimeoutMs(value?: string): number;

export function assertPreviewPortAvailable(port: number, host?: string): Promise<void>;

export function waitForPreview(
  url: string,
  previewProcess: PreviewProcess,
  options?: PreviewReadyOptions
): Promise<void>;
