// Reservas sin cobro: máquina de estados con historial, calendario y avisos. Opiniones verificadas.
import { z } from 'zod';
import { one, all, q, tx } from '../db.js';
import { parse, bad, notFound, forbidden, conflict } from '../errors.js';
import { needAuth, needPerm, isStaff } from '../auth.js';
import { eventManagers, adminUserIds } from '../access.js';
import { getSettings } from '../settings.js';
import { notify } from '../notify.js';
import { zOptText } from '../util.js';

// Transiciones permitidas: [estado actual] -> { acción: [estado nuevo, quién puede] }
export const FLOW = {
  pending: { accept: ['accepted', 'pro'], reject: ['rejected', 'pro'], cancel: ['cancelled', 'any'] },
  accepted: { confirm: ['confirmed', 'client'], cancel: ['cancelled', 'any'] },
  confirmed: { complete: ['completed', 'any'], cancel: ['cancelled', 'any'], dispute: ['disputed', 'any'] },
  completed: { dispute: ['disputed', 'any'] },
  rejected: {}, cancelled: {}, disputed: {},
};

async function loadBooking(req) {
  const u = needAuth(req);
  const b = await one(`select b.*, e.title event_title, e.event_date, e.owner_user_id, e.company_id, p.user_id pro_user_id, p.business_name, p.slug
    from bookings b join events e on e.id=b.event_id join professional_profiles p on p.id=b.profile_id where b.id=$1`, [req.params.id]);
  if (!b) throw notFound('Reserva no encontrada');
  const managers = await eventManagers({ owner_user_id: b.owner_user_id, company_id: b.company_id });
  const side = b.pro_user_id === u.id ? 'pro' : managers.includes(u.id) ? 'client' : null;
  if (!side && !(isStaff(u) && req.method === 'GET')) throw notFound('Reserva no encontrada');
  return { b, side, managers, u };
}

