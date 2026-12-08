// Reglas de acceso a recursos (propiedad). Cada ruta las usa además del permiso de rol.
import { one, all } from './db.js';
import { forbidden, notFound } from './errors.js';
import { needPerm, isStaff } from './auth.js';

export async function myProfile(req) {
  const u = needPerm(req, 'pro:profile');
  const p = await one('select * from professional_profiles where user_id=$1', [u.id]);
  if (!p) throw notFound('Todavía no tienes perfil profesional');
  return p;
}

// Condición SQL: la solicitud r (con su evento e) es visible para el perfil $1.
export const REQUEST_VISIBLE = `(
  r.target_profile_id = $1 or (r.target_profile_id is null and (
    exists (select 1 from professional_categories pc join categories c on c.id=pc.category_id
            where pc.profile_id=$1 and (c.id=r.category_id or c.parent_id=r.category_id or c.id=(select parent_id from categories where id=r.category_id)))
    and (e.island_id = (select island_id from professional_profiles where id=$1)
         or exists (select 1 from professional_travel t where t.profile_id=$1 and t.island_id=e.island_id)))))`;

// Solicitudes abiertas a las que el profesional puede responder: visibles y con el día del evento libre en su calendario
// (las dirigidas expresamente a él se muestran siempre).
export const REQUEST_OPEN_FOR = `(${REQUEST_VISIBLE} and (r.target_profile_id = $1 or not exists (
  select 1 from availability_blocks ab where ab.profile_id=$1 and ab.day=e.event_date)))`;

// ¿Puede el usuario gestionar este evento? Dueño o miembro de la empresa del evento.
export async function eventForManager(req, eventId) {
  const u = needPerm(req, 'events:own');
  const e = await one('select * from events where id=$1', [eventId]);
  if (!e) throw notFound('Evento no encontrado');
  if (e.owner_user_id === u.id) return e;
  if (e.company_id && await one('select 1 from company_members where company_id=$1 and user_id=$2', [e.company_id, u.id])) return e;
  throw notFound('Evento no encontrado'); // 404 y no 403: no revela que existe
}

// Usuarios que gestionan un evento (para avisos).
export async function eventManagers(e) {
  const ids = new Set([e.owner_user_id]);
  if (e.company_id) for (const r of await all('select user_id from company_members where company_id=$1', [e.company_id])) ids.add(r.user_id);
  return [...ids];
}

export async function adminUserIds() {
  return (await all(`select distinct r.user_id from user_roles r join users u on u.id=r.user_id where r.role in ('admin','superadmin') and u.status='active'`)).map(r => r.user_id);
}
export async function superadminIds() {
  return (await all(`select r.user_id from user_roles r join users u on u.id=r.user_id where r.role='superadmin' and u.status='active'`)).map(r => r.user_id);
}
export { isStaff, forbidden };
