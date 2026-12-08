# Mantenimiento

## Rutina

| Frecuencia | Tarea |
|---|---|
| Diaria | Revisar en el panel: perfiles pendientes, incidencias, tickets, opiniones por moderar y disputas (Resumen del superadmin) |
| Diaria | Copia lógica de la BD y de las subidas (`scripts/backup.sh`) |
| Semanal | Seguridad › Intentos de acceso: picos de fallos o IP repetidas. Auditoría: cambios de roles o de configuración no esperados |
| Semanal | Configuración › Correos enviados: correos con estado «Error» (SMTP) |
| Mensual | `npm outdated` y `npm audit`; actualizar dependencias con parches de seguridad y ejecutar `npm test` y `npm run test:e2e` antes de desplegar |
| Mensual | Revisar las sesiones activas del staff y que todo el equipo tenga MFA |
| Trimestral | Probar una restauración completa en una base de pruebas |

## Cambios en la base de datos

- Nunca se edita una migración ya aplicada. Se crea `server/migrations/NNN_descripcion.sql` con el siguiente número.
- Se aplican al arrancar (o con `npm run migrate`), cada una dentro de una transacción. Si falla, no se aplica nada de ese archivo.
- Antes de una migración en producción, haz una copia de seguridad.

## Ajustes sin tocar código (panel de superadmin › Configuración)

Tarifas y tope de comisión, condiciones de fundadores, funciones activas (registro, reservas, opiniones, mensajería), aprobación automática de perfiles, límites de publicación, política de sesión y bloqueo, MFA obligatoria, avisos por correo, colaboradores, islas y municipios. Los planes y precios se cambian en Suscripciones; las categorías, en Categorías; los textos legales, en Contenidos. Todo queda en la auditoría.

## Datos de demostración

Las cuentas y registros del seed tienen `is_demo=true`. La analítica y las finanzas del superadmin los excluyen por defecto (con un botón para incluirlos). Para empezar con datos reales en una base que tuvo demo: `npm run seed:dev -- --reset` los recrea; para quitarlos sin recrearlos, borra los usuarios demo (`delete from users where is_demo` en el orden de `wipeDemo()` de `seed-dev.js`).

## Registros

La app escribe JSON por la salida estándar (pino) y oculta las cookies y el token CSRF. Conecta la salida del proveedor a tu sistema de logs. Los errores 500 se registran con traza; el usuario solo ve un mensaje genérico.

## Incidentes de seguridad

1. Superadmin › Seguridad › Sesiones activas: revoca las sesiones sospechosas, o desde Usuarios › Ver › Cerrar sesiones.
2. Bloquea la cuenta afectada (queda auditado) y envíale un enlace de restablecimiento.
3. Si se ha filtrado `APP_SECRET`, cámbialo: los secretos MFA cifrados dejarán de valer y los usuarios tendrán que volver a configurar la MFA.
4. Consulta Auditoría e Intentos de acceso para delimitar el alcance. Si hay datos personales afectados, valora la notificación a la AEPD (72 h, art. 33 RGPD).
