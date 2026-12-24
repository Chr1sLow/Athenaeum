// Usage (from the project folder, with the database running):
//   npm run books:reimport
// Rebuilds every book's text from its original file (e.g. after the importers change). Reading
// progress, pins and collections are kept.
import { config } from '../config.ts';
import { createDb } from '../db/client.ts';
import { reimportBooks } from '../importers/reimport.ts';

const { db, sql } = createDb(config.DATABASE_URL);
try {
  const { updated, failed } = await reimportBooks(db);
  console.log(`Rebuilt the text of ${updated} book${updated === 1 ? '' : 's'}.`);
  if (failed) {
    console.error(`${failed} book${failed === 1 ? '' : 's'} could not be re-read and ${failed === 1 ? 'was' : 'were'} left alone.`);
    process.exitCode = 1;
  }
} finally {
  await sql.end();
}
