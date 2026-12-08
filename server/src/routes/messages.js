// Mensajería: solo los participantes leen y escriben. El staff ve metadatos, nunca el contenido.
import { z } from 'zod';
import { one, all, q, tx } from '../db.js';
import { parse, bad, notFound, forbidden } from '../errors.js';
import { needAuth, needPerm } from '../auth.js';
import { eventManagers } from '../access.js';
import { getSettings } from '../settings.js';
import { notify } from '../notify.js';
import { zId } from '../util.js';

const zBody = z.string().trim().min(1, 'Escribe un mensaje').max(4000);

async function participant(req) {
  const u = needAuth(req);
  const c = await one(`select c.*, p.business_name, p.user_id pro_user_id, p.slug from conversations c join professional_profiles p on p.id=c.profile_id
    join conversation_participants cp on cp.conversation_id=c.id and cp.user_id=$2 where c.id=$1`, [req.params.id, u.id]);
  if (!c) throw notFound('Conversación no encontrada');
  return { c, u };
}

async function post(c, u, body) {
  const m = await one('insert into messages(conversation_id, sender_user_id, body) values ($1,$2,$3) returning id, body, created_at, sender_user_id', [c.id, u.id, body]);
  await q('update conversations set last_message_at=now() where id=$1', [c.id]);
  await q('update conversation_participants set last_read_at=now() where conversation_id=$1 and user_id=$2', [c.id, u.id]);
  const others = await all('select user_id, last_read_at from conversation_participants where conversation_id=$1 and user_id<>$2', [c.id, u.id]);
  for (const o of others) {
    // Correo solo si no tenía ya mensajes sin leer en esta conversación (evita un correo por mensaje).
    const pending = await one(`select count(*)::int n from messages where conversation_id=$1 and sender_user_id<>$2 and id<>$3 and ($4::timestamptz is null or created_at>$4)`, [c.id, o.user_id, m.id, o.last_read_at]);
    await notify(o.user_id, 'message', 'Mensaje nuevo', `${u.full_name.split(' ')[0]}: ${body.slice(0, 80)}`, `panel/mensajes/${c.id}`, pending.n ? null : 'notify_message');
  }
  return m;
}

export default async function messageRoutes(app) {
  app.get('/api/conversations', async (req) => {
    const u = needAuth(req);
    return { items: await all(`select c.id, c.event_id, c.last_message_at, c.created_at, p.business_name, p.slug, p.user_id = $1 as i_am_pro,
        split_part(cu.full_name,' ',1) client_name, e.title event_title,
        (select body from messages m where m.conversation_id=c.id order by m.id desc limit 1) last_body,
        (select count(*)::int from messages m where m.conversation_id=c.id and m.sender_user_id<>$1 and (cp.last_read_at is null or m.created_at>cp.last_read_at)) unread
      from conversation_participants cp join conversations c on c.id=cp.conversation_id join professional_profiles p on p.id=c.profile_id
      join users cu on cu.id=c.client_user_id left join events e on e.id=c.event_id
      where cp.user_id=$1 order by coalesce(c.last_message_at, c.created_at) desc`, [u.id]) };
  });

  app.post('/api/conversations', async (req, reply) => {
    const u = needPerm(req, 'messages:own');
    const s = await getSettings();
    if (!s.features.messaging_enabled) throw forbidden('La mensajería está desactivada temporalmente');
    const d = parse(z.object({ profile_id: zId.optional(), event_id: zId.optional().nullable(), body: zBody }), req.body);
    let profileId, clientId, eventId = d.event_id || null, members = [];
    const myPro = u.roles.includes('professional') ? await one('select id from professional_profiles where user_id=$1', [u.id]) : null;
    if (myPro && (!d.profile_id || d.profile_id === myPro.id)) {
      // Un profesional solo puede abrir conversación sobre un evento al que ha respondido o que le pide presupuesto a él.
      if (!eventId) throw bad('validation', 'Indica el evento');
      const e = await one(`select e.* from events e where e.id=$1 and exists (select 1 from event_requests r left join proposals pr on pr.request_id=r.id and pr.profile_id=$2
        where r.event_id=e.id and (pr.id is not null or r.target_profile_id=$2))`, [eventId, myPro.id]);
      if (!e) throw notFound('Evento no encontrado');
      profileId = myPro.id; clientId = e.owner_user_id; members = await eventManagers(e);
    } else {
      if (!d.profile_id) throw bad('validation', 'Indica el profesional');
      const p = await one(`select id, user_id from professional_profiles where id=$1 and status='approved'`, [d.profile_id]);
      if (!p) throw notFound('Profesional no encontrado');
      if (p.user_id === u.id) throw bad('validation', 'No puedes escribirte a ti mismo');
      if (eventId) {
        const e = await one('select * from events where id=$1', [eventId]);
        const mgr = e ? await eventManagers(e) : [];
        if (!mgr.includes(u.id)) throw notFound('Evento no encontrado');
        clientId = e.owner_user_id; members = mgr;
      } else { clientId = u.id; members = [u.id]; }
      profileId = p.id;
    }
    const pro = await one('select user_id from professional_profiles where id=$1', [profileId]);
    const c = await tx(async db => {
      let c = await db.one('select * from conversations where profile_id=$1 and client_user_id=$2 and event_id is not distinct from $3', [profileId, clientId, eventId]);
      if (!c) c = await db.one('insert into conversations(profile_id, client_user_id, event_id) values ($1,$2,$3) returning *', [profileId, clientId, eventId]);
      for (const id of new Set([...members, pro.user_id])) await db.q('insert into conversation_participants(conversation_id, user_id) values ($1,$2) on conflict do nothing', [c.id, id]);
      return c;
    });
    const m = await post(c, u, d.body);
    reply.code(201); return { conversation_id: c.id, message: m };
  });

  app.get('/api/conversations/:id/messages', async (req) => {
    const { c, u } = await participant(req);
    const rows = await all(`select m.id, m.body, m.created_at, m.sender_user_id, m.sender_user_id=$2 as mine, split_part(su.full_name,' ',1) sender_name
      from messages m join users su on su.id=m.sender_user_id where m.conversation_id=$1 order by m.id desc limit 200`, [c.id, u.id]);
    const others = await all('select user_id, last_read_at from conversation_participants where conversation_id=$1 and user_id<>$2', [c.id, u.id]);
    await q('update conversation_participants set last_read_at=now() where conversation_id=$1 and user_id=$2', [c.id, u.id]);
    const ev = c.event_id ? await one('select id, title, event_date from events where id=$1', [c.event_id]) : null;
    const lastReadByOthers = others.map(o => o.last_read_at).filter(Boolean).sort().at(-1) || null;
    return { conversation: { id: c.id, business_name: c.business_name, slug: c.slug, i_am_pro: c.pro_user_id === u.id, event: ev },
      messages: rows.reverse().map(m => ({ ...m, read: m.mine ? !!(lastReadByOthers && new Date(lastReadByOthers) >= new Date(m.created_at)) : true })) };
  });

  app.post('/api/conversations/:id/messages', async (req, reply) => {
    const { c, u } = await participant(req);
    const d = parse(z.object({ body: zBody }), req.body);
    reply.code(201); return await post(c, u, d.body);
  });
}
