// Administración (rol admin y superadmin). Cada acción sensible queda en admin_audit_logs.
import { z } from 'zod';
import { one, all, q, tx } from '../db.js';
import { parse, bad, notFound, forbidden } from '../errors.js';
import { needPerm } from '../auth.js';
import { audit } from '../audit.js';
import { notify } from '../notify.js';
import { sendMail } from '../mailer.js';
import { config } from '../config.js';
import { randomToken, sha256 } from '../security.js';
import { page, like, zText, zOptText, slugify } from '../util.js';

export const listOf = async (sql, args, query, maxPer = 100) => {
  const { per, offset, page: pg } = page(query, maxPer);
  const total = (await one(`select count(*)::int n from (${sql}) x`, args)).n;
  const items = await all(`${sql} limit ${per} offset ${offset}`, args);
  return { total, page: pg, per, items };
};

export async function recomputeRating(profileId) {
  await q(`update professional_profiles p set rating_avg = coalesce((select round(avg(rating)::numeric, 2) from reviews where profile_id=p.id and status='published'), 0),
    rating_count = (select count(*) from reviews where profile_id=p.id and status='published') where id=$1`, [profileId]);
}

export async function sendAccessLink(user, subject, intro, hours = 1) {
  const token = randomToken(32);
  await q(`insert into password_resets(user_id, token_hash, expires_at) values ($1,$2, now() + ($3 || ' hours')::interval)`, [user.id, sha256(token), String(hours)]);
  await sendMail(user.email, subject, `${intro}\n\n${config.appUrl}/#restablecer/${token}\n\nEl enlace caduca en ${hours} h y solo sirve una vez.`);
}

// ¿Puede el actor moderar a este usuario? Nunca a un superadmin; a otros admins solo el superadmin.
async function moderatable(req, targetId) {
  const actor = req.user;
  const roles = (await all('select role from user_roles where user_id=$1', [targetId])).map(r => r.role);
  const t = await one('select id, email, full_name, status from users where id=$1 and deleted_at is null', [targetId]);
  if (!t) throw notFound('Usuario no encontrado');
  if (targetId === actor.id) throw forbidden('No puedes aplicarte esta acción a ti mismo');
  if (roles.includes('superadmin')) throw forbidden('Las cuentas de superadministrador están protegidas');
  if (roles.includes('admin') && !actor.perms.has('sa:admins')) throw forbidden('Solo el superadministrador puede gestionar administradores');
  return { t, roles };
}

const USERS_SQL = `select u.id, u.email, u.full_name, u.phone, u.status, u.account_type, u.is_demo, u.created_at, u.last_login_at, u.mfa_enabled, u.must_change_password,
  coalesce((select array_agg(role order by role) from user_roles r where r.user_id=u.id), '{}') roles from users u`;

