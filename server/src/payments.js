// Integración de pagos PREPARADA y DESACTIVADA (Stripe Connect).
// Nada de este módulo cobra dinero. Cuando se active:
//  1. Crear cuentas conectadas (Express) para profesionales: POST /v1/accounts + account links.
//  2. Al confirmar una reserva, crear un PaymentIntent con application_fee_amount = comisión calculada
//     (computeCommission) y transfer_data.destination = cuenta del profesional.
//  3. Registrar cada evento en la tabla payments SOLO desde webhooks verificados (verifyStripeSignature).
//  4. Reembolsos: POST /v1/refunds; disputas: eventos charge.dispute.*; cancelaciones según política.
//  5. Suscripciones (Pro, Organizador): Stripe Billing con precios sincronizados con la tabla plans.
// Hasta entonces el ajuste fees.payments_enabled no se puede activar (ver superadmin.js).
import crypto from 'node:crypto';

export function verifyStripeSignature(rawBody, header, secret, toleranceSec = 300, now = Date.now()) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(',').map(p => p.split('=')).filter(p => p.length === 2).map(([k, v]) => [k, v]));
  const t = Number(parts.t);
  const sigs = header.split(',').filter(p => p.startsWith('v1=')).map(p => p.slice(3));
  if (!t || !sigs.length || Math.abs(now / 1000 - t) > toleranceSec) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  return sigs.some(s => s.length === expected.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected)));
}
