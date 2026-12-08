# API de Brindo

Generado con `node scripts/gen-api-doc.mjs`. Todas las rutas cuelgan de `/api`, aceptan y devuelven JSON (salvo subida de archivos, multipart).

**Autenticación**: cookie de sesión `brindo_sid` (httpOnly, SameSite=Lax, Secure en producción). **CSRF**: toda petición que modifica datos con sesión debe enviar la cabecera `X-CSRF-Token` (el valor llega en `/api/auth/me` y en el login) y venir del mismo origen que `APP_URL`.

**Errores**: `{ "error": "codigo", "message": "texto", "fields": { "campo": "motivo" } }` con 400 (validación), 401 (sin sesión), 403 (sin permiso, CSRF, contraseña provisional o MFA obligatoria), 404 (no existe o no es tuyo), 409 (duplicado), 429 (límite de peticiones o bloqueo).

**Permisos**: la columna «Acceso» indica la comprobación del servidor. Los permisos de cada rol están en [ROLES.md](ROLES.md). Además del permiso, cada ruta comprueba la propiedad del recurso.

## Autenticación, cuenta y RGPD

| Método | Ruta | Acceso |
|---|---|---|
| POST | `/api/auth/register` | público |
| POST | `/api/auth/login` | público |
| POST | `/api/auth/logout` | público |
| POST | `/api/auth/logout-all` | sesión |
| GET | `/api/auth/me` | público |
| POST | `/api/auth/password/forgot` | público |
| POST | `/api/auth/password/reset` | público |
| POST | `/api/auth/password/change` | sesión |
| POST | `/api/auth/mfa/setup` | sesión |
| POST | `/api/auth/mfa/enable` | sesión |
| POST | `/api/auth/mfa/disable` | sesión |
| GET | `/api/auth/sessions` | sesión |
| DELETE | `/api/auth/sessions/:id` | sesión |
| PATCH | `/api/me` | sesión |
| GET | `/api/me/export` | sesión |
| POST | `/api/me/delete` | sesión |

## Catálogo público

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/api/meta` | público |
| GET | `/api/professionals` | público |
| GET | `/api/professionals/:slug` | público |
| GET | `/api/professionals/:slug/availability` | público |
| GET | `/api/content/:slug` | público |

## Profesional

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/api/pro/profile` | pro:profile + dueño del perfil |
| PUT | `/api/pro/profile` | pro:profile + dueño del perfil |
| POST | `/api/pro/profile/submit` | pro:profile + dueño del perfil |
| PUT | `/api/pro/travel` | pro:profile + dueño del perfil |
| POST | `/api/pro/services` | pro:profile + dueño del perfil |
| PATCH | `/api/pro/services/:id` | pro:profile + dueño del perfil |
| DELETE | `/api/pro/services/:id` | pro:profile + dueño del perfil |
| GET | `/api/pro/availability` | pro:profile + dueño del perfil |
| POST | `/api/pro/availability/toggle` | pro:profile + dueño del perfil |
| POST | `/api/pro/media` | pro:profile + dueño del perfil |
| POST | `/api/pro/media/video` | pro:profile + dueño del perfil |
| DELETE | `/api/pro/media/:id` | pro:profile + dueño del perfil |
| GET | `/api/files/:id` | sesión |
| GET | `/api/pro/requests` | pro:profile + dueño del perfil |
| POST | `/api/pro/requests/:id/decline` | pro:profile + dueño del perfil |
| POST | `/api/pro/proposals` | pro:profile + dueño del perfil |
| GET | `/api/pro/proposals` | pro:profile + dueño del perfil |
| PATCH | `/api/pro/proposals/:id` | pro:profile + dueño del perfil |
| POST | `/api/pro/proposals/:id/withdraw` | pro:profile + dueño del perfil |
| GET | `/api/pro/stats` | pro:profile + dueño del perfil |
| GET | `/api/pro/subscription` | pro:profile + dueño del perfil |
| POST | `/api/pro/subscription/pro` | pro:profile + dueño del perfil |
| POST | `/api/pro/subscription/cancel` | pro:profile + dueño del perfil |
| GET | `/api/pro/commissions` | pro:profile + dueño del perfil |

