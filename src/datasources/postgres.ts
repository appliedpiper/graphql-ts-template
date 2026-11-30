import { createDb, withUser, type AnyDb, type UserTx } from '@fantasy/db';

import { unauthenticatedError } from '@/lib/auth/guards';
import type { SessionIdentity } from '@/lib/auth/verifySession';

// /////////////////////////////////////////////////
//  Postgres (fantasy data) — alongside MongoDB    //
// /////////////////////////////////////////////////
//
// The fantasy app's data lives in Postgres (schema, migrations and row-level
// security in app/packages/db). MongoDB stays as the template's working
// reference example (users/orders) and is untouched.
//
// Unlike initMongo (called per request), the pool is created once at startup
// and injected into createContext, so tests pass an in-memory PGlite instead.

let pool: ReturnType<typeof createDb>['pool'] | null = null;
let db: AnyDb | null = null;

/** Creates the process-wide pool on first call. */
export function initPostgres(connectionString: string): AnyDb {
  if (!db) {
    const created = createDb(connectionString);
    pool = created.pool;
    db = created.db as unknown as AnyDb;
    console.log('✅ Postgres pool ready (connects on first query)');
  }
  return db;
}

export async function closePostgres(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    db = null;
  }
}

/**
 * What resolvers get as `dataSources.fantasy`.
 *
 * There is deliberately no unrestricted handle here. Every query runs inside
 * `asUser`, i.e. as the restricted `app_user` role with the caller's Clerk id,
 * so Postgres row-level security scopes owned data (builds, lineups, contests,
 * sim runs) to the caller and makes shared data (players, slates,
 * projections) read-only. A resolver cannot read another user's rows even if
 * it forgets a WHERE clause.
 */
export type FantasyDataSource = {
  asUser<T>(fn: (tx: UserTx) => Promise<T>): Promise<T>;
};

export function fantasyDataSource(database: AnyDb, auth: SessionIdentity | null): FantasyDataSource {
  return {
    asUser(fn) {
      // The withAuth guards already refuse anonymous callers before a resolver
      // runs; this is the second line, so a resolver reached some other way
      // still can't query without an identity.
      if (!auth) return Promise.reject(unauthenticatedError());
      return withUser(database, auth.userId, fn);
    },
  };
}