export default async function bookingRoutes(app) {
  app.get('/api/bookings', async (req) => {
    const u = needAuth(req);
    const rows = await all(`select b.*, e.title event_title, e.event_date, e.event_type, (select name from municipalities where id=e.municipality_id) municipality,
        p.business_name, p.slug, pr.title proposal_title, split_part(cu.full_name,' ',1) client_name,
        case when p.user_id=$1 then 'pro' else 'client' end as side,
        exists (select 1 from reviews r where r.booking_id=b.id) reviewed
      from bookings b join events e on e.id=b.event_id join professional_profiles p on p.id=b.profile_id join proposals pr on pr.id=b.proposal_id join users cu on cu.id=b.client_user_id
      where p.user_id=$1 or e.owner_user_id=$1 or e.company_id in (select company_id from company_members where user_id=$1)
      order by e.event_date desc`, [u.id]);
    return { items: rows };
  });

  app.get('/api/bookings/:id', async (req) => {
    const { b, side } = await loadBooking(req);
    return { booking: b, side, actions: side ? Object.entries(FLOW[b.status]).filter(([, [, who]]) => who === 'any' || who === side).map(([a]) => a) : [],
      history: await all(`select h.from_status, h.to_status, h.note, h.created_at, u.full_name by_name from booking_history h left join users u on u.id=h.by_user_id where booking_id=$1 order by h.id`, [b.id]) };
  });

  app.post('/api/bookings/:id/:action', async (req) => {
    const action = req.params.action;
    if (!['accept', 'reject', 'confirm', 'complete', 'cancel', 'dispute'].includes(action)) throw notFound();
    const { b, side, managers, u } = await loadBooking(req);
    if (!side) throw forbidden();
    const t = FLOW[b.status]?.[action];
    if (!t) throw bad('invalid_transition', 'Esta acción no está disponible en el estado actual de la reserva');
    const [to, who] = t;
    if (who !== 'any' && who !== side) throw forbidden('Esta acción le corresponde a la otra parte');
    if (side === 'pro') needPerm(req, 'bookings:respond'); else needPerm(req, 'bookings:request');
    const d = parse(z.object({ reason: zOptText(1000) }), req.body);
    if ((action === 'cancel' || action === 'dispute' || action === 'reject') && !d.reason && action !== 'reject') throw bad('validation', 'Indica el motivo', { fields: { reason: 'Obligatorio' } });
    const today = new Date().toISOString().slice(0, 10);
    if (action === 'complete' && b.event_date > today) throw bad('too_early', 'Solo se puede marcar como completada después de la fecha del evento');
    await tx(async db => {
      if (action === 'accept') {
        const clash = await db.one(`select booking_id from availability_blocks where profile_id=$1 and day=$2 and kind='booked' and booking_id<>$3`, [b.profile_id, b.event_date, b.id]);
        if (clash) throw conflict('date_taken', 'Ya tienes otra reserva ese día');
        await db.q(`insert into availability_blocks(profile_id, day, kind, booking_id) values ($1,$2,'booked',$3)
          on conflict (profile_id, day) do update set kind='booked', booking_id=excluded.booking_id`, [b.profile_id, b.event_date, b.id]);
        await db.q(`update proposals set status='accepted', updated_at=now() where id=$1`, [b.proposal_id]);
      }
      if (action === 'reject') await db.q(`update proposals set status='rejected', updated_at=now() where id=$1`, [b.proposal_id]);
      if (action === 'confirm') await db.q(`update event_requests set status='closed' where id=(select request_id from proposals where id=$1)`, [b.proposal_id]);
      if (action === 'cancel') await db.q(`delete from availability_blocks where profile_id=$1 and booking_id=$2`, [b.profile_id, b.id]);
      const stamp = { accept: 'responded_at', reject: 'responded_at', confirm: 'confirmed_at', complete: 'completed_at', cancel: 'cancelled_at' }[action];
      await db.q(`update bookings set status=$2, updated_at=now() ${stamp ? `, ${stamp}=now()` : ''}
        ${action === 'cancel' ? ', cancel_reason=$3, cancelled_by=$4' : action === 'dispute' ? ', dispute_reason=$3' : ''} where id=$1`,
        action === 'cancel' ? [b.id, to, d.reason, u.id] : action === 'dispute' ? [b.id, to, d.reason] : [b.id, to]);
      await db.q('insert into booking_history(booking_id, from_status, to_status, by_user_id, note) values ($1,$2,$3,$4,$5)', [b.id, b.status, to, u.id, d.reason]);
    });
    const label = { accepted: 'aceptada', rejected: 'rechazada', confirmed: 'confirmada', completed: 'completada', cancelled: 'cancelada', disputed: 'en disputa' }[to];
    const targets = side === 'pro' ? managers : [b.pro_user_id];
    for (const id of targets) await notify(id, 'booking_' + to, `Reserva ${label}`, `«${b.event_title}» · ${b.business_name}`, 'panel/reservas', 'notify_booking');
    if (to === 'disputed') for (const id of await adminUserIds()) await notify(id, 'booking_disputed', 'Reserva en disputa', `${b.event_title} · ${b.business_name}`, 'panel/reservas');
    return { ok: true, status: to };
  });

  // ---- opiniones: solo con reserva completada, una por reserva, moderadas ----
  app.post('/api/bookings/:id/review', async (req, reply) => {
    needPerm(req, 'reviews:write');
    const { b, side, u } = await loadBooking(req);
    if (side !== 'client') throw forbidden('Solo quien contrató puede valorar');
    const s = await getSettings();
    if (!s.features.reviews_enabled) throw forbidden('Las opiniones están desactivadas');
    if (b.status !== 'completed') throw bad('not_completed', 'Solo puedes valorar contrataciones completadas');
    if (b.pro_user_id === u.id) throw forbidden();
    const d = parse(z.object({ rating: z.coerce.number().int().min(1).max(5), body: z.string().trim().min(10, 'Cuéntanos un poco más (mínimo 10 caracteres)').max(2000) }), req.body);
    const r = await one(`insert into reviews(booking_id, author_user_id, profile_id, rating, body) values ($1,$2,$3,$4,$5)
      on conflict (booking_id) do nothing returning id, status`, [b.id, u.id, b.profile_id, d.rating, d.body]);
    if (!r) throw conflict('duplicate', 'Ya has valorado esta contratación');
    for (const id of await adminUserIds()) await notify(id, 'review_pending', 'Opinión pendiente de moderar', b.business_name, 'panel/opiniones');
    reply.code(201); return r;
  });
  app.post('/api/reviews/:id/reply', async (req) => {
    const u = needPerm(req, 'pro:profile');
    const d = parse(z.object({ reply: z.string().trim().min(2).max(1000) }), req.body);
    const r = await one(`update reviews r set reply=$3 from professional_profiles p where r.id=$1 and p.id=r.profile_id and p.user_id=$2 and r.status='published' returning r.id`, [req.params.id, u.id, d.reply]);
    if (!r) throw notFound('Opinión no encontrada');
    return { ok: true };
  });
  app.get('/api/pro/reviews', async (req) => {
    const u = needPerm(req, 'pro:profile');
    return { items: await all(`select r.id, r.rating, r.body, r.reply, r.status, r.created_at from reviews r join professional_profiles p on p.id=r.profile_id where p.user_id=$1 order by r.created_at desc`, [u.id]) };
  });
}
