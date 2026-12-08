// Panel de superadministrador. Rol protegido: no se puede asignar ni quitar desde ninguna petición.
import { z } from 'zod';
import { one, all, q, tx } from '../db.js';
import { parse, bad, notFound, forbidden, conflict } from '../errors.js';
import { needPerm } from '../auth.js';
import { audit } from '../audit.js';
import { ASSIGNABLE_ROLES } from '../permissions.js';
import { getSettings, setSetting, DEFAULTS } from '../settings.js';
import { config } from '../config.js';
import { hashPassword, randomToken } from '../security.js';
import { listOf, sendAccessLink } from './admin.js';
import { uniqueSlug } from './auth.js';
import { zEmail, zText, zOptText, like, slugify } from '../util.js';

const BOUNDS = {
  'fees.commission_rate': [0, 0.3], 'fees.commission_cap_cents': [0, 1e7], 'fees.igic_default_rate': [0, 25],
  'launch.founders_limit': [0, 1000], 'launch.founder_pro_free_months': [0, 60], 'launch.founder_commission_free_months': [0, 60], 'launch.founder_priority': [0, 100],
  'publishing.max_requests_per_event': [1, 30], 'publishing.min_days_ahead': [0, 60], 'publishing.max_events_per_day_per_user': [1, 100],
  'security.session_days': [1, 90], 'security.max_failed_logins': [3, 20], 'security.lock_minutes': [1, 1440], 'security.ip_max_failures_15m': [5, 1000],
};

export function validateSetting(key, value) {
  if (!(key in DEFAULTS)) throw bad('validation', 'Ajuste desconocido');
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw bad('validation', 'Formato no válido');
  const def = DEFAULTS[key], out = {};
  for (const [k, v] of Object.entries(value)) {
    if (!(k in def)) throw bad('validation', `Campo desconocido: ${k}`);
    const d = def[k];
    if (d === null) { if (v !== null && typeof v !== 'string') throw bad('validation', `${k}: valor no válido`); }
    else if (typeof d === 'object') {
      if (typeof v !== 'object' || v === null) throw bad('validation', `${k}: valor no válido`);
      for (const [ck, cv] of Object.entries(v)) {
        if (!(ck in d) || typeof cv !== 'string') throw bad('validation', `${k}.${ck}: valor no válido`);
        if (k === 'colors' && !/^#[0-9a-f]{6}$/i.test(cv)) throw bad('validation', `Color no válido: ${cv}`);
      }
    } else if (typeof v !== typeof d) throw bad('validation', `${k}: se esperaba ${typeof d}`);
    const b = BOUNDS[`${key}.${k}`];
    if (b && (v < b[0] || v > b[1])) throw bad('validation', `${k} debe estar entre ${b[0]} y ${b[1]}`);
    if (typeof v === 'string' && v.length > 2000) throw bad('validation', `${k}: demasiado largo`);
    out[k] = v;
  }
  if (key === 'fees' && out.payments_enabled === true && process.env.PAYMENTS_PROVIDER_READY !== 'true')
    throw bad('payments_not_ready', 'Los pagos no se pueden activar: la integración con el proveedor (Stripe Connect) no está configurada ni probada en este entorno.');
  return out;
}

async function ensureRoleRecords(db, userId, role) {
  if (role === 'professional' && !(await db.one('select 1 from professional_profiles where user_id=$1', [userId]))) {
    const u = await db.one('select full_name, email from users where id=$1', [userId]);
    await db.q('insert into professional_profiles(user_id, slug, business_name, contact_email) values ($1,$2,$3,$4)', [userId, await uniqueSlug(u.full_name, db), u.full_name, u.email]);
  }
  if (role === 'organizer' && !(await db.one('select 1 from organizer_profiles where user_id=$1', [userId]))) await db.q('insert into organizer_profiles(user_id) values ($1)', [userId]);
  if (role === 'collaborator' && !(await db.one('select 1 from collaborator_profiles where user_id=$1', [userId]))) {
    let code; do { code = 'BR' + randomToken(4).replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6); } while (await db.one('select 1 from collaborator_profiles where referral_code=$1', [code]));
    await db.q('insert into collaborator_profiles(user_id, referral_code) values ($1,$2)', [userId, code]);
  }
}

