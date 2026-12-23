import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { normalizePath } from 'vite';
import { describe, expect, it } from 'vitest';
import { leanThree } from './lean-three.ts';

const THREE = join(dirname(createRequire(import.meta.url).resolve('three')), '..');
const CHUNKS = join(THREE, 'src', 'renderers', 'shaders', 'ShaderChunk');
/** Vite names a file with forward slashes on every system, and Node with the system's own. */
const idOf = (...path: string[]): string => normalizePath(join(...path));

const SHADER = 'export default `\n\t// What it is for\n\tfloat a = 1.0;\n`;';
const transform = leanThree().transform as (code: string, id: string) => string | undefined;

describe('leanThree', () => {
  it("squeezes three's shaders, by the name Vite gives them", () => {
    expect(transform(SHADER, idOf(CHUNKS, 'common.glsl.js'))).toBe(
      'export default `\nfloat a = 1.0;\n`;'
    );
  });

  it('leaves everything else as it is', () => {
    expect(transform(SHADER, idOf(THREE, 'src', 'Three.js'))).toBeUndefined();
    expect(transform(SHADER, idOf(THREE, '..', 'ours', 'src', 'fog.glsl.js'))).toBeUndefined();
  });
});
