import { pathToFileURL } from 'node:url';
import { GAME_MOUNTS } from './game-mounts.mjs';

export const HUB_URL = 'https://ha.ggis.xyz/';
export const APEX_PROBE_URL = 'https://ggis.xyz/__haggis_probe?check=redirect';
export const EXPECTED_APEX_LOCATION = 'https://ha.ggis.xyz/__haggis_probe?check=redirect';
export const VERSION_URL = 'https://ha.ggis.xyz/__version';
/** A script that is not there. */
export const GONE_URL = 'https://ha.ggis.xyz/assets/index-NOTTHERE.js';

export const requiredProductionHeaders = [
  { name: 'strict-transport-security', value: 'max-age=31536000; includeSubDomains; preload' },
  { name: 'x-content-type-options', value: 'nosniff' },
  { name: 'referrer-policy', value: 'strict-origin-when-cross-origin' },
  { name: 'x-frame-options', value: 'DENY' },
  { name: 'cross-origin-opener-policy', value: 'same-origin' },
  { name: 'cross-origin-resource-policy', value: 'same-origin' },
  { name: 'origin-agent-cluster', value: '?1' },
  {
    name: 'content-security-policy',
    value:
      "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; manifest-src 'self'; media-src 'self' blob: data:",
  },
];

/** Every game behind a door, with the address of its page. */
const MOUNTED = GAME_MOUNTS.map((mount) => ({ ...mount, url: new URL(mount.route, HUB_URL).href }));

const REQUIRED_CSP_SNIPPETS = [
  "default-src 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'none'",
  "'wasm-unsafe-eval'",
];
const HASHED_ASSET_PATTERN = /-[A-Za-z0-9_-]{6,}\.(?:css|js|wasm)$/;
const SOURCE_MAP_PATTERN = /sourceMappingURL\s*=/i;
const SHA_1_PATTERN = /^[a-f0-9]{40}$/i;
const SHA_256_PATTERN = /^[a-f0-9]{64}$/i;
const DEFAULT_TIMEOUT_MS = 15_000;

