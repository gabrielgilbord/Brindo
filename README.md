# Brindo · Encuentra. Compara. Brinda.

Marketplace para encontrar, comparar y contratar profesionales de eventos. Mercado inicial: Gran Canaria.

Primera versión real: backend con base de datos, cuentas, 6 roles con permisos comprobados en servidor, marketplace completo (buscador, perfiles, eventos con varios servicios, propuestas, comparador, mensajería, favoritos, reservas sin cobro, opiniones verificadas), paneles por rol y panel de superadministración.

**Los pagos online no están activados.** Las reservas registran el acuerdo y calculan la comisión como estimación, pero no se cobra nada (ver [docs/PAGOS.md](docs/PAGOS.md)).

## Requisitos

- Node.js 20 o superior (probado con 22).
- PostgreSQL 15 o superior (probado con 16).

## Instalación en local

```bash
npm install
cp .env.example .env              # y ajusta DATABASE_URL
createdb brindo_dev               # o crea la base de datos con tu herramienta
npm run migrate                   # crea las tablas y carga islas, municipios, categorías, planes y borradores legales
npm run seed:dev                  # cuentas de prueba de los 6 roles + datos de demostración → ACCESOS-PRUEBA.md
npm run dev                       # http://localhost:3000
```

Las credenciales de prueba quedan en `ACCESOS-PRUEBA.md`. Ese archivo está excluido de Git y solo existe en desarrollo o staging.

En desarrollo, los correos (recuperación de contraseña, invitaciones) no se envían si no configuras SMTP. Se pueden leer en `http://localhost:3000/api/dev/outbox`, una ruta que no existe en producción.

## Pruebas

```bash
npm test            # 48 pruebas de API y permisos contra un PostgreSQL real (base brindo_test)
npm run test:e2e    # 14 pruebas de navegador con Playwright (base brindo_e2e, puerto 3100)
```

`npm test` necesita una base de datos `brindo_test` vacía (la limpia en cada ejecución). Puedes cambiarla con `TEST_DATABASE_URL`. Las pruebas e2e necesitan Playwright: `npm i -D playwright && npx playwright install chromium`.

## Estructura

```
server/
  src/            app.js (Fastify), auth.js (sesiones, CSRF), permissions.js (roles), routes/*.js (API)
  migrations/     SQL versionado (se aplica en orden)
  scripts/        seed-dev.js, bootstrap-superadmin.js
  test/           pruebas de API y permisos
web/              frontend sin framework (identidad Verbena): index.html, css/, js/
e2e/              pruebas de navegador y capturas
docs/             auditoría, arquitectura, API, roles, despliegue, mantenimiento, pagos, legal
scripts/          backup.sh, restore.sh, generadores de documentación
```

## Documentación

- [Auditoría inicial](docs/AUDITORIA.md)
- [Arquitectura y modelo de datos](docs/ARQUITECTURA.md)
- [Roles y permisos](docs/ROLES.md)
- [API](docs/API.md)
- [Despliegue, superadministrador de producción y backups](docs/DESPLIEGUE.md)
- [Mantenimiento](docs/MANTENIMIENTO.md)
- [Pagos (preparado, desactivado)](docs/PAGOS.md)
- [Textos legales: qué falta revisar](docs/LEGAL.md)

## Staging en Vercel

- `api/index.js` y `api/_lib/seed.mjs` son paquetes generados con `node server/vercel/build.mjs` a partir de `server/vercel/entry.js`. Regénéralos y súbelos tras cambiar el servidor.
- Variables necesarias en Vercel: las de `.env.example` más `APP_ROOT=/var/task`, `STAGING_BASIC_AUTH`, `UPLOAD_DIR=/tmp/uploads` y, para sembrar datos demo la primera vez, `SEED_ON_EMPTY=yes` + `DEV_SEED_PASSWORD`.
- Las fotos subidas en Vercel se guardan en `/tmp`: pueden desaparecer. Para producción hace falta almacenamiento externo.
