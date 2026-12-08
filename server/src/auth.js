// Sesiones, CSRF y comprobación de permisos.
// La sesión es un token aleatorio en una cookie httpOnly; en BD solo se guarda su hash SHA-256.
import { config } from './config.js';
import { one, q, all } from './db.js';
import { randomToken, sha256, safeEqual } from './security.js';
import { permissionsFor, STAFF } from './permissions.js';
import { unauth, forbidden, HttpError } from './errors.js';
import { getSettings } from './settings.js';

export const COOKIE = 'brindo_sid';

export async function createSession(reply, req, userId) {
  const s = await getSettings();
  const token = randomToken(32);
  const csrf = randomToken(24);
  const days = Number(s.security.session_days) || 30;
  const expires = new Date(Date.now() + days * 864e5);
  const row = await one(`insert into user_sessions(user_id, token_hash, csrf_token, ip, user_agent, expires_at)
    values ($1,$2,$3,$4,$5,$6) returning id`, [userId, sha256(token), csrf, req.ip, String(req.headers['user-agent'] || '').slice(0, 300), expires]);
  reply.setCookie(COOKIE, token, { httpOnly: true, secure: config.cookieSecure, sameSite: 'lax', path: '/', expires });
  return { id: row.id, csrf };
}

export function clearCookie(reply) {
  reply.clearCookie(COOKIE, { path: '/', httpOnly: true, secure: config.cookieSecure, sameSite: 'lax' });
}

export async function loadUser(userId) {
  const u = await one(`select id, email, full_name, phone, account_type, island_id, municipality_id, status, must_change_password,
      mfa_enabled, is_demo, created_at, last_login_at from users where id=$1 and deleted_at is null`, [userId]);
  if (!u) return null;
  u.roles = (await all('select role from user_roles where user_id=$1 order by role', [userId])).map(r => r.role);
  return u;
}

const ORIGIN = new URL(config.appUrl).origin;
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

export function authPlugin(app) {
  app.decorateRequest('user', null);
  app.decorateRequest('session', null);

  app.addHook('onRequest', async (req) => {
    if (!req.url.startsWith('/api/')) return;
    // 1) Protección CSRF por origen: una petición que cambia datos debe venir de nuestra web.
    if (!SAFE.has(req.method) && !req.url.startsWith('/api/webhooks/')) {
      const origin = req.headers.origin || (req.headers.referer ? new URL(req.headers.referer).origin : null);
      if (origin && origin !== ORIGIN) throw new HttpError(403, 'bad_origin', 'Origen no permitido');
    }
    // 2) Sesión
    const token = req.cookies?.[COOKIE];
    if (!token) return;
    const s = await one(`select id, user_id, csrf_token, last_seen_at from user_sessions
      where token_hash=$1 and revoked_at is null and expires_at > now()`, [sha256(token)]);
    if (!s) return;
    const u = await loadUser(s.user_id);
    if (!u || u.status !== 'active') return;
    if (config.isProd && isDevAccount(u)) return; // las cuentas de desarrollo nunca valen en producción
    u.perms = permissionsFor(u.roles);
    req.user = u;
    req.session = s;
    if (Date.now() - new Date(s.last_seen_at).getTime() > 5 * 60e3) q('update user_sessions set last_seen_at=now() where id=$1', [s.id]).catch(() => {});
    // 3) Token CSRF obligatorio con sesión en peticiones que cambian datos.
    if (!SAFE.has(req.method)) {
      const h = req.headers['x-csrf-token'];
      if (!h || !safeEqual(h, s.csrf_token)) throw new HttpError(403, 'csrf', 'La sesión ha caducado. Recarga la página.');
    }
  });

  // 4) Cuentas con contraseña provisional o staff sin MFA (si es obligatoria): solo pueden resolver eso.
  const ALLOW = ['/api/auth/me', '/api/auth/logout', '/api/auth/password/change', '/api/auth/mfa/', '/api/meta'];
  app.addHook('preHandler', async (req) => {
    const u = req.user;
    if (!u || !req.url.startsWith('/api/')) return;
    if (ALLOW.some(p => req.url.startsWith(p))) return;
    if (u.must_change_password) throw new HttpError(403, 'password_change_required', 'Cambia tu contraseña provisional para continuar');
    if (u.roles.some(r => STAFF.includes(r)) && !u.mfa_enabled) {
      const s = await getSettings();
      if (s.security.mfa_required_for_staff) throw new HttpError(403, 'mfa_required', 'Activa la verificación en dos pasos para usar el panel');
    }
  });
}

export function isDevAccount(u) {
  return u.is_demo || /@example\.(com|org|net)$/i.test(u.email);
}

export function needAuth(req) { if (!req.user) throw unauth(); return req.user; }
export function needPerm(req, ...perms) {
  const u = needAuth(req);
  if (!perms.some(p => u.perms.has(p))) throw forbidden();
  return u;
}
export const hasRole = (u, r) => !!u && u.roles.includes(r);
export const isStaff = u => !!u && u.roles.some(r => STAFF.includes(r));

export function publicUser(u) {
  return { id: u.id, email: u.email, full_name: u.full_name, phone: u.phone, account_type: u.account_type, island_id: u.island_id,
    municipality_id: u.municipality_id, roles: u.roles, permissions: [...permissionsFor(u.roles)], must_change_password: u.must_change_password,
    mfa_enabled: u.mfa_enabled, is_demo: u.is_demo, created_at: u.created_at, last_login_at: u.last_login_at };
}