## Eventos, comparador, reservas (cliente/organizador) y favoritos

| Método | Ruta | Acceso |
|---|---|---|
| POST | `/api/events` | events:own |
| GET | `/api/events` | events:own |
| GET | `/api/events/:id` | events:own + gestor del evento |
| PATCH | `/api/events/:id` | events:own + gestor del evento |
| POST | `/api/events/:id/cancel` | events:own + gestor del evento |
| POST | `/api/events/:id/requests` | events:own + gestor del evento |
| POST | `/api/requests/:id/close` | events:own + gestor del evento |
| GET | `/api/events/:id/proposals` | events:own + gestor del evento |
| POST | `/api/proposals/:id/shortlist` | events:own + gestor del evento |
| POST | `/api/proposals/:id/discard` | events:own + gestor del evento |
| POST | `/api/proposals/:id/book` | bookings:request |
| GET | `/api/favorites` | favorites:own |
| PUT | `/api/favorites/:profileId` | favorites:own |
| DELETE | `/api/favorites/:profileId` | favorites:own |

## Reservas y opiniones

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/api/bookings` | sesión |
| GET | `/api/bookings/:id` | parte de la reserva |
| POST | `/api/bookings/:id/:action` | bookings:respond |
| POST | `/api/bookings/:id/review` | reviews:write |
| POST | `/api/reviews/:id/reply` | pro:profile |
| GET | `/api/pro/reviews` | pro:profile |

## Mensajería

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/api/conversations` | sesión |
| POST | `/api/conversations` | messages:own |
| GET | `/api/conversations/:id/messages` | participante de la conversación |
| POST | `/api/conversations/:id/messages` | participante de la conversación |

## Avisos, soporte e incidencias

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/api/notifications` | sesión |
| POST | `/api/notifications/read-all` | sesión |
| POST | `/api/support/tickets` | support:own |
| GET | `/api/support/tickets` | support:own |
| GET | `/api/support/tickets/:id` | support:own |
| POST | `/api/support/tickets/:id/messages` | support:own |
| POST | `/api/reports` | reports:create |

## Empresa / organizador

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/api/org/company` | org:company + miembro de la empresa |
| PUT | `/api/org/company` | org:company + miembro de la empresa |
| GET | `/api/org/members` | org:company + miembro de la empresa |
| POST | `/api/org/members` | org:members |
| POST | `/api/org/invites/accept` | org:company |
| DELETE | `/api/org/members/:userId` | org:company + miembro de la empresa |
| DELETE | `/api/org/invites/:id` | org:company + miembro de la empresa |
| GET | `/api/org/summary` | org:company + miembro de la empresa |
| GET | `/api/org/subscription` | org:company + miembro de la empresa |
| POST | `/api/org/subscription/request` | org:subscription |

