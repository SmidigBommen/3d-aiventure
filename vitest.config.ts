import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The tests of the creature models read the files themselves (`?inline`).
  assetsInclude: ['**/*.glb'],
  test: {
    include: ['client/src/**/*.test.ts', 'holdout/**/*.test.ts'],
    environment: 'node',
  },
});
