import { z } from 'zod';
import { config } from '../config.js';
import { one, q, all, tx } from '../db.js';
import { parse, bad, HttpError, unauth, notFound } from '../errors.js';
import { hashPassword, verifyPassword, dummyVerify, passwordProblem, randomToken, sha256, encrypt, decrypt } from '../security.js';
import { createSession, clearCookie, needAuth, publicUser, loadUser, isDevAccount } from '../auth.js';
import { PUBLIC_SIGNUP_ROLES } from '../permissions.js';
import { getSettings } from '../settings.js';
import { sendMail } from '../mailer.js';
import { audit } from '../audit.js';
import { slugify, zEmail, zText, zOptText } from '../util.js';
import * as totp from '../totp.js';

const strictAuthLimit = { config: { rateLimit: { max: Number(process.env.AUTH_RATE_LIMIT || 10), timeWindow: '1 minute' } } };

async function attempt(email, ip, success, reason) {
  await q('insert into login_attempts(email, ip, success, reason) values ($1,$2,$3,$4)', [email, ip, success, reason]);
}

export async function uniqueSlug(base, dbx = { one }) {
  let s = slugify(base), i = 1;
  while (await dbx.one('select 1 from professional_profiles where slug=$1', [s])) s = `${slugify(base)}-${++i}`;
  return s;
}

export async function meExtras(u) {
  const out = {};
  if (u.roles.includes('professional')) out.professional = await one(`select id, slug, business_name, status, founder, featured from professional_profiles where user_id=$1`, [u.id]);
  if (u.roles.includes('organizer')) out.company = await one(`select c.id, c.legal_name, c.trade_name, c.kind, m.member_role from company_members m join companies c on c.id=m.company_id where m.user_id=$1 order by m.created_at limit 1`, [u.id]);
  if (u.roles.includes('collaborator')) out.collaborator = await one(`select referral_code from collaborator_profiles where user_id=$1`, [u.id]);
  out.unread = {
    notifications: (await one('select count(*)::int n from notifications where user_id=$1 and read_at is null', [u.id])).n,
    messages: (await one(`select count(*)::int n from messages m join conversation_participants p on p.conversation_id=m.conversation_id and p.user_id=$1
      where m.sender_user_id<>$1 and (p.last_read_at is null or m.created_at>p.last_read_at)`, [u.id])).n,
  };
  return out;
}

const registerSchema = z.object({
  role: z.enum(PUBLIC_SIGNUP_ROLES, { message: 'Tipo de cuenta no válido' }),
  email: zEmail,
  password: z.string(),
  full_name: zText(120).min(2, 'Escribe tu nombre'),
  phone: zOptText(30),
  island_id: z.coerce.number().int().optional().nullable(),
  municipality_id: z.coerce.number().int().optional().nullable(),
  referral_code: zOptText(40),
  accept_terms: z.literal(true, { message: 'Debes aceptar las condiciones de uso y la política de privacidad' }),
  professional: z.object({ business_name: zText(120).min(2), category_id: z.coerce.number().int() }).optional(),
  company: z.object({ legal_name: zText(160).min(2), kind: z.enum(['empresa','ayuntamiento','hotel','asociacion','productora','discoteca','comision_fiestas','otro']), tax_id: zOptText(20) }).optional(),
});

