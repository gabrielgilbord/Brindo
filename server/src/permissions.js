// Matriz de roles y permisos. Es la única fuente de verdad: el servidor la aplica en cada ruta
// y el frontend la recibe en /api/auth/me solo para decidir qué mostrar.
export const ROLES = ['client', 'professional', 'organizer', 'collaborator', 'admin', 'superadmin'];
export const PUBLIC_SIGNUP_ROLES = ['client', 'professional', 'organizer']; // los colaboradores los da de alta el superadministrador
// Roles que el superadministrador puede asignar o retirar desde el panel. Nunca 'superadmin'.
export const ASSIGNABLE_ROLES = ['client', 'professional', 'organizer', 'collaborator', 'admin'];
export const STAFF = ['admin', 'superadmin'];

const P = {
  client: ['events:own', 'proposals:compare', 'bookings:request', 'favorites:own', 'messages:own', 'reviews:write', 'support:own', 'reports:create'],
  professional: ['pro:profile', 'pro:requests', 'proposals:create', 'bookings:respond', 'messages:own', 'pro:stats', 'pro:subscription', 'favorites:own', 'support:own', 'reports:create'],
  organizer: ['events:own', 'proposals:compare', 'bookings:request', 'favorites:own', 'messages:own', 'reviews:write', 'org:company', 'org:members', 'org:subscription', 'support:own', 'reports:create'],
  collaborator: ['collab:contacts', 'collab:referrals', 'support:own'],
  admin: ['admin:access', 'admin:users:read', 'admin:users:moderate', 'admin:pros:review', 'admin:catalog', 'admin:marketplace:read',
    'admin:reviews:moderate', 'admin:reports', 'admin:content', 'admin:stats', 'admin:promotions', 'admin:activity', 'admin:tickets', 'support:own'],
};
P.superadmin = [...new Set([...P.admin,
  'sa:access', 'sa:users:create', 'sa:users:edit', 'sa:roles:assign', 'sa:settings', 'sa:plans', 'sa:geo', 'sa:finance',
  'sa:security', 'sa:audit', 'sa:sessions', 'sa:admins'])];

export function permissionsFor(roles) {
  const s = new Set();
  for (const r of roles) for (const p of P[r] || []) s.add(p);
  return s;
}
export const MATRIX = P;
