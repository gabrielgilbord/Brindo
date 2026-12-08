// Área del profesional: solo actúa sobre SU perfil (myProfile comprueba rol y propiedad).
import { z } from 'zod';
import fs from 'node:fs';
import { one, all, q, tx } from '../db.js';
import { parse, bad, notFound, forbidden, conflict } from '../errors.js';
import { needAuth, isStaff, needPerm } from '../auth.js';
import { myProfile, REQUEST_VISIBLE, REQUEST_OPEN_FOR, eventManagers, adminUserIds, superadminIds } from '../access.js';
import { getSettings } from '../settings.js';
import { notify } from '../notify.js';
import { audit } from '../audit.js';
import { sniff, put, remove, filePath } from '../storage.js';
import { zText, zOptText, zEuros, zDate, zId } from '../util.js';
import { computeCommission } from '../commission.js';

const UNITS = ['evento', 'hora', 'persona', 'dia'];

export function proposalTotals(subtotal, travel, rate) {
  const igic = Math.round((subtotal + travel) * Number(rate) / 100);
  return { igic, total: subtotal + travel + igic };
}

export default async function proRoutes(app) {
  app.get('/api/pro/profile', async (req) => {
    const p = await myProfile(req);
    return {
      profile: p,
      category_ids: (await all('select category_id from professional_categories where profile_id=$1', [p.id])).map(r => r.category_id),
      travel: await all('select island_id, fee_cents from professional_travel where profile_id=$1', [p.id]),
      services: await all('select * from services where profile_id=$1 order by sort, created_at', [p.id]),
      media: await all(`select id, kind, coalesce(url, case when is_public then '/uploads/' || storage_key end) url, title, is_public, is_stock, mime, size_bytes, sort, created_at
        from media where profile_id=$1 order by kind, sort, created_at`, [p.id]),
    };
  });

  app.put('/api/pro/profile', async (req) => {
    const p = await myProfile(req);
    const d = parse(z.object({
      business_name: zText(120).min(2, 'Escribe el nombre comercial'), headline: zOptText(120), description: zOptText(4000),
      category_ids: z.array(z.coerce.number().int()).min(1, 'Elige al menos una categoría').max(6),
      island_id: z.coerce.number().int().nullable().optional(), municipality_id: z.coerce.number().int().nullable().optional(),
      base_price: zEuros.nullable().optional(), price_unit: z.enum(UNITS).default('evento'), invoices_igic: z.boolean().default(false),
      contact_phone: zOptText(30), contact_email: z.string().trim().email().max(200).optional().nullable().or(z.literal('')).transform(v => v || null),
      website: z.string().trim().url('Web no válida').max(300).optional().nullable().or(z.literal('')).transform(v => v || null),
      response_hours: z.coerce.number().int().min(1).max(240).nullable().optional(),
    }), req.body);
    const cats = await all('select id from categories where id = any($1::int[]) and active', [d.category_ids]);
    if (cats.length !== new Set(d.category_ids).size) throw bad('validation', 'Alguna categoría no es válida');
    if (d.municipality_id && d.island_id) {
      const m = await one('select 1 from municipalities where id=$1 and island_id=$2', [d.municipality_id, d.island_id]);
      if (!m) throw bad('validation', 'El municipio no pertenece a esa isla', { fields: { municipality_id: 'No pertenece a la isla' } });
    }
    await tx(async db => {
      await db.q(`update professional_profiles set business_name=$2, headline=$3, description=$4, category_id=$5, island_id=$6, municipality_id=$7,
        base_price_cents=$8, price_unit=$9, invoices_igic=$10, contact_phone=$11, contact_email=$12, website=$13, response_hours=$14,
        status = case when status='rejected' then 'draft' else status end, updated_at=now() where id=$1`,
        [p.id, d.business_name, d.headline, d.description, d.category_ids[0], d.island_id ?? null, d.municipality_id ?? null, d.base_price ?? null,
          d.price_unit, d.invoices_igic, d.contact_phone, d.contact_email, d.website, d.response_hours ?? null]);
      await db.q('delete from professional_categories where profile_id=$1', [p.id]);
      for (const c of new Set(d.category_ids)) await db.q('insert into professional_categories(profile_id, category_id) values ($1,$2)', [p.id, c]);
    });
    return { ok: true };
  });

  app.post('/api/pro/profile/submit', async (req) => {
    const p = await myProfile(req);
    if (!['draft', 'rejected'].includes(p.status)) throw bad('invalid_state', p.status === 'pending' ? 'Tu perfil ya está en revisión' : 'Tu perfil ya está publicado');
    const missing = [];
    if (!p.description || p.description.length < 40) missing.push('una descripción de al menos 40 caracteres');
    if (!p.island_id) missing.push('la isla donde trabajas');
    if (!(await one(`select 1 from media where profile_id=$1 and kind='image' and is_public`, [p.id]))) missing.push('al menos una foto');
    if (!p.base_price_cents && !(await one('select 1 from services where profile_id=$1 and active', [p.id]))) missing.push('un precio orientativo o un servicio');
    if (missing.length) throw bad('incomplete', 'Para enviar el perfil a revisión falta: ' + missing.join(', ') + '.', { missing });
    const s = await getSettings();
    const status = s.features.professional_auto_approve ? 'approved' : 'pending';
    await q('update professional_profiles set status=$2, updated_at=now() where id=$1', [p.id, status]);
    if (status === 'pending') for (const id of await adminUserIds()) await notify(id, 'pro_pending', 'Perfil pendiente de revisión', p.business_name, 'panel/profesionales');
    return { ok: true, status };
  });

  app.put('/api/pro/travel', async (req) => {
    const p = await myProfile(req);
    const d = parse(z.object({ zones: z.array(z.object({ island_id: z.coerce.number().int(), fee: zEuros.default(0) })).max(10) }), req.body);
    await tx(async db => {
      await db.q('delete from professional_travel where profile_id=$1', [p.id]);
      for (const zn of d.zones) if (zn.island_id !== p.island_id) await db.q('insert into professional_travel(profile_id, island_id, fee_cents) values ($1,$2,$3)', [p.id, zn.island_id, zn.fee]);
    });
    return { ok: true };
  });

  // ---- servicios ----
  const svcSchema = z.object({ name: zText(120).min(2, 'Escribe el nombre del servicio'), description: zOptText(1000), price: zEuros.nullable().optional(),
    price_unit: z.enum(UNITS).default('evento'), active: z.boolean().default(true) });
  app.post('/api/pro/services', async (req, reply) => {
    const p = await myProfile(req);
    const d = parse(svcSchema, req.body);
    const n = (await one('select count(*)::int n from services where profile_id=$1', [p.id])).n;
    if (n >= 30) throw bad('limit', 'Máximo 30 servicios');
    const r = await one(`insert into services(profile_id, name, description, price_cents, price_unit, active, sort) values ($1,$2,$3,$4,$5,$6,$7) returning *`,
      [p.id, d.name, d.description, d.price ?? null, d.price_unit, d.active, n]);
    reply.code(201); return r;
  });
  app.patch('/api/pro/services/:id', async (req) => {
    const p = await myProfile(req);
    const d = parse(svcSchema, req.body);
    const r = await one(`update services set name=$3, description=$4, price_cents=$5, price_unit=$6, active=$7 where id=$1 and profile_id=$2 returning *`,
      [req.params.id, p.id, d.name, d.description, d.price ?? null, d.price_unit, d.active]);
    if (!r) throw notFound('Servicio no encontrado');
    return r;
  });
  app.delete('/api/pro/services/:id', async (req) => {
    const p = await myProfile(req);
    const r = await q('delete from services where id=$1 and profile_id=$2', [req.params.id, p.id]);
    if (!r.rowCount) throw notFound('Servicio no encontrado');
    return { ok: true };
  });

  // ---- disponibilidad ----
  app.get('/api/pro/availability', async (req) => {
    const p = await myProfile(req);
    const { month } = parse(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }), req.query);
    return { month, days: await all(`select day, kind, booking_id from availability_blocks where profile_id=$1 and to_char(day,'YYYY-MM')=$2 order by day`, [p.id, month]) };
  });
  app.post('/api/pro/availability/toggle', async (req) => {
    const p = await myProfile(req);
    const { day } = parse(z.object({ day: zDate }), req.body);
    const cur = await one('select kind from availability_blocks where profile_id=$1 and day=$2', [p.id, day]);
    if (cur?.kind === 'booked') throw bad('booked', 'Ese día tiene una reserva confirmada');
    if (cur) await q('delete from availability_blocks where profile_id=$1 and day=$2', [p.id, day]);
    else await q(`insert into availability_blocks(profile_id, day, kind) values ($1,$2,'blocked')`, [p.id, day]);
    return { day, blocked: !cur };
  });

  // ---- fotos, vídeos y documentos ----
  app.post('/api/pro/media', async (req, reply) => {
    const p = await myProfile(req);
    const part = await req.file();
    if (!part) throw bad('no_file', 'Adjunta un archivo');
    const kind = part.fields.kind?.value === 'document' ? 'document' : 'image';
    const title = String(part.fields.title?.value || '').slice(0, 120) || null;
    const buf = await part.toBuffer();
    const t = sniff(buf, kind === 'image' ? ['image/jpeg', 'image/png', 'image/webp'] : ['application/pdf', 'image/jpeg', 'image/png']);
    if (!t) throw bad('bad_type', kind === 'image' ? 'Solo se admiten fotos JPG, PNG o WebP' : 'Solo se admiten documentos PDF, JPG o PNG');
    if (buf.length > t.max) throw bad('file_too_large', 'El archivo es demasiado grande');
    if (kind === 'image' && (await one(`select count(*)::int n from media where profile_id=$1 and kind='image'`, [p.id])).n >= 20) throw bad('limit', 'Máximo 20 fotos');
    const key = await put(buf, t.mime, kind === 'image' ? 'public/pro' : 'private/docs');
    const n = (await one('select count(*)::int n from media where profile_id=$1', [p.id])).n;
    const r = await one(`insert into media(owner_user_id, profile_id, kind, storage_key, mime, size_bytes, title, is_public, sort)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id, kind, title, is_public`, [p.user_id, p.id, kind, key, t.mime, buf.length, title, kind === 'image', n]);
    reply.code(201);
    return { ...r, url: kind === 'image' ? '/uploads/' + key : null };
  });
  app.post('/api/pro/media/video', async (req, reply) => {
    const p = await myProfile(req);
    const d = parse(z.object({ url: z.string().trim().url().max(300), title: zOptText(120) }), req.body);
    if (!/^https:\/\/(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/|vimeo\.com\/)[\w\-?=&/]+$/.test(d.url)) throw bad('bad_url', 'Pega un enlace de YouTube o Vimeo');
    const r = await one(`insert into media(owner_user_id, profile_id, kind, url, title, is_public) values ($1,$2,'video',$3,$4,true) returning id, kind, url, title`, [p.user_id, p.id, d.url, d.title]);
    reply.code(201); return r;
  });
  app.delete('/api/pro/media/:id', async (req) => {
    const p = await myProfile(req);
    const m = await one('delete from media where id=$1 and profile_id=$2 returning storage_key, is_stock', [req.params.id, p.id]);
    if (!m) throw notFound('Archivo no encontrado');
    if (!m.is_stock) await remove(m.storage_key);
    return { ok: true };
  });
  // Documentos privados: solo su dueño o staff que revisa perfiles.
  app.get('/api/files/:id', async (req, reply) => {
    const u = needAuth(req);
    const m = await one('select * from media where id=$1', [req.params.id]);
    if (!m || !m.storage_key) throw notFound();
    if (m.owner_user_id !== u.id && !u.perms.has('admin:pros:review')) throw notFound();
    if (m.owner_user_id !== u.id) await audit(req, 'files.view_private', 'media', m.id);
    reply.header('content-type', m.mime).header('x-content-type-options', 'nosniff').header('content-disposition', `inline; filename="documento"`);
    return reply.send(fs.createReadStream(filePath(m.storage_key)));
  });

  // ---- solicitudes recibidas ----
  app.get('/api/pro/requests', async (req) => {
    const p = await myProfile(req);
    if (p.status !== 'approved') return { items: [], notice: 'Tu perfil debe estar aprobado para recibir solicitudes.' };
    const rows = await all(`select r.id, r.details, r.budget_cents, r.created_at, r.target_profile_id is not null as direct,
        c.name category, e.id event_id, e.title, e.event_type, e.event_date, e.start_time, e.end_time, e.guests, e.budget_cents event_budget_cents,
        e.description, e.venue, (select name from islands where id=e.island_id) island, (select name from municipalities where id=e.municipality_id) municipality,
        split_part(u.full_name,' ',1) client_first_name, u.account_type,
        pr.id proposal_id, pr.status proposal_status,
        exists (select 1 from request_declines d where d.request_id=r.id and d.profile_id=$1) declined
      from event_requests r join events e on e.id=r.event_id join categories c on c.id=r.category_id join users u on u.id=e.owner_user_id
      left join proposals pr on pr.request_id=r.id and pr.profile_id=$1
      where r.status='open' and e.status='open' and e.event_date >= current_date and ${REQUEST_OPEN_FOR}
      order by (pr.id is null) desc, r.target_profile_id is not null desc, e.event_date asc limit 200`, [p.id]);
    return { items: rows };
  });
  app.post('/api/pro/requests/:id/decline', async (req) => {
    const p = await myProfile(req);
    const r = await one(`select r.id from event_requests r join events e on e.id=r.event_id where r.id=$2 and ${REQUEST_VISIBLE}`, [p.id, req.params.id]);
    if (!r) throw notFound('Solicitud no encontrada');
    await q('insert into request_declines(request_id, profile_id) values ($1,$2) on conflict do nothing', [r.id, p.id]);
    return { ok: true };
  });

  // ---- propuestas ----
  const propSchema = z.object({
    request_id: zId.optional(), title: zText(160).min(3, 'Escribe un título'),
    items: z.array(z.object({ description: zText(200).min(1), quantity: z.coerce.number().positive().max(10000).default(1), unit_price: zEuros })).max(30).optional(),
    subtotal: zEuros.optional(), travel: zEuros.default(0), igic_rate: z.coerce.number().min(0).max(25).default(0),
    includes: zOptText(2000), excludes: zOptText(2000), availability_confirmed: z.boolean().default(true), conditions: zOptText(2000),
    cancellation_policy: zOptText(1000), deposit_pct: z.coerce.number().int().min(0).max(100).nullable().optional(), valid_until: zDate.nullable().optional(),
  });
  function totals(d) {
    let subtotal = d.subtotal ?? 0;
    if (d.items?.length) subtotal = d.items.reduce((s, i) => s + Math.round(i.unit_price * i.quantity), 0);
    if (!subtotal) throw bad('validation', 'Indica el precio', { fields: { subtotal: 'Obligatorio' } });
    return { subtotal, ...proposalTotals(subtotal, d.travel, d.igic_rate) };
  }
  app.post('/api/pro/proposals', async (req, reply) => {
    const p = await myProfile(req);
    if (p.status !== 'approved') throw forbidden('Tu perfil debe estar aprobado para enviar propuestas');
    const d = parse(propSchema.extend({ request_id: zId }), req.body);
    const r = await one(`select r.*, e.owner_user_id, e.company_id, e.title event_title, e.event_date from event_requests r join events e on e.id=r.event_id
      where r.id=$2 and r.status='open' and e.status='open' and ${REQUEST_OPEN_FOR}`, [p.id, d.request_id]);
    if (!r) throw notFound('Solicitud no encontrada o cerrada');
    if (d.valid_until && d.valid_until < new Date().toISOString().slice(0, 10)) throw bad('validation', 'La validez no puede estar en el pasado', { fields: { valid_until: 'Fecha pasada' } });
    const t = totals(d);
    const prop = await tx(async db => {
      if (await db.one('select 1 from proposals where request_id=$1 and profile_id=$2', [r.id, p.id])) throw conflict('duplicate', 'Ya enviaste una propuesta para esta solicitud');
      const pr = await db.one(`insert into proposals(request_id, profile_id, title, subtotal_cents, travel_cents, igic_rate, igic_cents, total_cents, includes, excludes,
        availability_confirmed, conditions, cancellation_policy, deposit_pct, valid_until) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning *`,
        [r.id, p.id, d.title, t.subtotal, d.travel, d.igic_rate, t.igic, t.total, d.includes, d.excludes, d.availability_confirmed, d.conditions, d.cancellation_policy, d.deposit_pct ?? null, d.valid_until ?? null]);
      for (const [i, it] of (d.items || []).entries()) await db.q('insert into proposal_items(proposal_id, description, quantity, unit_price_cents, sort) values ($1,$2,$3,$4,$5)', [pr.id, it.description, it.quantity, it.unit_price, i]);
      return pr;
    });
    for (const uid of await eventManagers(r)) await notify(uid, 'proposal_new', 'Nueva propuesta', `${p.business_name} ha respondido a «${r.event_title}»`, `propuestas/${r.event_id}`, 'notify_new_proposal');
    reply.code(201); return prop;
  });
  app.get('/api/pro/proposals', async (req) => {
    const p = await myProfile(req);
    return { items: await all(`select pr.*, e.id event_id, e.title event_title, e.event_date, e.event_type, c.name category,
        (select name from municipalities where id=e.municipality_id) municipality, b.id booking_id, b.status booking_status
      from proposals pr join event_requests r on r.id=pr.request_id join events e on e.id=r.event_id join categories c on c.id=r.category_id
      left join bookings b on b.proposal_id=pr.id where pr.profile_id=$1 order by pr.created_at desc`, [p.id]) };
  });
  app.patch('/api/pro/proposals/:id', async (req) => {
    const p = await myProfile(req);
    const d = parse(propSchema, req.body);
    const cur = await one(`select pr.* from proposals pr where pr.id=$1 and pr.profile_id=$2`, [req.params.id, p.id]);
    if (!cur) throw notFound('Propuesta no encontrada');
    if (!['sent', 'shortlisted'].includes(cur.status) || await one('select 1 from bookings where proposal_id=$1', [cur.id])) throw bad('locked', 'Esta propuesta ya no se puede modificar');
    const t = totals(d);
    await tx(async db => {
      await db.q(`update proposals set title=$2, subtotal_cents=$3, travel_cents=$4, igic_rate=$5, igic_cents=$6, total_cents=$7, includes=$8, excludes=$9,
        availability_confirmed=$10, conditions=$11, cancellation_policy=$12, deposit_pct=$13, valid_until=$14, updated_at=now() where id=$1`,
        [cur.id, d.title, t.subtotal, d.travel, d.igic_rate, t.igic, t.total, d.includes, d.excludes, d.availability_confirmed, d.conditions, d.cancellation_policy, d.deposit_pct ?? null, d.valid_until ?? null]);
      await db.q('delete from proposal_items where proposal_id=$1', [cur.id]);
      for (const [i, it] of (d.items || []).entries()) await db.q('insert into proposal_items(proposal_id, description, quantity, unit_price_cents, sort) values ($1,$2,$3,$4,$5)', [cur.id, it.description, it.quantity, it.unit_price, i]);
    });
    return { ok: true };
  });
  app.post('/api/pro/proposals/:id/withdraw', async (req) => {
    const p = await myProfile(req);
    const r = await one(`update proposals set status='withdrawn', updated_at=now() where id=$1 and profile_id=$2 and status in ('sent','shortlisted')
      and not exists (select 1 from bookings where proposal_id=$1) returning id`, [req.params.id, p.id]);
    if (!r) throw bad('locked', 'No se puede retirar esta propuesta');
    return { ok: true };
  });

  // ---- estadísticas reales del profesional ----
  app.get('/api/pro/stats', async (req) => {
    const p = await myProfile(req);
    const props = await all('select status, count(*)::int n from proposals where profile_id=$1 group by status', [p.id]);
    const books = await all('select status, count(*)::int n, sum(amount_cents)::bigint amount, sum(commission_estimated_cents)::bigint commission from bookings where profile_id=$1 group by status', [p.id]);
    const views = await one(`select coalesce(sum(views),0)::int n from profile_views_daily where profile_id=$1 and day > current_date - 30`, [p.id]);
    const monthly = await all(`select to_char(date_trunc('month', created_at),'YYYY-MM') as month, count(*)::int n from proposals where profile_id=$1
      and created_at > now() - interval '12 months' group by 1 order by 1`, [p.id]);
    const sent = props.reduce((s, x) => s + x.n, 0);
    const won = books.filter(b => ['accepted', 'confirmed', 'completed'].includes(b.status)).reduce((s, b) => s + b.n, 0);
    const revenue = books.filter(b => ['confirmed', 'completed'].includes(b.status)).reduce((s, b) => s + Number(b.amount || 0), 0);
    return { views_30d: views.n, proposals_by_status: props, bookings_by_status: books, proposals_sent: sent, bookings_won: won,
      conversion_pct: sent ? Math.round(won / sent * 100) : 0, revenue_registered_cents: revenue, proposals_monthly: monthly, is_demo: p.is_demo };
  });

  // ---- suscripción y comisiones ----
  app.get('/api/pro/subscription', async (req) => {
    const p = await myProfile(req);
    const s = await getSettings();
    return {
      current: await one(`select s.*, pl.code, pl.name, pl.price_cents from subscriptions s join plans pl on pl.id=s.plan_id
        where s.user_id=$1 and s.status in ('active','founder_free','pending_payment_setup') order by s.created_at desc limit 1`, [p.user_id]),
      plans: await all(`select code, name, price_cents, interval, features from plans where audience='professional' and active order by sort`),
      founder: { is_founder: p.founder, number: p.founder_number, since: p.founder_since, program: s.launch },
      payments_enabled: s.fees.payments_enabled,
    };
  });
  app.post('/api/pro/subscription/pro', async (req) => {
    const p = await myProfile(req);
    const s = await getSettings();
    const pro = await one(`select id from plans where code='pro' and active`);
    if (!pro) throw bad('unavailable', 'El plan Pro no está disponible ahora mismo');
    const cur = await one(`select s.id, pl.code, s.status from subscriptions s join plans pl on pl.id=s.plan_id where s.user_id=$1 and s.status in ('active','founder_free','pending_payment_setup') order by s.created_at desc limit 1`, [p.user_id]);
    if (cur && cur.code === 'pro') throw bad('already', 'Ya tienes el plan Pro o una solicitud en curso');
    let status, ends = null, source = 'self';
    if (p.founder && s.launch.founders_enabled) {
      status = 'founder_free'; source = 'founder';
      ends = new Date(p.founder_since || Date.now()); ends.setMonth(ends.getMonth() + Number(s.launch.founder_pro_free_months));
    } else if (s.fees.payments_enabled) {
      throw bad('payments_pending', 'El pago del plan Pro todavía no está disponible'); // se activará con el proveedor de pagos
    } else status = 'pending_payment_setup';
    await tx(async db => {
      if (cur) await db.q(`update subscriptions set status='cancelled', ends_at=now() where id=$1`, [cur.id]);
      await db.q('insert into subscriptions(user_id, plan_id, status, source, ends_at) values ($1,$2,$3,$4,$5)', [p.user_id, pro.id, status, source, ends]);
      if (status === 'founder_free') await db.q('update professional_profiles set featured=true where id=$1', [p.id]);
    });
    if (status === 'pending_payment_setup') for (const id of await superadminIds()) await notify(id, 'subscription_request', 'Solicitud de plan Pro', p.business_name, 'panel/suscripciones');
    return { ok: true, status };
  });
  app.post('/api/pro/subscription/cancel', async (req) => {
    const p = await myProfile(req);
    const free = await one(`select id from plans where code='pro_free'`);
    await tx(async db => {
      await db.q(`update subscriptions set status='cancelled', ends_at=now() where user_id=$1 and status in ('active','founder_free','pending_payment_setup')`, [p.user_id]);
      if (free) await db.q(`insert into subscriptions(user_id, plan_id, status, source) values ($1,$2,'active','self')`, [p.user_id, free.id]);
      await db.q('update professional_profiles set featured=false where id=$1', [p.id]);
    });
    return { ok: true };
  });
  app.get('/api/pro/commissions', async (req) => {
    const p = await myProfile(req);
    const s = await getSettings();
    return {
      payments_enabled: s.fees.payments_enabled,
      rule: { rate: s.fees.commission_rate, cap_cents: s.fees.commission_cap_cents },
      items: await all(`select b.id, b.status, b.amount_cents, b.commission_estimated_cents, b.commission_waived_reason, b.payment_status, e.title event_title, e.event_date
        from bookings b join events e on e.id=b.event_id where b.profile_id=$1 order by e.event_date desc`, [p.id]),
    };
  });
}
