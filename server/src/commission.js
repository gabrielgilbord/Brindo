// Comisión de Brindo: tasa configurable con tope, exención configurable para fundadores.
// Mientras los pagos no estén activados es solo una ESTIMACIÓN: no se cobra nada.
export function computeCommission(amountCents, settings, profile, now = new Date()) {
  const rate = Number(settings.fees.commission_rate);
  const cap = Number(settings.fees.commission_cap_cents);
  let waived = null;
  const L = settings.launch;
  if (profile?.founder && L.founders_enabled && L.founder_commission_condition_approved) {
    const act = settings.fees.payments_activated_at ? new Date(settings.fees.payments_activated_at) : null;
    if (!act) waived = 'fundador (pagos aún no activados)';
    else {
      const end = new Date(act); end.setMonth(end.getMonth() + Number(L.founder_commission_free_months));
      if (now < end) waived = `fundador (sin comisión hasta ${end.toISOString().slice(0, 10)})`;
    }
  }
  const raw = Math.round(amountCents * rate);
  const value = waived ? 0 : Math.min(raw, cap);
  return { rate, cap, estimated: value, waived };
}
