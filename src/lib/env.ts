import path from 'node:path';
import * as dotenvFlow from 'dotenv-flow';
import { z } from 'zod';

// ////////////////////////////////////////////////////////
//  Environment
// ////////////////////////////////////////////////////////
//
// One .env for the whole app: `app/.env` (the parent of this package) is read
// first, then this package's own .env files as an optional fallback. Values
// already in the environment always win: docker compose sets the container's
// hostnames (postgres, mongo) that way, and nothing here overrides them.
//
// Run from app/graphql (every pnpm script does), so `..` is app/.

/**
 * Loads each directory's dotenv-flow files (.env, .env.local,
 * .env.<NODE_ENV>, .env.<NODE_ENV>.local) into `target`, without overriding
 * keys that are already set. Earlier directories win over later ones.
 */
export function loadEnvFiles(dirs: string[], target: NodeJS.ProcessEnv = process.env): void {
  for (const dir of dirs) {
    const files = dotenvFlow.listFiles({ path: dir, node_env: target.NODE_ENV });
    if (files.length === 0) continue;
    const values = dotenvFlow.parse(files);
    for (const [key, value] of Object.entries(values)) {
      if (target[key] === undefined) target[key] = value;
    }
  }
}

// Only the two secrets are required; everything else has a local-dev default.
export const ENVSchema = z.object({
  GQL_PORT: z.string().default('4000'),
  PUBLIC_URL: z.string().default('http://localhost'),
  MONGO_URI: z.string().default('mongodb://localhost:27017'),
  DB_NAME: z.string().default('graphql_template'),

  // Verifies Clerk session tokens in the Apollo context. Required, and parsed
  // at import: the server refuses to boot without it rather than starting with
  // verification silently disabled. Same value as the web app's (one Clerk
  // instance). Find it in the Clerk dashboard: your application -> Settings ->
  // API keys -> View Clerk API keys.
  CLERK_SECRET_KEY: z.string().min(1),

  // Postgres for the fantasy data (app/packages/db). Required.
  DATABASE_URL: z.string().min(1),
});

loadEnvFiles([path.resolve(process.cwd(), '..'), process.cwd()]);

export default ENVSchema.parse(process.env);
