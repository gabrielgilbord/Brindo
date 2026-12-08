// Cola de correo: todo pasa por mail_outbox. Con SMTP configurado se envía; sin él se registra
// (en desarrollo se lee desde /api/dev/outbox). Nunca se envían contraseñas por correo.
import nodemailer from 'nodemailer';
import { config } from './config.js';
import { q, one } from './db.js';

let transport = null;
if (config.smtp) transport = nodemailer.createTransport({ host: config.smtp.host, port: config.smtp.port, secure: config.smtp.secure,
  auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined });

export async function sendMail(to, subject, body) {
  const row = await one('insert into mail_outbox(to_email, subject, body) values ($1,$2,$3) returning id', [to, subject, body]);
  if (!transport) { await q(`update mail_outbox set status='logged' where id=$1`, [row.id]); return; }
  try {
    await transport.sendMail({ from: config.mailFrom, to, subject, text: body });
    await q(`update mail_outbox set status='sent', sent_at=now() where id=$1`, [row.id]);
  } catch (e) {
    await q(`update mail_outbox set status='failed', error=$2 where id=$1`, [row.id, String(e.message).slice(0, 500)]);
  }
}
