import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: {
    sourcemap: false,
    target: 'es2022',
    // three.js is most of the bundle and there is nothing on the page without it.
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: 'node',
    globals: true,
    // Prevent Claude Code worktrees under .claude/ from contributing
    // test files to vitest discovery.
    exclude: ['**/node_modules/**', '**/.claude/**'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: [
        'src/**/*.test.ts',
        'src/**/*.d.ts',
        // Everything below draws, plays or listens: it needs a canvas, WebGL or
        // WebAudio, so a node test can only pretend to run it. The browser smokes,
        // the visual gate and the soak run it for real. Rules that decide
        // anything (plan, sim, saves, registry) are not on this list. See ADR-0010.
        'src/hands.ts',
        'src/main.ts',
        'src/tunes.ts',
        ...[
          'audio',
          'bedroom',
          'beyond',
          'coo',
          'doors',
          'festive',
          'fire',
          'haggis',
          'keepsakes',
          'kit',
          'moor',
          'outside',
          'post',
          'props',
          'room',
          'stir',
          'summit',
          'tattie',
          'wireless',
        ].map((name) => `src/bothy/${name}.ts`),
      ],
      thresholds: {
        lines: 100,
        statements: 100,
        functions: 100,
        branches: 100,
      },
      reporter: ['text', 'json'],
    },
  },
});
