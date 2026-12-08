import fs from 'node:fs';
import { MATRIX, ROLES, ASSIGNABLE_ROLES, PUBLIC_SIGNUP_ROLES } from '../server/src/permissions.js';
const all = [...new Set(Object.values(MATRIX).flat())].sort();
const name = { client: 'Cliente', professional: 'Profesional', organizer: 'Empresa/organizador', collaborator: 'Colaborador', admin: 'Admin', superadmin: 'Superadmin' };
let md = `# Roles y permisos\n\nGenerado desde \`server/src/permissions.js\` (única fuente de verdad) con \`node scripts/gen-roles-doc.mjs\`.\n\n` +
`- Registro público: ${PUBLIC_SIGNUP_ROLES.map(r => name[r]).join(', ')}. Nadie puede registrarse como colaborador, administrador o superadministrador.\n` +
`- Roles que el superadministrador puede asignar o retirar desde el panel: ${ASSIGNABLE_ROLES.map(r => name[r]).join(', ')}.\n` +
`- **Superadministrador**: rol protegido. No se puede conceder, retirar ni modificar por ninguna petición HTTP (tampoco el propio superadmin). Solo se crea con \`npm run bootstrap:superadmin\` en el servidor.\n` +
`- Un administrador no puede asignar roles, cambiar la configuración, bloquear a otro administrador ni al superadministrador, ni actuar sobre sí mismo.\n` +
`- Un usuario puede tener varios roles; recibe la unión de permisos.\n` +
`- Además del permiso de rol, cada ruta comprueba la **propiedad del recurso** (perfil propio, evento propio o de su empresa, participante de la conversación, parte de la reserva). Si no es suyo, el servidor responde 404 para no revelar que existe.\n` +
`- El staff ve metadatos de conversaciones, nunca el contenido. El acceso de staff a documentos privados queda auditado.\n\n` +
`| Permiso | ${ROLES.map(r => name[r]).join(' | ')} |\n|---|${ROLES.map(() => ':-:').join('|')}|\n` +
all.map(p => `| \`${p}\` | ${ROLES.map(r => MATRIX[r].includes(p) ? '✓' : '').join(' | ')} |`).join('\n') + '\n';
fs.writeFileSync('docs/ROLES.md', md); console.log('docs/ROLES.md generado');
