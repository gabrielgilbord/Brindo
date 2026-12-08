// Ajustes globales editables desde el panel de superadministrador (tabla platform_settings).
import { one, q } from './db.js';

export const DEFAULTS = {
  platform: { name: 'Brindo', tagline: 'Encuentra. Compara. Brinda.', logo_url: '/brand/favicon.svg',
    colors: { noche: '#14193F', calido: '#FFFCF5', mandarina: '#FF6A1F', limon: '#F2DC3B' }, support_email: '' },
  fees: { commission_rate: 0.07, commission_cap_cents: 12000, payments_enabled: false, payments_activated_at: null, igic_default_rate: 7 },
  launch: { founders_enabled: true, founders_limit: 30, founder_pro_free_months: 12,
    founder_commission_free_months: 6, founder_commission_condition_approved: false, founder_priority: 10 },
  features: { registrations_open: true, bookings_enabled: true, reviews_enabled: true, messaging_enabled: true,
    professional_auto_approve: false },
  publishing: { max_requests_per_event: 10, min_days_ahead: 1, max_events_per_day_per_user: 10 },
  security: { mfa_required_for_staff: false, session_days: 30, max_failed_logins: 5, lock_minutes: 15, ip_max_failures_15m: 30 },
  emails: { notify_new_request: true, notify_new_proposal: true, notify_booking: true, notify_message: true },
  collaborators: { commissions_enabled: false, commission_rule: 'Pendiente de aprobar por escrito' },
};

let cache = null, cacheAt = 0;
export async function getSettings() {
  if (cache && Date.now() - cacheAt < 5000) return cache;
  const rows = (await q('select key, value from platform_settings')).rows;
  const s = structuredClone(DEFAULTS);
  for (const r of rows) s[r.key] = { ...(s[r.key] || {}), ...r.value };
  cache = s; cacheAt = Date.now();
  return s;
}
export function invalidateSettings() { cache = null; }
export async function setSetting(key, value, userId) {
  if (!(key in DEFAULTS)) throw new Error('Ajuste desconocido');
  await q(`insert into platform_settings(key, value, updated_by, updated_at) values ($1,$2,$3,now())
           on conflict (key) do update set value = excluded.value, updated_by = excluded.updated_by, updated_at = now()`, [key, value, userId]);
  invalidateSettings();
}
// Ajustes que puede ver cualquiera (sin datos sensibles).
export function publicSettings(s) {
  return { platform: s.platform, fees: { commission_rate: s.fees.commission_rate, commission_cap_cents: s.fees.commission_cap_cents,
    payments_enabled: s.fees.payments_enabled, igic_default_rate: s.fees.igic_default_rate },
    launch: { founders_enabled: s.launch.founders_enabled, founders_limit: s.launch.founders_limit, founder_pro_free_months: s.launch.founder_pro_free_months },
    features: s.features };
}
