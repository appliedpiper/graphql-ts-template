import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ENVSchema, loadEnvFiles } from '@/lib/env';

// Temp directories only: these tests never read or write a real .env.
function dirWith(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'gql-env-'));
  for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), body);
  return dir;
}

describe('loadEnvFiles', () => {
  it('loads the app-level .env', () => {
    const app = dirWith({ '.env': 'CLERK_SECRET_KEY=sk_from_app\nDATABASE_URL=postgres://app\n' });
    const target: NodeJS.ProcessEnv = {};
    loadEnvFiles([app], target);
    expect(target).toMatchObject({ CLERK_SECRET_KEY: 'sk_from_app', DATABASE_URL: 'postgres://app' });
  });

  it('lets the app .env win over the package fallback, which only fills gaps', () => {
    const app = dirWith({ '.env': 'GQL_PORT=4100\n' });
    const pkg = dirWith({ '.env': 'GQL_PORT=4000\nDB_NAME=from_package\n' });
    const target: NodeJS.ProcessEnv = {};
    loadEnvFiles([app, pkg], target);
    expect(target.GQL_PORT).toBe('4100');
    expect(target.DB_NAME).toBe('from_package');
  });

  it('never overrides a value already in the environment (how compose sets container hostnames)', () => {
    const app = dirWith({ '.env': 'DATABASE_URL=postgres://localhost/db\n' });
    const target: NodeJS.ProcessEnv = { DATABASE_URL: 'postgres://postgres:5432/db' };
    loadEnvFiles([app], target);
    expect(target.DATABASE_URL).toBe('postgres://postgres:5432/db');
  });

  it('skips a directory with no env files', () => {
    const target: NodeJS.ProcessEnv = {};
    loadEnvFiles([dirWith({})], target);
    expect(target).toEqual({});
  });
});

describe('ENVSchema', () => {
  it('requires only the Clerk secret and DATABASE_URL; the rest default for local dev', () => {
    const env = ENVSchema.parse({ CLERK_SECRET_KEY: 'sk', DATABASE_URL: 'postgres://x' });
    expect(env).toMatchObject({
      GQL_PORT: '4000',
      PUBLIC_URL: 'http://localhost',
      MONGO_URI: 'mongodb://localhost:27017',
      DB_NAME: 'graphql_template',
    });
  });

  it.each(['CLERK_SECRET_KEY', 'DATABASE_URL'])('refuses to boot without %s', (key) => {
    const full = { CLERK_SECRET_KEY: 'sk', DATABASE_URL: 'postgres://x' } as Record<string, string>;
    delete full[key];
    expect(() => ENVSchema.parse(full)).toThrow(key);
  });
});
