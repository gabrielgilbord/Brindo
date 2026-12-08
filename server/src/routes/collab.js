// Colaborador comercial: contactos, invitaciones y resultados AGREGADOS de sus referidos.
// Nunca ve conversaciones, datos bancarios ni datos de clientes.
import { z } from 'zod';
import { one, all, q } from '../db.js';
import { parse, notFound, bad } from '../errors.js';
import { needPerm } from '../auth.js';
import { sendMail } from '../mailer.js';
import { config } from '../config.js';
import { getSettings } from '../settings.js';
import { zText, zOptText } from '../util.js';

const contactSchema = z.object({ name: zText(120).min(2, 'Escribe el nombre'), business_name: zOptText(160), category_id: z.coerce.number().int().nullable().optional(),
  island_id: z.coerce.number().int().nullable().optional(), phone: zOptText(30),
  email: z.string().trim().toLowerCase().email('Correo no válido').max(200).optional().nullable().or(z.literal('')).transform(v => v || null), notes: zOptText(2000) });

export default async function collabRoutes(app) {
  app.get('/api/collab/summary', async (req) => {
    const u = needPerm(req, 'collab:referrals');
    const cp = await one('select referral_code, zone, commission_enabled from collaborator_profiles where user_id=$1', [u.id]);
    const s = await getSettings();
    return {
      referral_code: cp?.referral_code, invite_url: cp ? `${config.appUrl}/#registro/professional?ref=${cp.referral_code}` : null,
      contacts: await all('select status, count(*)::int n from referral_contacts where collaborator_user_id=$1 group by status', [u.id]),
      referred: await one(`select count(*)::int total, count(*) filter (where p.status='approved')::int approved from users u left join professional_profiles p on p.user_id=u.id where u.referred_by_user_id=$1`, [u.id]),
      activity: await one(`select (select count(*)::int from proposals pr join professional_profiles p on p.id=pr.profile_id join users u on u.id=p.user_id where u.referred_by_user_id=$1) proposals,
        (select count(*)::int from bookings b join professional_profiles p on p.id=b.profile_id join users u on u.id=p.user_id where u.referred_by_user_id=$1 and b.status in ('confirmed','completed')) bookings`, [u.id]),
      commissions: { enabled: s.collaborators.commissions_enabled && !!cp?.commission_enabled, rule: s.collaborators.commission_rule },
    };
  });
  app.get('/api/collab/contacts', async (req) => {
    const u = needPerm(req, 'collab:contacts');
    return { items: await all(`select rc.*, (select name from categories where id=rc.category_id) category, (select name from islands where id=rc.island_id) island
      from referral_contacts rc where collaborator_user_id=$1 order by updated_at desc`, [u.id]) };
  });
  app.post('/api/collab/contacts', async (req, reply) => {
    const u = needPerm(req, 'collab:contacts');
    const d = parse(contactSchema, req.body);
    if ((await one('select count(*)::int n from referral_contacts where collaborator_user_id=$1', [u.id])).n >= 500) throw bad('limit', 'Máximo 500 contactos');
    const r = await one(`insert into referral_contacts(collaborator_user_id, name, business_name, category_id, island_id, phone, email, notes) values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
      [u.id, d.name, d.business_name, d.category_id ?? null, d.island_id ?? null, d.phone, d.email, d.notes]);
    reply.code(201); return r;
  });
  app.patch('/api/collab/contacts/:id', async (req) => {
    const u = needPerm(req, 'collab:contacts');
    const d = parse(contactSchema.extend({ status: z.enum(['contacted', 'invited', 'declined']).optional() }), req.body);
    const r = await one(`update referral_contacts set name=$3, business_name=$4, category_id=$5, island_id=$6, phone=$7, email=$8, notes=$9,
      status = case when status in ('registered','approved') then status else coalesce($10, status) end, updated_at=now() where id=$1 and collaborator_user_id=$2 returning *`,
      [req.params.id, u.id, d.name, d.business_name, d.category_id ?? null, d.island_id ?? null, d.phone, d.email, d.notes, d.status ?? null]);
    if (!r) throw notFound('Contacto no encontrado');
    return r;
  });
  app.delete('/api/collab/contacts/:id', async (req) => {
    const u = needPerm(req, 'collab:contacts');
    const r = await q('delete from referral_contacts where id=$1 and collaborator_user_id=$2', [req.params.id, u.id]);
    if (!r.rowCount) throw notFound();
    return { ok: true };
  });
  app.post('/api/collab/contacts/:id/invite', async (req) => {
    const u = needPerm(req, 'collab:contacts');
    const c = await one('select * from referral_contacts where id=$1 and collaborator_user_id=$2', [req.params.id, u.id]);
    if (!c) throw notFound('Contacto no encontrado');
    if (!c.email) throw bad('no_email', 'Añade un correo al contacto para enviarle la invitación');
    if (c.invited_at && Date.now() - new Date(c.invited_at) < 24 * 3600e3) throw bad('too_soon', 'Ya le enviaste una invitación hoy');
    const cp = await one('select referral_code from collaborator_profiles where user_id=$1', [u.id]);
    await sendMail(c.email, 'Te invitamos a Brindo', `Hola, ${c.name}:\n\n${u.full_name} te invita a crear gratis tu perfil profesional en Brindo, el marketplace de profesionales de eventos de Gran Canaria.\n\n${config.appUrl}/#registro/professional?ref=${cp.referral_code}\n\nSi no quieres recibir más mensajes, ignora este correo.`);
    await q(`update referral_contacts set status = case when status='contacted' then 'invited' else status end, invited_at=now(), updated_at=now() where id=$1`, [c.id]);
    return { ok: true };
  });
  app.get('/api/collab/referrals', async (req) => {
    const u = needPerm(req, 'collab:referrals');
    return { items: await all(`select u.id, u.created_at, coalesce(p.business_name, split_part(u.full_name,' ',1)) name, p.status profile_status, p.slug,
        (select name from categories where id=p.category_id) category,
        (select count(*)::int from proposals pr where pr.profile_id=p.id) proposals,
        (select count(*)::int from bookings b where b.profile_id=p.id and b.status in ('confirmed','completed')) bookings
      from users u left join professional_profiles p on p.user_id=u.id where u.referred_by_user_id=$1 and u.deleted_at is null order by u.created_at desc`, [u.id]) };
  });
}
