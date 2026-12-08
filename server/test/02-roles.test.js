import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resetDb, close, client, registered, makeUser, one, all, q } from './helpers.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let C = {}, ids = {};

before(async () => {
  await resetDb();
  ids.sa = await makeUser('sa@test.dev', ['superadmin']);
  ids.admin = await makeUser('admin@test.dev', ['admin']);
  ids.admin2 = await makeUser('admin2@test.dev', ['admin']);
  ids.collab = await makeUser('collab@test.dev', ['collaborator']);
  await q(`insert into collaborator_profiles(user_id, referral_code) values ($1,'BRTEST')`, [ids.collab]);
  for (const k of ['sa', 'admin', 'collab']) { C[k] = client(); await C[k].login(`${k}@test.dev`); }
  C.client = (await registered('client', 'cliente@test.dev')).c;
  C.client2 = (await registered('client', 'cliente2@test.dev')).c;
  C.pro = (await registered('professional', 'pro@test.dev')).c;
  C.pro2 = (await registered('professional', 'pro2@test.dev')).c;
  C.org = (await registered('organizer', 'org@test.dev')).c;
});
after(close);

const forbiddenFor = async (c, method, url, body) => {
  const r = await c.req(method, url, body);
  assert.ok([401, 403, 404].includes(r.status), `${method} ${url} debería estar prohibido y devolvió ${r.status}`);
};

test('cada rol solo entra en su panel (comprobado en servidor)', async () => {
  await forbiddenFor(C.client, 'GET', '/api/pro/profile');
  await forbiddenFor(C.client, 'GET', '/api/pro/requests');
  await forbiddenFor(C.client, 'GET', '/api/admin/users');
  await forbiddenFor(C.client, 'GET', '/api/sa/settings');
  await forbiddenFor(C.client, 'GET', '/api/collab/summary');
  await forbiddenFor(C.client, 'GET', '/api/org/company');
  await forbiddenFor(C.pro, 'GET', '/api/events');
  await forbiddenFor(C.pro, 'GET', '/api/admin/overview');
  await forbiddenFor(C.org, 'GET', '/api/pro/profile');
  await forbiddenFor(C.collab, 'GET', '/api/events');
  await forbiddenFor(C.collab, 'GET', '/api/admin/conversations');
  await forbiddenFor(C.admin, 'GET', '/api/sa/settings');
  await forbiddenFor(C.admin, 'GET', '/api/sa/audit');
  await forbiddenFor(C.admin, 'GET', '/api/sa/finance');
  await forbiddenFor(client(), 'GET', '/api/admin/overview');
  assert.equal((await C.client.get('/api/events')).status, 200);
  assert.equal((await C.pro.get('/api/pro/profile')).status, 200);
  assert.equal((await C.org.get('/api/org/company')).status, 200);
  assert.equal((await C.collab.get('/api/collab/summary')).status, 200);
  assert.equal((await C.admin.get('/api/admin/overview')).status, 200);
  assert.equal((await C.sa.get('/api/sa/settings')).status, 200);
  assert.equal((await C.sa.get('/api/admin/overview')).status, 200, 'el superadmin hereda los permisos de admin');
});

test('un profesional no puede editar el perfil ni los servicios de otro', async () => {
  const s = await C.pro.post('/api/pro/services', { name: 'Fiesta 4 h', price: 300 });
  assert.equal(s.status, 201);
  assert.equal((await C.pro2.patch('/api/pro/services/' + s.body.id, { name: 'Robado', price: 1 })).status, 404);
  assert.equal((await C.pro2.del('/api/pro/services/' + s.body.id)).status, 404);
  const row = await one('select name from services where id=$1', [s.body.id]);
  assert.equal(row.name, 'Fiesta 4 h');
  // PUT /api/pro/profile solo actúa sobre el perfil del usuario de la sesión: no acepta ids ajenos.
  const before = await one(`select business_name from professional_profiles p join users u on u.id=p.user_id where u.email='pro@test.dev'`);
  await C.pro2.put('/api/pro/profile', { business_name: 'Pro2 editado', category_ids: [ (await one(`select id from categories where slug='djs-musica'`)).id ] });
  const after = await one(`select business_name from professional_profiles p join users u on u.id=p.user_id where u.email='pro@test.dev'`);
  assert.equal(after.business_name, before.business_name);
});

