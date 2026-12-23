import { describe, expect, it } from 'vitest';

interface ProbeResponse {
  url: string;
  status?: number;
  headers?: Record<string, string>;
  body?: string;
  error?: string;
}

interface ProductionProbe {
  hub: ProbeResponse;
  apexRedirect: ProbeResponse;
  assets: ProbeResponse[];
  wildHaggis: ProbeResponse;
  wildHaggisAssets: ProbeResponse[];
  wildHaggisSurvivors: ProbeResponse;
  wildHaggisSurvivorsAssets: ProbeResponse[];
  justFiveMoreMinutes: ProbeResponse;
  justFiveMoreMinutesAssets: ProbeResponse[];
  rollNHaggis: ProbeResponse;
  rollNHaggisAssets: ProbeResponse[];
  version: ProbeResponse;
  gone: ProbeResponse;
}

interface ProductionFailure {
  id: string;
  url: string;
  detail: string;
}

interface RequiredHeader {
  name: string;
  value: string;
}

interface ProductionModule {
  APEX_PROBE_URL: string;
  EXPECTED_APEX_LOCATION: string;
  GONE_URL: string;
  HUB_URL: string;
  VERSION_URL: string;
  collectProductionProbeFailures: (probe: ProductionProbe) => ProductionFailure[];
  extractAssetPaths: (html: string, page?: string) => string[];
  requiredProductionHeaders: RequiredHeader[];
}

const production = (await import(
  new URL('./check-production.mjs', import.meta.url).href
)) as ProductionModule;
const {
  APEX_PROBE_URL,
  EXPECTED_APEX_LOCATION,
  GONE_URL,
  HUB_URL,
  VERSION_URL,
  collectProductionProbeFailures,
  extractAssetPaths,
  requiredProductionHeaders,
} = production;

const WILD_ROUTE_URL = 'https://ha.ggis.xyz/wild/';
const ROLL_ROUTE_URL = 'https://ha.ggis.xyz/roll/';
const JUST_FIVE_MORE_MINUTES_ROUTE_URL = 'https://ha.ggis.xyz/just-five-more-minutes/';

function requiredHeaders(): Record<string, string> {
  return Object.fromEntries(
    requiredProductionHeaders.map(({ name, value }) => [name.toLowerCase(), value])
  );
}

function validVersionBody(): string {
  return JSON.stringify({
    schema: 1,
    generatedAt: '2026-06-12T00:00:00.000Z',
    hub: {
      packageName: 'ha-ggis-hub',
      packageVersion: '0.2.4',
      git: {
        commit: '0123456789abcdef0123456789abcdef01234567',
        shortCommit: '0123456',
        branch: 'main',
        dirty: false,
        dirtyFiles: [],
      },
    },
    wildHaggis: {
      route: '/wild/',
      source: {
        present: true,
        commit: 'fedcba9876543210fedcba9876543210fedcba98',
        shortCommit: 'fedcba9',
        branch: 'main',
        dirty: true,
        dirtyFiles: ['M src/game.ts'],
      },
      build: {
        mounted: true,
        assetCount: 2,
        fingerprint: 'a'.repeat(64),
        indexSha256: 'b'.repeat(64),
      },
    },
    wildHaggisSurvivors: {
      route: '/wild-survivors/',
      source: {
        present: true,
        commit: 'fedcba9876543210fedcba9876543210fedcba98',
        shortCommit: 'fedcba9',
        branch: 'main',
        dirty: true,
        dirtyFiles: ['M src/game.ts'],
      },
      build: {
        mounted: true,
        assetCount: 2,
        fingerprint: 'a'.repeat(64),
        indexSha256: 'b'.repeat(64),
      },
    },
    justFiveMoreMinutes: {
      route: '/just-five-more-minutes/',
      source: {
        present: true,
        commit: 'abcdef0123456789abcdef0123456789abcdef01',
        shortCommit: 'abcdef0',
        branch: 'master',
        dirty: false,
        dirtyFiles: [],
      },
      build: {
        mounted: true,
        assetCount: 2,
        fingerprint: 'c'.repeat(64),
        indexSha256: 'd'.repeat(64),
      },
    },
    rollNHaggis: {
      route: '/roll/',
      source: {
        present: true,
        commit: '89abcdef0123456789abcdef0123456789abcdef',
        shortCommit: '89abcde',
        branch: 'main',
        dirty: false,
        dirtyFiles: [],
      },
      build: {
        mounted: true,
        assetCount: 2,
        fingerprint: 'e'.repeat(64),
        indexSha256: 'f'.repeat(64),
      },
    },
  });
}

