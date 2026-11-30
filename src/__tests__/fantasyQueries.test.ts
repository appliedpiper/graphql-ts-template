// End to end through Apollo: bearer token -> verifier -> context -> withAuth
// guard -> asUser (row-level security) -> Postgres (in-memory PGlite).
import { ApolloServer } from '@apollo/server';
import type { KeyValueCache } from '@apollo/utils.keyvaluecache';
import { freshDb } from '@fantasy/db/testing';

import { createContext } from '@/context/context';
import type { SessionIdentity } from '@/lib/auth/verifySession';
import { resolvers } from '@/resolvers/resolvers';
import { typeDefs } from '@/schema/typeDefs';

// The template's Mongo example is not under test here.
vi.mock('@/datasources/mongo', () => ({ initMongo: vi.fn(async () => ({ users: {}, orders: {} })) }));

const cache = { get: async () => undefined, set: async () => {}, delete: async () => {} } as KeyValueCache<string>;
const TEAMS = /* GraphQL */ `query { teams { id abbr name } }`;

type TeamsResult = { teams: Array<{ id: string; abbr: string; name: string }> };

async function run(authorization: string | undefined, identity: SessionIdentity | null) {
  const { db } = await freshDb();
  const server = new ApolloServer({ typeDefs, resolvers });
  const contextValue = await createContext({
    cache,
    req: { headers: authorization ? { authorization } : {} },
    verifySession: async () => identity,
    fantasyDb: db,
  });
  const res = await server.executeOperation<TeamsResult>({ query: TEAMS }, { contextValue });
  if (res.body.kind !== 'single') throw new Error('expected a single result');
  return res.body.singleResult;
}

describe('Query.teams (Postgres)', () => {
  it('returns all 32 teams, by abbreviation, to a signed-in user', async () => {
    const result = await run('Bearer t', { userId: 'user_alice', role: 'user' });

    expect(result.errors).toBeUndefined();
    const teams = result.data!.teams;
    expect(teams).toHaveLength(32);
    expect(teams[0]).toMatchObject({ abbr: 'ARI', name: 'Arizona Cardinals' });
    expect(teams.map((t) => t.abbr)).toEqual([...teams.map((t) => t.abbr)].sort());
    expect(teams.map((t) => t.abbr)).toEqual(expect.arrayContaining(['JAX', 'LAR', 'WAS']));
    expect(typeof teams[0]!.id).toBe('string');
  });

  it('refuses an anonymous request with UNAUTHENTICATED and no data', async () => {
    const result = await run(undefined, null);

    expect(result.data).toBeNull();
    expect(result.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
  });

  it('refuses a request whose token fails verification', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const result = await run('Bearer forged', null);
    warn.mockRestore();

    expect(result.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
  });
});
