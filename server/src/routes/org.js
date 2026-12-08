// Empresa / organizador: datos fiscales, colaboradores autorizados, gasto registrado y plan.
import { z } from 'zod';
import { one, all, q, tx } from '../db.js';
import { parse, bad, notFound, forbidden } from '../errors.js';
import { needPerm } from '../auth.js';
import { getSettings } from '../settings.js';
import { superadminIds } from '../access.js';
import { notify } from '../notify.js';
import { sendMail } from '../mailer.js';
import { config } from '../config.js';
import { zText, zOptText, zEmail } from '../util.js';

async function myCompany(req, ownerOnly = false) {
  const u = needPerm(req, 'org:company');
  const m = await one(`select c.*, m.member_role from company_members m join companies c on c.id=m.company_id where m.user_id=$1 order by m.created_at limit 1`, [u.id]);
  if (!m) throw notFound('No perteneces a ninguna empresa');
  if (ownerOnly && m.member_role !== 'owner') throw forbidden('Solo la persona titular de la cuenta de empresa puede hacer esto');
  return { c: m, u };
}

export default async function orgRoutes(app) {
  app.get('/api/org/company', async (req) => {
    const { c } = await myCompany(req);
    return { company: c };
  });
  app.put('/api/org/company', async (req) => {
    const { c } = await myCompany(req, true);
    const d = parse(z.object({ legal_name: zText(160).min(2), trade_name: zOptText(160), kind: z.enum(['empresa','ayuntamiento','hotel','asociacion','productora','discoteca','comision_fiestas','otro']),
      tax_id: zOptText(20), address: zOptText(300), island_id: z.coerce.number().int().nullable().optional(), municipality_id: z.coerce.number().int().nullable().optional(),
      phone: zOptText(30), email: z.string().trim().email().max(200).optional().nullable().or(z.literal('')).transform(v => v || null) }), req.body);
    if (d.tax_id && !/^[A-Z0-9]{8,10}$/i.test(d.tax_id.replace(/[-\s]/g, ''))) throw bad('validation', 'CIF/NIF no válido', { fields: { tax_id: 'Formato no válido' } });
    await q(`update companies set legal_name=$2, trade_name=$3, kind=$4, tax_id=$5, address=$6, island_id=$7, municipality_id=$8, phone=$9, email=$10, updated_at=now() where id=$1`,
      [c.id, d.legal_name, d.trade_name, d.kind, d.tax_id ? d.tax_id.replace(/[-\s]/g, '').toUpperCase() : null, d.address, d.island_id ?? null, d.municipality_id ?? null, d.phone, d.email]);
    return { ok: true };
  });

  app.get('/api/org/members', async (req) => {
    const { c } = await myCompany(req);
    return {
      members: await all(`select u.id, u.full_name, u.email, m.member_role, m.created_at from company_members m join users u on u.id=m.user_id where m.company_id=$1 order by m.created_at`, [c.id]),
      invites: await all('select id, email, created_at, accepted_at from company_invites where company_id=$1 and accepted_at is null order by created_at desc', [c.id]),
      can_manage: c.member_role === 'owner',
    };
  });
  app.post('/api/org/members', async (req, reply) => {
    needPerm(req, 'org:members');
    const { c, u } = await myCompany(req, true);
    const d = parse(z.object({ email: zEmail }), req.body);
    const count = (await one('select count(*)::int n from company_members where company_id=$1', [c.id])).n;
    if (count >= 10) throw bad('limit', 'Máximo 10 personas por empresa');
    const existing = await one('select id from users where lower(email)=$1 and deleted_at is null', [d.email]);
    if (existing) {
      // Solo se añaden cuentas de organizador sin empresa. No se puede «capturar» a otros usuarios.
      const roles = (await all('select role from user_roles where user_id=$1', [existing.id])).map(r => r.role);
      if (!roles.includes('organizer')) throw bad('not_organizer', 'Esa persona tiene una cuenta que no es de organizador. Pídele que use otro correo o invítala para que se registre.');
      if (await one('select 1 from company_members where user_id=$1', [existing.id])) throw bad('has_company', 'Esa persona ya pertenece a otra empresa');
    }
    await q('insert into company_invites(company_id, email, invited_by) values ($1,$2,$3) on conflict (company_id, email) do nothing', [c.id, d.email, u.id]);
    await sendMail(d.email, `${u.full_name} te invita a Brindo`, `${u.full_name} te ha invitado a gestionar los eventos de ${c.trade_name || c.legal_name} en Brindo.\n\nRegístrate con este correo como organizador:\n${config.appUrl}/#registro/organizer\n\nSi ya tienes cuenta de organizador, entra y acepta la invitación desde tu panel.`);
    reply.code(201); return { ok: true, invited: d.email };
  });
  app.post('/api/org/invites/accept', async (req) => {
    const u = needPerm(req, 'org:company');
    const inv = await one('select * from company_invites where lower(email)=lower($1) and accepted_at is null order by created_at limit 1', [u.email]);
    if (!inv) throw notFound('No tienes invitaciones pendientes');
    if (await one('select 1 from company_members where user_id=$1', [u.id])) throw bad('has_company', 'Ya perteneces a una empresa');
    await tx(async db => {
      await db.q(`insert into company_members(company_id, user_id, member_role, added_by) values ($1,$2,'member',$3)`, [inv.company_id, u.id, inv.invited_by]);
      await db.q('update company_invites set accepted_at=now() where id=$1', [inv.id]);
      await db.q('update organizer_profiles set company_id=$2 where user_id=$1', [u.id, inv.company_id]);
    });
    return { ok: true };
  });
  app.delete('/api/org/members/:userId', async (req) => {
    const { c, u } = await myCompany(req, true);
    if (req.params.userId === u.id) throw bad('self', 'No puedes quitarte a ti mismo');
    const r = await q(`delete from company_members where company_id=$1 and user_id=$2 and member_role<>'owner'`, [c.id, req.params.userId]);
    if (!r.rowCount) throw notFound();
    return { ok: true };
  });
  app.delete('/api/org/invites/:id', async (req) => {
    const { c } = await myCompany(req, true);
    await q('delete from company_invites where id=$1 and company_id=$2', [req.params.id, c.id]);
    return { ok: true };
  });

  app.get('/api/org/summary', async (req) => {
    const { c } = await myCompany(req);
    return {
      events: await one(`select count(*)::int total, count(*) filter (where status='open')::int open from events where company_id=$1`, [c.id]),
      spend_registered_cents: Number((await one(`select coalesce(sum(b.amount_cents),0)::bigint n from bookings b join events e on e.id=b.event_id where e.company_id=$1 and b.status in ('confirmed','completed')`, [c.id])).n),
      hired: await all(`select p.business_name, p.slug, count(*)::int bookings, sum(b.amount_cents)::bigint amount_cents from bookings b join events e on e.id=b.event_id
        join professional_profiles p on p.id=b.profile_id where e.company_id=$1 and b.status in ('confirmed','completed') group by p.id order by 3 desc`, [c.id]),
      by_event: await all(`select e.id, e.title, e.event_date, coalesce(sum(b.amount_cents) filter (where b.status in ('confirmed','completed')),0)::bigint spend_cents
        from events e left join bookings b on b.event_id=e.id where e.company_id=$1 group by e.id order by e.event_date desc`, [c.id]),
    };
  });

  app.get('/api/org/subscription', async (req) => {
    const { u } = await myCompany(req);
    const s = await getSettings();
    return {
      current: await one(`select s.*, pl.code, pl.name, pl.price_cents from subscriptions s join plans pl on pl.id=s.plan_id where s.user_id=$1 and s.status in ('active','founder_free','pending_payment_setup') order by s.created_at desc limit 1`, [u.id]),
      plans: await all(`select code, name, price_cents, interval, features from plans where audience='organizer' and active order by sort`),
      payments_enabled: s.fees.payments_enabled,
    };
  });
  app.post('/api/org/subscription/request', async (req) => {
    needPerm(req, 'org:subscription');
    const { c, u } = await myCompany(req, true);
    const plan = await one(`select id from plans where code='organizer' and active`);
    if (!plan) throw bad('unavailable', 'El plan Organizador no está disponible');
    if (await one(`select 1 from subscriptions where user_id=$1 and plan_id=$2 and status in ('active','pending_payment_setup')`, [u.id, plan.id])) throw bad('already', 'Ya tienes el plan o una solicitud en curso');
    await q(`insert into subscriptions(user_id, plan_id, status, source) values ($1,$2,'pending_payment_setup','self')`, [u.id, plan.id]);
    for (const id of await superadminIds()) await notify(id, 'subscription_request', 'Solicitud de plan Organizador', c.legal_name, 'panel/suscripciones');
    return { ok: true, status: 'pending_payment_setup' };
  });
}
