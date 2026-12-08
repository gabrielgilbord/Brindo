// Eventos, solicitudes de servicios, comparador de propuestas, reserva y favoritos (clientes y organizadores).
import { z } from 'zod';
import { one, all, q, tx } from '../db.js';
import { parse, bad, notFound, forbidden, conflict, HttpError } from '../errors.js';
import { needPerm, needAuth } from '../auth.js';
import { eventForManager, eventManagers, REQUEST_VISIBLE, REQUEST_OPEN_FOR } from '../access.js';
import { getSettings } from '../settings.js';
import { notify } from '../notify.js';
import { computeCommission } from '../commission.js';
import { zText, zOptText, zEuros, zDate, zTime, zId } from '../util.js';

const eventSchema = z.object({
  title: zText(140).min(3, 'Ponle un nombre al evento'), event_type: zText(60).min(2),
  event_date: zDate, start_time: zTime, end_time: zTime,
  island_id: z.coerce.number().int(), municipality_id: z.coerce.number().int().nullable().optional(),
  venue: zOptText(200), guests: z.coerce.number().int().min(0).max(100000).nullable().optional(),
  budget: zEuros.nullable().optional(), description: zOptText(4000), extra_info: zOptText(2000),
});
const requestSchema = z.object({ category_id: z.coerce.number().int(), details: zOptText(2000), budget: zEuros.nullable().optional(), target_profile_id: zId.optional().nullable() });

async function checkGeo(d) {
  if (!(await one('select 1 from islands where id=$1 and active', [d.island_id]))) throw bad('validation', 'Isla no válida', { fields: { island_id: 'No válida' } });
  if (d.municipality_id && !(await one('select 1 from municipalities where id=$1 and island_id=$2', [d.municipality_id, d.island_id])))
    throw bad('validation', 'El municipio no pertenece a esa isla', { fields: { municipality_id: 'No pertenece a la isla' } });
}

async function addRequest(db, ev, r, s) {
  const cat = await db.one('select id, name from categories where id=$1 and active', [r.category_id]);
  if (!cat) throw bad('validation', 'Categoría no válida');
  if (r.target_profile_id && !(await db.one(`select 1 from professional_profiles where id=$1 and status='approved'`, [r.target_profile_id]))) throw bad('validation', 'Profesional no disponible');
  const n = (await db.one('select count(*)::int n from event_requests where event_id=$1', [ev.id])).n;
  if (n >= s.publishing.max_requests_per_event) throw bad('limit', `Máximo ${s.publishing.max_requests_per_event} servicios por evento`);
  return db.one(`insert into event_requests(event_id, category_id, details, budget_cents, target_profile_id) values ($1,$2,$3,$4,$5) returning *`,
    [ev.id, cat.id, r.details, r.budget ?? null, r.target_profile_id || null]);
}

// Avisa a los profesionales que pueden ver la solicitud.
async function notifyPros(r, ev) {
  const targets = r.target_profile_id
    ? await all(`select user_id from professional_profiles where id=$1 and status='approved'`, [r.target_profile_id])
    : await all(`select p.user_id from professional_profiles p join users u on u.id=p.user_id
        join event_requests r on r.id=$1 join events e on e.id=r.event_id
        where p.status='approved' and u.status='active' and ${REQUEST_OPEN_FOR.replaceAll('$1', 'p.id')}`, [r.id]);
  for (const t of targets.slice(0, 200)) await notify(t.user_id, 'request_new', 'Nueva solicitud', `${ev.event_type} el ${ev.event_date}`, 'panel/solicitudes', 'notify_new_request');
}

