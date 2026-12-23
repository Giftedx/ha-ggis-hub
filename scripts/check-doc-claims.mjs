// Checks that the documents are still true, as far as a script can:
// - every relative link, picture and #heading in a Markdown file leads somewhere;
// - every scripts/, src/ or docs/ path written as code in the current documents exists;
// - the lists of gates match tools/haggis-eval/slices.json;
// - nothing says that a checksum is a cryptographic signature.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** These say what was true when they were written, so they may name files that are gone. */
const isHistory = (file) => file === 'CHANGELOG.md' || file.startsWith('docs/decisions/');

const CRYPTO_SIGNING_PATTERN = /\bcryptographically signed\b/i;
const CRYPTO_NEGATION_PATTERN = /\bnot\s+(?:a\s+)?cryptographically signed\b/i;
const SIGNED_JSON_PATTERN = /\bsigned JSON reports?\b/i;
const SIGNED_JSON_QUALIFIER_PATTERN = /\b(?:FNV-signed|tamper-evident)\b/i;
const SIGNED_JSON_NEGATION_PATTERN =
  /\b(?:not|never|does not|do not|without)\b[^.]{0,100}\bsigned JSON reports?\b/i;

export function formatPlainGateList(gates) {
  return gates.join(' + ');
}

export function formatBacktickGateList(gates) {
  return gates.map((gate) => `\`${gate}\``).join(', ');
}

/**
 * `files` has the text of everything to read, by its path. `tracked` is the path of every file in
 * the repository, whether or not it can be read as text.
 */
export function collectDocClaimFailures({ files, tracked, slicesConfig }) {
  const exists = new Set(tracked);
  for (const file of tracked)
    for (let dir = path.posix.dirname(file); dir !== '.'; dir = path.posix.dirname(dir))
      exists.add(dir);

  const failures = Object.entries(files).flatMap(([file, text]) => [
    ...collectForbiddenLineFailures(file, text),
    ...(file.endsWith('.md') ? collectDeadLinks(file, text, files, exists) : []),
    ...(file.endsWith('.md') && !isHistory(file) ? collectDeadPaths(file, text, exists) : []),
  ]);
  return [...failures, ...collectGateListFailures(files, slicesConfig)];
}

function collectGateListFailures(files, slicesConfig) {
  const preMergeGates = slicesConfig.slices?.['pre-merge']?.gates;
  if (!Array.isArray(preMergeGates) || preMergeGates.length === 0) {
    return [
      {
        id: 'missing-pre-merge-slice',
        file: 'tools/haggis-eval/slices.json',
        line: 0,
        detail: 'slices.json must declare a non-empty pre-merge gate list',
      },
    ];
  }
  const requiredSnippets = [
    { file: 'package.json', snippet: '"docs:claims": "node scripts/check-doc-claims.mjs"' },
    { file: 'package.json', snippet: '"verify": "node scripts/run-pnpm-sequence.mjs docs:claims ' },
    {
      file: 'tools/haggis-eval/README.md',
      snippet: `\`pre-merge\` (${formatPlainGateList(preMergeGates)})`,
    },
    {
      file: 'docs/testing.md',
      snippet: `The pre-merge slice runs ${formatBacktickGateList(preMergeGates)}.`,
    },
  ];
  return requiredSnippets
    .filter(({ file, snippet }) => !(files[file] ?? '').includes(snippet))
    .map(({ file, snippet }) => ({
      id: 'missing-required-snippet',
      file,
      line: 0,
      detail: `missing required snippet: ${snippet}`,
    }));
}

function collectForbiddenLineFailures(file, text) {
  const failures = [];
  text.split(/\r?\n/).forEach((line, index) => {
    const at = { file, line: index + 1, detail: line.trim() };
    if (CRYPTO_SIGNING_PATTERN.test(line) && !CRYPTO_NEGATION_PATTERN.test(line)) {
      failures.push({ id: 'crypto-signing-overclaim', ...at });
    }
    if (
      SIGNED_JSON_PATTERN.test(line) &&
      !SIGNED_JSON_QUALIFIER_PATTERN.test(line) &&
      !SIGNED_JSON_NEGATION_PATTERN.test(line)
    ) {
      failures.push({ id: 'generic-signed-report-claim', ...at });
    }
  });
  return failures;
}

