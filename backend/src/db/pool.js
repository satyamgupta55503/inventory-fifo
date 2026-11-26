/**
 * PostgreSQL connection pool and a small transaction helper.
 */
import pg from 'pg';
import { config } from '../config.js';

const { Pool, types } = pg;

// Return BIGINT (OID 20) as a JS number. Values here stay far below 2^53.
types.setTypeParser(20, (value) => Number(value));

export const pool = new Pool({
  connectionString: config.db.connectionString,
  ssl: config.db.ssl ? { rejectUnauthorized: false } : false,
  max: 10,
});

/**
 * Runs `work` inside a transaction. Commits on success and rolls back on any error.
 *
 * @template T
 * @param {(client: import('pg').PoolClient) => Promise<T>} work
 * @returns {Promise<T>}
 */
export async function withTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
