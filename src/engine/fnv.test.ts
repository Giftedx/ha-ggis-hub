import { describe, expect, it } from 'vitest';
import { fnv1a64 } from './fnv.ts';

describe('fnv1a64', () => {
  // The published vectors that the Go version in tools/haggis-eval is tested against too.
  it.each([
    ['', 0xcbf29ce484222325n],
    ['a', 0xaf63dc4c8601ec8cn],
    ['foobar', 0x85944171f73967e8n],
    ['chongo was here!\n', 0x46810940eff5f915n],
  ])('hashes %j', (text, digest) => {
    expect(fnv1a64([...new TextEncoder().encode(text)])).toBe(digest);
  });
});