export default async function eventRoutes(app) {
  app.post('/api/events', async (req, reply) => {
    const u = needPerm(req, 'events:own');
    const d = parse(eventSchema.extend({ requests: z.array(requestSchema).min(1, 'Elige al menos un servicio').max(10) }), req.body);
    const s = await getSettings();
    const today = new Date(); today.setDate(today.getDate() + Number(s.publishing.min_days_ahead || 0));
    if (d.event_date < today.toISOString().slice(0, 10)) throw bad('validation', 'La fecha del evento debe ser futura', { fields: { event_date: 'Fecha pasada' } });
    const recent = (await one(`select count(*)::int n from events where owner_user_id=$1 and created_at > now() - interval '1 day'`, [u.id])).n;
    if (recent >= s.publishing.max_events_per_day_per_user) throw new HttpError(429, 'limit', 'Has publicado muchos eventos hoy. Inténtalo mañana.');
    await checkGeo(d);
    const company = u.roles.includes('organizer') ? await one('select company_id from company_members where user_id=$1 order by created_at limit 1', [u.id]) : null;
    const { ev, reqs } = await tx(async db => {
      const ev = await db.one(`insert into events(owner_user_id, company_id, title, event_type, event_date, start_time, end_time, island_id, municipality_id, venue, guests, budget_cents, description, extra_info, is_demo)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning *`,
        [u.id, company?.company_id || null, d.title, d.event_type, d.event_date, d.start_time, d.end_time, d.island_id, d.municipality_id ?? null, d.venue, d.guests ?? null, d.budget ?? null, d.description, d.extra_info, u.is_demo]);
      const reqs = [];
      for (const r of d.requests) reqs.push(await addRequest(db, ev, r, s));
      return { ev, reqs };
    });
    for (const r of reqs) await notifyPros(r, ev);
    reply.code(201);
    return { event: ev, requests: reqs };
  });

  app.get('/api/events', async (req) => {
    const u = needPerm(req, 'events:own');
    return { items: await all(`select e.*, (select name from islands where id=e.island_id) island, (select name from municipalities where id=e.municipality_id) municipality,
        (select count(*)::int from event_requests r where r.event_id=e.id) requests_count,
        (select count(*)::int from proposals pr join event_requests r on r.id=pr.request_id where r.event_id=e.id and pr.status not in ('withdrawn')) proposals_count,
        (select count(*)::int from bookings b where b.event_id=e.id and b.status in ('accepted','confirmed','completed')) bookings_count,
        (select coalesce(array_agg(c.name),'{}') from event_requests r join categories c on c.id=r.category_id where r.event_id=e.id) categories
      from events e where e.owner_user_id=$1 or e.company_id in (select company_id from company_members where user_id=$1)
      order by e.event_date desc`, [u.id]) };
  });

  app.get('/api/events/:id', async (req) => {
    const e = await eventForManager(req, req.params.id);
    return { event: e, requests: await all(`select r.*, c.name category, c.slug category_slug, (select business_name from professional_profiles where id=r.target_profile_id) target_name
      from event_requests r join categories c on c.id=r.category_id where r.event_id=$1 order by r.created_at`, [e.id]) };
  });

  app.patch('/api/events/:id', async (req) => {
    const e = await eventForManager(req, req.params.id);
    if (e.status !== 'open') throw bad('locked', 'Solo se pueden editar eventos abiertos');
    const d = parse(eventSchema, req.body);
    await checkGeo(d);
    await q(`update events set title=$2, event_type=$3, event_date=$4, start_time=$5, end_time=$6, island_id=$7, municipality_id=$8, venue=$9, guests=$10,
      budget_cents=$11, description=$12, extra_info=$13, updated_at=now() where id=$1`,
      [e.id, d.title, d.event_type, d.event_date, d.start_time, d.end_time, d.island_id, d.municipality_id ?? null, d.venue, d.guests ?? null, d.budget ?? null, d.description, d.extra_info]);
    return { ok: true };
  });

  app.post('/api/events/:id/cancel', async (req) => {
    const e = await eventForManager(req, req.params.id);
    if (await one(`select 1 from bookings where event_id=$1 and status in ('accepted','confirmed')`, [e.id])) throw bad('has_bookings', 'Cancela antes las reservas aceptadas o confirmadas');
    await tx(async db => {
      await db.q(`update events set status='cancelled', updated_at=now() where id=$1`, [e.id]);
      await db.q(`update event_requests set status='cancelled' where event_id=$1 and status='open'`, [e.id]);
      await db.q(`update bookings set status='cancelled', cancelled_at=now(), cancelled_by=$2, cancel_reason='Evento cancelado' where event_id=$1 and status='pending'`, [e.id, req.user.id]);
    });
    const pros = await all(`select distinct p.user_id from proposals pr join event_requests r on r.id=pr.request_id join professional_profiles p on p.id=pr.profile_id where r.event_id=$1`, [e.id]);
    for (const p of pros) await notify(p.user_id, 'event_cancelled', 'Evento cancelado', `«${e.title}» se ha cancelado`, 'panel/propuestas');
    return { ok: true };
  });

  app.post('/api/events/:id/requests', async (req, reply) => {
    const e = await eventForManager(req, req.params.id);
    if (e.status !== 'open') throw bad('locked', 'El evento no está abierto');
    const d = parse(requestSchema, req.body);
    const s = await getSettings();
    const r = await tx(db => addRequest(db, e, d, s));
    await notifyPros(r, e);
    reply.code(201); return r;
  });

  app.post('/api/requests/:id/close', async (req) => {
    const r = await one('select * from event_requests where id=$1', [req.params.id]);
    if (!r) throw notFound();
    await eventForManager(req, r.event_id);
    await q(`update event_requests set status='closed' where id=$1`, [r.id]);
    return { ok: true };
  });

  // ---- comparador: solo quien gestiona el evento ----
  app.get('/api/events/:id/proposals', async (req) => {
    const e = await eventForManager(req, req.params.id);
    const rows = await all(`select pr.*, c.name category, r.category_id, p.slug, p.business_name, p.rating_avg, p.rating_count, p.founder, p.is_demo profile_is_demo,
        (select coalesce(m.url, '/uploads/' || m.storage_key) from media m where m.profile_id=p.id and m.kind='image' and m.is_public order by m.sort limit 1) cover,
        b.id booking_id, b.status booking_status,
        (select id from conversations cv where cv.profile_id=p.id and cv.client_user_id=$2 and cv.event_id=$1) conversation_id
      from proposals pr join event_requests r on r.id=pr.request_id join categories c on c.id=r.category_id join professional_profiles p on p.id=pr.profile_id
      left join bookings b on b.proposal_id=pr.id where r.event_id=$1 and pr.status<>'withdrawn' order by c.name, pr.total_cents`, [e.id, e.owner_user_id]);
    const items = await all('select * from proposal_items where proposal_id = any($1::uuid[]) order by sort', [rows.map(r => r.id)]);
    for (const r of rows) r.items = items.filter(i => i.proposal_id === r.id);
    return { event: e, items: rows };
  });

  async function proposalForManager(req) {
    const pr = await one(`select pr.*, r.event_id from proposals pr join event_requests r on r.id=pr.request_id where pr.id=$1`, [req.params.id]);
    if (!pr) throw notFound('Propuesta no encontrada');
    const e = await eventForManager(req, pr.event_id);
    return { pr, e };
  }
  app.post('/api/proposals/:id/shortlist', async (req) => {
    const { pr } = await proposalForManager(req);
    if (!['sent', 'discarded', 'shortlisted'].includes(pr.status)) throw bad('locked', 'No disponible');
    await q(`update proposals set status = case when status='shortlisted' then 'sent' else 'shortlisted' end, updated_at=now() where id=$1`, [pr.id]);
    return { ok: true };
  });
  app.post('/api/proposals/:id/discard', async (req) => {
    const { pr } = await proposalForManager(req);
    if (!['sent', 'shortlisted', 'discarded'].includes(pr.status)) throw bad('locked', 'No disponible');
    await q(`update proposals set status = case when status='discarded' then 'sent' else 'discarded' end, updated_at=now() where id=$1`, [pr.id]);
    return { ok: true };
  });

  // Solicitar reserva (sin cobro)
  app.post('/api/proposals/:id/book', async (req, reply) => {
    needPerm(req, 'bookings:request');
    const { pr, e } = await proposalForManager(req);
    const s = await getSettings();
    if (!s.features.bookings_enabled) throw forbidden('Las reservas están desactivadas temporalmente');
    const d = parse(z.object({ note: zOptText(1000) }), req.body);
    if (!['sent', 'shortlisted'].includes(pr.status)) throw bad('locked', 'Esta propuesta no admite reserva');
    if (pr.valid_until && pr.valid_until < new Date().toISOString().slice(0, 10)) throw bad('expired', 'La propuesta ha caducado. Pide al profesional que la actualice.');
    if (e.status !== 'open') throw bad('locked', 'El evento no está abierto');
    const profile = await one('select id, user_id, founder, business_name from professional_profiles where id=$1', [pr.profile_id]);
    const c = computeCommission(pr.subtotal_cents, s, profile); // base: precio del servicio, sin desplazamiento ni IGIC
    const b = await tx(async db => {
      if (await db.one('select 1 from bookings where proposal_id=$1', [pr.id])) throw conflict('duplicate', 'Ya has solicitado reserva con esta propuesta');
      const b = await db.one(`insert into bookings(proposal_id, event_id, profile_id, client_user_id, amount_cents, commission_rate, commission_cap_cents,
        commission_estimated_cents, commission_waived_reason, note, is_demo) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning *`,
        [pr.id, e.id, pr.profile_id, req.user.id, pr.total_cents, c.rate, c.cap, c.estimated, c.waived, d.note, e.is_demo]);
      await db.q(`insert into booking_history(booking_id, from_status, to_status, by_user_id) values ($1,null,'pending',$2)`, [b.id, req.user.id]);
      return b;
    });
    await notify(profile.user_id, 'booking_requested', 'Solicitud de reserva', `Te han pedido reserva para «${e.title}» (${e.event_date})`, 'panel/reservas', 'notify_booking');
    reply.code(201); return b;
  });

  // ---- favoritos ----
  app.get('/api/favorites', async (req) => {
    const u = needPerm(req, 'favorites:own');
    return { items: await all(`select p.id, p.slug, p.business_name, p.headline, p.base_price_cents, p.price_unit, p.rating_avg, p.rating_count, p.founder, p.is_demo,
        (select name from categories where id=p.category_id) category, (select name from municipalities where id=p.municipality_id) municipality,
        (select coalesce(m.url, '/uploads/' || m.storage_key) from media m where m.profile_id=p.id and m.kind='image' and m.is_public order by m.sort limit 1) cover
      from favorites f join professional_profiles p on p.id=f.profile_id where f.user_id=$1 and p.status='approved' order by f.created_at desc`, [u.id]) };
  });
  app.put('/api/favorites/:profileId', async (req) => {
    const u = needPerm(req, 'favorites:own');
    if (!(await one(`select 1 from professional_profiles where id=$1 and status='approved'`, [req.params.profileId]))) throw notFound();
    await q('insert into favorites(user_id, profile_id) values ($1,$2) on conflict do nothing', [u.id, req.params.profileId]);
    return { favorite: true };
  });
  app.delete('/api/favorites/:profileId', async (req) => {
    const u = needPerm(req, 'favorites:own');
    await q('delete from favorites where user_id=$1 and profile_id=$2', [u.id, req.params.profileId]);
    return { favorite: false };
  });
}
