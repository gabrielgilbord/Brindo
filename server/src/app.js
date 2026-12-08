import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fstatic from '@fastify/static';
import multipart from '@fastify/multipart';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { config, ROOT } from './config.js';
import { authPlugin } from './auth.js';
import { HttpError } from './errors.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import proRoutes from './routes/pro.js';
import eventRoutes from './routes/events.js';
import bookingRoutes from './routes/bookings.js';
import messageRoutes from './routes/messages.js';
import miscRoutes from './routes/misc.js';
import orgRoutes from './routes/org.js';
import collabRoutes from './routes/collab.js';
import adminRoutes from './routes/admin.js';
import saRoutes from './routes/superadmin.js';
import webhookRoutes from './routes/webhooks.js';
import devRoutes from './routes/dev.js';

export async function buildApp() {
  const app = Fastify({
    logger: config.logLevel === 'silent' ? false : { level: config.logLevel, redact: ['req.headers.cookie', 'req.headers["x-csrf-token"]'] },
    trustProxy: config.trustProxy,
    bodyLimit: 1_000_000,
  });

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: config.isProd ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
    hsts: config.isProd ? { maxAge: 15552000, includeSubDomains: true } : false,
  });
  await app.register(cookie);
  // Staging protegido: STAGING_BASIC_AUTH="usuario:contraseña" exige autenticación HTTP básica en todo el sitio.
  if (process.env.STAGING_BASIC_AUTH) {
    const expected = 'Basic ' + Buffer.from(process.env.STAGING_BASIC_AUTH).toString('base64');
    app.addHook('onRequest', async (req, reply) => {
      if (req.url.startsWith('/api/webhooks/') || req.url === '/api/health') return;
      const h = req.headers.authorization || '';
      if (h.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(h), Buffer.from(expected))) {
        reply.header('www-authenticate', 'Basic realm="Brindo staging"').code(401).send('Acceso restringido');
      }
    });
  }
  await app.register(rateLimit, { global: true, max: Number(process.env.RATE_LIMIT_MAX || 300), timeWindow: '1 minute', allowList: () => config.isTest && !process.env.TEST_RATE_LIMIT });
  await app.register(multipart, { limits: { fileSize: 10e6, files: 1, fields: 10 } });
  authPlugin(app);

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof HttpError) return reply.code(err.status).send({ error: err.code, message: err.message, ...(err.extra || {}) });
    if (err.statusCode === 429) return reply.code(429).send({ error: 'rate_limited', message: 'Demasiadas peticiones. Espera un momento.' });
    if (err.code === 'FST_REQ_FILE_TOO_LARGE') return reply.code(413).send({ error: 'file_too_large', message: 'El archivo es demasiado grande' });
    if (err.validation || err.statusCode === 400) return reply.code(400).send({ error: 'bad_request', message: 'Petición no válida' });
    if (err.code === '23505') return reply.code(409).send({ error: 'duplicate', message: 'Ese registro ya existe' });
    if (err.code === '23503') return reply.code(400).send({ error: 'invalid_reference', message: 'Alguno de los datos hace referencia a algo que no existe' });
    if (err.code === '22P02') return reply.code(400).send({ error: 'invalid_id', message: 'Identificador no válido' });
    req.log.error(err);
    reply.code(500).send({ error: 'server_error', message: 'Ha ocurrido un error. Inténtalo de nuevo.' });
  });

  for (const r of [authRoutes, publicRoutes, proRoutes, eventRoutes, bookingRoutes, messageRoutes, miscRoutes, orgRoutes, collabRoutes, adminRoutes, saRoutes, webhookRoutes]) await app.register(r);
  if (config.devTools) await app.register(devRoutes);

  app.get('/api/health', async () => ({ ok: true, env: config.env }));

  // Archivos públicos subidos (solo la carpeta public; los documentos privados se sirven por /api/files/:id con permisos)
  fs.mkdirSync(path.join(config.uploadDir, 'public'), { recursive: true });
  await app.register(fstatic, { root: path.join(config.uploadDir, 'public'), prefix: '/uploads/public/', decorateReply: false, index: false });
  // Web
  await app.register(fstatic, { root: path.join(ROOT, 'web'), prefix: '/', index: ['index.html'] });
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/')) return reply.code(404).send({ error: 'not_found', message: 'Ruta no encontrada' });
    reply.code(404).type('text/plain').send('No encontrado');
  });
  return app;
}
