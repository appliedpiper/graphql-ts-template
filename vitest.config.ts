import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const src = (p: string) => fileURLToPath(new URL(`./src/${p}`, import.meta.url));

export default defineConfig({
  resolve: {
    // Must mirror `paths` in tsconfig.json.
    alias: [
      { find: /^@resolvers\/(.*)$/, replacement: `${src('resolvers')}/$1` },
      { find: /^@scalars\/(.*)$/, replacement: `${src('scalars')}/$1` },
      { find: /^@\/(.*)$/, replacement: `${src('')}$1` },
    ],
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/__tests__/**/*.test.ts', 'src/**/*.test.ts'],
    exclude: ['**/node_modules/**', 'src/__tests__/helpers/**'],
    setupFiles: ['src/__tests__/setup/vitest.setup.ts'],
    // Dummy values for the two required keys, so loading src/lib/env never
    // pulls the real secrets from app/.env into a test run.
    env: {
      CLERK_SECRET_KEY: 'sk_test_vitest_dummy',
      DATABASE_URL: 'postgres://vitest:unused@127.0.0.1:1/vitest',
    },
    // mongodb-memory-server and PGlite boot real databases.
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
});
