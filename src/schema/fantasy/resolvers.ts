import { asc, teams } from '@fantasy/db';

import type { QueryResolvers } from '@/__generated__/types';
import type { Context } from '@/context/context';

// Root Query fields backed by Postgres. Every query goes through
// dataSources.fantasy.asUser, so it runs as the caller under row-level
// security (see src/datasources/postgres.ts). Each field also needs a policy
// entry in src/resolvers/resolvers.ts.
export const fantasyQueryResolvers = {
  async teams(_parent, _args, { dataSources }) {
    const rows = await dataSources.fantasy.asUser((tx) =>
      tx.select().from(teams).orderBy(asc(teams.abbr)),
    );
    return rows.map((t) => ({ ...t, id: String(t.id) }));
  },
} satisfies Pick<QueryResolvers<Context>, 'teams'>;
