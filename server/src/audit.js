import { q } from './db.js';
export async function audit(req, action, targetType = null, targetId = null, details = null) {
  const u = req?.user;
  await q(`insert into admin_audit_logs(actor_user_id, actor_roles, action, target_type, target_id, details, ip) values ($1,$2,$3,$4,$5,$6,$7)`,
    [u?.id || null, u?.roles || null, action, targetType, targetId ? String(targetId) : null, details, req?.ip || null]);
}