test('cambiar el id en la URL no da acceso a datos de otros usuarios', async () => {
  const meta = (await C.client.get('/api/meta')).body;
  const ev = await C.client.post('/api/events', { title: 'Mi boda', event_type: 'Boda', event_date: '2030-06-01', island_id: meta.islands[0].id,
    requests: [{ category_id: meta.categories.find(c => c.slug === 'djs-musica').id }] });
  assert.equal(ev.status, 201);
  const id = ev.body.event.id;
  assert.equal((await C.client2.get('/api/events/' + id)).status, 404);
  assert.equal((await C.client2.get(`/api/events/${id}/proposals`)).status, 404);
  assert.equal((await C.client2.patch('/api/events/' + id, { title: 'Hackeado', event_type: 'Boda', event_date: '2030-06-01', island_id: meta.islands[0].id })).status, 404);
  assert.equal((await C.client2.post(`/api/events/${id}/cancel`)).status, 404);
  assert.equal((await C.org.get('/api/events/' + id)).status, 404);
  assert.equal((await C.admin.get('/api/events/' + id)).status, 403, 'tampoco el admin usa las rutas del cliente');
  const list = await C.client2.get('/api/events');
  assert.equal(list.body.items.length, 0);
});

test('el administrador no puede convertirse en superadministrador ni asignar roles', async () => {
  assert.equal((await C.admin.post(`/api/sa/users/${ids.admin}/roles`, { role: 'superadmin', action: 'grant' })).status, 403);
  assert.equal((await C.admin.post(`/api/sa/users/${ids.admin}/roles`, { role: 'admin', action: 'grant' })).status, 403);
  assert.equal((await C.admin.put('/api/sa/settings/fees', { value: { commission_rate: 0.01 } })).status, 403);
  assert.equal((await C.admin.post(`/api/admin/users/${ids.sa}/block`, { reason: 'x' })).status, 403, 'no puede bloquear al superadmin');
  assert.equal((await C.admin.post(`/api/admin/users/${ids.admin2}/block`, { reason: 'x' })).status, 403, 'no puede bloquear a otro admin');
  assert.equal((await C.admin.post(`/api/admin/users/${ids.admin}/block`, { reason: 'x' })).status, 403, 'ni a sí mismo');
  const roles = (await all('select role from user_roles where user_id=$1', [ids.admin])).map(r => r.role);
  assert.deepEqual(roles, ['admin']);
});

test('ni siquiera el superadministrador puede conceder el rol superadmin por la API', async () => {
  const r = await C.sa.post(`/api/sa/users/${ids.admin}/roles`, { role: 'superadmin', action: 'grant' });
  assert.equal(r.status, 403);
  const r2 = await C.sa.post(`/api/sa/users/${ids.sa}/roles`, { role: 'superadmin', action: 'revoke' });
  assert.equal(r2.status, 403);
  assert.equal((await C.sa.post('/api/sa/users', { email: 'nuevo-sa@test.dev', full_name: 'Nuevo', roles: ['superadmin'] })).status, 400);
});

test('el superadministrador gestiona los roles autorizados y queda auditado', async () => {
  const uid = (await one(`select id from users where email='cliente2@test.dev'`)).id;
  const g = await C.sa.post(`/api/sa/users/${uid}/roles`, { role: 'admin', action: 'grant' });
  assert.equal(g.status, 200); assert.deepEqual(g.body.roles, ['admin', 'client']);
  assert.equal((await C.client2.get('/api/auth/me')).body.user, null, 'al cambiar el rol de admin se cierran sus sesiones');
  const r = await C.sa.post(`/api/sa/users/${uid}/roles`, { role: 'admin', action: 'revoke' });
  assert.deepEqual(r.body.roles, ['client']);
  const logs = await all(`select action from admin_audit_logs where target_id=$1 order by id`, [uid]);
  assert.deepEqual(logs.map(l => l.action), ['roles.grant', 'roles.revoke']);
  const g2 = await C.sa.post(`/api/sa/users/${uid}/roles`, { role: 'collaborator', action: 'grant' });
  assert.equal(g2.status, 200);
  assert.ok(await one('select referral_code from collaborator_profiles where user_id=$1', [uid]), 'al dar el rol se crea su ficha');
});

