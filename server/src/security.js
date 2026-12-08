import crypto from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
import { config } from './config.js';

// argon2id con los parámetros recomendados por OWASP (19 MiB, 2 iteraciones).
const ARGON = { memoryCost: 19456, timeCost: 2, parallelism: 1 };
export const hashPassword = pw => hash(pw, ARGON);
export const verifyPassword = async (h, pw) => { try { return await verify(h, pw); } catch { return false; } };
// Hash ficticio para igualar tiempos cuando el usuario no existe.
let dummy;
export async function dummyVerify(pw) { dummy ||= await hash('dummy-password-for-timing', ARGON); await verifyPassword(dummy, pw); return false; }

export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
export const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');

const COMMON = new Set(['password','contraseña','123456789','1234567890','qwertyuiop','brindo1234','administrador','superadmin','12345678910','passw0rd123']);
export function passwordProblem(pw, email = '') {
  if (typeof pw !== 'string' || pw.length < 10) return 'La contraseña debe tener al menos 10 caracteres';
  if (pw.length > 128) return 'La contraseña es demasiado larga';
  if (!/[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(pw) || !/\d/.test(pw)) return 'La contraseña debe combinar letras y números';
  if (COMMON.has(pw.toLowerCase())) return 'Esa contraseña es demasiado común';
  const local = String(email).split('@')[0].toLowerCase();
  if (local.length >= 4 && pw.toLowerCase().includes(local)) return 'La contraseña no puede contener tu correo';
  return null;
}

// Cifrado simétrico (AES-256-GCM) para secretos MFA guardados en BD.
const key = crypto.createHash('sha256').update(config.appSecret).digest();
export function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map(b => b.toString('base64url')).join('.');
}
export function decrypt(payload) {
  const [iv, tag, enc] = payload.split('.').map(s => Buffer.from(s, 'base64url'));
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}

export function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
