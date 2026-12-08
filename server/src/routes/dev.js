// Herramientas SOLO de desarrollo (nunca se registran con NODE_ENV=production).
import { all } from '../db.js';
export default async function devRoutes(app) {
  app.get('/api/dev/outbox', async () => ({
    notice: 'Buzón de desarrollo: correos que se habrían enviado. No existe en producción.',
    items: await all('select id, to_email, subject, body, status, created_at from mail_outbox order by id desc limit 30'),
  }));
}
