# Arquitectura

## Visión general

```
Navegador (web/, sin framework)  ──HTTPS──▶  Node.js 22 · Fastify 5  ──▶  PostgreSQL 15+
  index.html + CSS Verbena                    · API JSON /api/*            · 45 tablas + migraciones
  js/core.js (API, router, sesión)            · sesiones en BD             · integridad con FK, CHECK,
  js/v-*.js (vistas por rol)                  · permisos por rol y recurso   índices y UNIQUE
                                              · archivos: disco (driver local) / S3 (pendiente)
                                              · correo: SMTP (nodemailer) + cola mail_outbox
```

Es un monolito sencillo: una sola aplicación sirve la API y la web. Tiene poco mantenimiento, se despliega en cualquier host de Node y es fácil de respaldar, porque todo el estado está en PostgreSQL más la carpeta de subidas.

## Seguridad

| Medida | Implementación |
|---|---|
| Contraseñas | argon2id (19 MiB, 2 iteraciones; recomendación de OWASP). Política: 10 caracteres o más, con letras y números, que no sea común y que no contenga el correo |
| Sesiones | Token aleatorio de 256 bits en cookie `httpOnly`, `SameSite=Lax` y `Secure` en producción. En BD solo se guarda su SHA-256. Caducidad configurable, revocables desde «Mi cuenta» y por el superadmin |
| CSRF | Comprobación del origen (`Origin`/`Referer` = `APP_URL`) y token por sesión en la cabecera `X-CSRF-Token` en toda petición que modifica datos |
| Fuerza bruta | Bloqueo de la cuenta tras N fallos durante X minutos (configurable), límite por IP en 15 min, límite por IP y minuto en las rutas de acceso y global, y registro de todos los intentos |
| MFA | TOTP (RFC 6238) con el secreto cifrado con AES-256-GCM. Puede exigirse a todo el staff desde Configuración |
| Contraseña provisional | `must_change_password` bloquea toda la API salvo el cambio de contraseña |
| Autorización | Matriz de roles y permisos en `permissions.js` y comprobación de propiedad en cada ruta. Recursos ajenos devuelven 404 |
| Superadmin | No asignable por la API. Se crea solo con `bootstrap:superadmin`, leyendo variables de entorno |
| Cuentas de desarrollo | Con `NODE_ENV=production` se rechaza el login de cuentas `is_demo` o `@example.*`, el seed se niega a ejecutarse y `/api/dev/*` no existe |
| Inyección SQL | Todas las consultas son parametrizadas. Los filtros de texto escapan `%` y `_` |
| XSS | El frontend escapa todo el contenido (`U.esc`). CSP estricta: `script-src 'self'`, sin scripts inline, `frame-ancestors 'none'` |
| Validación | zod en todas las entradas, con mensajes por campo |
| Archivos | Se comprueba el tipo real por los primeros bytes (no por la extensión) y el tamaño. Documentos privados fuera de la carpeta pública, servidos con permiso y auditados |
| Cabeceras | helmet: CSP, HSTS en producción, `nosniff`, `Referrer-Policy` y `X-Frame-Options` |
| Auditoría | `admin_audit_logs` registra roles, configuración, bloqueos, moderación, accesos a documentos, exportaciones, borrados y restablecimientos |
| RGPD | Exportación JSON de los datos propios y borrado con anonimización (se conservan las reservas por obligación legal) |

## Modelo de datos

Todos los importes se guardan en céntimos. Cada tabla tiene claves foráneas, restricciones CHECK de estados e índices en las columnas de búsqueda.

**Geografía y catálogo**
- `islands` (7), `municipalities` (88).
- `categories`: dos niveles, 10 categorías y 37 subcategorías.

**Usuarios y acceso**
- `users`: estado, MFA, bloqueo, `referred_by_user_id` e `is_demo`.
- `user_roles`: uno o varios por usuario.
- `user_sessions`, `login_attempts`, `password_resets`.

**Empresas y colaboradores**
- `companies`: tipo, CIF/NIF y datos fiscales.
- `company_members` (colaboradores autorizados), `company_invites`.
- `organizer_profiles`.
- `collaborator_profiles` (código de invitación, comisión desactivada), `referral_contacts`.

**Profesionales**
- `professional_profiles`: estado de validación, fundador, destacado, prioridad y valoración calculada.
- `professional_categories`, `professional_travel` (islas y suplemento), `services`.
- `media`: fotos públicas, vídeos y documentos privados.
- `availability_blocks`: días ocupados o reservados.
- `profile_views_daily`.

**Marketplace**
- `events`: con empresa opcional; `event_requests` (un servicio por fila, con destinatario directo opcional); `request_declines`.
- `proposals` (subtotal, desplazamiento, IGIC, total, incluye/no incluye, condiciones, cancelación, señal, validez), `proposal_items`.
- `conversations`, `conversation_participants` (con `last_read_at`), `messages`.
- `favorites`.

**Reservas y economía**
- `bookings`: 7 estados; guardan la regla de comisión aplicada y la estimación, con `payment_status='not_enabled'`.
- `booking_history`.
- `payments`: preparada, sin escrituras mientras los pagos estén desactivados.
- `reviews`: una por reserva completada, moderadas.
- `plans`, `subscriptions`, `promotions`.

**Soporte y administración**
- `notifications`, `reports` (incidencias), `support_tickets`, `support_messages` (con notas internas).
- `admin_audit_logs`, `platform_settings` (ajustes editables), `content_pages` (textos legales y contenidos), `mail_outbox`.

## Estados de una reserva

```
pending ──(profesional acepta)──▶ accepted ──(cliente confirma)──▶ confirmed ──(tras la fecha)──▶ completed
   │  └─(profesional rechaza)──▶ rejected        │                      │  └──▶ disputed ◀──┘
   └──────────── cancelled ◀────────────────────┴──────────────────────┘        (resuelve el staff)
```

Al aceptar, el día queda bloqueado en el calendario del profesional, y al cancelar se libera. Cada transición guarda una fila en `booking_history` y avisa a la otra parte.

## Frontend

Es una SPA ligera sin framework que conserva la identidad Verbena aprobada: azul noche, crema, mandarina y limón, Archivo y el logo de la guirnalda.

- `core.js`: cliente de la API (CSRF y reintento), sesión, router con parámetros, modales y avisos.
- `ui.js`: formularios con errores por campo, tablas responsivas, listados paginados con filtros, confirmaciones con motivo y estados de carga y vacío.
- `v-public.js`: inicio, buscador y perfil. `v-auth.js`: acceso. `v-publish.js`: asistente de publicación. `v-panel.js`: paneles de cliente, organizador, colaborador y cuenta. `v-pro.js`: profesional. `v-admin.js`: admin y superadmin.
- El menú de cada panel depende del rol, pero **la protección real está en el servidor**: abrir por URL una sección ajena muestra «no disponible» y la API responde 403/404.
