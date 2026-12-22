import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Some tests play a whole job. That takes a few seconds here and longer on a busy machine.
    testTimeout: 60_000,
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts', 'tools/**/*.test.ts'],
    coverage: { include: ['src/kernel/**', 'src/world/**', 'src/features/**'], reporter: ['text-summary'] },
  },
});
