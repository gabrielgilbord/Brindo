// Configuración leída de variables de entorno. Ver .env.example.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// APP_ROOT permite fijar la raíz cuando el código va empaquetado (Vercel).
export const ROOT = process.env.APP_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Carga .env si existe (sin dependencias). No sobrescribe variables ya definidas.
const envFile = path.join(ROOT, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

const env = process.env;
const NODE_ENV = env.NODE_ENV || 'development';
const isProd = NODE_ENV === 'production';

function required(name) {
  const v = env[name];
  if (!v) throw new Error(`Falta la variable de entorno ${name}`);
  return v;
}

export const config = {
  env: NODE_ENV,
  isProd,
  isTest: NODE_ENV === 'test',
  port: Number(env.PORT || 3000),
  host: env.HOST || '0.0.0.0',
  appUrl: (env.APP_URL || 'http://localhost:3000').replace(/\/$/, ''),
  databaseUrl: required('DATABASE_URL'),
  databaseSsl: env.DATABASE_SSL === 'true',
  // Secreto para cifrar secretos MFA. 32+ caracteres aleatorios.
  appSecret: isProd ? required('APP_SECRET') : (env.APP_SECRET || 'dev-only-secret-change-me-0123456789abcdef'),
  cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : isProd,
  trustProxy: env.TRUST_PROXY === 'true',
  devTools: !isProd && env.DEV_TOOLS !== 'false',
  uploadDir: path.resolve(ROOT, env.UPLOAD_DIR || 'uploads'),
  storageDriver: env.STORAGE_DRIVER || 'local',
  smtp: env.SMTP_HOST ? {
    host: env.SMTP_HOST, port: Number(env.SMTP_PORT || 587), secure: env.SMTP_SECURE === 'true',
    user: env.SMTP_USER, pass: env.SMTP_PASS,
  } : null,
  mailFrom: env.MAIL_FROM || 'Brindo <no-responder@localhost>',
  stripe: { secretKey: env.STRIPE_SECRET_KEY || null, webhookSecret: env.STRIPE_WEBHOOK_SECRET || null },
  logLevel: env.LOG_LEVEL || (NODE_ENV === 'test' ? 'silent' : 'info'),
};

if (isProd && config.appSecret.length < 32) throw new Error('APP_SECRET debe tener al menos 32 caracteres');
