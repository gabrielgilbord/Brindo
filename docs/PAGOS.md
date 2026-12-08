# Pagos: preparado, no activado

## Estado actual

- **No se cobra nada.** Las reservas guardan `payment_status = not_enabled`.
- La comisión de Brindo se **calcula y se guarda** en cada reserva como estimación (`commission_estimated_cents`), con la regla vigente en ese momento: porcentaje sobre el precio del servicio (sin desplazamiento ni IGIC), tope y exención de fundadores si está aprobada. El superadmin la ve en Comisiones y en Finanzas, siempre separada de los ingresos reales (que son 0).
- Los planes de pago (Pro y Organizador) quedan como «pendiente de activar» al solicitarlos. El superadmin puede activarlos a mano indicando la referencia de un pago hecho fuera de la plataforma. No hay cobros recurrentes.
- El ajuste `fees.payments_enabled` **no se puede activar** desde el panel mientras no exista `PAYMENTS_PROVIDER_READY=true` en el servidor.
- Brindo no almacena datos de tarjetas en ningún caso.

## Qué está preparado

- Tabla `payments`, con referencia única por proveedor, tipos (reserva, comisión, suscripción, reembolso) y estados.
- `server/src/payments.js`: verificación de la firma de los webhooks de Stripe (HMAC-SHA256 con tolerancia de 5 minutos) y el plan de integración.
- `POST /api/webhooks/stripe`: responde 503 mientras los pagos estén desactivados; si se activan, solo acepta eventos con firma válida.

## Pasos para activarlo (Stripe Connect)

1. Cuenta de Stripe en modo **test**, con Connect activado (cuentas Express para profesionales).
2. Variables `STRIPE_SECRET_KEY` (sk_test_…) y `STRIPE_WEBHOOK_SECRET` (whsec_…).
3. Implementar:
   - Alta del profesional: crear cuenta conectada y enlace de onboarding; guardar `stripe_account_id` (nueva migración).
   - Cobro de la reserva al confirmar: Checkout Session o PaymentIntent con `application_fee_amount = computeCommission(...)` y `transfer_data.destination` = cuenta del profesional. La base de la comisión ya es el subtotal del servicio, sin desplazamiento ni IGIC.
   - Webhooks: `checkout.session.completed` / `payment_intent.succeeded` → `payments` + `payment_status='paid'`; `charge.refunded` → reembolso; `charge.dispute.*` → reserva `disputed`.
   - Reembolsos y cancelaciones según la política de cada propuesta.
   - Suscripciones con Stripe Billing, con precios sincronizados con la tabla `plans`.
4. Probar todo el flujo en sandbox, incluidos reembolsos y disputas de prueba.
5. Revisión legal y fiscal: intermediación de pagos, IGIC de la comisión y facturación.
6. Solo entonces: `PAYMENTS_PROVIDER_READY=true`, activar `payments_enabled` desde Configuración y anotar `payments_activated_at` (marca el inicio de los 6 meses sin comisión de los fundadores, si esa condición se aprueba).
