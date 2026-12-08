// Recorre todos los listados y paneles con los datos de demostración del seed: detecta errores de SQL o 500.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resetDb, close, client, one } from './helpers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let creds = {};

before(async () => {
  await resetDb();
  const accesos = path.join(root, 'ACCESOS-PRUEBA.md');
  const backup = fs.existsSync(accesos) ? fs.readFileSync(accesos) : null;
  const out = spawnSync(process.execPath, [path.join(root, 'server/scripts/seed-dev.js')], { env: { ...process.env, NODE_ENV: 'development', DEV_SEED_PASSWORD: 'Semilla-Pruebas-2026' }, encoding: 'utf8' });
  if (backup) fs.writeFileSync(accesos, backup); // no pisar las credenciales de desarrollo
  assert.equal(out.status, 0, out.stderr);
  for (const k of ['cliente', 'profesional', 'organizador', 'colaborador', 'admin', 'superadmin']) { creds[k] = client(); await creds[k].login(`${k}@example.com`, 'Semilla-Pruebas-2026'); }
});
after(close);

const ok = async (c, url) => { const r = await c.get(url); assert.equal(r.status, 200, `${url} -> ${r.status} ${JSON.stringify(r.body)?.slice(0, 200)}`); return r.body; };

test('seed: 21 profesionales ficticios, 6 cuentas de prueba y todo marcado como demo', async () => {
  assert.equal((await one(`select count(*)::int n from professional_profiles where is_demo`)).n, 21);
  assert.equal((await one(`select count(*)::int n from users where not is_demo`)).n, 0);
  assert.equal((await one(`select count(*)::int n from user_roles where role='superadmin'`)).n, 1);
  const pub = await ok(client(), '/api/professionals?per=48');
  assert.equal(pub.total, 20, 'Faro Films está pendiente y no se publica');
});

test('panel del cliente', async () => {
  const c = creds.cliente;
  const ev = await ok(c, '/api/events');
  assert.ok(ev.items.length >= 2);
  const boda = ev.items.find(e => e.title.startsWith('Boda'));
  assert.equal((await ok(c, `/api/events/${boda.id}/proposals`)).items.length, 4);
  for (const u of ['/api/bookings', '/api/favorites', '/api/conversations', '/api/notifications', '/api/support/tickets', '/api/auth/sessions', '/api/me/export']) await ok(c, u);
});

test('panel del profesional', async () => {
  const c = creds.profesional;
  const reqs = await ok(c, '/api/pro/requests');
  assert.ok(reqs.items.length >= 1);
  const stats = await ok(c, '/api/pro/stats');
  assert.equal(stats.is_demo, true);
  for (const u of ['/api/pro/profile', '/api/pro/proposals', '/api/pro/availability?month=2027-05', '/api/pro/subscription', '/api/pro/commissions', '/api/pro/reviews', '/api/bookings', '/api/conversations']) await ok(c, u);
  assert.equal((await ok(c, '/api/pro/subscription')).current.status, 'founder_free');
});

test('panel del organizador', async () => {
  const c = creds.organizador;
  for (const u of ['/api/org/company', '/api/org/members', '/api/org/summary', '/api/org/subscription', '/api/events', '/api/bookings']) await ok(c, u);
  assert.ok((await ok(c, '/api/org/summary')).spend_registered_cents > 0);
});

test('panel del colaborador', async () => {
  const c = creds.colaborador;
  assert.equal((await ok(c, '/api/collab/summary')).referral_code, 'BRDEMO1');
  assert.equal((await ok(c, '/api/collab/referrals')).items.length, 3);
  await ok(c, '/api/collab/contacts');
});

test('panel de administración', async () => {
  const c = creds.admin;
  const o = await ok(c, '/api/admin/overview');
  assert.equal(o.pros_pending, 1); assert.equal(o.reports_open, 1); assert.equal(o.tickets_open, 1);
  for (const u of ['/api/admin/users', '/api/admin/users?role=professional&q=demo', '/api/admin/professionals', '/api/admin/professionals?status=pending', '/api/admin/categories',
    '/api/admin/services', '/api/admin/events', '/api/admin/requests', '/api/admin/proposals', '/api/admin/bookings', '/api/admin/conversations', '/api/admin/reviews',
    '/api/admin/reports', '/api/admin/tickets', '/api/admin/content', '/api/admin/content/privacidad', '/api/admin/promotions', '/api/admin/activity']) await ok(c, u);
  const u = (await ok(c, '/api/admin/users')).items[0];
  await ok(c, '/api/admin/users/' + u.id);
  const p = (await ok(c, '/api/admin/professionals')).items[0];
  await ok(c, '/api/admin/professionals/' + p.id);
  const t = (await ok(c, '/api/admin/tickets')).items[0];
  await ok(c, '/api/admin/tickets/' + t.id);
});

test('panel de superadministración (24 secciones)', async () => {
  const c = creds.superadmin;
  for (const u of ['/api/sa/settings', '/api/sa/plans', '/api/sa/security/attempts', '/api/sa/security/sessions', '/api/sa/security/staff', '/api/sa/audit', '/api/sa/emails',
    '/api/sa/finance', '/api/sa/finance?include_demo=1', '/api/sa/analytics', '/api/sa/analytics?include_demo=1', '/api/sa/subscriptions', '/api/sa/payments', '/api/sa/commissions', '/api/sa/collaborators',
    '/api/admin/users?account_type=company', '/api/admin/users?role=client', '/api/admin/users?role=organizer', '/api/admin/users?role=collaborator']) await ok(c, u);
  const a = await ok(c, '/api/sa/analytics?include_demo=1');
  assert.ok(a.kpis.pros_active >= 20);
  assert.equal((await ok(c, '/api/sa/analytics')).kpis.pros_active, 0, 'sin demo no hay profesionales reales todavía');
});
