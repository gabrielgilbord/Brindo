# Roles y permisos

Generado desde `server/src/permissions.js` (única fuente de verdad) con `node scripts/gen-roles-doc.mjs`.

- Registro público: Cliente, Profesional, Empresa/organizador. Nadie puede registrarse como colaborador, administrador o superadministrador.
- Roles que el superadministrador puede asignar o retirar desde el panel: Cliente, Profesional, Empresa/organizador, Colaborador, Admin.
- **Superadministrador**: rol protegido. No se puede conceder, retirar ni modificar por ninguna petición HTTP (tampoco el propio superadmin). Solo se crea con `npm run bootstrap:superadmin` en el servidor.
- Un administrador no puede asignar roles, cambiar la configuración, bloquear a otro administrador ni al superadministrador, ni actuar sobre sí mismo.
- Un usuario puede tener varios roles; recibe la unión de permisos.
- Además del permiso de rol, cada ruta comprueba la **propiedad del recurso** (perfil propio, evento propio o de su empresa, participante de la conversación, parte de la reserva). Si no es suyo, el servidor responde 404 para no revelar que existe.
- El staff ve metadatos de conversaciones, nunca el contenido. El acceso de staff a documentos privados queda auditado.

| Permiso | Cliente | Profesional | Empresa/organizador | Colaborador | Admin | Superadmin |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| `admin:access` |  |  |  |  | ✓ | ✓ |
| `admin:activity` |  |  |  |  | ✓ | ✓ |
| `admin:catalog` |  |  |  |  | ✓ | ✓ |
| `admin:content` |  |  |  |  | ✓ | ✓ |
| `admin:marketplace:read` |  |  |  |  | ✓ | ✓ |
| `admin:promotions` |  |  |  |  | ✓ | ✓ |
| `admin:pros:review` |  |  |  |  | ✓ | ✓ |
| `admin:reports` |  |  |  |  | ✓ | ✓ |
| `admin:reviews:moderate` |  |  |  |  | ✓ | ✓ |
| `admin:stats` |  |  |  |  | ✓ | ✓ |
| `admin:tickets` |  |  |  |  | ✓ | ✓ |
| `admin:users:moderate` |  |  |  |  | ✓ | ✓ |
| `admin:users:read` |  |  |  |  | ✓ | ✓ |
| `bookings:request` | ✓ |  | ✓ |  |  |  |
| `bookings:respond` |  | ✓ |  |  |  |  |
| `collab:contacts` |  |  |  | ✓ |  |  |
| `collab:referrals` |  |  |  | ✓ |  |  |
| `events:own` | ✓ |  | ✓ |  |  |  |
| `favorites:own` | ✓ | ✓ | ✓ |  |  |  |
| `messages:own` | ✓ | ✓ | ✓ |  |  |  |
| `org:company` |  |  | ✓ |  |  |  |
| `org:members` |  |  | ✓ |  |  |  |
| `org:subscription` |  |  | ✓ |  |  |  |
| `pro:profile` |  | ✓ |  |  |  |  |
| `pro:requests` |  | ✓ |  |  |  |  |
| `pro:stats` |  | ✓ |  |  |  |  |
| `pro:subscription` |  | ✓ |  |  |  |  |
| `proposals:compare` | ✓ |  | ✓ |  |  |  |
| `proposals:create` |  | ✓ |  |  |  |  |
| `reports:create` | ✓ | ✓ | ✓ |  |  |  |
| `reviews:write` | ✓ |  | ✓ |  |  |  |
| `sa:access` |  |  |  |  |  | ✓ |
| `sa:admins` |  |  |  |  |  | ✓ |
| `sa:audit` |  |  |  |  |  | ✓ |
| `sa:finance` |  |  |  |  |  | ✓ |
| `sa:geo` |  |  |  |  |  | ✓ |
| `sa:plans` |  |  |  |  |  | ✓ |
| `sa:roles:assign` |  |  |  |  |  | ✓ |
| `sa:security` |  |  |  |  |  | ✓ |
| `sa:sessions` |  |  |  |  |  | ✓ |
| `sa:settings` |  |  |  |  |  | ✓ |
| `sa:users:create` |  |  |  |  |  | ✓ |
| `sa:users:edit` |  |  |  |  |  | ✓ |
| `support:own` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