/** The text with everything the pattern finds blanked out, and every line still where it was. */
const blank = (text, pattern) => text.replace(pattern, (found) => found.replace(/[^\n]/g, ' '));
const FENCED = /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1[`~]*[ \t]*$|$(?![\s\S]))/gm;
const COMMENT = /<!--[\s\S]*?-->/g;
const CODE = /(?<!`)(`+)(?!`)((?:(?!\n\s*\n)[\s\S])*?[^`])\1(?!`)/g;
const LINKS = [
  /\]\(\s*(?:<([^>\n]*)>|([^\s()]*(?:\([^\s()]*\)[^\s()]*)*))(?:\s+["'(][^)]*)?\s*\)/g, // [a](b)
  /^ {0,3}\[[^\]\n]+\]:\s*<?([^\s>]+)/gm, // [a]: b
  /\s(?:href|src)\s*=\s*["']([^"']*)["']/gi, // <a href="b">, <img src="b">
];
const lineAt = (text, index) => text.slice(0, index).split('\n').length;

/** What GitHub calls a heading in a link to it. */
export function slugOf(heading) {
  return heading
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/&[a-z]+;/gi, '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '')
    .replaceAll(' ', '-');
}

/** Everything in a Markdown file that a #link can go to. */
export function anchorsOf(text) {
  const anchors = new Set(),
    prose = blank(blank(text, FENCED), COMMENT);
  const headings = prose.matchAll(/^ {0,3}#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$|^(\S.*)\n(?:=+|-+)$/gm);
  for (const [, hashed, underlined] of headings) {
    const slug = slugOf(hashed ?? underlined);
    let name = slug;
    for (let i = 1; anchors.has(name); i++) name = `${slug}-${i}`; // A heading used twice.
    anchors.add(name);
  }
  for (const [, id] of prose.matchAll(/\s(?:id|name)\s*=\s*["']([^"']+)["']/gi)) anchors.add(id);
  return anchors;
}

function collectDeadLinks(file, text, files, exists) {
  const failures = [];
  const prose = blank(blank(blank(text, FENCED), COMMENT), CODE);
  for (const pattern of LINKS)
    for (const match of prose.matchAll(pattern)) {
      const link = match[1] ?? match[2] ?? '';
      if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(link)) continue; // Another site.
      const fail = (id, detail) =>
        failures.push({ id, file, line: lineAt(text, match.index), detail });
      const [target, anchor] = link.split('#');
      const plain = decode(target.split('?')[0]);
      // GitHub reads a leading / as the top of the repository.
      const to = plain.startsWith('/')
        ? path.posix.normalize(plain.slice(1))
        : plain === ''
          ? file
          : path.posix.join(path.posix.dirname(file), plain);
      const bare = to.replace(/\/$/, '');
      if (bare !== '.' && !exists.has(bare)) fail('dead-link', `${link}: there is no ${bare}`);
      else if (anchor && files[bare] !== undefined && bare.endsWith('.md'))
        if (!anchorsOf(files[bare]).has(decode(anchor)))
          fail('dead-anchor', `${link}: no heading in ${bare} makes #${anchor}`);
    }
  return failures;
}

function decode(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Paths in `code`, with what may follow them in a command or a code reference left off. */
function collectDeadPaths(file, text, exists) {
  const failures = [];
  const prose = blank(blank(text, FENCED), COMMENT);
  for (const match of prose.matchAll(CODE))
    for (const [word] of match[2].matchAll(
      /(?<![^\s"'(=])(?:\.\/)?(?:scripts|src|docs)\/[^\s"'`),;]*/g
    )) {
      if (/[*<>{}$…]|\.\.\./.test(word)) continue; // A pattern, or a place for a name.
      const named = word
        .replace(/^\.\//, '')
        .replace(/#.*$/, '')
        .replace(/:\d+(?:[:-]\d+)*$/, '')
        .replace(/[.:/]+$/, '');
      if (!exists.has(named))
        failures.push({
          id: 'dead-path',
          file,
          line: lineAt(text, match.index),
          detail: `\`${word}\`: there is no ${named}`,
        });
    }
  return failures;
}

export function readRepository(rootDir) {
  const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: rootDir, encoding: 'utf8' })
    .split('\0')
    .filter((file) => file !== '' && fs.existsSync(path.join(rootDir, file)));
  const read = tracked.filter(
    (file) =>
      file.endsWith('.md') || file.startsWith('.github/workflows/') || file === 'package.json'
  );
  return {
    tracked,
    files: Object.fromEntries(
      read.map((file) => [file, fs.readFileSync(path.join(rootDir, file), 'utf8')])
    ),
  };
}

export function readSlicesConfig(rootDir) {
  return JSON.parse(fs.readFileSync(path.join(rootDir, 'tools/haggis-eval/slices.json'), 'utf8'));
}

function main() {
  const rootDir = process.cwd();
  const repository = readRepository(rootDir);
  const failures = collectDocClaimFailures({
    ...repository,
    slicesConfig: readSlicesConfig(rootDir),
  });

  if (failures.length > 0) {
    console.error(
      `doc-claims FAILED (${failures.length} issue${failures.length === 1 ? '' : 's'})`
    );
    for (const failure of failures) {
      const location = failure.line > 0 ? `${failure.file}:${failure.line}` : failure.file;
      console.error(`- [${failure.id}] ${location} — ${failure.detail}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(`doc-claims OK — ${Object.keys(repository.files).length} files checked`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
