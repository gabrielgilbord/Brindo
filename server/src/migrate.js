// Ejecuta en orden los .sql de server/migrations que no se hayan aplicado.
import fs from 'node:fs';
import path from 'node:path';
import { pool } from './db.js';
import { ROOT } from './config.js';

export async function migrate({ log = console.log } = {}) {
  await pool.query(`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`);
  const dir = path.join(ROOT, 'server', 'migrations');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  const done = new Set((await pool.query('select name from schema_migrations')).rows.map(r => r.name));
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    const c = await pool.connect();
    try {
      await c.query('begin');
      await c.query(sql);
      await c.query('insert into schema_migrations(name) values ($1)', [f]);
      await c.query('commit');
      log(`migración aplicada: ${f}`);
    } catch (e) {
      await c.query('rollback');
      throw new Error(`Error en ${f}: ${e.message}`);
    } finally { c.release(); }
  }
}

if (process.argv[1] && process.argv[1].endsWith('migrate.js')) {
  migrate().then(() => pool.end()).catch(e => { console.error(e.message); process.exit(1); });
}