test('crear usuario desde superadmin envía un enlace de activación, no una contraseña', async () => {
  const r = await C.sa.post('/api/sa/users', { email: 'equipo@test.dev', full_name: 'Persona Equipo', roles: ['admin'] });
  assert.equal(r.status, 201);
  const mail = await one(`select body from mail_outbox where to_email='equipo@test.dev' order by id desc limit 1`);
  assert.match(mail.body, /#restablecer\//);
  assert.doesNotMatch(mail.body, /contraseña:\s*\S+/i);
});

test('el colaborador no ve conversaciones, mensajes ni datos de clientes', async () => {
  await forbiddenFor(C.collab, 'GET', '/api/conversations/00000000-0000-0000-0000-000000000000/messages');
  const ref = await C.collab.get('/api/collab/referrals');
  assert.equal(ref.status, 200);
  for (const it of ref.body.items) { assert.equal(it.email, undefined); assert.equal(it.phone, undefined); }
});

test('el staff ve metadatos de conversaciones pero nunca su contenido', async () => {
  const r = await C.admin.get('/api/admin/conversations');
  assert.equal(r.status, 200);
  for (const c of r.body.items) assert.equal(c.body, undefined);
});

test('las credenciales de desarrollo no funcionan en producción', async () => {
  const sql = `insert into users(email, password_hash, full_name, is_demo) values ('cliente@example.com', $1, 'Demo', true) on conflict do nothing`;
  const { hashPassword } = await import('../src/security.js');
  await q(sql, ['' + await hashPassword('Demo-Clave-2026x')]);
  await q(`insert into user_roles(user_id, role) select id, 'client' from users where email='cliente@example.com' on conflict do nothing`);
  const script = `
    const { buildApp } = await import('${path.join(here, '..', 'src', 'app.js').replaceAll('\\', '/')}');
    const app = await buildApp();
    const r = await app.inject({ method: 'POST', url: '/api/auth/login', headers: { origin: 'http://localhost:3000' }, payload: { email: 'cliente@example.com', password: 'Demo-Clave-2026x' } });
    const dev = await app.inject({ method: 'GET', url: '/api/dev/outbox' });
    console.log(JSON.stringify({ login: r.statusCode, dev: dev.statusCode }));
    process.exit(0);`;
  const out = spawnSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, NODE_ENV: 'production', APP_SECRET: 'x'.repeat(40), LOG_LEVEL: 'silent', APP_URL: 'http://localhost:3000', COOKIE_SECURE: 'false' }, encoding: 'utf8' });
  const res = JSON.parse(out.stdout.trim().split('\n').at(-1));
  assert.equal(res.login, 401, 'login de cuenta demo rechazado en producción');
  assert.equal(res.dev, 404, 'las herramientas de desarrollo no existen en producción');
  // En desarrollo/test la misma cuenta sí entra:
  assert.equal((await client().post('/api/auth/login', { email: 'cliente@example.com', password: 'Demo-Clave-2026x' })).status, 200);
});

test('staging protegido: STAGING_BASIC_AUTH exige credenciales en todo el sitio', async () => {
  const script = `
    const { buildApp } = await import('${path.join(here, '..', 'src', 'app.js').replaceAll('\\', '/')}');
    const app = await buildApp();
    const a = await app.inject({ url: '/' });
    const b = await app.inject({ url: '/', headers: { authorization: 'Basic ' + Buffer.from('equipo:clave-staging').toString('base64') } });
    const c = await app.inject({ url: '/api/meta', headers: { authorization: 'Basic ' + Buffer.from('equipo:mala').toString('base64') } });
    console.log(JSON.stringify({ a: a.statusCode, b: b.statusCode, c: c.statusCode })); process.exit(0);`;
  const out = spawnSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, STAGING_BASIC_AUTH: 'equipo:clave-staging', LOG_LEVEL: 'silent' }, encoding: 'utf8' });
  const r = JSON.parse(out.stdout.trim().split('\n').at(-1));
  assert.deepEqual(r, { a: 401, b: 200, c: 401 });
});
