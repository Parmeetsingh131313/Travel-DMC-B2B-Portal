import pg from 'pg';
import { config } from './config.js';

// Keep DATE columns as 'YYYY-MM-DD' strings (no timezone drift) and
// NUMERIC / COUNT values as JS numbers.
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1700, (v) => Number.parseFloat(v));
pg.types.setTypeParser(20, (v) => Number.parseInt(v, 10));

export const pool = new pg.Pool({ ...config.db, max: 10 });

/** Run a parameterised query. Never build SQL by concatenating user input. */
export const query = (text, params) => pool.query(text, params);

/** Run `fn` inside a transaction; rolls back if it throws. */
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