export default async function adminRoutes(app) {
  app.get('/api/admin/overview', async (req) => {
    needPerm(req, 'admin:access');
    return await one(`select
      (select count(*)::int from professional_profiles where status='pending') pros_pending,
      (select count(*)::int from reports where status in ('open','reviewing')) reports_open,
      (select count(*)::int from support_tickets where status in ('open','pending')) tickets_open,
      (select count(*)::int from reviews where status='pending') reviews_pending,
      (select count(*)::int from bookings where status='disputed') bookings_disputed,
      (select count(*)::int from users where created_at > now() - interval '7 days' and not is_demo) users_new_7d,
      (select count(*)::int from users where deleted_at is null) users_total`);
  });

  // ---- usuarios ----
  app.get('/api/admin/users', async (req) => {
    needPerm(req, 'admin:users:read');
    const Q = req.query, w = ['u.deleted_at is null'], a = [];
    if (Q.q) { a.push(like(Q.q)); w.push(`(u.email ilike $${a.length} or u.full_name ilike $${a.length})`); }
    if (Q.role) { a.push(Q.role); w.push(`exists (select 1 from user_roles r where r.user_id=u.id and r.role=$${a.length})`); }
    if (Q.status) { a.push(Q.status); w.push(`u.status=$${a.length}`); }
    if (Q.account_type) { a.push(Q.account_type); w.push(`u.account_type=$${a.length}`); }
    if (Q.demo === '0') w.push('not u.is_demo');
    return listOf(`${USERS_SQL} where ${w.join(' and ')} order by u.created_at desc`, a, Q);
  });
  app.get('/api/admin/users/:id', async (req) => {
    const actor = needPerm(req, 'admin:users:read');
    const u = await one(`${USERS_SQL} where u.id=$1`, [req.params.id]);
    if (!u) throw notFound();
    return {
      user: u,
      professional: await one('select id, slug, business_name, status, founder, featured from professional_profiles where user_id=$1', [u.id]),
      company: await one('select c.id, c.legal_name, c.kind, c.tax_id, m.member_role from company_members m join companies c on c.id=m.company_id where m.user_id=$1 limit 1', [u.id]),
      counts: await one(`select (select count(*)::int from events where owner_user_id=$1) events, (select count(*)::int from bookings where client_user_id=$1) bookings_as_client,
        (select count(*)::int from user_sessions where user_id=$1 and revoked_at is null and expires_at>now()) active_sessions`, [u.id]),
      login_attempts: actor.perms.has('sa:security') ? await all('select success, reason, ip, created_at from login_attempts where lower(email)=lower($1) order by created_at desc limit 20', [u.email]) : undefined,
      activity: await all('select action, target_type, target_id, created_at from admin_audit_logs where actor_user_id=$1 order by created_at desc limit 20', [u.id]),
    };
  });
  app.post('/api/admin/users/:id/:action', async (req) => {
    const action = req.params.action;
    if (!['block', 'unblock', 'deactivate', 'send-reset'].includes(action)) throw notFound();
    needPerm(req, 'admin:users:moderate');
    const { t } = await moderatable(req, req.params.id);
    const d = parse(z.object({ reason: zOptText(500) }), req.body);
    if (action === 'send-reset') {
      await sendAccessLink(t, 'Restablece tu acceso a Brindo', 'El equipo de Brindo ha iniciado el restablecimiento de tu contraseña. Para elegir una nueva abre este enlace:', 24);
    } else {
      const status = { block: 'blocked', unblock: 'active', deactivate: 'deactivated' }[action];
      await q('update users set status=$2, updated_at=now() where id=$1', [t.id, status]);
      if (status !== 'active') await q('update user_sessions set revoked_at=now() where user_id=$1 and revoked_at is null', [t.id]);
    }
    await audit(req, 'user.' + action, 'user', t.id, { email: t.email, reason: d.reason });
    return { ok: true };
  });

  // ---- profesionales ----
  app.get('/api/admin/professionals', async (req) => {
    needPerm(req, 'admin:pros:review');
    const Q = req.query, w = ['true'], a = [];
    if (Q.status) { a.push(Q.status); w.push(`p.status=$${a.length}`); }
    if (Q.q) { a.push(like(Q.q)); w.push(`(p.business_name ilike $${a.length} or u.email ilike $${a.length})`); }
    if (Q.founder === '1') w.push('p.founder');
    if (Q.demo === '0') w.push('not p.is_demo');
    return listOf(`select p.id, p.slug, p.business_name, p.status, p.featured, p.founder, p.founder_number, p.priority, p.is_demo, p.created_at, p.updated_at, p.rating_avg, p.rating_count,
      u.email, u.full_name, (select name from categories where id=p.category_id) category, (select name from islands where id=p.island_id) island,
      (select count(*)::int from media m where m.profile_id=p.id and m.kind='document') documents,
      (select count(*)::int from services s where s.profile_id=p.id) services
      from professional_profiles p join users u on u.id=p.user_id where ${w.join(' and ')} order by (p.status='pending') desc, p.updated_at desc`, a, Q);
  });
  app.get('/api/admin/professionals/:id', async (req) => {
    needPerm(req, 'admin:pros:review');
    const p = await one(`select p.*, u.email, u.full_name from professional_profiles p join users u on u.id=p.user_id where p.id=$1`, [req.params.id]);
    if (!p) throw notFound();
    return { profile: p,
      services: await all('select name, price_cents, price_unit, active from services where profile_id=$1 order by sort', [p.id]),
      media: await all(`select id, kind, title, is_public, is_stock, mime, size_bytes, coalesce(url, case when is_public then '/uploads/' || storage_key end) url from media where profile_id=$1 order by kind, sort`, [p.id]),
      categories: await all('select c.name from professional_categories pc join categories c on c.id=pc.category_id where pc.profile_id=$1', [p.id]),
      travel: await all('select i.name, t.fee_cents from professional_travel t join islands i on i.id=t.island_id where t.profile_id=$1', [p.id]) };
  });
  app.post('/api/admin/professionals/:id/:action', async (req) => {
    const action = req.params.action;
    if (!['approve', 'reject', 'suspend', 'reinstate'].includes(action)) throw notFound();
    const u = needPerm(req, 'admin:pros:review');
    const d = parse(z.object({ note: zOptText(1000) }), req.body);
    const p = await one('select id, user_id, business_name, status from professional_profiles where id=$1', [req.params.id]);
    if (!p) throw notFound();
    if ((action === 'reject' || action === 'suspend') && !d.note) throw bad('validation', 'Indica el motivo para que el profesional sepa qué cambiar', { fields: { note: 'Obligatorio' } });
    const allowed = { approve: ['pending', 'draft', 'rejected'], reject: ['pending'], suspend: ['approved'], reinstate: ['suspended'] }[action];
    if (!allowed.includes(p.status)) throw bad('invalid_state', `No se puede ${action === 'approve' ? 'aprobar' : action === 'reject' ? 'rechazar' : action === 'suspend' ? 'suspender' : 'reactivar'} un perfil en estado ${p.status}`);
    const to = { approve: 'approved', reject: 'rejected', suspend: 'suspended', reinstate: 'approved' }[action];
    await q('update professional_profiles set status=$2, review_note=$3, reviewed_by=$4, reviewed_at=now(), updated_at=now() where id=$1', [p.id, to, d.note, u.id]);
    await audit(req, 'pro.' + action, 'professional', p.id, { business_name: p.business_name, note: d.note });
    const msg = { approved: 'Tu perfil ya está publicado en Brindo', rejected: 'Tu perfil necesita cambios', suspended: 'Tu perfil se ha suspendido' }[to];
    await notify(p.user_id, 'pro_' + to, msg, d.note || '', 'panel/perfil', 'notify_booking');
    return { ok: true, status: to };
  });

  // ---- categorías y servicios ----
  app.get('/api/admin/categories', async (req) => {
    needPerm(req, 'admin:catalog');
    return { items: await all(`select c.*, (select count(*)::int from professional_categories pc where pc.category_id=c.id) professionals from categories c order by coalesce(c.parent_id, c.id), c.parent_id nulls first, c.sort, c.name`) };
  });
  const catSchema = z.object({ name: zText(80).min(2), parent_id: z.coerce.number().int().nullable().optional(), sort: z.coerce.number().int().default(0), active: z.boolean().default(true) });
  app.post('/api/admin/categories', async (req, reply) => {
    needPerm(req, 'admin:catalog');
    const d = parse(catSchema, req.body);
    if (d.parent_id && (await one('select parent_id from categories where id=$1', [d.parent_id]))?.parent_id) throw bad('validation', 'Solo se admiten dos niveles (categoría y subcategoría)');
    const r = await one('insert into categories(name, slug, parent_id, sort, active) values ($1,$2,$3,$4,$5) returning *', [d.name, slugify(d.name), d.parent_id ?? null, d.sort, d.active]);
    await audit(req, 'catalog.category_create', 'category', r.id, { name: d.name });
    reply.code(201); return r;
  });
  app.patch('/api/admin/categories/:id', async (req) => {
    needPerm(req, 'admin:catalog');
    const d = parse(catSchema, req.body);
    const r = await one('update categories set name=$2, parent_id=$3, sort=$4, active=$5 where id=$1 returning *', [req.params.id, d.name, d.parent_id ?? null, d.sort, d.active]);
    if (!r) throw notFound();
    await audit(req, 'catalog.category_update', 'category', r.id, d);
    return r;
  });
  app.get('/api/admin/services', async (req) => {
    needPerm(req, 'admin:catalog');
    const a = [], w = ['true'];
    if (req.query.q) { a.push(like(req.query.q)); w.push(`(s.name ilike $1 or p.business_name ilike $1)`); }
    return listOf(`select s.id, s.name, s.price_cents, s.price_unit, s.active, p.business_name, p.slug from services s join professional_profiles p on p.id=s.profile_id where ${w.join(' and ')} order by p.business_name, s.sort`, a, req.query);
  });
  app.post('/api/admin/services/:id/toggle', async (req) => {
    needPerm(req, 'admin:catalog');
    const r = await one('update services set active=not active where id=$1 returning id, active, name', [req.params.id]);
    if (!r) throw notFound();
    await audit(req, 'catalog.service_toggle', 'service', r.id, r);
    return r;
  });

  // ---- actividad del marketplace (lectura) ----
  app.get('/api/admin/events', async (req) => {
    needPerm(req, 'admin:marketplace:read');
    const a = [], w = ['true'];
    if (req.query.status) { a.push(req.query.status); w.push(`e.status=$${a.length}`); }
    if (req.query.demo === '0') w.push('not e.is_demo');
    return listOf(`select e.id, e.title, e.event_type, e.event_date, e.status, e.guests, e.budget_cents, e.is_demo, e.created_at, u.full_name owner, u.account_type,
      (select name from islands where id=e.island_id) island, (select name from municipalities where id=e.municipality_id) municipality,
      (select count(*)::int from event_requests r where r.event_id=e.id) requests from events e join users u on u.id=e.owner_user_id where ${w.join(' and ')} order by e.created_at desc`, a, req.query);
  });
  app.get('/api/admin/requests', async (req) => {
    needPerm(req, 'admin:marketplace:read');
    return listOf(`select r.id, r.status, r.created_at, c.name category, e.title event_title, e.event_date, e.is_demo, (select business_name from professional_profiles where id=r.target_profile_id) target,
      (select count(*)::int from proposals pr where pr.request_id=r.id) proposals from event_requests r join categories c on c.id=r.category_id join events e on e.id=r.event_id order by r.created_at desc`, [], req.query);
  });
  app.get('/api/admin/proposals', async (req) => {
    needPerm(req, 'admin:marketplace:read');
    return listOf(`select pr.id, pr.title, pr.total_cents, pr.status, pr.created_at, p.business_name, e.title event_title, e.is_demo from proposals pr
      join professional_profiles p on p.id=pr.profile_id join event_requests r on r.id=pr.request_id join events e on e.id=r.event_id order by pr.created_at desc`, [], req.query);
  });
  app.get('/api/admin/bookings', async (req) => {
    needPerm(req, 'admin:marketplace:read');
    const a = [], w = ['true'];
    if (req.query.status) { a.push(req.query.status); w.push(`b.status=$${a.length}`); }
    return listOf(`select b.id, b.status, b.amount_cents, b.commission_estimated_cents, b.commission_waived_reason, b.payment_status, b.is_demo, b.created_at, b.dispute_reason,
      e.title event_title, e.event_date, p.business_name, split_part(u.full_name,' ',1) client from bookings b join events e on e.id=b.event_id
      join professional_profiles p on p.id=b.profile_id join users u on u.id=b.client_user_id where ${w.join(' and ')} order by b.created_at desc`, a, req.query);
  });
  app.post('/api/admin/bookings/:id/resolve', async (req) => {
    const u = needPerm(req, 'admin:reports');
    const d = parse(z.object({ to: z.enum(['completed', 'cancelled']), note: zText(1000).min(3, 'Explica la resolución') }), req.body);
    const b = await one(`select b.*, p.user_id pro_user_id from bookings b join professional_profiles p on p.id=b.profile_id where b.id=$1`, [req.params.id]);
    if (!b) throw notFound();
    if (b.status !== 'disputed') throw bad('invalid_state', 'Solo se resuelven reservas en disputa');
    await tx(async db => {
      await db.q(`update bookings set status=$2, updated_at=now(), ${d.to === 'completed' ? 'completed_at' : 'cancelled_at'}=now() where id=$1`, [b.id, d.to]);
      await db.q('insert into booking_history(booking_id, from_status, to_status, by_user_id, note) values ($1,$2,$3,$4,$5)', [b.id, 'disputed', d.to, u.id, 'Resolución de Brindo: ' + d.note]);
      if (d.to === 'cancelled') await db.q('delete from availability_blocks where booking_id=$1', [b.id]);
    });
    for (const id of [b.client_user_id, b.pro_user_id]) await notify(id, 'booking_resolved', 'Disputa resuelta', d.note, 'panel/reservas');
    await audit(req, 'booking.resolve_dispute', 'booking', b.id, d);
    return { ok: true };
  });
  app.get('/api/admin/conversations', async (req) => {
    needPerm(req, 'admin:marketplace:read');
    // Solo metadatos: nunca el contenido de los mensajes.
    return listOf(`select c.id, c.created_at, c.last_message_at, p.business_name, split_part(u.full_name,' ',1) client, e.title event_title,
      (select count(*)::int from messages m where m.conversation_id=c.id) messages from conversations c join professional_profiles p on p.id=c.profile_id
      join users u on u.id=c.client_user_id left join events e on e.id=c.event_id order by coalesce(c.last_message_at, c.created_at) desc`, [], req.query);
  });

  // ---- opiniones ----
  app.get('/api/admin/reviews', async (req) => {
    needPerm(req, 'admin:reviews:moderate');
    const a = [], w = ['true'];
    if (req.query.status) { a.push(req.query.status); w.push(`r.status=$${a.length}`); }
    return listOf(`select r.id, r.rating, r.body, r.status, r.created_at, r.moderation_note, p.business_name, u.full_name author, u.email author_email,
      b.amount_cents, b.completed_at, (select count(*)::int from reviews r2 where r2.author_user_id=r.author_user_id) author_reviews
      from reviews r join professional_profiles p on p.id=r.profile_id join users u on u.id=r.author_user_id join bookings b on b.id=r.booking_id
      where ${w.join(' and ')} order by (r.status='pending') desc, r.created_at desc`, a, req.query);
  });
  app.post('/api/admin/reviews/:id/:action', async (req) => {
    if (!['publish', 'reject'].includes(req.params.action)) throw notFound();
    const u = needPerm(req, 'admin:reviews:moderate');
    const d = parse(z.object({ note: zOptText(500) }), req.body);
    const to = req.params.action === 'publish' ? 'published' : 'rejected';
    const r = await one('update reviews set status=$2, moderated_by=$3, moderated_at=now(), moderation_note=$4 where id=$1 returning profile_id, author_user_id', [req.params.id, to, u.id, d.note]);
    if (!r) throw notFound();
    await recomputeRating(r.profile_id);
    await audit(req, 'review.' + req.params.action, 'review', req.params.id, { note: d.note });
    return { ok: true };
  });

  // ---- incidencias y soporte ----
  app.get('/api/admin/reports', async (req) => {
    needPerm(req, 'admin:reports');
    const a = [], w = ['true'];
    if (req.query.status) { a.push(req.query.status); w.push(`r.status=$${a.length}`); }
    return listOf(`select r.*, u.full_name reporter from reports r left join users u on u.id=r.reporter_user_id where ${w.join(' and ')} order by (r.status in ('open','reviewing')) desc, r.created_at desc`, a, req.query);
  });
  app.patch('/api/admin/reports/:id', async (req) => {
    const u = needPerm(req, 'admin:reports');
    const d = parse(z.object({ status: z.enum(['open', 'reviewing', 'resolved', 'dismissed']), resolution: zOptText(2000) }), req.body);
    const r = await one('update reports set status=$2, resolution=$3, handled_by=$4, updated_at=now() where id=$1 returning reporter_user_id, reason', [req.params.id, d.status, d.resolution, u.id]);
    if (!r) throw notFound();
    if (r.reporter_user_id && ['resolved', 'dismissed'].includes(d.status)) await notify(r.reporter_user_id, 'report_closed', 'Hemos revisado tu incidencia', d.resolution || r.reason);
    await audit(req, 'report.update', 'report', req.params.id, d);
    return { ok: true };
  });
  app.get('/api/admin/tickets', async (req) => {
    needPerm(req, 'admin:tickets');
    const a = [], w = ['true'];
    if (req.query.status) { a.push(req.query.status); w.push(`t.status=$${a.length}`); }
    return listOf(`select t.*, u.full_name, u.email, (select full_name from users where id=t.assigned_to) assignee from support_tickets t join users u on u.id=t.user_id where ${w.join(' and ')} order by (t.status in ('open','pending')) desc, t.updated_at desc`, a, req.query);
  });
  app.get('/api/admin/tickets/:id', async (req) => {
    needPerm(req, 'admin:tickets');
    const t = await one('select t.*, u.full_name, u.email from support_tickets t join users u on u.id=t.user_id where t.id=$1', [req.params.id]);
    if (!t) throw notFound();
    return { ticket: t, messages: await all('select m.body, m.internal, m.created_at, u.full_name author from support_messages m left join users u on u.id=m.author_user_id where ticket_id=$1 order by m.id', [t.id]) };
  });
  app.post('/api/admin/tickets/:id/messages', async (req, reply) => {
    const u = needPerm(req, 'admin:tickets');
    const d = parse(z.object({ body: z.string().trim().min(1).max(4000), internal: z.boolean().default(false) }), req.body);
    const t = await one('select * from support_tickets where id=$1', [req.params.id]);
    if (!t) throw notFound();
    await q('insert into support_messages(ticket_id, author_user_id, body, internal) values ($1,$2,$3,$4)', [t.id, u.id, d.body, d.internal]);
    await q(`update support_tickets set status = case when $2 then status else 'pending' end, updated_at=now(), assigned_to=coalesce(assigned_to,$3) where id=$1`, [t.id, d.internal, u.id]);
    if (!d.internal) await notify(t.user_id, 'ticket_reply', 'Respuesta de soporte', t.subject, 'panel/soporte');
    reply.code(201); return { ok: true };
  });
  app.patch('/api/admin/tickets/:id', async (req) => {
    needPerm(req, 'admin:tickets');
    const d = parse(z.object({ status: z.enum(['open', 'pending', 'resolved', 'closed']), priority: z.enum(['low', 'normal', 'high']).optional() }), req.body);
    const r = await one('update support_tickets set status=$2, priority=coalesce($3, priority), updated_at=now() where id=$1 returning id', [req.params.id, d.status, d.priority ?? null]);
    if (!r) throw notFound();
    await audit(req, 'ticket.update', 'ticket', r.id, d);
    return { ok: true };
  });

  // ---- contenidos (incluye borradores legales) ----
  app.get('/api/admin/content', async (req) => {
    needPerm(req, 'admin:content');
    return { items: await all('select slug, title, status, needs_legal_review, updated_at, length(body) chars from content_pages order by slug') };
  });
  app.get('/api/admin/content/:slug', async (req) => {
    needPerm(req, 'admin:content');
    const c = await one('select * from content_pages where slug=$1', [req.params.slug]);
    if (!c) throw notFound();
    return c;
  });
  app.put('/api/admin/content/:slug', async (req) => {
    const u = needPerm(req, 'admin:content');
    const d = parse(z.object({ title: zText(160).min(2), body: z.string().max(100000), status: z.enum(['draft', 'published']), needs_legal_review: z.boolean() }), req.body);
    const r = await one(`update content_pages set title=$2, body=$3, status=$4, needs_legal_review=$5, updated_by=$6, updated_at=now() where slug=$1 returning slug`, [req.params.slug, d.title, d.body, d.status, d.needs_legal_review, u.id]);
    if (!r) throw notFound();
    await audit(req, 'content.update', 'content', r.slug, { status: d.status, needs_legal_review: d.needs_legal_review });
    return { ok: true };
  });

  // ---- promociones (activar / desactivar) ----
  app.get('/api/admin/promotions', async (req) => {
    needPerm(req, 'admin:promotions');
    return { items: await all('select * from promotions order by id') };
  });
  app.post('/api/admin/promotions/:id/toggle', async (req) => {
    needPerm(req, 'admin:promotions');
    const r = await one('update promotions set active=not active, updated_at=now() where id=$1 returning id, code, active', [req.params.id]);
    if (!r) throw notFound();
    await audit(req, 'promotion.toggle', 'promotion', r.id, r);
    return r;
  });

  // ---- actividad (registro de auditoría sin eventos de seguridad) ----
  app.get('/api/admin/activity', async (req) => {
    needPerm(req, 'admin:activity');
    return listOf(`select l.id, l.action, l.target_type, l.target_id, l.details, l.created_at, u.full_name actor from admin_audit_logs l left join users u on u.id=l.actor_user_id
      where l.action not like 'auth.%' and l.action not like 'security.%' and l.action not like 'settings.%' and l.action not like 'roles.%' order by l.id desc`, [], req.query);
  });
}