## Colaborador comercial

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/api/collab/summary` | collab:referrals |
| GET | `/api/collab/contacts` | collab:contacts |
| POST | `/api/collab/contacts` | collab:contacts |
| PATCH | `/api/collab/contacts/:id` | collab:contacts |
| DELETE | `/api/collab/contacts/:id` | collab:contacts |
| POST | `/api/collab/contacts/:id/invite` | collab:contacts |
| GET | `/api/collab/referrals` | collab:referrals |

## Administración

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/api/admin/overview` | admin:access |
| GET | `/api/admin/users` | admin:users:read |
| GET | `/api/admin/users/:id` | admin:users:read |
| POST | `/api/admin/users/:id/:action` | admin:users:moderate |
| GET | `/api/admin/professionals` | admin:pros:review |
| GET | `/api/admin/professionals/:id` | admin:pros:review |
| POST | `/api/admin/professionals/:id/:action` | admin:pros:review |
| GET | `/api/admin/categories` | admin:catalog |
| POST | `/api/admin/categories` | admin:catalog |
| PATCH | `/api/admin/categories/:id` | admin:catalog |
| GET | `/api/admin/services` | admin:catalog |
| POST | `/api/admin/services/:id/toggle` | admin:catalog |
| GET | `/api/admin/events` | admin:marketplace:read |
| GET | `/api/admin/requests` | admin:marketplace:read |
| GET | `/api/admin/proposals` | admin:marketplace:read |
| GET | `/api/admin/bookings` | admin:marketplace:read |
| POST | `/api/admin/bookings/:id/resolve` | admin:reports |
| GET | `/api/admin/conversations` | admin:marketplace:read |
| GET | `/api/admin/reviews` | admin:reviews:moderate |
| POST | `/api/admin/reviews/:id/:action` | admin:reviews:moderate |
| GET | `/api/admin/reports` | admin:reports |
| PATCH | `/api/admin/reports/:id` | admin:reports |
| GET | `/api/admin/tickets` | admin:tickets |
| GET | `/api/admin/tickets/:id` | admin:tickets |
| POST | `/api/admin/tickets/:id/messages` | admin:tickets |
| PATCH | `/api/admin/tickets/:id` | admin:tickets |
| GET | `/api/admin/content` | admin:content |
| GET | `/api/admin/content/:slug` | admin:content |
| PUT | `/api/admin/content/:slug` | admin:content |
| GET | `/api/admin/promotions` | admin:promotions |
| POST | `/api/admin/promotions/:id/toggle` | admin:promotions |
| GET | `/api/admin/activity` | admin:activity |

## Superadministración

| Método | Ruta | Acceso |
|---|---|---|
| POST | `/api/sa/users` | sa:users:create |
| PATCH | `/api/sa/users/:id` | sa:users:edit |
| POST | `/api/sa/users/:id/roles` | sa:roles:assign |
| POST | `/api/sa/users/:id/revoke-sessions` | sa:sessions |
| POST | `/api/sa/users/:id/force-password-change` | sa:users:edit |
| POST | `/api/sa/professionals/:id/feature` | sa:access |
| POST | `/api/sa/professionals/:id/founder` | sa:access |
| POST | `/api/sa/professionals/:id/priority` | sa:access |
| GET | `/api/sa/settings` | sa:settings |
| PUT | `/api/sa/settings/:key` | sa:settings |
| GET | `/api/sa/plans` | sa:plans |
| POST | `/api/sa/plans` | sa:plans |
| PATCH | `/api/sa/plans/:id` | sa:plans |
| POST | `/api/sa/promotions` | sa:plans |
| PATCH | `/api/sa/promotions/:id` | sa:plans |
| POST | `/api/sa/islands` | sa:geo |
| PATCH | `/api/sa/islands/:id` | sa:geo |
| POST | `/api/sa/municipalities` | sa:geo |
| PATCH | `/api/sa/municipalities/:id` | sa:geo |
| GET | `/api/sa/security/attempts` | sa:security |
| GET | `/api/sa/security/sessions` | sa:sessions |
| POST | `/api/sa/security/sessions/:id/revoke` | sa:sessions |
| GET | `/api/sa/security/staff` | sa:admins |
| GET | `/api/sa/audit` | sa:audit |
| GET | `/api/sa/emails` | sa:settings |
| GET | `/api/sa/finance` | sa:finance |
| GET | `/api/sa/analytics` | sa:finance |
| GET | `/api/sa/subscriptions` | sa:plans |
| POST | `/api/sa/subscriptions/:id/:action` | sa:plans |
| GET | `/api/sa/payments` | sa:finance |
| GET | `/api/sa/commissions` | sa:finance |
| GET | `/api/sa/collaborators` | sa:access |
| PATCH | `/api/sa/collaborators/:id` | sa:access |

## Webhooks de pagos (desactivado)

| Método | Ruta | Acceso |
|---|---|---|
| POST | `/api/webhooks/stripe` | firma Stripe verificada |

## Solo desarrollo

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/api/dev/outbox` | solo NODE_ENV≠production |