function validProbe(): ProductionProbe {
  const hubHeaders = {
    ...requiredHeaders(),
    'cache-control': 'public, max-age=0, must-revalidate',
    'content-type': 'text/html; charset=utf-8',
  };
  const immutableAssetHeaders = {
    'cache-control': 'public, max-age=31536000, immutable',
  };
  return {
    hub: {
      url: HUB_URL,
      status: 200,
      headers: hubHeaders,
      body:
        '<!doctype html><title>ha.ggis Hub - a wee front door for haggis games</title>' +
        '<link rel="stylesheet" href="/assets/index-CiK-vxYc.css">' +
        '<script type="module" src="/assets/index-D05WIeYb.js"></script>',
    },
    apexRedirect: {
      url: APEX_PROBE_URL,
      status: 301,
      headers: { location: EXPECTED_APEX_LOCATION },
      body: '',
    },
    assets: [
      {
        url: 'https://ha.ggis.xyz/assets/index-CiK-vxYc.css',
        status: 200,
        headers: immutableAssetHeaders,
        body: 'body{color:#fff}',
      },
      {
        url: 'https://ha.ggis.xyz/assets/index-D05WIeYb.js',
        status: 200,
        headers: immutableAssetHeaders,
        body: 'console.log("hub")',
      },
    ],
    wildHaggis: {
      url: WILD_ROUTE_URL,
      status: 200,
      headers: {
        ...hubHeaders,
        'content-type': 'text/html; charset=utf-8',
      },
      body:
        '<!doctype html><title>Wild Haggis</title>' +
        '<script type="module" src="/wild/assets/index-WHS12345.js"></script>',
    },
    wildHaggisAssets: [
      {
        url: 'https://ha.ggis.xyz/wild/assets/index-WHS12345.js',
        status: 200,
        headers: immutableAssetHeaders,
        body: 'console.log("wild")',
      },
    ],
    wildHaggisSurvivors: {
      url: 'https://ha.ggis.xyz/wild-survivors/',
      status: 200,
      headers: {
        ...hubHeaders,
        'content-type': 'text/html; charset=utf-8',
      },
      body:
        '<!doctype html><title>Wild Haggis Survivors</title>' +
        '<script type="module" src="/wild-survivors/assets/index-WHSOLD12.js"></script>',
    },
    wildHaggisSurvivorsAssets: [
      {
        url: 'https://ha.ggis.xyz/wild-survivors/assets/index-WHSOLD12.js',
        status: 200,
        headers: immutableAssetHeaders,
        body: 'console.log("old wild")',
      },
    ],
    justFiveMoreMinutes: {
      url: JUST_FIVE_MORE_MINUTES_ROUTE_URL,
      status: 200,
      headers: {
        ...hubHeaders,
        'content-type': 'text/html; charset=utf-8',
      },
      body:
        '<!doctype html><title>Just Five More Minutes</title>' +
        '<script type="module" src="/just-five-more-minutes/assets/index-JFMM1234.js"></script>',
    },
    justFiveMoreMinutesAssets: [
      {
        url: 'https://ha.ggis.xyz/just-five-more-minutes/assets/index-JFMM1234.js',
        status: 200,
        headers: immutableAssetHeaders,
        body: 'console.log("jfmm")',
      },
    ],
    rollNHaggis: {
      url: ROLL_ROUTE_URL,
      status: 200,
      headers: { ...hubHeaders },
      // Built with relative links, which is how it can also be shown elsewhere.
      body:
        "<!doctype html><title>Roll 'n' Haggis</title>" +
        '<script type="module" src="./assets/index-ROLL1234.js"></script>',
    },
    rollNHaggisAssets: [
      {
        url: 'https://ha.ggis.xyz/roll/assets/index-ROLL1234.js',
        status: 200,
        headers: immutableAssetHeaders,
        body: 'console.log("roll")',
      },
    ],
    version: {
      url: VERSION_URL,
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'public, max-age=0, must-revalidate',
      },
      body: validVersionBody(),
    },
    gone: { url: GONE_URL, status: 404, headers: { 'cache-control': 'no-store' }, body: '' },
  };
}

