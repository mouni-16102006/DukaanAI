import { env } from '../backend/src/config/env.js';
import { applySchema, openDatabase, runInTransaction } from '../backend/src/db/connection.js';
import { seedDatabase } from '../backend/src/db/seedData.js';

const reset = process.argv.includes('--reset');
const db = openDatabase(env.databasePath);

try {
  applySchema(db);
  const result = runInTransaction(db, () => seedDatabase(db, { forceReset: reset }));
  console.log(`Database ready at ${env.databasePath} (seeded=${result.seeded}, reset=${reset})`);
} finally {
  db.close();
}
