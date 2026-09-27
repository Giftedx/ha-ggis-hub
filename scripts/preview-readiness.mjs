import { request } from 'node:http';
import { createServer } from 'node:net';

export const DEFAULT_PREVIEW_READY_TIMEOUT_MS = 20_000;

const MIN_PREVIEW_READY_TIMEOUT_MS = 1_000;
const MAX_PREVIEW_READY_TIMEOUT_MS = 120_000;

export function previewReadyTimeoutMs(value = process.env.HAGGIS_PREVIEW_READY_TIMEOUT_MS) {
  if (value === undefined || value === '') {
    return DEFAULT_PREVIEW_READY_TIMEOUT_MS;
  }
  if (!/^\d+$/.test(value)) {
    throw new Error(`Invalid preview readiness timeout: ${value}`);
  }

  const parsed = Number(value);
  if (
    !Number.isSafeInteger(parsed) ||
    parsed < MIN_PREVIEW_READY_TIMEOUT_MS ||
    parsed > MAX_PREVIEW_READY_TIMEOUT_MS
  ) {
    throw new Error(`Invalid preview readiness timeout: ${value}`);
  }
  return parsed;
}

export function assertPreviewPortAvailable(port, host = 'localhost') {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.unref();

    probe.once('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        reject(new Error(`preview port already in use: ${host}:${port}`));
        return;
      }
      reject(new Error(`preview port probe failed for ${host}:${port}: ${error.message}`));
    });
    probe.once('listening', () => {
      probe.close((error) => {
        if (error) {
          reject(new Error(`preview port probe failed for ${host}:${port}: ${error.message}`));
        } else {
          resolve();
        }
      });
    });
    probe.listen({ port, host, exclusive: true });
  });
}

export function waitForPreview(url, previewProcess, options = {}) {
  const timeoutMs = options.timeoutMs ?? previewReadyTimeoutMs();
  const pollIntervalMs = options.pollIntervalMs ?? 200;
  const requestTimeoutMs = options.requestTimeoutMs ?? 1_000;

  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    let activeRequest;
    let retryTimer;
    let settled = false;
    let lastFailure = 'no response';

    const cleanup = () => {
      if (retryTimer !== undefined) clearTimeout(retryTimer);
      if (activeRequest !== undefined) activeRequest.destroy();
      previewProcess.off('exit', onExit);
    };

    const succeed = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    const fail = (error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };

    const timeoutError = () =>
      new Error(`preview not ready after ${timeoutMs}ms; last failure: ${lastFailure}`);

    const onExit = (code, signal) => {
      const reason = code !== null ? `code ${code}` : `signal ${signal ?? 'unknown'}`;
      fail(new Error(`preview exited before readiness (${reason})`));
    };

    const scheduleRetry = () => {
      if (settled) return;
      const elapsedMs = Date.now() - startedAt;
      const remainingMs = timeoutMs - elapsedMs;
      if (remainingMs <= 0) {
        fail(timeoutError());
        return;
      }
      retryTimer = setTimeout(attempt, Math.min(pollIntervalMs, remainingMs));
    };

    const attempt = () => {
      if (settled) return;
      const remainingMs = timeoutMs - (Date.now() - startedAt);
      if (remainingMs <= 0) {
        fail(timeoutError());
        return;
      }

      const req = request(url, { method: 'HEAD' }, (response) => {
        if (activeRequest === req) activeRequest = undefined;
        response.resume();
        if (settled) return;

        const status = response.statusCode ?? 0;
        if (status > 0 && status < 500) {
          succeed();
          return;
        }
        lastFailure = status > 0 ? `HTTP ${status}` : 'missing HTTP status';
        scheduleRetry();
      });
      activeRequest = req;
      req.setTimeout(Math.max(1, Math.min(requestTimeoutMs, remainingMs)), () => {
        lastFailure = `request timeout after ${Math.min(requestTimeoutMs, remainingMs)}ms`;
        req.destroy(new Error('request timeout'));
      });
      req.on('error', (error) => {
        if (activeRequest === req) activeRequest = undefined;
        if (settled) return;
        if (error.message !== 'request timeout') {
          const code = 'code' in error && typeof error.code === 'string' ? `${error.code}: ` : '';
          lastFailure = `${code}${error.message}`;
        }
        scheduleRetry();
      });
      req.end();
    };

    previewProcess.once('exit', onExit);
    if (previewProcess.exitCode !== null || previewProcess.signalCode !== null) {
      onExit(previewProcess.exitCode, previewProcess.signalCode);
      return;
    }
    attempt();
  });
}
