import { describe, expect, it } from 'vitest';

interface Failure {
  id: string;
  file: string;
  line: number;
  detail: string;
}
type Files = Record<string, string>;
interface ClaimsModule {
  anchorsOf: (text: string) => Set<string>;
  collectDocClaimFailures: (input: {
    files: Files;
    tracked: string[];
    slicesConfig: unknown;
  }) => Failure[];
  formatBacktickGateList: (gates: string[]) => string;
  formatPlainGateList: (gates: string[]) => string;
}

const { anchorsOf, collectDocClaimFailures, formatBacktickGateList, formatPlainGateList } =
  (await import(new URL('./check-doc-claims.mjs', import.meta.url).href)) as ClaimsModule;

const GATES = ['docs', 'ts', 'perf'];
const SLICES = { schema: 1, slices: { 'pre-merge': { gates: GATES } } };

const GOOD: Files = {
  'package.json':
    '"docs:claims": "node scripts/check-doc-claims.mjs", "verify": "node scripts/run-pnpm-sequence.mjs docs:claims typecheck"',
  'tools/haggis-eval/README.md': `\`pre-merge\` (${formatPlainGateList(GATES)})`,
  'docs/testing.md': `# Testing\n\nThe pre-merge slice runs ${formatBacktickGateList(GATES)}.`,
};
const ASSETS = ['docs/images/room.jpg', 'scripts/stage.mjs', 'src/bothy/sim.ts'];

/** What is wrong with a repository that is fine but for these files. */
const check = (files: Files, slicesConfig: unknown = SLICES): Failure[] => {
  const all = { ...GOOD, ...files };
  return collectDocClaimFailures({
    files: all,
    tracked: [...Object.keys(all), ...ASSETS],
    slicesConfig,
  });
};
const idsIn = (text: string, file = 'README.md'): string[] =>
  check({ [file]: text }).map((failure) => failure.id);

describe('what the gate lists say', () => {
  it('is content when they match slices.json', () => {
    expect(check({})).toEqual([]);
  });

  it.each(['tools/haggis-eval/README.md', 'docs/testing.md', 'package.json'])(
    'notices when %s does not',
    (file) => {
      expect(check({ [file]: 'nothing of the kind' })).toContainEqual(
        expect.objectContaining({ id: 'missing-required-snippet', file })
      );
    }
  );

  it('needs a list to compare with', () => {
    expect(check({}, { slices: {} })).toEqual([
      expect.objectContaining({ id: 'missing-pre-merge-slice' }),
    ]);
  });
});

describe('what is said of a checksum', () => {
  it.each([
    ['The report is cryptographically signed.', ['crypto-signing-overclaim']],
    ['The report is not cryptographically signed.', []],
    ['It writes a signed JSON report.', ['generic-signed-report-claim']],
    ['It writes an FNV-signed JSON report.', []],
    ['It writes a tamper-evident signed JSON report.', []],
    ['It does not write a signed JSON report.', []],
  ])('%s', (text, ids) => {
    expect(idsIn(text)).toEqual(ids);
    expect(idsIn(text, '.github/workflows/ci.yml')).toEqual(ids);
  });
});

describe('links', () => {
  it.each([
    '[a](docs/testing.md)',
    '[a](./docs/testing.md#testing)',
    '[a](docs/)',
    '[a](docs/testing.md "with a title")',
    '[a](<docs/testing.md>)',
    '[a](/docs/testing.md)',
    '[`a`](docs/testing.md)',
    '![a](docs/images/room.jpg)',
    '[![a](docs/images/room.jpg)](docs/testing.md)',
    '<img src="./docs/images/room.jpg" alt="" />',
    '[a]: docs/testing.md',
    '# Here\n\n[a](#here)',
    '[a](https://example.com/nothing.md) <a href="mailto:a@example.com">a</a>',
    'In code: `[a](nowhere.md)`.',
    '```md\n[a](nowhere.md)\n```',
    '<!-- [a](nowhere.md) -->',
  ])('follows %j', (text) => {
    expect(idsIn(text)).toEqual([]);
  });

  it.each([
    ['[a](docs/gone.md)', 'dead-link'],
    ['![a](docs/images/gone.jpg)', 'dead-link'],
    ['[![a](docs/images/gone.jpg)](docs/testing.md)', 'dead-link'],
    ['<img src="docs/images/gone.jpg" />', 'dead-link'],
    ['[a]: docs/gone.md', 'dead-link'],
    ['[a](../outside.md)', 'dead-link'],
    ['[a](docs/testing.md#gone)', 'dead-anchor'],
    ['[a](#gone)', 'dead-anchor'],
  ])('stops at %j', (text, id) => {
    expect(idsIn(text)).toEqual([id]);
  });

  it('starts from where the file is, and says where the bad link was', () => {
    const [failure, ...more] = check({
      'docs/decisions/0001.md': 'Fine: [a](../testing.md).\n\n[b](testing.md)',
    });
    expect(more).toEqual([]);
    expect(failure).toMatchObject({ id: 'dead-link', file: 'docs/decisions/0001.md', line: 3 });
    expect(failure!.detail).toContain('docs/decisions/testing.md');
  });
});

describe('headings', () => {
  it('names them as GitHub does', () => {
    const text = [
      '# ha.ggis Hub: how *it* is made',
      '## The `sim.ts` file & [its test](a.md)',
      '## Twice',
      '## Twice',
      '```sh\n# not a heading\n```',
      '<a id="by-hand"></a>',
      'Underlined\n---',
    ].join('\n\n');
    expect([...anchorsOf(text)]).toEqual([
      'haggis-hub-how-it-is-made',
      'the-simts-file--its-test',
      'twice',
      'twice-1',
      'underlined',
      'by-hand',
    ]);
  });
});

describe('paths written as code', () => {
  it.each([
    '`scripts/stage.mjs`',
    '`src/bothy/`',
    '`src/bothy/sim.ts:12`',
    '`node scripts/stage.mjs docs`',
    '`node scripts/shots-of.mjs/<folder>`',
    '`scripts/gate-*.mjs`',
    '`tools/haggis-eval/src/gone.go`',
    'Not as code: scripts/gone.mjs',
    '```sh\nnode scripts/gone.mjs\n```',
  ])('lets %j be', (text) => {
    expect(idsIn(text)).toEqual([]);
  });

  it.each(['`scripts/gone.mjs`', '`src/gone.ts`', '`node scripts/gone.mjs --all`', '`docs/gone/`'])(
    'notices %j',
    (text) => {
      expect(idsIn(text)).toEqual(['dead-path']);
    }
  );

  it('lets history name what is gone, but not link to it', () => {
    for (const file of ['CHANGELOG.md', 'docs/decisions/0001.md']) {
      expect(idsIn('`src/gone.ts`', file), file).toEqual([]);
      expect(idsIn('[a](src/gone.ts)', file), file).toEqual(['dead-link']);
    }
  });
});
