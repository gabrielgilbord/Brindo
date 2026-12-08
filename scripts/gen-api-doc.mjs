// Genera docs/API.md a partir de las rutas declaradas en server/src/routes/*.js
import fs from 'node:fs';
const groups = [['auth', 'Autenticación, cuenta y RGPD'], ['public', 'Catálogo público'], ['pro', 'Profesional'], ['events', 'Eventos, comparador, reservas (cliente/organizador) y favoritos'], ['bookings', 'Reservas y opiniones'],
  ['messages', 'Mensajería'], ['misc', 'Avisos, soporte e incidencias'], ['org', 'Empresa / organizador'], ['collab', 'Colaborador comercial'], ['admin', 'Administración'], ['superadmin', 'Superadministración'], ['webhooks', 'Webhooks de pagos (desactivado)'], ['dev', 'Solo desarrollo']];
let out = `# API de Brindo\n\nGenerado con \`node scripts/gen-api-doc.mjs\`. Todas las rutas cuelgan de \`/api\`, aceptan y devuelven JSON (salvo subida de archivos, multipart).\n\n` +
  `**Autenticación**: cookie de sesión \`brindo_sid\` (httpOnly, SameSite=Lax, Secure en producción). **CSRF**: toda petición que modifica datos con sesión debe enviar la cabecera \`X-CSRF-Token\` (el valor llega en \`/api/auth/me\` y en el login) y venir del mismo origen que \`APP_URL\`.\n\n` +
  `**Errores**: \`{ "error": "codigo", "message": "texto", "fields": { "campo": "motivo" } }\` con 400 (validación), 401 (sin sesión), 403 (sin permiso, CSRF, contraseña provisional o MFA obligatoria), 404 (no existe o no es tuyo), 409 (duplicado), 429 (límite de peticiones o bloqueo).\n\n` +
  `**Permisos**: la columna «Acceso» indica la comprobación del servidor. Los permisos de cada rol están en [ROLES.md](ROLES.md). Además del permiso, cada ruta comprueba la propiedad del recurso.\n\n`;
for (const [f, title] of groups) {
  const src = fs.readFileSync(`server/src/routes/${f}.js`, 'utf8');
  const re = /app\.(get|post|put|patch|delete)\('([^']+)'/g; const hits = [...src.matchAll(re)];
  out += `## ${title}\n\n| Método | Ruta | Acceso |\n|---|---|---|\n`;
  hits.forEach((m, i) => {
    const body = src.slice(m.index, hits[i + 1]?.index ?? src.length);
    const perm = body.match(/needPerm\(req, ([^)]+)\)/)?.[1]?.replaceAll("'", '') || (/myProfile\(req\)/.test(body) ? 'pro:profile + dueño del perfil' : /eventForManager|proposalForManager/.test(body) ? 'events:own + gestor del evento' : /loadBooking/.test(body) ? 'parte de la reserva' : /participant\(req\)/.test(body) ? 'participante de la conversación' : /myCompany/.test(body) ? 'org:company + miembro de la empresa' : /needAuth\(req\)/.test(body) ? 'sesión' : f === 'webhooks' ? 'firma Stripe verificada' : f === 'dev' ? 'solo NODE_ENV≠production' : 'público');
    out += `| ${m[1].toUpperCase()} | \`${m[2]}\` | ${perm} |\n`;
  });
  out += '\n';
}
fs.writeFileSync('docs/API.md', out);
console.log('docs/API.md generado');
