import { builds, slates, sql, type AnyDb } from '@fantasy/db';
import { freshDb, rowsOf } from '@fantasy/db/testing';
import { GraphQLError } from 'graphql';

import { fantasyDataSource } from '@/datasources/postgres';
import { UNAUTHENTICATED } from '@/lib/auth/guards';

const ALICE = { userId: 'user_alice', role: 'user' as const };
const BOB = { userId: 'user_bob', role: 'user' as const };

describe('fantasyDataSource.asUser', () => {
  it('refuses an anonymous caller with UNAUTHENTICATED, before touching Postgres', async () => {
    const exploding = new Proxy({}, {
      get() {
        throw new Error('an anonymous request reached Postgres');
      },
    }) as AnyDb;

    const err = await fantasyDataSource(exploding, null).asUser(async () => 'never').catch((e) => e);

    expect(err).toBeInstanceOf(GraphQLError);
    expect((err as GraphQLError).extensions.code).toBe(UNAUTHENTICATED);
  });

  it("runs the query as app_user with the caller's Clerk id", async () => {
    const { db } = await freshDb();
    const result = await fantasyDataSource(db, ALICE).asUser((tx) =>
      tx.execute(sql`select current_user as role, app_current_user() as uid`),
    );
    expect(rowsOf(result)[0]).toEqual({ role: 'app_user', uid: 'user_alice' });
  });

  it("keeps one user's builds invisible to another", async () => {
    const { db } = await freshDb();
    const [slate] = await db
      .insert(slates)
      .values({ site: 'fanduel', season: 2026, week: 12, name: 'Main', salaryCap: 60000, rosterSlots: ['QB'] })
      .returning();
    await fantasyDataSource(db, ALICE).asUser((tx) =>
      tx.insert(builds).values({ ownerClerkId: ALICE.userId, slateId: slate!.id, name: "Alice's build" }),
    );

    const aliceSees = await fantasyDataSource(db, ALICE).asUser((tx) => tx.select().from(builds));
    const bobSees = await fantasyDataSource(db, BOB).asUser((tx) => tx.select().from(builds));

    expect(aliceSees.map((b) => b.name)).toEqual(["Alice's build"]);
    expect(bobSees).toEqual([]);
  });
});
