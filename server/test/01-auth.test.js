import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { resetDb, close, client, registered, makeUser, PW, one, q, lastMailTo } from './helpers.js';
import { codeAt, verifyCode } from '../src/totp.js';

before(resetDb);
after(close);

test('registro de cliente crea sesión y rol', async () => {
  const { c, user } = await registered('client', 'ana@test.dev');
  assert.deepEqual(user.roles, ['client']);
  const me = await c.get('/api/auth/me');
  assert.equal(me.body.user.email, 'ana@test.dev');
  const row = await one('select password_hash from users where email=$1', ['ana@test.dev']);
  assert.match(row.password_hash, /^\$argon2id\$/, 'la contraseña se guarda con hash argon2id');
});

test('nadie puede registrarse como administrador o superadministrador', async () => {
  for (const role of ['admin', 'superadmin', 'collaborator']) {
    const r = await client().post('/api/auth/register', { role, email: `x-${role}@test.dev`, password: PW, full_name: 'Intruso', accept_terms: true });
    assert.equal(r.status, 400, role);
  }
  assert.equal((await one(`select count(*)::int n from users where email like 'x-%'`)).n, 0);
});

test('política de contraseñas y correo duplicado', async () => {
  const weak = await client().post('/api/auth/register', { role: 'client', email: 'debil@test.dev', password: '1234', full_name: 'Débil', accept_terms: true });
  assert.equal(weak.status, 400); assert.equal(weak.body.error, 'weak_password');
  const dup = await client().post('/api/auth/register', { role: 'client', email: 'ANA@test.dev', password: PW, full_name: 'Ana bis', accept_terms: true });
  assert.equal(dup.status, 409);
});

test('login: error genérico, bloqueo tras intentos fallidos y registro de intentos', async () => {
  await makeUser('bruto@test.dev', ['client']);
  const c = client();
  const nouser = await c.post('/api/auth/login', { email: 'noexiste@test.dev', password: PW });
  const badpw = await c.post('/api/auth/login', { email: 'bruto@test.dev', password: 'mala-clave-123' });
  assert.equal(nouser.status, 401); assert.equal(badpw.status, 401);
  assert.equal(nouser.body.message, badpw.body.message, 'no revela si el correo existe');
  for (let i = 0; i < 4; i++) await c.post('/api/auth/login', { email: 'bruto@test.dev', password: 'mala-clave-123' });
  const locked = await c.post('/api/auth/login', { email: 'bruto@test.dev', password: PW });
  assert.equal(locked.status, 429, 'cuenta bloqueada aunque ahora la contraseña sea correcta');
  assert.ok((await one(`select count(*)::int n from login_attempts where email='bruto@test.dev' and not success`)).n >= 5);
});

test('CSRF: sin token o desde otro origen se rechaza', async () => {
  const { c } = await registered('client', 'csrf@test.dev');
  const noToken = await c.post('/api/favorites/00000000-0000-0000-0000-000000000000', {}, { noCsrf: true });
  assert.equal(noToken.status, 403); assert.equal(noToken.body.error, 'csrf');
  const evil = await c.post('/api/auth/logout', {}, { headers: { origin: 'https://evil.example' } });
  assert.equal(evil.status, 403); assert.equal(evil.body.error, 'bad_origin');
});

test('cierre de sesión invalida la cookie en el servidor', async () => {
  const { c } = await registered('client', 'salir@test.dev');
  assert.equal((await c.post('/api/auth/logout')).status, 200);
  assert.equal((await c.get('/api/auth/me')).body.user, null);
  assert.equal((await one(`select count(*)::int n from user_sessions s join users u on u.id=s.user_id where u.email='salir@test.dev' and revoked_at is null`)).n, 0);
});

