import { defineConfig } from 'vitest/config';

export default defineConfig({ test: {
  include: ['packages/**/*.spec.ts', 'apps/web/contracts/**/*.spec.ts', 'apps/web/backend/**/*.spec.ts', 'apps/web/lib/**/*.spec.ts'],
  environment: 'node',
} });
