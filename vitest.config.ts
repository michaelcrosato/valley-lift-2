import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts', 'tools/**/*.test.ts'],
    coverage: { include: ['src/kernel/**', 'src/world/**', 'src/features/**'], reporter: ['text-summary'] },
  },
});
