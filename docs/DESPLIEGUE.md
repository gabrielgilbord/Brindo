# Despliegue

> Estado: **no está desplegado**. Todo se ha probado en local (Node 22 y PostgreSQL 16) con pruebas automáticas de API y de navegador. Antes de abrirlo al público hay que completar los pasos marcados como obligatorios.

## Qué necesita

1. **Un servidor Node.js 20+ con proceso persistente.** Opciones: Render, Railway o Fly.io con volumen, o un VPS con systemd/PM2 detrás de Nginx.
   - Vercel y otros entornos *serverless* no encajan sin cambios: la carpeta de subidas es local y la app es un servidor de larga duración.
2. **PostgreSQL 15+ gestionado** (Supabase, Neon, Railway, RDS…) con copias automáticas.
3. **Disco persistente para `UPLOAD_DIR`**, o añadir un driver S3 en `server/src/storage.js` (Supabase Storage, Cloudflare R2, S3).
4. **SMTP** para correos (Brevo, Amazon SES, Postmark, Mailgun…). Sin SMTP no llegan los enlaces de recuperación de contraseña.
5. **Dominio con HTTPS.**

## Paso a paso (producción)

1. Crea la base de datos y apunta `DATABASE_URL` a ella (con `DATABASE_SSL=true` si el proveedor lo exige).
2. Define las variables de entorno (lista completa en `.env.example`):
   - `NODE_ENV=production` (obligatorio).
   - `APP_URL=https://tu-dominio.es`: exacta, sin barra final; se usa para CSRF y para los enlaces de correo.
   - `APP_SECRET`: 48 bytes aleatorios (`node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`).
   - `TRUST_PROXY=true` si hay balanceador o proxy delante.
   - `SMTP_*` y `MAIL_FROM`.
   - `UPLOAD_DIR`, apuntando al disco persistente.
   - **No** definas `DEV_SEED_PASSWORD` ni `STAGING_BASIC_AUTH`.
3. Arranque: `npm ci --omit=dev && npm start`. Las migraciones se aplican solas al arrancar; con `AUTO_MIGRATE=false` se aplican a mano con `npm run migrate`.
4. Comprueba `GET /api/health` → `{"ok":true,"env":"production"}`.
5. **Crea el superadministrador** (ver abajo).
6. Entra con él, cambia la contraseña provisional y activa la verificación en dos pasos (Mi cuenta).
7. En Configuración › Seguridad, activa «MFA obligatoria para administración».
8. Revisa Configuración › Plataforma, Tarifas, Lanzamiento y Correos.
9. Programa las copias de seguridad (ver abajo).
10. Haz revisar los textos legales ([LEGAL.md](LEGAL.md)) y publícalos desde Contenidos.

**Nunca ejecutes `npm run seed:dev` en producción.** El script se niega con `NODE_ENV=production` y, aunque se ejecutara, las cuentas `@example.com` y las marcadas como demo no pueden iniciar sesión en producción.

## Crear el superadministrador de producción (proceso seguro)

Se ejecuta **en el servidor**, una sola vez, leyendo las credenciales de variables de entorno (nunca como argumentos, que quedarían en el historial):

```bash
SUPERADMIN_EMAIL=persona@tudominio.es SUPERADMIN_NAME="Nombre Apellido" npm run bootstrap:superadmin
```

- Si no defines `SUPERADMIN_PASSWORD`, genera una contraseña aleatoria y la muestra **una sola vez**.
- La cuenta queda con `must_change_password`: en el primer acceso es obligatorio cambiarla.
- Si ya existe un superadministrador, el comando se niega. Para crear otro hace falta `--additional`, y queda en la auditoría.
- No admite correos `@example.*` en producción.
- Ningún endpoint HTTP puede conceder o retirar este rol.

En plataformas sin consola (o con consola efímera), ejecútalo como «one-off job» o tarea manual con esas variables y bórralas después.

## Crear usuarios

- **Clientes, profesionales y organizadores:** se registran solos en `/#registro`.
- **Colaboradores y administradores:** el superadministrador los crea en Usuarios › Crear usuario (o Colaboradores › Dar de alta). La persona recibe un correo con un enlace (72 h, un solo uso) para elegir su contraseña. El panel nunca ve ni fija contraseñas.
- **Cambiar roles:** Usuarios › Ver › Roles. Cada cambio pide confirmación y queda auditado. Al dar o quitar el rol de admin se cierran sus sesiones.

## Staging

- Base de datos separada y `NODE_ENV=development` o `staging` (cualquier valor distinto de `production`).
- Protégelo con `STAGING_BASIC_AUTH="usuario:contraseña"`: pide credenciales HTTP en todo el sitio.
- Para cargar las cuentas de prueba en una BD remota de staging: `SEED_STAGING_CONFIRM=yes npm run seed:dev`. Las credenciales quedan en `ACCESOS-PRUEBA.md` en la máquina donde se ejecuta.

## Copias de seguridad y restauración

- **Base de datos**: activa los backups automáticos del proveedor (punto en el tiempo si lo ofrece) y además una copia lógica diaria:
  ```bash
  DATABASE_URL=... UPLOAD_DIR=/datos/uploads ./scripts/backup.sh /datos/backups   # cron diario, conserva 14 días
  ```
  Guarda las copias fuera del servidor (otro proveedor o un bucket).
- **Restaurar** sobre una base vacía: `DATABASE_URL=... ./scripts/restore.sh /datos/backups/brindo-AAAAMMDD-HHMMSS.dump`, y después descomprime `uploads-*.tar.gz` en `UPLOAD_DIR`.
- **Prueba la restauración** al menos una vez al trimestre en una base de pruebas.

## Comprobación tras desplegar

- `/api/health` responde con `env: production`.
- `/api/dev/outbox` devuelve 404.
- Iniciar sesión con una cuenta `@example.com` falla.
- Las cabeceras incluyen `strict-transport-security` y `content-security-policy`.
- La recuperación de contraseña envía el correo de verdad (SMTP).