/** Scripts and styles a page loads from its own site. `page` is where relative links start from. */
export function extractAssetPaths(html, page = HUB_URL) {
  const found = [...String(html).matchAll(/["']([^"'\s]*\bassets\/[^"'\s]+\.(?:css|js|wasm))["']/g)]
    .map((match) => new URL(match[1], page))
    .filter((url) => url.origin === new URL(HUB_URL).origin)
    .map((url) => url.pathname);
  return [...new Set(found)];
}

const assetsOf = (html, page) =>
  extractAssetPaths(html ?? '', page).filter((path) =>
    path.startsWith(`${new URL(page).pathname}assets/`)
  );

/** Asked for again on every visit, so that a deploy or a rollback is seen at once. */
const isFresh = (cacheControl) =>
  cacheControl.includes('max-age=0') && cacheControl.includes('must-revalidate');

export function collectProductionProbeFailures(probe) {
  return [
    ...validateHub(probe.hub),
    ...validateApexRedirect(probe.apexRedirect),
    ...validateAssets({
      idPrefix: 'asset',
      ownerUrl: HUB_URL,
      expectedPaths: assetsOf(probe.hub?.body, HUB_URL),
      assets: probe.assets ?? [],
    }),
    ...MOUNTED.flatMap((game) => [
      ...validateGame(game, probe[game.versionKey]),
      ...validateAssets({
        idPrefix: `${game.short}-asset`,
        ownerUrl: game.url,
        expectedPaths: assetsOf(probe[game.versionKey]?.body, game.url),
        assets: probe[`${game.versionKey}Assets`] ?? [],
        missingHashedId: `${game.short}-no-hashed-assets`,
      }),
    ]),
    ...validateVersion(probe.version),
    ...validateGone(probe.gone),
  ];
}

function validateHub(hub) {
  const failures = [];
  if (hub?.error !== undefined) {
    return [failure('hub-fetch-error', hub.url ?? HUB_URL, hub.error)];
  }
  if (hub?.status !== 200) {
    failures.push(failure('hub-status', hub?.url ?? HUB_URL, `status ${hub?.status}; want 200`));
  }
  const body = hub?.body ?? '';
  if (!/ha\.ggis Hub/i.test(body)) {
    failures.push(failure('hub-html-marker', hub?.url ?? HUB_URL, 'missing ha.ggis Hub marker'));
  }
  if (SOURCE_MAP_PATTERN.test(body)) {
    failures.push(
      failure('hub-source-map-reference', hub?.url ?? HUB_URL, 'HTML references a source map')
    );
  }

  failures.push(...validateRequiredHeaders('hub', hub?.url ?? HUB_URL, hub?.headers ?? {}));

  const cacheControl = hub?.headers?.['cache-control'] ?? '';
  if (!isFresh(cacheControl)) {
    failures.push(
      failure(
        'hub-cache-control',
        hub?.url ?? HUB_URL,
        `cache-control ${cacheControl}; want max-age=0, must-revalidate`
      )
    );
  }

  const hashedAssets = extractAssetPaths(body).filter(
    (asset) => asset.startsWith('/assets/') && HASHED_ASSET_PATTERN.test(asset)
  );
  if (hashedAssets.length === 0) {
    failures.push(
      failure('hub-no-hashed-assets', hub?.url ?? HUB_URL, 'no hashed /assets/* references found')
    );
  }

  return failures;
}

function validateRequiredHeaders(idPrefix, url, headers) {
  const failures = [];
  for (const { name, value } of requiredProductionHeaders) {
    const actual = headers[name];
    if (actual !== value) {
      failures.push(
        failure(
          `${idPrefix}-missing-header`,
          url,
          `${name}: got ${actual ?? '<missing>'}; want ${value}`
        )
      );
    }
  }

  const csp = headers['content-security-policy'] ?? '';
  for (const snippet of REQUIRED_CSP_SNIPPETS) {
    if (!csp.includes(snippet)) {
      failures.push(failure(`${idPrefix}-csp`, url, `missing CSP snippet ${snippet}`));
    }
  }
  return failures;
}

/** After a deploy, somebody still asks for the last one's scripts. A page that is kept is worse than none. */
function validateGone(gone) {
  const at = gone?.url ?? GONE_URL;
  if (gone?.error !== undefined) return [failure('gone-fetch-error', at, gone.error)];
  const kept = /immutable/.test(gone?.headers?.['cache-control'] ?? '');
  if (gone?.status === 404 && !kept) return [];
  return [
    failure('gone-status', at, `status ${gone?.status}${kept ? ', immutable' : ''}; want 404`),
  ];
}

function validateApexRedirect(apexRedirect) {
  if (apexRedirect?.error !== undefined) {
    return [failure('apex-fetch-error', apexRedirect.url ?? APEX_PROBE_URL, apexRedirect.error)];
  }
  const failures = [];
  if (![301, 302, 307, 308].includes(apexRedirect?.status)) {
    failures.push(
      failure(
        'apex-redirect-status',
        apexRedirect?.url ?? APEX_PROBE_URL,
        `status ${apexRedirect?.status}; want 30x redirect`
      )
    );
  }
  const location = apexRedirect?.headers?.location ?? '';
  if (location !== EXPECTED_APEX_LOCATION) {
    failures.push(
      failure(
        'apex-redirect-target',
        apexRedirect?.url ?? APEX_PROBE_URL,
        `location ${location || '<missing>'}; want ${EXPECTED_APEX_LOCATION}`
      )
    );
  }
  return failures;
}

function validateAssets({ idPrefix, ownerUrl, expectedPaths, assets, missingHashedId }) {
  const failures = [];
  const hashedExpectedPaths = expectedPaths.filter((assetPath) =>
    HASHED_ASSET_PATTERN.test(assetPath)
  );
  if (hashedExpectedPaths.length === 0) {
    failures.push(
      failure(
        missingHashedId ?? `${idPrefix}-none-hashed`,
        ownerUrl,
        `no hashed ${new URL(ownerUrl).pathname}assets/* references found`
      )
    );
  }
  if (assets.length !== expectedPaths.length) {
    failures.push(
      failure(
        `${idPrefix}-count`,
        ownerUrl,
        `fetched ${assets.length} assets; expected ${expectedPaths.length}`
      )
    );
  }
  for (const asset of assets) {
    if (asset.error !== undefined) {
      failures.push(failure(`${idPrefix}-fetch-error`, asset.url, asset.error));
      continue;
    }
    if (asset.status !== 200) {
      failures.push(failure(`${idPrefix}-status`, asset.url, `status ${asset.status}; want 200`));
    }
    if (!HASHED_ASSET_PATTERN.test(new URL(asset.url).pathname)) {
      failures.push(
        failure(`${idPrefix}-not-hashed`, asset.url, 'asset filename is not content-hashed')
      );
    }
    const cacheControl = asset.headers?.['cache-control'] ?? '';
    if (!cacheControl.includes('max-age=31536000') || !cacheControl.includes('immutable')) {
      failures.push(
        failure(
          `${idPrefix}-not-immutable`,
          asset.url,
          `cache-control ${cacheControl}; want one-year immutable`
        )
      );
    }
    if (SOURCE_MAP_PATTERN.test(asset.body ?? '')) {
      failures.push(
        failure(`${idPrefix}-source-map-reference`, asset.url, 'asset references a source map')
      );
    }
  }
  return failures;
}

function validateGame(game, page) {
  const at = page?.url ?? game.url;
  if (page?.error !== undefined) {
    return [failure(`${game.short}-fetch-error`, at, page.error)];
  }
  const failures = [];
  const type = page?.headers?.['content-type'] ?? '';
  const must = (ok, id, detail) => {
    if (!ok) failures.push(failure(`${game.short}-${id}`, at, detail));
  };
  must(page?.url === game.url, 'route-url', `want same-origin route ${game.url}`);
  must(page?.status === 200, 'status', `status ${page?.status}; want 200`);
  must(/^text\/html\b/i.test(type), 'content-type', `content-type ${type}; want text/html`);
  // A game that is not mounted falls through to the hub's own page, which is why this looks.
  must(game.marker.test(page?.body ?? ''), 'html-marker', `the page does not say ${game.marker}`);
  const cacheControl = page?.headers?.['cache-control'] ?? '';
  must(
    isFresh(cacheControl),
    'cache-control',
    `cache-control ${cacheControl || '<missing>'}; want max-age=0, must-revalidate`
  );
  failures.push(...validateRequiredHeaders(game.short, at, page?.headers ?? {}));
  return failures;
}

function validateVersion(version) {
  if (version?.error !== undefined) {
    return [failure('version-fetch-error', version.url ?? VERSION_URL, version.error)];
  }
  const failures = [];
  if (version?.status !== 200) {
    failures.push(
      failure('version-status', version?.url ?? VERSION_URL, `status ${version?.status}; want 200`)
    );
  }
  if (!/^application\/json\b/i.test(version?.headers?.['content-type'] ?? '')) {
    failures.push(
      failure(
        'version-content-type',
        version?.url ?? VERSION_URL,
        `content-type ${version?.headers?.['content-type'] ?? '<missing>'}; want application/json`
      )
    );
  }
  const cacheControl = version?.headers?.['cache-control'] ?? '';
  if (!isFresh(cacheControl)) {
    failures.push(
      failure(
        'version-cache-control',
        version?.url ?? VERSION_URL,
        `cache-control ${cacheControl}; want max-age=0, must-revalidate`
      )
    );
  }

  let manifest;
  try {
    manifest = JSON.parse(version?.body ?? '');
  } catch (error) {
    failures.push(
      failure('version-json', version?.url ?? VERSION_URL, `invalid JSON: ${error.message}`)
    );
    return failures;
  }

  if (manifest.schema !== 1) {
    failures.push(
      failure('version-schema', version?.url ?? VERSION_URL, `schema ${manifest.schema}; want 1`)
    );
  }
  if (Number.isNaN(Date.parse(manifest.generatedAt ?? ''))) {
    failures.push(
      failure(
        'version-generated-at',
        version?.url ?? VERSION_URL,
        'generatedAt is not an ISO timestamp'
      )
    );
  }
  if (manifest.hub?.packageName !== 'ha-ggis-hub') {
    failures.push(
      failure(
        'version-hub-name',
        version?.url ?? VERSION_URL,
        'hub.packageName must be ha-ggis-hub'
      )
    );
  }
  if (!SHA_1_PATTERN.test(manifest.hub?.git?.commit ?? '')) {
    failures.push(
      failure(
        'version-hub-commit',
        version?.url ?? VERSION_URL,
        'hub.git.commit must be a 40-hex git SHA'
      )
    );
  }
  if (typeof manifest.hub?.git?.dirty !== 'boolean') {
    failures.push(
      failure('version-hub-dirty', version?.url ?? VERSION_URL, 'hub.git.dirty must be boolean')
    );
  }
  for (const game of MOUNTED) {
    const { route, source, build } = manifest[game.versionKey] ?? {};
    const must = (ok, id, detail) => {
      if (!ok) {
        const where = version?.url ?? VERSION_URL;
        failures.push(failure(`version-${game.short}-${id}`, where, detail));
      }
    };
    must(route === game.route, 'route', `${game.versionKey}.route must be ${game.route}`);
    // A game can be deployed from a folder that is not a git checkout, and then says so.
    const unknown = source?.present === false && source.commit === null;
    must(
      unknown || SHA_1_PATTERN.test(source?.commit ?? ''),
      'commit',
      `${game.versionKey}.source.commit must be a 40-hex git SHA, or null if not from git`
    );
    must(
      unknown || typeof source?.dirty === 'boolean',
      'dirty',
      `${game.versionKey}.source.dirty must be boolean`
    );
    must(build?.mounted === true, 'build', `${game.versionKey} is not mounted`);
    if (build?.mounted !== true) continue;
    must(
      Number.isInteger(build.assetCount) && build.assetCount > 0,
      'asset-count',
      `${game.versionKey}.build.assetCount must be positive`
    );
    for (const [id, key] of [
      ['fingerprint', 'fingerprint'],
      ['index-sha', 'indexSha256'],
    ])
      must(
        SHA_256_PATTERN.test(build[key] ?? ''),
        id,
        `${game.versionKey}.build.${key} must be sha256`
      );
  }
  return failures;
}

function failure(id, url, detail) {
  return { id, url, detail };
}

export async function runProductionProbe() {
  const page = async (url) => {
    const body = await fetchText(url, { redirect: 'follow' });
    const paths = body.error === undefined ? assetsOf(body.body, url) : [];
    const get = (path) => fetchText(new URL(path, HUB_URL).href, { redirect: 'follow' });
    return [body, await Promise.all(paths.map(get))];
  };
  const [[hub, assets], apexRedirect, version, gone, games] = await Promise.all([
    page(HUB_URL),
    fetchText(APEX_PROBE_URL, { redirect: 'manual' }),
    fetchText(VERSION_URL, { redirect: 'follow' }),
    fetchText(GONE_URL, { redirect: 'follow' }),
    Promise.all(
      MOUNTED.map(async (game) => {
        const [body, its] = await page(game.url);
        return [
          [game.versionKey, body],
          [`${game.versionKey}Assets`, its],
        ];
      })
    ),
  ]);
  return { hub, assets, apexRedirect, version, gone, ...Object.fromEntries(games.flat()) };
}

async function fetchText(url, init) {
  try {
    const response = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs()),
    });
    return {
      url,
      status: response.status,
      headers: lowerCaseHeaders(response.headers),
      body: await response.text(),
    };
  } catch (error) {
    return {
      url,
      error:
        error.cause?.code !== undefined
          ? `${error.cause.code}: ${error.cause.hostname ?? url}`
          : error.message,
    };
  }
}

function timeoutMs() {
  const raw = Number.parseInt(process.env.HAGGIS_PRODUCTION_TIMEOUT_MS ?? '', 10);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_TIMEOUT_MS;
}

function lowerCaseHeaders(headers) {
  return Object.fromEntries(
    [...headers.entries()].map(([name, value]) => [name.toLowerCase(), value])
  );
}

async function main() {
  const probe = await runProductionProbe();
  const failures = collectProductionProbeFailures(probe);
  if (failures.length > 0) {
    console.error(
      `production-check FAILED (${failures.length} issue${failures.length === 1 ? '' : 's'})`
    );
    for (const productionFailure of failures) {
      console.error(
        `- [${productionFailure.id}] ${productionFailure.url} — ${productionFailure.detail}`
      );
    }
    process.exitCode = 1;
    return;
  }
  console.log(
    `production-check OK — ha.ggis.xyz, ggis.xyz redirect, headers/CSP, immutable assets, ${GAME_MOUNTS.map((mount) => mount.route).join(', ')} and /__version verified`
  );
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
