import pg from 'pg';
import { config } from './config.js';

pg.types.setTypeParser(1082, v => v); // date -> 'YYYY-MM-DD' sin zona horaria
pg.types.setTypeParser(1700, v => Number(v)); // numeric -> number
pg.types.setTypeParser(20, v => Number(v)); // bigint (count) -> number

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  ssl: config.databaseSsl ? { rejectUnauthorized: false } : undefined,
  max: Number(process.env.DB_POOL_MAX || 10),
  // En serverless conviene soltar pronto las conexiones inactivas.
  idleTimeoutMillis: Number(process.env.DB_IDLE_MS || 10000),
});

export const q = (text, params) => pool.query(text, params);
export const one = async (text, params) => (await pool.query(text, params)).rows[0] || null;
export const all = async (text, params) => (await pool.query(text, params)).rows;

export async function tx(fn) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    const r = await fn({
      q: (t, p) => c.query(t, p),
      one: async (t, p) => (await c.query(t, p)).rows[0] || null,
      all: async (t, p) => (await c.query(t, p)).rows,
    });
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
