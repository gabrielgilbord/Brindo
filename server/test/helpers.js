// Utilidades de prueba: base de datos limpia en brindo_test y cliente HTTP con cookies + CSRF.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://postgres@localhost:5433/brindo_test';
process.env.APP_URL = 'http://localhost:3000';
process.env.UPLOAD_DIR = 'uploads-test';
const { pool, one, all, q } = await import('../src/db.js');
const { migrate } = await import('../src/migrate.js');
const { buildApp } = await import('../src/app.js');
const { hashPassword } = await import('../src/security.js');
const { invalidateSettings } = await import('../src/settings.js');

export { pool, one, all, q, invalidateSettings };
export const ORIGIN = 'http://localhost:3000';
export const PW = 'Contrasena-Segura-2026';

export async function resetDb() {
  await pool.query('drop schema public cascade; create schema public;');
  await migrate({ log: () => {} });
  invalidateSettings();
}

let app;
export async function getApp() { if (!app) { app = await buildApp(); await app.ready(); } return app; }
export async function close() { if (app) await app.close(); await pool.end(); }

export function client() {
  const jar = {}; let csrf = null;
  const c = {
    get csrf() { return csrf; },
    async req(method, url, body, extra = {}) {
      const a = await getApp();
      const headers = { origin: ORIGIN, ...(extra.headers || {}) };
      const cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ');
      if (cookie) headers.cookie = cookie;
      if (csrf && !extra.noCsrf) headers['x-csrf-token'] = csrf;
      const opts = { method, url, headers };
      if (extra.payload) { opts.payload = extra.payload; Object.assign(headers, extra.payloadHeaders); }
      else if (body !== undefined) opts.payload = body;
      const res = await a.inject(opts);
      for (const sc of [].concat(res.headers['set-cookie'] || [])) {
        const [kv, ...attrs] = sc.split(';'); const [k, v] = kv.split('=');
        if (attrs.some(x => /expires=Thu, 01 Jan 1970/i.test(x)) || v === '') delete jar[k]; else jar[k] = v;
      }
      let json = null; try { json = res.json(); } catch {}
      if (json?.csrf) csrf = json.csrf;
      return { status: res.statusCode, body: json, raw: res };
    },
    get: (u, e) => c.req('GET', u, undefined, e), post: (u, b = {}, e) => c.req('POST', u, b, e), put: (u, b, e) => c.req('PUT', u, b, e),
    patch: (u, b, e) => c.req('PATCH', u, b, e), del: (u, e) => c.req('DELETE', u, undefined, e),
    async login(email, password = PW, code) { const r = await c.post('/api/auth/login', { email, password, code }); if (r.status !== 200) throw new Error(`login ${email}: ${r.status} ${JSON.stringify(r.body)}`); return r.body; },
  };
  return c;
}

// Crea un usuario directamente en BD (para roles que no se registran públicamente).
export async function makeUser(email, roles, extra = {}) {
  const u = await one(`insert into users(email, password_hash, full_name, must_change_password) values ($1,$2,$3,$4) returning id`, [email, await hashPassword(extra.password || PW), extra.name || email.split('@')[0], !!extra.mustChange]);
  for (const r of roles) await q('insert into user_roles(user_id, role) values ($1,$2)', [u.id, r]);
  return u.id;
}

export async function registered(role, email, extra = {}) {
  const c = client();
  const meta = (await c.get('/api/meta')).body;
  const body = { role, email, password: PW, full_name: extra.name || 'Persona Prueba', accept_terms: true, island_id: meta.islands[0].id, ...extra.body };
  if (role === 'professional') body.professional = { business_name: extra.business || 'Negocio ' + email.split('@')[0], category_id: extra.category_id || meta.categories.find(x => x.slug === 'djs-musica').id };
  if (role === 'organizer' && !extra.noCompany) body.company = { legal_name: 'Empresa ' + email.split('@')[0], kind: 'empresa' };
  const r = await c.post('/api/auth/register', body);
  if (r.status !== 201) throw new Error('register ' + JSON.stringify(r.body));
  return { c, meta, user: r.body.user, body: r.body };
}

export const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000' + '1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');
export function multipart(fields, file) {
  const b = '----brindo' + Math.random().toString(16).slice(2);
  const parts = [];
  for (const [k, v] of Object.entries(fields)) parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  parts.push(Buffer.from(`--${b}\r\nContent-Disposition: form-data; name="file"; filename="${file.name}"\r\nContent-Type: ${file.type}\r\n\r\n`), file.data, Buffer.from(`\r\n--${b}--\r\n`));
  return { payload: Buffer.concat(parts), payloadHeaders: { 'content-type': `multipart/form-data; boundary=${b}` } };
}
export const lastMailTo = async email => one('select * from mail_outbox where to_email=$1 order by id desc limit 1', [email]);
