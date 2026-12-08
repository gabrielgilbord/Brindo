# Resultado de las pruebas

Ejecutadas el 2026-12-08 en local: Node v22.23.5, PostgreSQL 16, Chromium (Playwright).

## Pruebas de API y permisos (`npm test`)

```
✔ registro de cliente crea sesión y rol (431.625311ms)
✔ nadie puede registrarse como administrador o superadministrador (4.361225ms)
✔ política de contraseñas y correo duplicado (2.667116ms)
✔ login: error genérico, bloqueo tras intentos fallidos y registro de intentos (91.729352ms)
✔ CSRF: sin token o desde otro origen se rechaza (20.071134ms)
✔ cierre de sesión invalida la cookie en el servidor (16.732973ms)
✔ recuperación de contraseña: enlace de un solo uso que revoca sesiones (54.44182ms)
✔ contraseña provisional obliga a cambiarla antes de usar la plataforma (48.683226ms)
✔ TOTP: vector de la RFC 6238 y MFA en el inicio de sesión (73.079711ms)
✔ MFA obligatoria para staff cuando el ajuste está activo (49.109728ms)
✔ sesiones propias: listar y revocar otra sesión (38.36964ms)
✔ cuenta bloqueada no puede entrar (19.707357ms)
✔ cada rol solo entra en su panel (comprobado en servidor) (490.345938ms)
✔ un profesional no puede editar el perfil ni los servicios de otro (21.446285ms)
✔ cambiar el id en la URL no da acceso a datos de otros usuarios (21.124337ms)
✔ el administrador no puede convertirse en superadministrador ni asignar roles (11.307827ms)
✔ ni siquiera el superadministrador puede conceder el rol superadmin por la API (7.500822ms)
✔ el superadministrador gestiona los roles autorizados y queda auditado (17.386417ms)
✔ crear usuario desde superadmin envía un enlace de activación, no una contraseña (18.986464ms)
✔ el colaborador no ve conversaciones, mensajes ni datos de clientes (5.846039ms)
✔ el staff ve metadatos de conversaciones pero nunca su contenido (3.012714ms)
✔ las credenciales de desarrollo no funcionan en producción (358.485938ms)
✔ staging protegido: STAGING_BASIC_AUTH exige credenciales en todo el sitio (287.738126ms)
✔ perfil profesional: edición, validación, fotos y envío a revisión (541.533635ms)
✔ administración aprueba o rechaza perfiles con motivo y queda auditado (19.979078ms)
✔ buscador: categoría, subcategoría, isla, municipio, fecha, precio, texto, orden y paginación (45.486688ms)
✔ publicar evento con varios servicios: solo lo ven los profesionales que encajan (24.11137ms)
✔ propuesta con IGIC, servicios incluidos y no incluidos, validez y cancelación (16.792675ms)
✔ comparador: solo el dueño del evento; preseleccionar y descartar (19.726427ms)
✔ mensajería: conversación persistente, leído/no leído y privacidad (55.466135ms)
✔ favoritos: guardar y quitar (13.013563ms)
✔ reserva sin cobro: solicitar, aceptar, calendario, confirmar, historial y comisión estimada (41.632766ms)
✔ opiniones verificadas: solo tras contratación completada, una vez, con moderación (28.014558ms)
✔ disputa y resolución por administración (14.294995ms)
✔ superadmin: comisión configurable con tope, exención de fundadores y pagos que no se pueden activar (11.007625ms)
✔ superadmin: fundadores con límite, destacados y planes editables sin tocar código (27.873518ms)
✔ organizador: empresa, colaboradores autorizados y eventos compartidos (39.400807ms)
✔ colaborador comercial: contactos, invitación y referidos atribuidos (49.108732ms)
✔ RGPD: exportar mis datos y borrar la cuenta (anonimización) (52.81177ms)
✔ soporte e incidencias: el usuario abre, el admin responde y el usuario lo ve (29.333312ms)
✔ analítica del superadmin distingue datos reales y de demostración (9.347273ms)
✔ seed: 21 profesionales ficticios, 6 cuentas de prueba y todo marcado como demo (936.878719ms)
✔ panel del cliente (30.72685ms)
✔ panel del profesional (33.28275ms)
✔ panel del organizador (18.526891ms)
✔ panel del colaborador (12.344931ms)
✔ panel de administración (57.029848ms)
✔ panel de superadministración (24 secciones) (57.414636ms)
ℹ tests 48
ℹ suites 0
ℹ pass 48
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 5244.300572
```

## Pruebas de navegador (`npm run test:e2e`)

```
   cliente: 8 secciones sin errores
✔ Acceso y todas las secciones del panel: cliente
   profesional: 14 secciones sin errores
✔ Acceso y todas las secciones del panel: profesional
   organizador: 12 secciones sin errores
✔ Acceso y todas las secciones del panel: organizador
   colaborador: 6 secciones sin errores
✔ Acceso y todas las secciones del panel: colaborador
   admin: 17 secciones sin errores
✔ Acceso y todas las secciones del panel: admin
   superadmin: 27 secciones sin errores
✔ Acceso y todas las secciones del panel: superadmin
✔ Sin sesión, el panel redirige a Entrar
✔ Un cliente no puede abrir secciones de otros roles desde la URL
✔ Flujo completo: publicar evento → propuesta → comparar → reservar → aceptar → confirmar → mensaje
✔ Registro público de profesional y envío a revisión incompleto avisa de lo que falta
✔ Superadmin cambia la comisión desde Configuración y queda en auditoría
✔ Admin no ve Configuración ni Auditoría (ni en el menú ni por URL)
✔ Responsive (390 px): sin desbordamiento horizontal en páginas públicas y paneles
✔ Capturas de páginas públicas (escritorio)
14 correctas, 0 fallidas
```

Capturas generadas por las pruebas e2e en `e2e/capturas/`.