export default async function saRoutes(app) {
  // ---- usuarios ----
  app.post('/api/sa/users', async (req, reply) => {
    const actor = needPerm(req, 'sa:users:create');
    const d = parse(z.object({ email: zEmail, full_name: zText(120).min(2), phone: zOptText(30), roles: z.array(z.enum(ASSIGNABLE_ROLES)).min(1) }), req.body);
    if (await one('select 1 from users where lower(email)=$1', [d.email])) throw conflict('email_taken', 'Ya existe una cuenta con ese correo');
    // Sin contraseña conocida: se envía un enlace para que la persona elija la suya.
    const u = await tx(async db => {
      const u = await db.one(`insert into users(email, password_hash, full_name, phone, must_change_password, is_demo) values ($1,$2,$3,$4,false,false) returning id, email`,
        [d.email, await hashPassword(randomToken(24)), d.full_name, d.phone]);
      for (const r of new Set(d.roles)) { await db.q('insert into user_roles(user_id, role, granted_by) values ($1,$2,$3)', [u.id, r, actor.id]); await ensureRoleRecords(db, u.id, r); }
      return u;
    });
    await sendAccessLink(u, 'Tu cuenta de Brindo está lista', 'Se ha creado una cuenta para ti en Brindo. Para activarla, elige tu contraseña en este enlace:', 72);
    await audit(req, 'users.create', 'user', u.id, { email: d.email, roles: d.roles });
    reply.code(201); return { id: u.id };
  });
  app.patch('/api/sa/users/:id', async (req) => {
    needPerm(req, 'sa:users:edit');
    const d = parse(z.object({ full_name: zText(120).min(2), email: zEmail, phone: zOptText(30) }), req.body);
    const t = await one('select id, email from users where id=$1 and deleted_at is null', [req.params.id]);
    if (!t) throw notFound();
    const roles = (await all('select role from user_roles where user_id=$1', [t.id])).map(r => r.role);
    if (roles.includes('superadmin') && t.id !== req.user.id) throw forbidden('Las cuentas de superadministrador están protegidas');
    if (d.email !== t.email.toLowerCase() && await one('select 1 from users where lower(email)=$1 and id<>$2', [d.email, t.id])) throw conflict('email_taken', 'Ese correo ya está en uso');
    await q('update users set full_name=$2, email=$3, phone=$4, updated_at=now() where id=$1', [t.id, d.full_name, d.email, d.phone]);
    await audit(req, 'users.edit', 'user', t.id, { email_before: t.email, email_after: d.email });
    return { ok: true };
  });
  app.post('/api/sa/users/:id/roles', async (req) => {
    const actor = needPerm(req, 'sa:roles:assign');
    const d = parse(z.object({ role: z.string(), action: z.enum(['grant', 'revoke']) }), req.body);
    // 'superadmin' no está en ASSIGNABLE_ROLES: no se puede conceder ni retirar por la API.
    if (!ASSIGNABLE_ROLES.includes(d.role)) throw forbidden('Ese rol no se puede asignar desde el panel');
    const t = await one('select id, email from users where id=$1 and deleted_at is null', [req.params.id]);
    if (!t) throw notFound();
    const roles = (await all('select role from user_roles where user_id=$1', [t.id])).map(r => r.role);
    if (roles.includes('superadmin')) throw forbidden('Los roles de un superadministrador no se modifican desde el panel');
    if (d.action === 'revoke' && roles.length === 1 && roles[0] === d.role) throw bad('last_role', 'El usuario debe conservar al menos un rol');
    await tx(async db => {
      if (d.action === 'grant') { await db.q('insert into user_roles(user_id, role, granted_by) values ($1,$2,$3) on conflict do nothing', [t.id, d.role, actor.id]); await ensureRoleRecords(db, t.id, d.role); }
      else await db.q('delete from user_roles where user_id=$1 and role=$2', [t.id, d.role]);
      if (d.role === 'admin') await db.q('update user_sessions set revoked_at=now() where user_id=$1 and revoked_at is null', [t.id]); // fuerza nuevo login
    });
    await audit(req, 'roles.' + d.action, 'user', t.id, { email: t.email, role: d.role });
    return { ok: true, roles: (await all('select role from user_roles where user_id=$1 order by role', [t.id])).map(r => r.role) };
  });
  app.post('/api/sa/users/:id/revoke-sessions', async (req) => {
    needPerm(req, 'sa:sessions');
    const r = await q('update user_sessions set revoked_at=now() where user_id=$1 and revoked_at is null', [req.params.id]);
    await audit(req, 'security.revoke_user_sessions', 'user', req.params.id, { count: r.rowCount });
    return { ok: true, revoked: r.rowCount };
  });
  app.post('/api/sa/users/:id/force-password-change', async (req) => {
    needPerm(req, 'sa:users:edit');
    const roles = (await all('select role from user_roles where user_id=$1', [req.params.id])).map(r => r.role);
    if (roles.includes('superadmin') && req.params.id !== req.user.id) throw forbidden('Las cuentas de superadministrador están protegidas');
    await q('update users set must_change_password=true where id=$1', [req.params.id]);
    await audit(req, 'security.force_password_change', 'user', req.params.id);
    return { ok: true };
  });

  // ---- profesionales: destacados, fundadores, prioridad ----
  app.post('/api/sa/professionals/:id/feature', async (req) => {
    needPerm(req, 'sa:access');
    const d = parse(z.object({ featured: z.boolean() }), req.body);
    const r = await one('update professional_profiles set featured=$2, updated_at=now() where id=$1 returning id, business_name', [req.params.id, d.featured]);
    if (!r) throw notFound();
    await audit(req, 'pro.feature', 'professional', r.id, d);
    return { ok: true };
  });
  app.post('/api/sa/professionals/:id/founder', async (req) => {
    needPerm(req, 'sa:access');
    const d = parse(z.object({ founder: z.boolean() }), req.body);
    const s = await getSettings();
    const p = await one('select id, user_id, founder, business_name from professional_profiles where id=$1', [req.params.id]);
    if (!p) throw notFound();
    await tx(async db => {
      if (d.founder && !p.founder) {
        if (!s.launch.founders_enabled) throw bad('disabled', 'El programa de fundadores está desactivado en la configuración');
        const n = (await db.one('select count(*)::int n from professional_profiles where founder')).n;
        if (n >= s.launch.founders_limit) throw bad('limit', `Ya hay ${n} fundadores (límite ${s.launch.founders_limit})`);
        const num = (await db.one('select coalesce(max(founder_number),0)+1 n from professional_profiles')).n;
        await db.q('update professional_profiles set founder=true, founder_number=$2, founder_since=now(), updated_at=now() where id=$1', [p.id, num]);
      } else if (!d.founder && p.founder) await db.q('update professional_profiles set founder=false, founder_number=null, founder_since=null, updated_at=now() where id=$1', [p.id]);
    });
    await audit(req, 'pro.founder', 'professional', p.id, { founder: d.founder, business_name: p.business_name });
    return { ok: true };
  });
  app.post('/api/sa/professionals/:id/priority', async (req) => {
    needPerm(req, 'sa:access');
    const d = parse(z.object({ priority: z.coerce.number().int().min(-100).max(100) }), req.body);
    const r = await one('update professional_profiles set priority=$2 where id=$1 returning id', [req.params.id, d.priority]);
    if (!r) throw notFound();
    await audit(req, 'pro.priority', 'professional', r.id, d);
    return { ok: true };
  });

  // ---- configuración global ----
  app.get('/api/sa/settings', async (req) => {
    needPerm(req, 'sa:settings');
    return { settings: await getSettings(), defaults: DEFAULTS, payments_provider_ready: process.env.PAYMENTS_PROVIDER_READY === 'true',
      smtp_configured: !!config.smtp, storage_driver: config.storageDriver };
  });
  app.put('/api/sa/settings/:key', async (req) => {
    const u = needPerm(req, 'sa:settings');
    const key = req.params.key;
    const value = validateSetting(key, req.body?.value);
    const before = (await getSettings())[key];
    const merged = { ...before, ...value };
    await setSetting(key, merged, u.id);
    const changed = Object.fromEntries(Object.keys(value).filter(k => JSON.stringify(before[k]) !== JSON.stringify(value[k])).map(k => [k, { from: before[k], to: value[k] }]));
    await audit(req, 'settings.update', 'settings', key, changed);
    return { ok: true, value: merged };
  });

  // ---- planes ----
  const planSchema = z.object({ name: zText(80).min(2), price_cents: z.coerce.number().int().min(0).max(1e6), interval: z.enum(['month', 'year']).default('month'),
    features: z.array(zText(160)).max(20).default([]), active: z.boolean().default(true), sort: z.coerce.number().int().default(0) });
  app.get('/api/sa/plans', async (req) => {
    needPerm(req, 'sa:plans');
    return { items: await all(`select p.*, (select count(*)::int from subscriptions s where s.plan_id=p.id and s.status in ('active','founder_free')) active_subscriptions from plans p order by audience, sort`) };
  });
  app.post('/api/sa/plans', async (req, reply) => {
    needPerm(req, 'sa:plans');
    const d = parse(planSchema.extend({ code: z.string().regex(/^[a-z0-9_]{2,30}$/), audience: z.enum(['professional', 'organizer']) }), req.body);
    const r = await one('insert into plans(code, audience, name, price_cents, interval, features, active, sort) values ($1,$2,$3,$4,$5,$6,$7,$8) returning *',
      [d.code, d.audience, d.name, d.price_cents, d.interval, JSON.stringify(d.features), d.active, d.sort]);
    await audit(req, 'plans.create', 'plan', r.id, d);
    reply.code(201); return r;
  });
  app.patch('/api/sa/plans/:id', async (req) => {
    needPerm(req, 'sa:plans');
    const d = parse(planSchema, req.body);
    const before = await one('select * from plans where id=$1', [req.params.id]);
    if (!before) throw notFound();
    await q('update plans set name=$2, price_cents=$3, interval=$4, features=$5, active=$6, sort=$7, updated_at=now() where id=$1', [before.id, d.name, d.price_cents, d.interval, JSON.stringify(d.features), d.active, d.sort]);
    await audit(req, 'plans.update', 'plan', before.id, { price_from: before.price_cents, price_to: d.price_cents, active: d.active });
    return { ok: true };
  });

  // ---- promociones y condiciones de lanzamiento ----
  const promoSchema = z.object({ name: zText(120).min(2), description: zOptText(1000), kind: z.enum(['founder', 'free_months', 'discount_pct']), config: z.record(z.any()).default({}),
    active: z.boolean().default(false), starts_at: z.string().datetime().nullable().optional(), ends_at: z.string().datetime().nullable().optional() });
  app.post('/api/sa/promotions', async (req, reply) => {
    needPerm(req, 'sa:plans');
    const d = parse(promoSchema.extend({ code: z.string().regex(/^[A-Z0-9_]{2,30}$/, 'Código en mayúsculas sin espacios') }), req.body);
    const r = await one('insert into promotions(code, name, description, kind, config, active, starts_at, ends_at) values ($1,$2,$3,$4,$5,$6,$7,$8) returning *',
      [d.code, d.name, d.description, d.kind, d.config, d.active, d.starts_at ?? null, d.ends_at ?? null]);
    await audit(req, 'promotions.create', 'promotion', r.id, { code: d.code });
    reply.code(201); return r;
  });
  app.patch('/api/sa/promotions/:id', async (req) => {
    needPerm(req, 'sa:plans');
    const d = parse(promoSchema, req.body);
    const r = await one('update promotions set name=$2, description=$3, kind=$4, config=$5, active=$6, starts_at=$7, ends_at=$8, updated_at=now() where id=$1 returning id',
      [req.params.id, d.name, d.description, d.kind, d.config, d.active, d.starts_at ?? null, d.ends_at ?? null]);
    if (!r) throw notFound();
    await audit(req, 'promotions.update', 'promotion', r.id, d);
    return { ok: true };
  });

  // ---- islas y municipios ----
  app.post('/api/sa/islands', async (req, reply) => {
    needPerm(req, 'sa:geo');
    const d = parse(z.object({ name: zText(60).min(2), sort: z.coerce.number().int().default(0) }), req.body);
    const r = await one('insert into islands(name, slug, sort) values ($1,$2,$3) returning *', [d.name, slugify(d.name), d.sort]);
    await audit(req, 'geo.island_create', 'island', r.id, d);
    reply.code(201); return r;
  });
  app.patch('/api/sa/islands/:id', async (req) => {
    needPerm(req, 'sa:geo');
    const d = parse(z.object({ name: zText(60).min(2), sort: z.coerce.number().int().default(0), active: z.boolean() }), req.body);
    const r = await one('update islands set name=$2, sort=$3, active=$4 where id=$1 returning id', [req.params.id, d.name, d.sort, d.active]);
    if (!r) throw notFound();
    await audit(req, 'geo.island_update', 'island', r.id, d);
    return { ok: true };
  });
  app.post('/api/sa/municipalities', async (req, reply) => {
    needPerm(req, 'sa:geo');
    const d = parse(z.object({ name: zText(80).min(2), island_id: z.coerce.number().int() }), req.body);
    const r = await one('insert into municipalities(name, slug, island_id) values ($1,$2,$3) returning *', [d.name, slugify(d.name), d.island_id]);
    await audit(req, 'geo.municipality_create', 'municipality', r.id, d);
    reply.code(201); return r;
  });
  app.patch('/api/sa/municipalities/:id', async (req) => {
    needPerm(req, 'sa:geo');
    const d = parse(z.object({ name: zText(80).min(2), active: z.boolean() }), req.body);
    const r = await one('update municipalities set name=$2, active=$3 where id=$1 returning id', [req.params.id, d.name, d.active]);
    if (!r) throw notFound();
    await audit(req, 'geo.municipality_update', 'municipality', r.id, d);
    return { ok: true };
  });

  // ---- seguridad ----
  app.get('/api/sa/security/attempts', async (req) => {
    needPerm(req, 'sa:security');
    const a = [], w = ['true'];
    if (req.query.email) { a.push(like(req.query.email)); w.push(`email ilike $${a.length}`); }
    if (req.query.ip) { a.push(req.query.ip); w.push(`ip=$${a.length}`); }
    if (req.query.success === '0') w.push('not success');
    return listOf(`select * from login_attempts where ${w.join(' and ')} order by id desc`, a, req.query);
  });
  app.get('/api/sa/security/sessions', async (req) => {
    needPerm(req, 'sa:sessions');
    return listOf(`select s.id, s.ip, s.user_agent, s.created_at, s.last_seen_at, s.expires_at, u.email, u.full_name,
      coalesce((select array_agg(role) from user_roles r where r.user_id=u.id), '{}') roles from user_sessions s join users u on u.id=s.user_id
      where s.revoked_at is null and s.expires_at>now() order by s.last_seen_at desc`, [], req.query);
  });
  app.post('/api/sa/security/sessions/:id/revoke', async (req) => {
    needPerm(req, 'sa:sessions');
    const r = await one('update user_sessions set revoked_at=now() where id=$1 and revoked_at is null returning user_id', [req.params.id]);
    if (!r) throw notFound();
    await audit(req, 'security.revoke_session', 'session', req.params.id, { user_id: r.user_id });
    return { ok: true };
  });
  app.get('/api/sa/security/staff', async (req) => {
    needPerm(req, 'sa:admins');
    return { items: await all(`select u.id, u.email, u.full_name, u.status, u.mfa_enabled, u.last_login_at, array_agg(r.role order by r.role) roles
      from users u join user_roles r on r.user_id=u.id where r.role in ('admin','superadmin') and u.deleted_at is null group by u.id order by u.created_at`) };
  });

  app.get('/api/sa/audit', async (req) => {
    needPerm(req, 'sa:audit');
    const a = [], w = ['true'];
    if (req.query.action) { a.push(req.query.action + '%'); w.push(`l.action like $${a.length}`); }
    if (req.query.actor) { a.push(like(req.query.actor)); w.push(`u.email ilike $${a.length}`); }
    return listOf(`select l.*, u.email actor_email, u.full_name actor from admin_audit_logs l left join users u on u.id=l.actor_user_id where ${w.join(' and ')} order by l.id desc`, a, req.query);
  });

  app.get('/api/sa/emails', async (req) => {
    needPerm(req, 'sa:settings');
    // Sin el cuerpo: puede contener enlaces de acceso de un solo uso.
    return listOf('select id, to_email, subject, status, error, created_at, sent_at from mail_outbox order by id desc', [], req.query);
  });

  // ---- economía: estimado y real, siempre separados ----
  app.get('/api/sa/finance', async (req) => {
    needPerm(req, 'sa:finance');
    const demo = req.query.include_demo === '1';
    const s = await getSettings();
    const w = demo ? '' : 'and not b.is_demo';
    const est = await one(`select coalesce(sum(b.amount_cents),0)::bigint gmv, coalesce(sum(b.commission_estimated_cents),0)::bigint commission,
      count(*)::int bookings from bookings b where b.status in ('confirmed','completed') ${w}`);
    const subs = await one(`select coalesce(sum(p.price_cents),0)::bigint mrr, count(*)::int n from subscriptions s join plans p on p.id=s.plan_id join users u on u.id=s.user_id
      where s.status='active' and s.source<>'founder' and p.price_cents>0 ${demo ? '' : 'and not u.is_demo'}`);
    const pend = await one(`select count(*)::int n, coalesce(sum(p.price_cents),0)::bigint potential from subscriptions s join plans p on p.id=s.plan_id where s.status='pending_payment_setup'`);
    const real = await one(`select coalesce(sum(amount_cents) filter (where kind in ('commission','subscription') and status='succeeded'),0)::bigint revenue,
      coalesce(sum(amount_cents) filter (where kind='booking' and status='succeeded'),0)::bigint processed from payments`);
    return {
      payments_enabled: s.fees.payments_enabled,
      estimated: { gmv_cents: Number(est.gmv), commission_cents: Number(est.commission), bookings: est.bookings, subscriptions_mrr_cents: Number(subs.mrr), subscriptions_active_paid: subs.n,
        subscriptions_pending: pend.n, subscriptions_pending_potential_cents: Number(pend.potential), note: 'Estimación con reservas confirmadas o completadas. No es dinero cobrado.' },
      real: { revenue_cents: Number(real.revenue), processed_cents: Number(real.processed), note: s.fees.payments_enabled ? 'Pagos registrados por el proveedor.' : 'Pagos no activados: no hay ingresos procesados por la plataforma.' },
      include_demo: demo,
    };
  });

  app.get('/api/sa/analytics', async (req) => {
    needPerm(req, 'sa:finance');
    const demo = req.query.include_demo === '1';
    const nd = (alias) => demo ? '' : `and not ${alias}.is_demo`;
    const k = await one(`select
      (select count(*)::int from users u where deleted_at is null ${nd('u')}) users_total,
      (select count(*)::int from professional_profiles p where status='approved' ${nd('p')}) pros_active,
      (select count(*)::int from users u where deleted_at is null and status='active' ${nd('u')} and exists (select 1 from user_roles r where r.user_id=u.id and r.role in ('client','organizer'))) clients_active,
      (select count(*)::int from events e where true ${nd('e')}) events,
      (select count(*)::int from event_requests r join events e on e.id=r.event_id where true ${nd('e')}) requests,
      (select count(*)::int from proposals pr join event_requests r on r.id=pr.request_id join events e on e.id=r.event_id where true ${nd('e')}) proposals,
      (select count(*)::int from bookings b where true ${nd('b')}) bookings,
      (select count(*)::int from bookings b where status='completed' ${nd('b')}) bookings_completed,
      (select count(*)::int from bookings b where status='cancelled' ${nd('b')}) bookings_cancelled,
      (select coalesce(sum(amount_cents),0)::bigint from bookings b where status in ('confirmed','completed') ${nd('b')}) gmv_cents,
      (select coalesce(sum(commission_estimated_cents),0)::bigint from bookings b where status in ('confirmed','completed') ${nd('b')}) commission_estimated_cents`);
    k.conversion_request_to_booking_pct = k.requests ? Math.round(k.bookings / k.requests * 1000) / 10 : 0;
    k.cancellation_pct = k.bookings ? Math.round(k.bookings_cancelled / k.bookings * 1000) / 10 : 0;
    return {
      kpis: k, include_demo: demo,
      by_island: await all(`select i.name, count(e.id)::int events, count(b.id)::int bookings from islands i left join events e on e.island_id=i.id ${demo ? '' : 'and not e.is_demo'}
        left join bookings b on b.event_id=e.id group by i.id order by i.sort`),
      by_municipality: await all(`select m.name, i.name island, count(e.id)::int events from events e join municipalities m on m.id=e.municipality_id join islands i on i.id=m.island_id
        where true ${nd('e')} group by m.id, i.name order by 3 desc limit 20`),
      monthly: await all(`select to_char(date_trunc('month', e.created_at),'YYYY-MM') as month, count(*)::int events from events e where e.created_at > now() - interval '12 months' ${nd('e')} group by 1 order by 1`),
      signups_monthly: await all(`select to_char(date_trunc('month', u.created_at),'YYYY-MM') as month, count(*)::int users from users u where u.created_at > now() - interval '12 months' ${nd('u')} group by 1 order by 1`),
    };
  });

  app.get('/api/sa/subscriptions', async (req) => {
    needPerm(req, 'sa:plans');
    const a = [], w = ['true'];
    if (req.query.status) { a.push(req.query.status); w.push(`s.status=$${a.length}`); }
    return listOf(`select s.*, p.code, p.name plan, p.price_cents, u.email, u.full_name, u.is_demo from subscriptions s join plans p on p.id=s.plan_id join users u on u.id=s.user_id
      where ${w.join(' and ')} order by (s.status='pending_payment_setup') desc, s.created_at desc`, a, req.query);
  });
  app.post('/api/sa/subscriptions/:id/:action', async (req) => {
    if (!['activate', 'cancel'].includes(req.params.action)) throw notFound();
    needPerm(req, 'sa:plans');
    const d = parse(z.object({ note: zText(500).min(3, 'Indica el motivo o la referencia del pago externo') }), req.body);
    const s = await one('select s.*, p.code from subscriptions s join plans p on p.id=s.plan_id where s.id=$1', [req.params.id]);
    if (!s) throw notFound();
    if (req.params.action === 'activate') {
      if (!['pending_payment_setup', 'cancelled', 'expired'].includes(s.status)) throw bad('invalid_state', 'La suscripción ya está activa');
      // Activación manual (p. ej. pago fuera de la plataforma). No genera ningún cobro.
      await q(`update subscriptions set status='active', source='admin', notes=$2, started_at=now() where id=$1`, [s.id, d.note]);
      if (s.code === 'pro') await q('update professional_profiles set featured=true where user_id=$1', [s.user_id]);
    } else {
      await q(`update subscriptions set status='cancelled', ends_at=now(), notes=$2 where id=$1`, [s.id, d.note]);
      if (s.code === 'pro') await q('update professional_profiles set featured=false where user_id=$1', [s.user_id]);
    }
    await audit(req, 'subscriptions.' + req.params.action, 'subscription', s.id, d);
    return { ok: true };
  });

  app.get('/api/sa/payments', async (req) => {
    needPerm(req, 'sa:finance');
    const s = await getSettings();
    return { payments_enabled: s.fees.payments_enabled, provider: 'stripe_connect', provider_configured: !!(config.stripe.secretKey && config.stripe.webhookSecret),
      ...(await listOf('select * from payments order by created_at desc', [], req.query)) };
  });
  app.get('/api/sa/commissions', async (req) => {
    needPerm(req, 'sa:finance');
    const s = await getSettings();
    return { rule: { rate: s.fees.commission_rate, cap_cents: s.fees.commission_cap_cents, payments_enabled: s.fees.payments_enabled },
      ...(await listOf(`select b.id, b.status, b.amount_cents, b.commission_rate, b.commission_cap_cents, b.commission_estimated_cents, b.commission_waived_reason, b.payment_status, b.is_demo,
        e.title event_title, e.event_date, p.business_name from bookings b join events e on e.id=b.event_id join professional_profiles p on p.id=b.profile_id order by b.created_at desc`, [], req.query)) };
  });
  app.get('/api/sa/collaborators', async (req) => {
    needPerm(req, 'sa:access');
    return { items: await all(`select u.id, u.email, u.full_name, u.status, cp.referral_code, cp.zone, cp.commission_enabled,
      (select count(*)::int from referral_contacts rc where rc.collaborator_user_id=u.id) contacts,
      (select count(*)::int from users r where r.referred_by_user_id=u.id) referred,
      (select count(*)::int from users r join professional_profiles p on p.user_id=r.id where r.referred_by_user_id=u.id and p.status='approved') referred_approved
      from collaborator_profiles cp join users u on u.id=cp.user_id order by u.created_at`) };
  });
  app.patch('/api/sa/collaborators/:id', async (req) => {
    needPerm(req, 'sa:access');
    const d = parse(z.object({ zone: zOptText(120), notes: zOptText(2000), commission_enabled: z.boolean() }), req.body);
    const s = await getSettings();
    if (d.commission_enabled && !s.collaborators.commissions_enabled) throw bad('disabled', 'Las comisiones de colaboradores están desactivadas en la configuración global');
    const r = await one('update collaborator_profiles set zone=$2, notes=$3, commission_enabled=$4 where user_id=$1 returning user_id', [req.params.id, d.zone, d.notes, d.commission_enabled]);
    if (!r) throw notFound();
    await audit(req, 'collaborators.update', 'user', r.user_id, d);
    return { ok: true };
  });
}
