import { q, one } from './db.js';
import { sendMail } from './mailer.js';
import { getSettings } from './settings.js';
import { config } from './config.js';

// Aviso dentro de la plataforma y, si el ajuste lo permite, correo.
export async function notify(userId, kind, title, body = '', link = null, emailKey = null) {
  await q('insert into notifications(user_id, kind, title, body, link) values ($1,$2,$3,$4,$5)', [userId, kind, title, body, link]);
  if (!emailKey) return;
  const s = await getSettings();
  if (!s.emails[emailKey]) return;
  const u = await one(`select email, status, deleted_at from users where id=$1`, [userId]);
  if (!u || u.status !== 'active' || u.deleted_at) return;
  await sendMail(u.email, `${title} · Brindo`, `${body}\n\n${link ? config.appUrl + '/' + link : config.appUrl}\n\nPuedes desactivar estos avisos en tu cuenta.`);
}
