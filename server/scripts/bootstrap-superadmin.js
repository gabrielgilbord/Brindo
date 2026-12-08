// Crea el PRIMER superadministrador (o uno adicional con --additional) de forma segura en el servidor.
// Lee las credenciales de variables de entorno; nunca de argumentos (quedarían en el historial de la shell).
//   SUPERADMIN_EMAIL=persona@tudominio.es SUPERADMIN_NAME="Nombre" [SUPERADMIN_PASSWORD=...] npm run bootstrap:superadmin
// Si no se define SUPERADMIN_PASSWORD se genera una contraseña aleatoria que se muestra UNA vez.
// La cuenta queda con must_change_password=true: en el primer acceso hay que cambiarla.
import crypto from 'node:crypto';
import { config } from '../src/config.js';
import { pool, one, tx } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { hashPassword, passwordProblem } from '../src/security.js';

const email = (process.env.SUPERADMIN_EMAIL || '').trim().toLowerCase();
const name = (process.env.SUPERADMIN_NAME || 'Superadministrador').trim();
let password = process.env.SUPERADMIN_PASSWORD || '';
const additional = process.argv.includes('--additional');

function fail(m) { console.error('Error: ' + m); process.exit(1); }
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail('Define SUPERADMIN_EMAIL con un correo válido.');
if (config.isProd && /@example\.(com|org|net)$/.test(email)) fail('En producción no se admiten correos @example.*');
let generated = false;
if (!password) { password = crypto.randomBytes(18).toString('base64url') + '7a'; generated = true; }
const prob = passwordProblem(password, email);
if (prob) fail(prob);

await migrate({ log: () => {} });
const existing = await one(`select count(*)::int n from user_roles where role='superadmin'`);
if (existing.n > 0 && !additional) fail('Ya existe un superadministrador. Para crear otro, ejecuta con --additional (queda registrado en auditoría).');
if (await one('select 1 from users where lower(email)=$1', [email])) fail('Ya existe una cuenta con ese correo.');

const u = await tx(async db => {
  const u = await db.one(`insert into users(email, password_hash, full_name, must_change_password, email_verified_at) values ($1,$2,$3,true,now()) returning id`, [email, await hashPassword(password), name]);
  await db.q(`insert into user_roles(user_id, role) values ($1,'superadmin')`, [u.id]);
  await db.q(`insert into admin_audit_logs(action, target_type, target_id, details) values ('security.bootstrap_superadmin','user',$1,$2)`, [u.id, { email, additional, host: process.env.HOSTNAME || null }]);
  return u;
});
console.log(`Superadministrador creado: ${email} (id ${u.id}).`);
if (generated) console.log(`Contraseña provisional (se muestra solo ahora, cópiala a un gestor de contraseñas): ${password}`);
console.log('En el primer acceso se pedirá cambiarla. Activa después la verificación en dos pasos desde Seguridad.');
await pool.end();