describe('extractAssetPaths', () => {
  it('extracts hashed hub and mounted game Vite asset paths from production HTML', () => {
    expect(
      extractAssetPaths(
        '<link href="/assets/index-abc12345.css">' +
          '<script src="/assets/app-DEADBEEF.js"></script>' +
          '<script src="/wild/assets/game-wild1234.js"></script>' +
          '<script src="/just-five-more-minutes/assets/game-JFMM1234.js"></script>'
      )
    ).toEqual([
      '/assets/index-abc12345.css',
      '/assets/app-DEADBEEF.js',
      '/wild/assets/game-wild1234.js',
      '/just-five-more-minutes/assets/game-JFMM1234.js',
    ]);
  });
});

describe('extractAssetPaths, for a game with relative links', () => {
  it('reads them from where the page is, and leaves other sites out', () => {
    expect(
      extractAssetPaths(
        '<script src="./assets/index-ROLL1234.js"></script>' +
          '<script src="https://example.com/assets/other-ABCD1234.js"></script>',
        ROLL_ROUTE_URL
      )
    ).toEqual(['/roll/assets/index-ROLL1234.js']);
  });
});

describe('collectProductionProbeFailures', () => {
  it('notices a door that only leads back to the bothy', () => {
    const probe = validProbe();
    probe.rollNHaggis.body = probe.hub.body!;
    probe.rollNHaggisAssets = [];

    const ids = collectProductionProbeFailures(probe).map((failure) => failure.id);

    expect(ids).toContain('roll-html-marker');
    expect(ids).toContain('roll-no-hashed-assets');
  });

  it('notices the older wild haggis where the new one should be', () => {
    const probe = validProbe();
    const old = probe.wildHaggisSurvivors.body!;
    probe.wildHaggis.body = old.replaceAll('/wild-survivors/', '/wild/');

    const ids = collectProductionProbeFailures(probe).map((failure) => failure.id);

    expect(ids).toEqual(['wild-html-marker']);
  });

  it('accepts current production contract: hub, apex redirect, headers, assets, mounted games, and /__version', () => {
    expect(collectProductionProbeFailures(validProbe())).toEqual([]);
  });

  it('fails when a script that is gone is answered with a page, or with one to be kept', () => {
    const probe = validProbe();
    probe.gone.status = 200;
    const page = collectProductionProbeFailures(probe);
    probe.gone = { ...probe.gone, status: 404, headers: probe.assets[0]!.headers! };
    const kept = collectProductionProbeFailures(probe);
    probe.gone = { url: GONE_URL, error: 'ENOTFOUND ha.ggis.xyz' };
    const lost = collectProductionProbeFailures(probe);

    expect(page.map(({ id }) => id)).toEqual(['gone-status']);
    expect(kept.map(({ id }) => id)).toEqual(['gone-status']);
    expect(lost.map(({ id }) => id)).toEqual(['gone-fetch-error']);
  });

  it('fails when the hub fetch fails', () => {
    const probe = validProbe();
    probe.hub = { url: HUB_URL, error: 'ENOTFOUND ha.ggis.xyz' };

    expect(collectProductionProbeFailures(probe)).toContainEqual(
      expect.objectContaining({ id: 'hub-fetch-error' })
    );
  });

  it('fails when ggis.xyz does not redirect to the matching ha.ggis.xyz path and query', () => {
    const probe = validProbe();
    probe.apexRedirect.headers = { location: 'https://example.invalid/' };

    expect(collectProductionProbeFailures(probe)).toContainEqual(
      expect.objectContaining({ id: 'apex-redirect-target' })
    );
  });

  it('fails when required production security headers are missing', () => {
    const probe = validProbe();
    delete probe.hub.headers?.['content-security-policy'];

    expect(collectProductionProbeFailures(probe)).toContainEqual(
      expect.objectContaining({
        id: 'hub-missing-header',
        detail: expect.stringContaining('content-security-policy'),
      })
    );
  });

  it('fails when hub assets are not hashed, immutable, or source-map clean', () => {
    const probe = validProbe();
    probe.hub.body = '<script type="module" src="/assets/index.js"></script>';
    probe.assets = [
      {
        url: 'https://ha.ggis.xyz/assets/index.js',
        status: 200,
        headers: { 'cache-control': 'public, max-age=0, must-revalidate' },
        body: '//# sourceMappingURL=index.js.map',
      },
    ];

    const ids = collectProductionProbeFailures(probe).map((failure) => failure.id);

    expect(ids).toContain('hub-no-hashed-assets');
    expect(ids).toContain('asset-not-immutable');
    expect(ids).toContain('asset-source-map-reference');
  });

  it('does not confuse ordinary JavaScript .map calls with source-map references', () => {
    const probe = validProbe();
    probe.assets[1]!.body = 'const names = items.map((item) => item.name);';
    probe.wildHaggisAssets[0]!.body = 'const sprites = frames.map((frame) => frame.id);';

    expect(collectProductionProbeFailures(probe)).toEqual([]);
  });

  it('fails the stale external WHS launch URL and requires the same-origin /wild/ route', () => {
    const probe = validProbe();
    probe.wildHaggis.url = 'https://wild-haggis-survivors.pages.dev/';

    expect(collectProductionProbeFailures(probe)).toContainEqual(
      expect.objectContaining({ id: 'wild-route-url' })
    );
  });

  it('fails when mounted-WHS assets are not immutable or source-map clean', () => {
    const probe = validProbe();
    probe.wildHaggis.body = '<script type="module" src="/wild/assets/index.js"></script>';
    probe.wildHaggisAssets = [
      {
        url: 'https://ha.ggis.xyz/wild/assets/index.js',
        status: 200,
        headers: { 'cache-control': 'public, max-age=0, must-revalidate' },
        body: '//# sourceMappingURL=index.js.map',
      },
    ];

    const ids = collectProductionProbeFailures(probe).map((failure) => failure.id);

    expect(ids).toContain('wild-no-hashed-assets');
    expect(ids).toContain('wild-asset-not-immutable');
    expect(ids).toContain('wild-asset-source-map-reference');
  });

  it('fails when mounted Just Five More Minutes does not serve from the same-origin route', () => {
    const probe = validProbe();
    probe.justFiveMoreMinutes.url = 'https://example.invalid/just-five-more-minutes/';
    probe.justFiveMoreMinutes.status = 404;

    const failures = collectProductionProbeFailures(probe);

    expect(failures).toContainEqual(expect.objectContaining({ id: 'jfmm-route-url' }));
    expect(failures).toContainEqual(expect.objectContaining({ id: 'jfmm-status' }));
  });

  it('fails when mounted Just Five More Minutes assets are not immutable or source-map clean', () => {
    const probe = validProbe();
    probe.justFiveMoreMinutes.body =
      '<script type="module" src="/just-five-more-minutes/assets/index.js"></script>';
    probe.justFiveMoreMinutesAssets = [
      {
        url: 'https://ha.ggis.xyz/just-five-more-minutes/assets/index.js',
        status: 200,
        headers: { 'cache-control': 'public, max-age=0, must-revalidate' },
        body: '//# sourceMappingURL=index.js.map',
      },
    ];

    const ids = collectProductionProbeFailures(probe).map((failure) => failure.id);

    expect(ids).toContain('jfmm-no-hashed-assets');
    expect(ids).toContain('jfmm-asset-not-immutable');
    expect(ids).toContain('jfmm-asset-source-map-reference');
  });

  it('fails when /__version is missing or does not carry hub and WHS provenance', () => {
    const probe = validProbe();
    probe.version.body = JSON.stringify({
      schema: 1,
      generatedAt: '2026-06-12T00:00:00.000Z',
      hub: { packageName: 'ha-ggis-hub', packageVersion: '0.2.4', git: { dirty: false } },
      wildHaggis: { route: '/old-external/' },
    });

    const ids = collectProductionProbeFailures(probe).map((failure) => failure.id);

    expect(ids).toContain('version-hub-commit');
    expect(ids).toContain('version-wild-route');
    expect(ids).toContain('version-wild-build');
  });

  it('fails when /__version omits Just Five More Minutes provenance', () => {
    const probe = validProbe();
    const version = JSON.parse(validVersionBody()) as Record<string, unknown>;
    delete version.justFiveMoreMinutes;
    probe.version.body = JSON.stringify(version);

    const ids = collectProductionProbeFailures(probe).map((failure) => failure.id);

    expect(ids).toContain('version-jfmm-route');
    expect(ids).toContain('version-jfmm-build');
  });

  it('fails malformed JFMM provenance when /__version includes it', () => {
    const probe = validProbe();
    const version = JSON.parse(validVersionBody()) as Record<string, unknown>;
    version.justFiveMoreMinutes = { route: '/old-jfmm/' };
    probe.version.body = JSON.stringify(version);

    const ids = collectProductionProbeFailures(probe).map((failure) => failure.id);

    expect(ids).toContain('version-jfmm-route');
    expect(ids).toContain('version-jfmm-build');
  });

  it('fails when /__version reports Just Five More Minutes as not mounted', () => {
    const probe = validProbe();
    const version = JSON.parse(validVersionBody()) as {
      justFiveMoreMinutes: { build: { mounted: boolean } };
    };
    version.justFiveMoreMinutes.build.mounted = false;
    probe.version.body = JSON.stringify(version);

    const ids = collectProductionProbeFailures(probe).map((failure) => failure.id);

    expect(ids).toContain('version-jfmm-build');
  });
});

