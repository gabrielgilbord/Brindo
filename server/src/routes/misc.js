// Avisos, soporte e incidencias del usuario.
import { z } from 'zod';
import { one, all, q, tx } from '../db.js';
import { parse, notFound } from '../errors.js';
import { needAuth, needPerm } from '../auth.js';
import { adminUserIds } from '../access.js';
import { notify } from '../notify.js';
import { zText } from '../util.js';

export default async function miscRoutes(app) {
  app.get('/api/notifications', async (req) => {
    const u = needAuth(req);
    return { items: await all('select id, kind, title, body, link, read_at, created_at from notifications where user_id=$1 order by created_at desc limit 50', [u.id]) };
  });
  app.post('/api/notifications/read-all', async (req) => {
    const u = needAuth(req);
    await q('update notifications set read_at=now() where user_id=$1 and read_at is null', [u.id]);
    return { ok: true };
  });

  app.post('/api/support/tickets', async (req, reply) => {
    const u = needPerm(req, 'support:own');
    const d = parse(z.object({ subject: zText(160).min(3, 'Escribe el asunto'), body: z.string().trim().min(5, 'Cuéntanos qué pasa').max(4000),
      priority: z.enum(['low', 'normal', 'high']).default('normal') }), req.body);
    const t = await tx(async db => {
      const t = await db.one('insert into support_tickets(user_id, subject, priority) values ($1,$2,$3) returning *', [u.id, d.subject, d.priority]);
      await db.q('insert into support_messages(ticket_id, author_user_id, body) values ($1,$2,$3)', [t.id, u.id, d.body]);
      return t;
    });
    for (const id of await adminUserIds()) await notify(id, 'ticket_new', 'Nuevo ticket de soporte', d.subject, 'panel/incidencias');
    reply.code(201); return t;
  });
  app.get('/api/support/tickets', async (req) => {
    const u = needPerm(req, 'support:own');
    return { items: await all('select * from support_tickets where user_id=$1 order by updated_at desc', [u.id]) };
  });
  app.get('/api/support/tickets/:id', async (req) => {
    const u = needPerm(req, 'support:own');
    const t = await one('select * from support_tickets where id=$1 and user_id=$2', [req.params.id, u.id]);
    if (!t) throw notFound();
    return { ticket: t, messages: await all(`select m.body, m.created_at, m.author_user_id=$2 as mine from support_messages m where ticket_id=$1 and not internal order by id`, [t.id, u.id]) };
  });
  app.post('/api/support/tickets/:id/messages', async (req, reply) => {
    const u = needPerm(req, 'support:own');
    const t = await one('select * from support_tickets where id=$1 and user_id=$2', [req.params.id, u.id]);
    if (!t) throw notFound();
    const d = parse(z.object({ body: z.string().trim().min(1).max(4000) }), req.body);
    await q('insert into support_messages(ticket_id, author_user_id, body) values ($1,$2,$3)', [t.id, u.id, d.body]);
    await q(`update support_tickets set status='open', updated_at=now() where id=$1`, [t.id]);
    reply.code(201); return { ok: true };
  });

  app.post('/api/reports', async (req, reply) => {
    const u = needPerm(req, 'reports:create');
    const d = parse(z.object({ target_type: z.enum(['user', 'profile', 'review', 'message', 'event', 'proposal', 'booking', 'other']),
      target_id: z.string().max(80).optional().nullable(), reason: zText(160).min(3), details: z.string().trim().max(2000).optional().nullable() }), req.body);
    const r = await one('insert into reports(reporter_user_id, target_type, target_id, reason, details) values ($1,$2,$3,$4,$5) returning id', [u.id, d.target_type, d.target_id || null, d.reason, d.details || null]);
    for (const id of await adminUserIds()) await notify(id, 'report_new', 'Nueva incidencia', d.reason, 'panel/incidencias');
    reply.code(201); return r;
  });
}
