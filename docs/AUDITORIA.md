# Auditoría inicial de Brindo (8 de diciembre de 2026)

## Qué había

| Aspecto | Estado encontrado |
|---|---|
| Estructura | `web/`: un único `index.html`, 2 hojas CSS (`brindo.css`, `views.css`) y 6 scripts (`core.js`, `data.js`, `art.js`, `logo.js`, `views-a.js`, `views-b.js`). Además, `supabase/schema.sql` (127 líneas, borrador nunca conectado). |
| Framework y dependencias | Ninguno. HTML, CSS y JavaScript sin dependencias ni proceso de build. |
| Frontend | SPA con rutas por hash (`#inicio`, `#buscar`, `#perfil-<id>`, `#publicar`, `#propuestas`, `#panel-cliente`, `#panel-pro`). Identidad Verbena aplicada: azul noche, crema, mandarina y limón, Archivo y logo de la guirnalda. |
| Backend | No existe. |
| Base de datos | No existe. Todo vive en `localStorage` del navegador (clave `brindo-demo-v3`). |
| Autenticación y sesiones | No existen. «Marta» (cliente) y «DJ Tabaiba» (profesional) son usuarios fijos del código. |
| Datos | 21 profesionales ficticios en `data.js`, más eventos, propuestas y mensajes de semilla. |
| Formularios | Búsqueda, publicación de evento en 6 pasos, propuesta, chat, reserva y servicios del profesional. Validan en el navegador y guardan en `localStorage`. |
| Paneles | Cliente (eventos, propuestas, favoritos, chat, reservas) y profesional (resumen, solicitudes, calendario, servicios, portfolio). No hay panel de organizador, colaborador, administrador ni superadministrador. |
| Seguridad | No aplica: no hay servidor. Cualquiera puede «ser» cualquier usuario cambiando el `localStorage`. Los textos se escapan al pintar (`U.esc`), sin XSS evidente. |
| Responsive | Correcto: probado a 1360 px y 390 px, sin desbordes, con modo oscuro. |
| Errores conocidos | Ninguno de JavaScript en las pruebas de flujo. Las estadísticas del panel profesional son inventadas, aunque rotuladas «de ejemplo». |

## Tabla de funcionalidades

Prioridad: P0 = imprescindible para pruebas comerciales; P1 = necesaria pronto; P2 = mejora.

| Funcionalidad | Estado actual | Qué falta | Qué se implementa | Prioridad |
|---|---|---|---|---|
| Registro e inicio de sesión | No existe | Todo | Registro de cliente, profesional, organizador y colaborador; login con cookie de sesión `httpOnly`; cierre de sesión | P0 |
| Recuperación de contraseña | No existe | Todo | Token de un solo uso con caducidad, enviado por correo (SMTP) o al buzón de desarrollo | P0 |
| Roles y permisos | No existe | Todo | 6 roles con permisos comprobados en servidor (por rol y por propiedad del recurso) | P0 |
| Superadministrador | No existe | Todo | Rol protegido, creado solo por comando de servidor. Panel con 24 secciones | P0 |
| Protección contra fuerza bruta | No aplica | Todo | Bloqueo por cuenta e IP, límite de peticiones y registro de intentos | P0 |
| MFA | No existe | Todo | TOTP (app autenticadora) para staff, configurable como obligatorio | P1 |
| Base de datos | `localStorage` | Todo | PostgreSQL con 45 tablas, claves foráneas, índices, restricciones y migraciones | P0 |
| Buscador | Funciona sobre datos fijos | Datos reales, paginación, municipio | API con filtros por categoría, subcategoría, isla, municipio, fecha libre, precio y texto; ordenación y paginación | P0 |
| Perfil profesional | Funciona sobre datos fijos | Edición real, fotos, validación | Perfil editable por su dueño, servicios, tarifas, zonas, disponibilidad, galería con subida de imágenes y estado de validación | P0 |
| Publicar evento | Funciona en local | Persistencia, varios servicios | Evento con varios servicios solicitados, guardado en BD; solicitudes enviadas a profesionales de la categoría e isla | P0 |
| Propuestas y comparador | Funciona en local | Persistencia, permisos | Propuestas con precio, IGIC, incluye/no incluye, desplazamiento, condiciones, cancelación y validez; comparador para el dueño del evento | P0 |
| Mensajería | Funciona en local | Persistencia, privacidad | Conversaciones reales, leído/no leído y notificaciones; solo los participantes acceden | P0 |
| Favoritos | Funciona en local | Persistencia | Favoritos por usuario en BD | P0 |
| Reservas | Simulada en local | Flujo real | Estados pendiente → aceptada o rechazada → confirmada → completada, más cancelada y en disputa. Calendario, historial y notificaciones. Sin cobro | P0 |
| Opiniones | Datos fijos | Todo | Solo con reserva completada, una por reserva, con moderación | P1 |
| Planes, suscripciones y fundadores | Texto en la web | Todo | Planes y condiciones de lanzamiento editables por el superadmin; suscripciones sin cobro hasta integrar pagos | P1 |
| Comisiones | Calculadora de la portada | Cálculo real | 7 % con tope de 120 € y exención de fundadores, calculado y guardado en cada reserva como estimación; nada se cobra | P1 |
| Pagos | No existe (correcto) | Integración | Tabla `payments` y adaptador Stripe Connect preparado y desactivado; webhook con verificación de firma | P2 |
| Empresa / organizador | No existe | Todo | Perfil de empresa con datos fiscales, varios eventos y colaboradores autorizados | P1 |
| Colaborador comercial | No existe | Todo | Contactos, invitaciones con código, referidos, estado de alta y estadísticas; comisiones desactivadas | P1 |
| Panel de administrador | No existe | Todo | Usuarios, profesionales pendientes, opiniones, incidencias, contenidos y actividad | P0 |
| Auditoría y registros | No existe | Todo | `admin_audit_logs` en cada acción sensible y `login_attempts` | P0 |
| Almacenamiento de archivos | No existe | Todo | Subida validada (tipo y tamaño) con adaptador local, preparado para S3 o Supabase Storage | P1 |
| Textos legales | Aviso «pendiente» | Borradores | 7 borradores editables desde la configuración, marcados como pendientes de revisión jurídica | P1 |
| RGPD: exportar y borrar datos | No existe | Todo | Exportación JSON de los datos propios y solicitud de baja con anonimización | P1 |
| Backups | No aplica | Todo | Script `pg_dump` y procedimiento de restauración documentado | P1 |
| Identidad visual | Aprobada | — | Se conserva tal cual: mismas hojas de estilo, logo y fotos | — |

## Decisiones

- **Se conserva** el frontend sin framework y su CSS, que funcionan bien y son ligeros. Se sustituye su capa de datos (`localStorage`) por llamadas a la API.
- **Backend:** Node.js 22 con Fastify 5 y PostgreSQL 16. Monolito sencillo: una sola aplicación sirve la API y la web, con poco mantenimiento y despliegue en cualquier host de Node más un Postgres gestionado (Supabase, Neon, RDS…).
- **Sin Supabase Auth ni RLS como capa principal.** Los permisos viven en el servidor, en un único módulo, y se prueban con tests contra un Postgres real. El borrador `supabase/schema.sql` queda superado por las migraciones nuevas.
