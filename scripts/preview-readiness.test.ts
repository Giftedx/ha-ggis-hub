import { spawn } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { createServer, type Server } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import {
  assertPreviewPortAvailable,
  DEFAULT_PREVIEW_READY_TIMEOUT_MS,
  previewReadyTimeoutMs,
  waitForPreview,
} from './preview-readiness.mjs';

class LivePreviewProcess extends EventEmitter {
  exitCode: number | null = null;
  signalCode: NodeJS.Signals | null = null;
}

const openServers = new Set<Server>();

afterEach(async () => {
  await Promise.all([...openServers].map((server) => closeServer(server)));
  openServers.clear();
});

describe('preview readiness timeout', () => {
  it('uses a resilient default and accepts a bounded override', () => {
    expect(DEFAULT_PREVIEW_READY_TIMEOUT_MS).toBe(20_000);
    expect(previewReadyTimeoutMs()).toBe(20_000);
    expect(previewReadyTimeoutMs('')).toBe(20_000);
    expect(previewReadyTimeoutMs('45000')).toBe(45_000);
  });

  it.each(['999', '120001', '8s', '-1'])('rejects invalid override %s', (value) => {
    expect(() => previewReadyTimeoutMs(value)).toThrow(
      `Invalid preview readiness timeout: ${value}`
    );
  });
});

describe('preview port availability', () => {
  it('accepts a free loopback port', async () => {
    const port = await closedEphemeralPort();
    await expect(assertPreviewPortAvailable(port, '127.0.0.1')).resolves.toBeUndefined();
  });

  it('rejects a port already owned by another listener', async () => {
    const server = createServer();
    const port = await listen(server);

    await expect(assertPreviewPortAvailable(port, '127.0.0.1')).rejects.toThrow(
      `preview port already in use: 127.0.0.1:${port}`
    );
  });
});

describe('waitForPreview', () => {
  it('retries a server error until the preview answers successfully', async () => {
    let requests = 0;
    const server = createServer((_request, response) => {
      requests += 1;
      response.writeHead(requests === 1 ? 503 : 204);
      response.end();
    });
    const port = await listen(server);

    await waitForPreview(`http://127.0.0.1:${port}/`, new LivePreviewProcess(), {
      timeoutMs: 500,
      pollIntervalMs: 5,
      requestTimeoutMs: 50,
    });

    expect(requests).toBe(2);
  });

  it('reports the configured window and last connection failure', async () => {
    const port = await closedEphemeralPort();

    await expect(
      waitForPreview(`http://127.0.0.1:${port}/`, new LivePreviewProcess(), {
        timeoutMs: 60,
        pollIntervalMs: 5,
        requestTimeoutMs: 10,
      })
    ).rejects.toThrow(/preview not ready after 60ms; last failure: .+/);
  });

  it('fails immediately when the preview child exits', async () => {
    const port = await closedEphemeralPort();
    const child = spawn(process.execPath, ['-e', 'process.exit(7)'], {
      stdio: 'ignore',
      shell: false,
    });
    const exitedAt = new Promise<number>((resolve) => {
      child.once('exit', () => {
        resolve(Date.now());
      });
    });

    try {
      await expect(
        waitForPreview(`http://127.0.0.1:${port}/`, child, {
          timeoutMs: 20_000,
          pollIntervalMs: 5,
          requestTimeoutMs: 10,
        })
      ).rejects.toThrow('preview exited before readiness (code 7)');
      expect(Date.now() - (await exitedAt)).toBeLessThan(500);
    } finally {
      if (child.exitCode === null) child.kill();
    }
  }, 30_000);
});

async function listen(server: Server): Promise<number> {
  openServers.add(server);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('Expected an ephemeral TCP address');
  }
  return address.port;
}

async function closedEphemeralPort(): Promise<number> {
  const server = createServer();
  const port = await listen(server);
  await closeServer(server);
  openServers.delete(server);
  return port;
}

async function closeServer(server: Server): Promise<void> {
  if (!server.listening) return;
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}
