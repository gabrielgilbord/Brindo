// Punto de entrada para Vercel (staging). Toda petición pasa por Fastify, así la
// autenticación básica de staging protege también la web estática.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { ROOT } from '../src/config.js';
import { pool } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { buildApp } from '../src/app.js';

async function bootstrap() {
  const needsSetup = process.env.AUTO_MIGRATE !== 'false' || process.env.SEED_ON_EMPTY === 'yes';
  if (!needsSetup) { const app = await buildApp(); await app.ready(); return app; }
  const c = await pool.connect();
  try {
    // Evita que dos arranques en frío migren o siembren a la vez.
    await c.query('select pg_advisory_lock(727001)');
    if (process.env.AUTO_MIGRATE !== 'false') await migrate({ log: m => console.log(m) });
    if (process.env.SEED_ON_EMPTY === 'yes') {
      const { rows } = await c.query(`select count(*)::int n from users where email = 'superadmin@example.com'`);
      if (rows[0].n === 0) {
        const r = spawnSync(process.execPath, [path.join(ROOT, 'api/_lib/seed.mjs')], {
          env: { ...process.env, SEED_STAGING_CONFIRM: 'yes', SEED_WRITE_FILE: 'false' }, encoding: 'utf8', timeout: 120000,
        });
        console.log('seed:', r.status, (r.stdout || '').slice(-300), (r.stderr || '').slice(-1500));
      }
    }
  } finally {
    await c.query('select pg_advisory_unlock(727001)').catch(() => {});
    c.release();
  }
  const app = await buildApp();
  await app.ready();
  return app;
}

let ready;
export default async function handler(req, res) {
  ready ||= bootstrap().catch(e => { ready = null; throw e; });
  let app;
  try { app = await ready; } catch (e) {
    console.error('arranque fallido:', e);
    res.statusCode = 503; res.setHeader('content-type', 'text/plain; charset=utf-8');
    return res.end('Brindo está arrancando o no puede conectar con la base de datos. Prueba de nuevo en unos segundos.');
  }
  app.server.emit('request', req, res);
}