test('recuperación de contraseña: enlace de un solo uso que revoca sesiones', async () => {
  const { c } = await registered('client', 'olvido@test.dev');
  const r = await client().post('/api/auth/password/forgot', { email: 'olvido@test.dev' });
  assert.equal(r.status, 200);
  const unknown = await client().post('/api/auth/password/forgot', { email: 'nadie@test.dev' });
  assert.equal(unknown.body.message, r.body.message, 'misma respuesta exista o no la cuenta');
  const mail = await lastMailTo('olvido@test.dev');
  const token = mail.body.match(/#restablecer\/([\w-]+)/)[1];
  assert.equal((await client().post('/api/auth/password/reset', { token, password: 'corta' })).status, 400);
  assert.equal((await client().post('/api/auth/password/reset', { token, password: 'Nueva-Clave-2027x' })).status, 200);
  assert.equal((await client().post('/api/auth/password/reset', { token, password: 'Otra-Clave-2028x' })).status, 400, 'el enlace no se puede reutilizar');
  assert.equal((await c.get('/api/auth/me')).body.user, null, 'las sesiones anteriores se revocan');
  await client().login('olvido@test.dev', 'Nueva-Clave-2027x');
});

test('contraseña provisional obliga a cambiarla antes de usar la plataforma', async () => {
  await makeUser('provisional@test.dev', ['client'], { mustChange: true });
  const c = client();
  await c.login('provisional@test.dev');
  assert.equal((await c.get('/api/events')).body.error, 'password_change_required');
  assert.equal((await c.post('/api/auth/password/change', { current: PW, password: 'Definitiva-2027x' })).status, 200);
  assert.equal((await c.get('/api/events')).status, 200);
});

test('TOTP: vector de la RFC 6238 y MFA en el inicio de sesión', async () => {
  // RFC 6238, clave ASCII "12345678901234567890", T=59 s -> 94287082 (6 dígitos: 287082)
  assert.equal(codeAt('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 59000), '287082');
  await makeUser('mfa@test.dev', ['admin']);
  const c = client();
  await c.login('mfa@test.dev');
  const setup = await c.post('/api/auth/mfa/setup');
  assert.match(setup.body.otpauth, /^otpauth:\/\/totp\//);
  assert.equal((await c.post('/api/auth/mfa/enable', { code: '000000' })).status, 400);
  assert.equal((await c.post('/api/auth/mfa/enable', { code: codeAt(setup.body.secret) })).status, 200);
  const c2 = client();
  const noCode = await c2.post('/api/auth/login', { email: 'mfa@test.dev', password: PW });
  assert.equal(noCode.status, 401); assert.equal(noCode.body.error, 'mfa_code_required');
  assert.equal((await c2.post('/api/auth/login', { email: 'mfa@test.dev', password: PW, code: '123456' })).status, 401);
  await c2.login('mfa@test.dev', PW, codeAt(setup.body.secret));
  assert.ok(verifyCode(setup.body.secret, codeAt(setup.body.secret)));
});

test('MFA obligatoria para staff cuando el ajuste está activo', async () => {
  const sa = await makeUser('sa-mfa@test.dev', ['superadmin']);
  const c = client(); await c.login('sa-mfa@test.dev');
  assert.equal((await c.put('/api/sa/settings/security', { value: { mfa_required_for_staff: true } })).status, 200);
  const a = client(); await makeUser('admin-sin-mfa@test.dev', ['admin']); await a.login('admin-sin-mfa@test.dev');
  assert.equal((await a.get('/api/admin/users')).body.error, 'mfa_required');
  assert.equal((await a.post('/api/auth/mfa/setup')).status, 200, 'puede configurar la MFA');
  await q(`delete from platform_settings where key='security'`); (await import('../src/settings.js')).invalidateSettings();
  assert.ok(sa);
});

test('sesiones propias: listar y revocar otra sesión', async () => {
  await makeUser('dos@test.dev', ['client']);
  const a = client(), b = client();
  await a.login('dos@test.dev'); await b.login('dos@test.dev');
  const list = await a.get('/api/auth/sessions');
  assert.equal(list.body.sessions.length, 2);
  const other = list.body.sessions.find(s => !s.current);
  assert.equal((await a.del('/api/auth/sessions/' + other.id)).status, 200);
  assert.equal((await b.get('/api/auth/me')).body.user, null);
});

test('cuenta bloqueada no puede entrar', async () => {
  const id = await makeUser('bloq@test.dev', ['client']);
  await q(`update users set status='blocked' where id=$1`, [id]);
  const r = await client().post('/api/auth/login', { email: 'bloq@test.dev', password: PW });
  assert.equal(r.status, 403);
});