export default async function authRoutes(app) {
  app.post('/api/auth/register', strictAuthLimit, async (req, reply) => {
    const s = await getSettings();
    if (!s.features.registrations_open) throw new HttpError(403, 'registrations_closed', 'El registro está cerrado temporalmente');
    const d = parse(registerSchema, req.body);
    // Nadie puede registrarse con un rol de staff: el esquema solo admite roles públicos.
    const prob = passwordProblem(d.password, d.email);
    if (prob) throw bad('weak_password', prob, { fields: { password: prob } });
    if (d.role === 'professional' && !d.professional) throw bad('validation', 'Indica el nombre comercial y la categoría', { fields: { 'professional.business_name': 'Obligatorio' } });
    if (d.role === 'organizer' && !d.company) {
      const inv = await one('select 1 from company_invites where lower(email)=$1 and accepted_at is null', [d.email]);
      if (!inv) throw bad('validation', 'Indica los datos de la empresa u organización', { fields: { 'company.legal_name': 'Obligatorio' } });
    }
    if (await one('select 1 from users where lower(email)=$1', [d.email])) throw new HttpError(409, 'email_taken', 'Ya existe una cuenta con ese correo', { fields: { email: 'Ya existe una cuenta con ese correo' } });
    const hash = await hashPassword(d.password);
    const user = await tx(async db => {
      let referrer = null;
      if (d.referral_code) referrer = await db.one('select user_id from collaborator_profiles where referral_code=$1', [d.referral_code.toUpperCase()]);
      const u = await db.one(`insert into users(email, password_hash, full_name, phone, account_type, island_id, municipality_id, referred_by_user_id)
        values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [d.email, hash, d.full_name, d.phone, d.role === 'organizer' ? 'company' : 'person',
        d.island_id || null, d.municipality_id || null, referrer?.user_id || null]);
      await db.q('insert into user_roles(user_id, role) values ($1,$2)', [u.id, d.role]);
      if (d.role === 'professional') {
        const cat = await db.one('select id from categories where id=$1 and active', [d.professional.category_id]);
        if (!cat) throw bad('validation', 'Categoría no válida', { fields: { 'professional.category_id': 'Categoría no válida' } });
        const slug = await uniqueSlug(d.professional.business_name, db);
        const p = await db.one(`insert into professional_profiles(user_id, slug, business_name, category_id, island_id, municipality_id, contact_email, contact_phone)
          values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [u.id, slug, d.professional.business_name, cat.id, d.island_id || null, d.municipality_id || null, d.email, d.phone]);
        await db.q('insert into professional_categories(profile_id, category_id) values ($1,$2)', [p.id, cat.id]);
        const free = await db.one(`select id from plans where code='pro_free'`);
        if (free) await db.q(`insert into subscriptions(user_id, plan_id, status, source) values ($1,$2,'active','self')`, [u.id, free.id]);
      }
      if (d.role === 'organizer') {
        const inv = await db.one('select id, company_id from company_invites where lower(email)=$1 and accepted_at is null order by created_at limit 1', [d.email]);
        let companyId;
        if (inv && !d.company) {
          companyId = inv.company_id;
          await db.q(`insert into company_members(company_id, user_id, member_role) values ($1,$2,'member')`, [companyId, u.id]);
          await db.q('update company_invites set accepted_at=now() where id=$1', [inv.id]);
        } else {
          const c = await db.one(`insert into companies(owner_user_id, kind, legal_name, tax_id, island_id, municipality_id, email, phone)
            values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`, [u.id, d.company.kind, d.company.legal_name, d.company.tax_id, d.island_id || null, d.municipality_id || null, d.email, d.phone]);
          companyId = c.id;
          await db.q(`insert into company_members(company_id, user_id, member_role) values ($1,$2,'owner')`, [companyId, u.id]);
        }
        await db.q('insert into organizer_profiles(user_id, company_id) values ($1,$2)', [u.id, companyId]);
      }
      if (referrer) await db.q(`update referral_contacts set status='registered', registered_user_id=$1, updated_at=now()
          where collaborator_user_id=$2 and lower(email)=$3 and registered_user_id is null`, [u.id, referrer.user_id, d.email]);
      return u;
    });
    const sess = await createSession(reply, req, user.id);
    const u = await loadUser(user.id);
    reply.code(201);
    return { user: publicUser(u), csrf: sess.csrf, ...(await meExtras(u)) };
  });

  app.post('/api/auth/login', strictAuthLimit, async (req, reply) => {
    const d = parse(z.object({ email: zEmail, password: z.string().max(200), code: z.string().optional() }), req.body);
    const s = await getSettings();
    const ipFails = (await one(`select count(*)::int n from login_attempts where ip=$1 and not success and created_at > now() - interval '15 minutes'`, [req.ip])).n;
    if (ipFails >= s.security.ip_max_failures_15m) { await attempt(d.email, req.ip, false, 'ip_throttled'); throw new HttpError(429, 'too_many_attempts', 'Demasiados intentos desde esta conexión. Espera unos minutos.'); }
    const u = await one('select id, email, password_hash, status, failed_logins, locked_until, mfa_enabled, mfa_secret_enc, is_demo, deleted_at from users where lower(email)=$1', [d.email]);
    const generic = () => new HttpError(401, 'invalid_credentials', 'Correo o contraseña incorrectos');
    if (!u || u.deleted_at) { await dummyVerify(d.password); await attempt(d.email, req.ip, false, 'no_user'); throw generic(); }
    if (u.locked_until && new Date(u.locked_until) > new Date()) {
      await attempt(d.email, req.ip, false, 'locked');
      const min = Math.ceil((new Date(u.locked_until) - Date.now()) / 60000);
      throw new HttpError(429, 'locked', `Cuenta bloqueada temporalmente por intentos fallidos. Prueba dentro de ${min} min o restablece la contraseña.`);
    }
    const ok = await verifyPassword(u.password_hash, d.password);
    if (!ok) {
      const n = u.failed_logins + 1;
      const lock = n >= s.security.max_failed_logins;
      await q(`update users set failed_logins=$2, locked_until=$3 where id=$1`, [u.id, lock ? 0 : n, lock ? new Date(Date.now() + s.security.lock_minutes * 60e3) : null]);
      await attempt(d.email, req.ip, false, lock ? 'bad_password_locked' : 'bad_password');
      throw generic();
    }
    if (config.isProd && isDevAccount(u)) { await attempt(d.email, req.ip, false, 'dev_account_in_production'); throw generic(); }
    if (u.status !== 'active') { await attempt(d.email, req.ip, false, 'status_' + u.status); throw new HttpError(403, 'account_' + u.status, u.status === 'blocked' ? 'Esta cuenta está bloqueada. Escribe a soporte si crees que es un error.' : 'Esta cuenta está desactivada.'); }
    if (u.mfa_enabled) {
      if (!d.code) throw new HttpError(401, 'mfa_code_required', 'Escribe el código de tu app de verificación');
      if (!totp.verifyCode(decrypt(u.mfa_secret_enc), d.code)) { await attempt(d.email, req.ip, false, 'bad_mfa'); throw new HttpError(401, 'bad_mfa_code', 'Código de verificación incorrecto'); }
    }
    await q('update users set failed_logins=0, locked_until=null, last_login_at=now() where id=$1', [u.id]);
    await attempt(d.email, req.ip, true, 'ok');
    const sess = await createSession(reply, req, u.id);
    const full = await loadUser(u.id);
    return { user: publicUser(full), csrf: sess.csrf, ...(await meExtras(full)) };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    if (req.session) await q('update user_sessions set revoked_at=now() where id=$1', [req.session.id]);
    clearCookie(reply);
    return { ok: true };
  });

  app.post('/api/auth/logout-all', async (req, reply) => {
    const u = needAuth(req);
    await q('update user_sessions set revoked_at=now() where user_id=$1 and revoked_at is null', [u.id]);
    clearCookie(reply);
    return { ok: true };
  });

  app.get('/api/auth/me', async (req) => {
    if (!req.user) return { user: null };
    return { user: publicUser(req.user), csrf: req.session.csrf_token, ...(await meExtras(req.user)) };
  });

  app.post('/api/auth/password/forgot', { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } }, async (req) => {
    const d = parse(z.object({ email: zEmail }), req.body);
    const u = await one(`select id, email, status, is_demo from users where lower(email)=$1 and deleted_at is null`, [d.email]);
    if (u && u.status === 'active' && !(config.isProd && isDevAccount(u))) {
      const token = randomToken(32);
      await q(`insert into password_resets(user_id, token_hash, expires_at) values ($1,$2, now() + interval '1 hour')`, [u.id, sha256(token)]);
      await sendMail(u.email, 'Restablece tu contraseña · Brindo',
        `Hola:\n\nPara elegir una contraseña nueva abre este enlace (caduca en 1 hora y solo sirve una vez):\n\n${config.appUrl}/#restablecer/${token}\n\nSi no lo has pedido tú, ignora este correo: tu contraseña sigue igual.`);
    }
    // Misma respuesta exista o no la cuenta: no revela qué correos están registrados.
    return { ok: true, message: 'Si el correo está registrado, te hemos enviado un enlace para restablecer la contraseña.' };
  });

  app.post('/api/auth/password/reset', strictAuthLimit, async (req) => {
    const d = parse(z.object({ token: z.string().min(20).max(100), password: z.string() }), req.body);
    const r = await one(`select pr.id, pr.user_id, u.email from password_resets pr join users u on u.id=pr.user_id
      where pr.token_hash=$1 and pr.used_at is null and pr.expires_at > now()`, [sha256(d.token)]);
    if (!r) throw bad('invalid_token', 'El enlace no es válido o ha caducado. Pide uno nuevo.');
    const prob = passwordProblem(d.password, r.email);
    if (prob) throw bad('weak_password', prob, { fields: { password: prob } });
    await tx(async db => {
      await db.q(`update users set password_hash=$2, must_change_password=false, failed_logins=0, locked_until=null, updated_at=now() where id=$1`, [r.user_id, await hashPassword(d.password)]);
      await db.q('update password_resets set used_at=now() where user_id=$1 and used_at is null', [r.user_id]);
      await db.q('update user_sessions set revoked_at=now() where user_id=$1 and revoked_at is null', [r.user_id]);
    });
    await audit({ user: { id: r.user_id }, ip: req.ip }, 'auth.password_reset', 'user', r.user_id);
    return { ok: true };
  });

  app.post('/api/auth/password/change', async (req) => {
    const u = needAuth(req);
    const d = parse(z.object({ current: z.string(), password: z.string() }), req.body);
    const row = await one('select password_hash from users where id=$1', [u.id]);
    if (!(await verifyPassword(row.password_hash, d.current))) throw bad('bad_password', 'La contraseña actual no es correcta', { fields: { current: 'Incorrecta' } });
    const prob = passwordProblem(d.password, u.email);
    if (prob) throw bad('weak_password', prob, { fields: { password: prob } });
    if (d.current === d.password) throw bad('same_password', 'La nueva contraseña debe ser distinta', { fields: { password: 'Debe ser distinta' } });
    await q('update users set password_hash=$2, must_change_password=false, updated_at=now() where id=$1', [u.id, await hashPassword(d.password)]);
    await q('update user_sessions set revoked_at=now() where user_id=$1 and id<>$2 and revoked_at is null', [u.id, req.session.id]);
    await audit(req, 'auth.password_change', 'user', u.id);
    return { ok: true };
  });

  // ---- verificación en dos pasos (TOTP) ----
  app.post('/api/auth/mfa/setup', async (req) => {
    const u = needAuth(req);
    if (u.mfa_enabled) throw bad('mfa_already', 'La verificación en dos pasos ya está activada');
    const secret = totp.generateSecret();
    await q('update users set mfa_secret_enc=$2 where id=$1', [u.id, encrypt(secret)]);
    return { secret, otpauth: totp.otpauthUri(secret, u.email) };
  });
  app.post('/api/auth/mfa/enable', async (req) => {
    const u = needAuth(req);
    const d = parse(z.object({ code: z.string() }), req.body);
    const row = await one('select mfa_secret_enc from users where id=$1', [u.id]);
    if (!row.mfa_secret_enc || !totp.verifyCode(decrypt(row.mfa_secret_enc), d.code)) throw bad('bad_mfa_code', 'Código incorrecto');
    await q('update users set mfa_enabled=true where id=$1', [u.id]);
    await audit(req, 'auth.mfa_enabled', 'user', u.id);
    return { ok: true };
  });
  app.post('/api/auth/mfa/disable', async (req) => {
    const u = needAuth(req);
    const d = parse(z.object({ code: z.string(), password: z.string() }), req.body);
    const row = await one('select password_hash, mfa_secret_enc from users where id=$1', [u.id]);
    if (!(await verifyPassword(row.password_hash, d.password))) throw bad('bad_password', 'Contraseña incorrecta');
    if (!row.mfa_secret_enc || !totp.verifyCode(decrypt(row.mfa_secret_enc), d.code)) throw bad('bad_mfa_code', 'Código incorrecto');
    await q('update users set mfa_enabled=false, mfa_secret_enc=null where id=$1', [u.id]);
    await audit(req, 'auth.mfa_disabled', 'user', u.id);
    return { ok: true };
  });

  // ---- sesiones propias ----
  app.get('/api/auth/sessions', async (req) => {
    const u = needAuth(req);
    const rows = await all(`select id, ip, user_agent, created_at, last_seen_at, expires_at from user_sessions
      where user_id=$1 and revoked_at is null and expires_at>now() order by last_seen_at desc`, [u.id]);
    return { sessions: rows.map(r => ({ ...r, current: r.id === req.session.id })) };
  });
  app.delete('/api/auth/sessions/:id', async (req) => {
    const u = needAuth(req);
    const r = await q('update user_sessions set revoked_at=now() where id=$1 and user_id=$2 and revoked_at is null', [req.params.id, u.id]);
    if (!r.rowCount) throw notFound();
    return { ok: true };
  });

  // ---- datos personales (RGPD) ----
  app.patch('/api/me', async (req) => {
    const u = needAuth(req);
    const d = parse(z.object({ full_name: zText(120).min(2).optional(), phone: zOptText(30), island_id: z.coerce.number().int().nullable().optional(),
      municipality_id: z.coerce.number().int().nullable().optional() }), req.body);
    const cur = await one('select full_name, phone, island_id, municipality_id from users where id=$1', [u.id]);
    const n = { ...cur, ...Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)) };
    await q('update users set full_name=$2, phone=$3, island_id=$4, municipality_id=$5, updated_at=now() where id=$1', [u.id, n.full_name, n.phone, n.island_id, n.municipality_id]);
    return { user: publicUser(await loadUser(u.id)) };
  });

  app.get('/api/me/export', async (req, reply) => {
    const u = needAuth(req);
    const data = {
      exported_at: new Date().toISOString(),
      user: await one('select id, email, full_name, phone, account_type, island_id, municipality_id, created_at, last_login_at from users where id=$1', [u.id]),
      roles: u.roles,
      professional_profile: await one('select * from professional_profiles where user_id=$1', [u.id]),
      services: await all('select s.* from services s join professional_profiles p on p.id=s.profile_id where p.user_id=$1', [u.id]),
      companies: await all('select c.* from companies c join company_members m on m.company_id=c.id where m.user_id=$1', [u.id]),
      events: await all('select * from events where owner_user_id=$1', [u.id]),
      proposals: await all('select pr.* from proposals pr join professional_profiles p on p.id=pr.profile_id where p.user_id=$1', [u.id]),
      bookings: await all('select b.* from bookings b left join professional_profiles p on p.id=b.profile_id where b.client_user_id=$1 or p.user_id=$1', [u.id]),
      messages_sent: await all('select conversation_id, body, created_at from messages where sender_user_id=$1', [u.id]),
      favorites: await all('select profile_id, created_at from favorites where user_id=$1', [u.id]),
      reviews: await all('select * from reviews where author_user_id=$1', [u.id]),
      notifications: await all('select kind, title, body, created_at, read_at from notifications where user_id=$1', [u.id]),
      sessions: await all('select ip, user_agent, created_at, last_seen_at from user_sessions where user_id=$1', [u.id]),
    };
    await audit(req, 'gdpr.export', 'user', u.id);
    reply.header('content-disposition', 'attachment; filename="brindo-mis-datos.json"');
    return data;
  });

  app.post('/api/me/delete', async (req, reply) => {
    const u = needAuth(req);
    const d = parse(z.object({ password: z.string() }), req.body);
    if (u.roles.includes('superadmin')) throw bad('protected', 'Una cuenta de superadministrador no puede borrarse desde aquí');
    const row = await one('select password_hash from users where id=$1', [u.id]);
    if (!(await verifyPassword(row.password_hash, d.password))) throw bad('bad_password', 'Contraseña incorrecta', { fields: { password: 'Incorrecta' } });
    const open = await one(`select count(*)::int n from bookings b left join professional_profiles p on p.id=b.profile_id
      where (b.client_user_id=$1 or p.user_id=$1) and b.status in ('pending','accepted','confirmed','disputed')`, [u.id]);
    if (open.n) throw bad('open_bookings', 'Tienes reservas en curso. Cancélalas o complétalas antes de borrar la cuenta.');
    await tx(async db => {
      // Se anonimizan los datos personales; se conservan registros de reservas por obligaciones legales.
      await db.q(`update users set email=$2, full_name='Usuario eliminado', phone=null, password_hash=$3, status='deactivated',
        mfa_enabled=false, mfa_secret_enc=null, deleted_at=now(), updated_at=now() where id=$1`, [u.id, `eliminado-${u.id}@invalid.brindo`, randomToken(16)]);
      await db.q(`update professional_profiles set status='suspended', contact_email=null, contact_phone=null, website=null, description=null where user_id=$1`, [u.id]);
      await db.q('delete from favorites where user_id=$1', [u.id]);
      await db.q('delete from notifications where user_id=$1', [u.id]);
      await db.q('update user_sessions set revoked_at=now() where user_id=$1', [u.id]);
    });
    await audit(req, 'gdpr.account_deleted', 'user', u.id);
    clearCookie(reply);
    return { ok: true };
  });
}
