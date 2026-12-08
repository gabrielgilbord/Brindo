import { config } from '../config.js';
import { getSettings } from '../settings.js';
import { verifyStripeSignature } from '../payments.js';
import { audit } from '../audit.js';

export default async function webhookRoutes(app) {
  // Cuerpo en bruto para verificar la firma.
  app.addContentTypeParser('application/json', { parseAs: 'string', bodyLimit: 1_000_000 }, (req, body, done) => {
    if (req.url.startsWith('/api/webhooks/')) return done(null, body);
    try { done(null, body ? JSON.parse(body) : {}); } catch (e) { e.statusCode = 400; done(e); }
  });
  app.post('/api/webhooks/stripe', async (req, reply) => {
    const s = await getSettings();
    if (!s.fees.payments_enabled || !config.stripe.webhookSecret) return reply.code(503).send({ error: 'payments_disabled', message: 'Los pagos no están activados' });
    if (!verifyStripeSignature(req.body, req.headers['stripe-signature'], config.stripe.webhookSecret)) return reply.code(400).send({ error: 'bad_signature' });
    const evt = JSON.parse(req.body);
    await audit(req, 'payments.webhook_received', 'stripe_event', evt.id, { type: evt.type });
    // Procesamiento pendiente de implementar al integrar el proveedor (ver src/payments.js).
    return { received: true };
  });
}
