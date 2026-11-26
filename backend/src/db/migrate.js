/**
 * Applies schema.sql to the configured database.
 * Usage: npm run migrate
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { pool } from './pool.js';

const schemaPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'schema.sql');

/** Creates all tables and indexes if they do not exist yet. */
export async function migrate() {
  const sql = await readFile(schemaPath, 'utf8');
  await pool.query(sql);
}

// Run directly from the CLI (`npm run migrate`).
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  migrate()
    .then(() => {
      console.log('[migrate] schema applied');
      return pool.end();
    })
    .catch((error) => {
      console.error('[migrate] failed:', error);
      process.exit(1);
    });
}