/** Each game as its failures and its part of a probe name it. */
const GAMES = [
  { prefix: 'wild', page: 'wildHaggis', assets: 'wildHaggisAssets' },
  { prefix: 'old-wild', page: 'wildHaggisSurvivors', assets: 'wildHaggisSurvivorsAssets' },
  { prefix: 'jfmm', page: 'justFiveMoreMinutes', assets: 'justFiveMoreMinutesAssets' },
  { prefix: 'roll', page: 'rollNHaggis', assets: 'rollNHaggisAssets' },
] as const;

describe.each(GAMES)('what is checked of every game: $prefix', ({ prefix, page, assets }) => {
  const idsOf = (probe: ProductionProbe): string[] =>
    collectProductionProbeFailures(probe).map((failure) => failure.id);

  it('wants its page asked for again on every visit', () => {
    const probe = validProbe();
    probe[page].headers!['cache-control'] = 'public, max-age=31536000, immutable';
    expect(idsOf(probe)).toEqual([`${prefix}-cache-control`]);

    delete probe[page].headers!['cache-control'];
    expect(idsOf(probe)).toEqual([`${prefix}-cache-control`]);
  });

  it('says whose files are missing', () => {
    const probe = validProbe();
    probe[assets] = [];
    expect(idsOf(probe)).toEqual([`${prefix}-asset-count`]);
  });

  it('says where it looked when the page names no hashed files', () => {
    const probe = validProbe();
    probe[page].body = probe[page].body!.replace(/<script.*/, '');
    probe[assets] = [];
    const failures = collectProductionProbeFailures(probe);
    expect(failures.map((failure) => failure.id)).toEqual([`${prefix}-no-hashed-assets`]);
    expect(failures[0]!.detail).toContain(`${new URL(probe[page].url).pathname}assets/*`);
  });
});
