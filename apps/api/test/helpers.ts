import { sql } from 'drizzle-orm';

import { db } from '../src/db/client.js';
import { env } from '../src/env.js';

// Esvazia todas as tabelas. Só roda se o banco for o de testes.
export async function resetDatabase() {
  if (!new URL(env.DATABASE_URL).pathname.endsWith('_test')) {
    throw new Error('resetDatabase só pode rodar em banco terminado em _test.');
  }

  await db.execute(sql`truncate table proposal_items, proposals, clients, users cascade`);
}
