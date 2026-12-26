import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['{packages,instruments,modules,harnesses}/*/test/**/*.test.ts', '{bundle,test}/**/*.test.ts'],
    setupFiles: ['test/setup.ts'],
    testTimeout: 120_000,
    pool: 'threads',
  },
});
