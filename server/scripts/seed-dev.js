// Datos de DESARROLLO / STAGING: cuentas de prueba de los 6 roles y datos de demostración marcados is_demo.
// Uso:  npm run seed:dev            (falla si ya hay datos demo)
//       npm run seed:dev -- --reset (borra los datos demo y los vuelve a crear)
// Contraseñas: DEV_SEED_PASSWORD si está definida; si no, se generan aleatorias. Se escriben en ACCESOS-PRUEBA.md (excluido de Git).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { config, ROOT } from '../src/config.js';
import { pool, one, all, q, tx } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { hashPassword, passwordProblem } from '../src/security.js';
import { computeCommission } from '../src/commission.js';
import { getSettings } from '../src/settings.js';
import { proposalTotals } from '../src/routes/pro.js';

if (config.isProd) { console.error('seed-dev se niega a ejecutarse con NODE_ENV=production.'); process.exit(1); }
const host = new URL(config.databaseUrl).hostname;
if (!['localhost', '127.0.0.1', '::1'].includes(host) && process.env.SEED_STAGING_CONFIRM !== 'yes') {
  console.error(`La base de datos (${host}) no es local. Para un staging protegido ejecuta con SEED_STAGING_CONFIRM=yes.`); process.exit(1);
}

function genPassword() {
  const p = 'Br-' + crypto.randomBytes(9).toString('base64url').replace(/[-_]/g, 'x') + '-' + crypto.randomInt(10, 99);
  return passwordProblem(p) ? genPassword() : p;
}
const shared = process.env.DEV_SEED_PASSWORD || null;
if (shared && passwordProblem(shared)) { console.error('DEV_SEED_PASSWORD no cumple la política: ' + passwordProblem(shared)); process.exit(1); }

const ACCOUNTS = [
  { key: 'client', email: 'cliente@example.com', name: 'Marta Demo Ruiz', roles: ['client'], panel: 'Mi panel (cliente)', route: '#panel' },
  { key: 'pro', email: 'profesional@example.com', name: 'Nacho Demo (DJ Tabaiba)', roles: ['professional'], panel: 'Panel profesional', route: '#panel' },
  { key: 'org', email: 'organizador@example.com', name: 'Carmen Demo Santana', roles: ['organizer'], panel: 'Panel de empresa / organizador', route: '#panel', type: 'company' },
  { key: 'collab', email: 'colaborador@example.com', name: 'Yeray Demo Suárez', roles: ['collaborator'], panel: 'Panel de colaborador', route: '#panel' },
  { key: 'admin', email: 'admin@example.com', name: 'Laura Demo Admin', roles: ['admin'], panel: 'Panel de administración', route: '#panel' },
  { key: 'sa', email: 'superadmin@example.com', name: 'Superadmin Desarrollo', roles: ['superadmin'], panel: 'Panel de superadministración', route: '#panel' },
];

// Catálogo ficticio heredado de la demo (web/js/data.js del proyecto anterior)
const SUBMAP = {
  'DJ': ['djs-musica-dj'], 'Orquesta de verbena': ['grupos-orquestas-orquesta-de-verbena'], 'Grupo de versiones': ['grupos-orquestas-grupo-de-versiones'],
  'Música para ceremonias': ['djs-musica-musica-para-ceremonias'], 'Grupo canario': ['grupos-orquestas-musica-canaria-y-folclore'], 'Tributo a los 80': ['grupos-orquestas-grupo-de-versiones'],
  'Mago': ['animacion-espectaculos-magia'], 'Animación infantil': ['animacion-espectaculos-animacion-infantil'], 'Fotografía de bodas y eventos': ['fotografia-video-fotografia'],
  'Fotomatón': ['fotografia-video-fotomaton'], 'Vídeo de eventos': ['fotografia-video-video'], 'Catering': ['catering-catering-completo'], 'Food truck': ['catering-food-truck'],
  'Barra móvil': ['catering-barra-libre-y-cocteleria'], 'Floristería': ['decoracion-floristeria'], 'Decoración y mobiliario': ['decoracion-decoracion-de-eventos', 'alquiler-material-mobiliario'],
  'Sonido, luces y escenarios': ['sonido-iluminacion-equipos-de-sonido', 'sonido-iluminacion-iluminacion', 'escenarios-produccion-escenarios'],
  'Castillos hinchables': ['animacion-espectaculos-castillos-hinchables'], 'Carpas y mobiliario': ['alquiler-material-carpas', 'alquiler-material-mobiliario'],
  'Wedding planner': ['otros-servicios-organizacion-y-wedding-planner'], 'Azafatas, camareros y montaje': ['otros-servicios-personal-y-azafatas'],
};
const PH = { 'dj-tabaiba': ['dj', 'luces', 'escenario'], 'orquesta-alisio-mayor': ['banda', 'metales', 'hombros'], mareaviva: ['concierto', 'escenario'], 'duo-salitre': ['trompeta', 'boda'],
  'timple-y-son': ['hombros', 'banda'], 'ochentera-show': ['metales', 'concierto'], 'mago-tirma': ['cartas', 'confeti'], 'chiribita-animacion': ['confeti', 'globos'],
  'luz-de-bruma': ['camara', 'boda'], 'flash-co-fotomaton': ['fotografo', 'brindis'], 'faro-films': ['boda', 'camara'], 'alacena-canaria': ['chef', 'buffet'],
  'brasa-rodante': ['foodtruck', 'buffet'], 'coctel-club': ['brindis', 'cocktail'], 'floristeria-brote': ['mesa', 'boda'], 'ambienta-decor': ['decorcumple', 'mesa'],
  sonoluz: ['escenario', 'humo'], 'hinchables-saltarin': ['globos', 'confeti'], 'carpas-cumbre': ['luces', 'mesa'], 'irene-sol-planner': ['cocktail', 'boda'], 'staff-atlantico': ['conferencia', 'buffet'] };

const euros = s => Math.round(parseFloat(String(s).replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '')) * 100) || null;
const unitOf = s => /persona/.test(s) ? 'persona' : /hora/.test(s) ? 'hora' : 'evento';

async function loadCatalog() {
  const file = path.join(ROOT, 'server', 'scripts', 'demo-catalog.js');
  const ctx = { window: {} }; ctx.window.window = ctx.window; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(file, 'utf8').replace('window.BR = window.BR || {};', 'var BR = window.BR = window.BR || {};'), ctx);
  return ctx.window.BR.PROS;
}

async function wipeDemo() {
  const ids = (await all('select id from users where is_demo')).map(r => r.id);
  if (!ids.length) return;
  await tx(async db => {
    await db.q(`delete from reviews where author_user_id = any($1) or profile_id in (select id from professional_profiles where user_id = any($1))`, [ids]);
    await db.q(`delete from bookings where client_user_id = any($1) or profile_id in (select id from professional_profiles where user_id = any($1))`, [ids]);
    await db.q(`delete from events where owner_user_id = any($1)`, [ids]);
    await db.q(`delete from companies where owner_user_id = any($1)`, [ids]);
    await db.q(`delete from admin_audit_logs where actor_user_id = any($1)`, [ids]);
    await db.q(`delete from users where id = any($1)`, [ids]);
  });
  console.log(`Borrados ${ids.length} usuarios demo y sus datos.`);
}

async function main() {
  await migrate({ log: m => console.log(m) });
  const exists = (await one('select count(*)::int n from users where is_demo')).n;
  if (exists && !process.argv.includes('--reset')) { console.error('Ya hay datos de demostración. Usa --reset para recrearlos.'); process.exit(1); }
  if (exists) await wipeDemo();
  if (await one(`select 1 from user_roles where role='superadmin'`) && !process.argv.includes('--reset')) console.log('Aviso: ya existe un superadministrador; se crea igualmente la cuenta de desarrollo.');

  const cat = Object.fromEntries((await all('select id, slug from categories')).map(c => [c.slug, c.id]));
  const isl = Object.fromEntries((await all('select id, name from islands')).map(i => [i.name, i.id]));
  const muni = Object.fromEntries((await all('select id, name from municipalities')).map(m => [m.name, m.id]));
  const GC = isl['Gran Canaria'];
  const creds = [];
  const U = {};

  for (const a of ACCOUNTS) {
    const pw = shared || genPassword();
    const u = await one(`insert into users(email, password_hash, full_name, account_type, island_id, is_demo, email_verified_at) values ($1,$2,$3,$4,$5,true,now()) returning id`,
      [a.email, await hashPassword(pw), a.name, a.type || 'person', GC]);
    for (const r of a.roles) await q('insert into user_roles(user_id, role) values ($1,$2)', [u.id, r]);
    U[a.key] = u.id; creds.push({ ...a, password: pw });
  }

  // Profesionales ficticios
  const pros = await loadCatalog();
  const P = {};
  let founderN = 0;
  for (const d of pros) {
    const userId = d.id === 'dj-tabaiba' ? U.pro : (await one(`insert into users(email, password_hash, full_name, island_id, is_demo) values ($1,$2,$3,$4,true) returning id`,
      [`demo+${d.id}@example.com`, await hashPassword(genPassword()), d.n, GC])).id;
    if (d.id !== 'dj-tabaiba') await q(`insert into user_roles(user_id, role) values ($1,'professional')`, [userId]);
    const cats = (SUBMAP[d.sub] || []).map(s => cat[s]).filter(Boolean);
    const status = d.id === 'faro-films' ? 'pending' : 'approved';
    const founder = ['dj-tabaiba', 'orquesta-alisio-mayor', 'timple-y-son'].includes(d.id);
    const p = await one(`insert into professional_profiles(user_id, slug, business_name, headline, description, category_id, island_id, municipality_id, base_price_cents, price_unit,
        invoices_igic, contact_email, contact_phone, response_hours, status, founder, founder_number, founder_since, featured, is_demo, reviewed_at)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,true, case when $15='approved' then now() end) returning id`,
      [userId, d.id, d.n, d.sub, d.about, cats[0] || null, GC, muni[d.city] || null, Math.round(d.from * 100), unitOf(d.u), (d.f || []).includes('Factura con IGIC'),
        `demo+${d.id}@example.com`, '600 000 000', 2, status, founder, founder ? ++founderN : null, founder ? new Date() : null, founder]);
    for (const c of cats) await q('insert into professional_categories(profile_id, category_id) values ($1,$2)', [p.id, c]);
    for (const name of d.isl) if (isl[name]) await q('insert into professional_travel(profile_id, island_id, fee_cents) values ($1,$2,$3)', [p.id, isl[name], Math.round((d.supl || 0) * 100)]);
    for (const [i, s] of d.sv.entries()) await q('insert into services(profile_id, name, description, price_cents, price_unit, sort) values ($1,$2,$3,$4,$5,$6)', [p.id, s.name, s.desc, euros(s.price), unitOf(s.price), i]);
    for (const [i, ph] of (PH[d.id] || ['luces']).entries()) await q(`insert into media(owner_user_id, profile_id, kind, url, title, is_stock, sort) values ($1,$2,'image',$3,$4,true,$5)`,
      [userId, p.id, `/img/${ph}-m.jpg`, 'Foto ilustrativa de stock (Unsplash)', i]);
    const free = await one(`select id from plans where code=$1`, [founder ? 'pro' : 'pro_free']);
    const ends = new Date(); ends.setMonth(ends.getMonth() + 12);
    await q('insert into subscriptions(user_id, plan_id, status, source, ends_at) values ($1,$2,$3,$4,$5)', [userId, free.id, founder ? 'founder_free' : 'active', founder ? 'founder' : 'self', founder ? ends : null]);
    P[d.id] = { id: p.id, user_id: userId, name: d.n };
  }
  // Días ocupados de ejemplo
  for (const [slug, days] of Object.entries({ 'dj-tabaiba': ['2027-05-22', '2027-06-05'], 'orquesta-alisio-mayor': ['2027-06-19'] }))
    for (const day of days) await q(`insert into availability_blocks(profile_id, day, kind) values ($1,$2,'blocked')`, [P[slug].id, day]);

  // Empresa del organizador
  const company = await one(`insert into companies(owner_user_id, kind, legal_name, trade_name, tax_id, island_id, municipality_id, email)
    values ($1,'comision_fiestas','Comisión de Fiestas de San Juan (DEMO)','Fiestas San Juan Telde (demo)','G00000000',$2,$3,'organizador@example.com') returning id`, [U.org, GC, muni['Telde']]);
  await q(`insert into company_members(company_id, user_id, member_role) values ($1,$2,'owner')`, [company.id, U.org]);
  await q('insert into organizer_profiles(user_id, company_id, position) values ($1,$2,$3)', [U.org, company.id, 'Presidenta de la comisión']);

  // Colaborador comercial
  await q(`insert into collaborator_profiles(user_id, referral_code, zone) values ($1,'BRDEMO1','Norte de Gran Canaria')`, [U.collab]);
  await q('update users set referred_by_user_id=$1 where id = any($2)', [U.collab, [P['timple-y-son'].user_id, P['mago-tirma'].user_id, P['faro-films'].user_id]]);
  for (const c of [['Rosa (Batucada Arucas)', 'Batucada Arucas', 'grupos-orquestas', 'invited'], ['Pedro (Carpas del Norte)', 'Carpas del Norte', 'alquiler-material', 'contacted'], ['Mago Tirma', 'Mago Tirma', 'animacion-espectaculos', 'registered']])
    await q(`insert into referral_contacts(collaborator_user_id, name, business_name, category_id, island_id, status, email) values ($1,$2,$3,$4,$5,$6,$7)`,
      [U.collab, c[0], c[1], cat[c[2]], GC, c[3], c[3] === 'registered' ? 'demo+mago-tirma@example.com' : null]);

  // Eventos, propuestas, reserva, mensajes
  const s = await getSettings();
  async function event(owner, companyId, e, reqs) {
    const ev = await one(`insert into events(owner_user_id, company_id, title, event_type, event_date, start_time, island_id, municipality_id, venue, guests, budget_cents, description, status, is_demo)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,true) returning *`, [owner, companyId, e.title, e.type, e.date, e.time, GC, muni[e.muni], e.venue, e.guests, e.budget * 100, e.desc, e.status || 'open']);
    const out = {};
    for (const r of reqs) out[r] = await one('insert into event_requests(event_id, category_id) values ($1,$2) returning id', [ev.id, cat[r]]);
    return { ev, req: out };
  }
  async function proposal(reqId, slug, title, eur, travel, igic, extra = {}) {
    const t = proposalTotals(eur * 100, travel * 100, igic);
    return one(`insert into proposals(request_id, profile_id, title, subtotal_cents, travel_cents, igic_rate, igic_cents, total_cents, includes, excludes, conditions, cancellation_policy, deposit_pct, valid_until, status)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) returning *`, [reqId, P[slug].id, title, eur * 100, travel * 100, igic, t.igic, t.total,
      extra.includes || 'Equipo y montaje', extra.excludes || 'Alojamiento', 'Pago del 30 % al reservar y el resto el día del evento', extra.cancel || 'Cancelación gratuita hasta 45 días antes', 30, '2027-03-31', extra.status || 'sent']);
  }
  async function booking(pr, ev, clientId, status, slug) {
    const prof = await one('select id, founder from professional_profiles where id=$1', [P[slug].id]);
    const c = computeCommission(pr.subtotal_cents, s, prof);
    const b = await one(`insert into bookings(proposal_id, event_id, profile_id, client_user_id, status, amount_cents, commission_rate, commission_cap_cents, commission_estimated_cents, commission_waived_reason, is_demo,
      responded_at, confirmed_at, completed_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true, case when $5<>'pending' then now() end, case when $5 in ('confirmed','completed') then now() end, case when $5='completed' then now() end) returning *`,
      [pr.id, ev.id, P[slug].id, clientId, status, pr.total_cents, c.rate, c.cap, c.estimated, c.waived]);
    await q(`insert into booking_history(booking_id, from_status, to_status, by_user_id) values ($1,null,'pending',$2)`, [b.id, clientId]);
    if (status !== 'pending') await q(`insert into booking_history(booking_id, from_status, to_status, by_user_id) values ($1,'pending',$2,$3)`, [b.id, status, P[slug].user_id]);
    if (['accepted', 'confirmed', 'completed'].includes(status)) {
      await q(`update proposals set status='accepted' where id=$1`, [pr.id]);
      await q(`insert into availability_blocks(profile_id, day, kind, booking_id) values ($1,$2,'booked',$3) on conflict (profile_id, day) do update set kind='booked', booking_id=excluded.booking_id`, [P[slug].id, ev.event_date, b.id]);
    }
    return b;
  }

  const boda = await event(U.client, null, { title: 'Boda de Marta y Luis (demo)', type: 'Boda', date: '2027-05-15', time: '17:00', muni: 'Santa Brígida', venue: 'Finca en Santa Brígida', guests: 120, budget: 6000,
    desc: 'Ceremonia civil al aire libre y cena. Buscamos música para ceremonia y fiesta, fotografía y catering.' }, ['djs-musica', 'fotografia-video', 'catering']);
  const pDj = await proposal(boda.req['djs-musica'].id, 'dj-tabaiba', 'DJ + saxofonista en directo 5 h', 890, 0, 7, { includes: 'Sonido para 150 personas, luces de pista, micro para discursos' });
  await proposal(boda.req['djs-musica'].id, 'duo-salitre', 'Ceremonia y cóctel con folclore', 640, 0, 7);
  await proposal(boda.req['fotografia-video'].id, 'luz-de-bruma', 'Reportaje completo de boda', 1350, 0, 7, { status: 'shortlisted' });
  await proposal(boda.req['catering'].id, 'alacena-canaria', 'Cóctel largo para 120 personas', 3840, 0, 7);
  await booking(pDj, boda.ev, U.client, 'pending', 'dj-tabaiba');

  const sanjuan = await event(U.org, company.id, { title: 'Fiestas de San Juan del barrio (demo)', type: 'Fiestas populares', date: '2027-06-20', time: '21:00', muni: 'Telde', venue: 'Plaza del barrio', guests: 800, budget: 9000,
    desc: 'Verbena popular: orquesta, escenario con sonido y luces, y carpa para la barra.' }, ['grupos-orquestas', 'sonido-iluminacion', 'alquiler-material']);
  await proposal(sanjuan.req['grupos-orquestas'].id, 'orquesta-alisio-mayor', 'Verbena 3 h con orquesta completa', 3200, 0, 7);
  const pSon = await proposal(sanjuan.req['sonido-iluminacion'].id, 'sonoluz', 'Escenario 8x6 con sonido y luces', 2400, 0, 7);
  await proposal(sanjuan.req['alquiler-material'].id, 'carpas-cumbre', 'Carpa 6x12 m para barra', 350, 0, 7);
  await booking(pSon, sanjuan.ev, U.org, 'confirmed', 'sonoluz');

  const cumple = await event(U.client, null, { title: 'Cumpleaños de Leo (demo)', type: 'Cumpleaños', date: '2026-11-21', time: '17:00', muni: 'Telde', venue: 'Casa familiar', guests: 25, budget: 350,
    desc: 'Fiesta infantil de 6 años.', status: 'completed' }, ['animacion-espectaculos']);
  const pCh = await proposal(cumple.req['animacion-espectaculos'].id, 'chiribita-animacion', 'Fiesta 2 h con 2 monitores', 260, 0, 0);
  const bCh = await booking(pCh, cumple.ev, U.client, 'completed', 'chiribita-animacion');
  await q(`insert into reviews(booking_id, author_user_id, profile_id, rating, body, status, moderated_at) values ($1,$2,$3,5,'Los niños se lo pasaron en grande y fueron muy puntuales. (Opinión de demostración)','published',now())`, [bCh.id, U.client, P['chiribita-animacion'].id]);
  await q(`update professional_profiles p set rating_avg=5, rating_count=1 where id=$1`, [P['chiribita-animacion'].id]);

  const conv = await one('insert into conversations(profile_id, client_user_id, event_id, last_message_at) values ($1,$2,$3,now()) returning id', [P['dj-tabaiba'].id, U.client, boda.ev.id]);
  for (const id of [U.client, U.pro]) await q('insert into conversation_participants(conversation_id, user_id, last_read_at) values ($1,$2,$3)', [conv.id, id, id === U.client ? new Date() : null]);
  await q('insert into messages(conversation_id, sender_user_id, body, created_at) values ($1,$2,$3, now() - interval \'2 hours\'), ($1,$4,$5, now() - interval \'1 hour\')',
    [conv.id, U.client, '¡Hola! ¿El saxofonista podría tocar también durante el cóctel? (mensaje de demostración)', U.pro, 'Claro, sin coste extra si es seguido de la fiesta. (mensaje de demostración)']);

  // Pendientes para administración
  const t = await one(`insert into support_tickets(user_id, subject, priority) values ($1,'No sé cómo subir vídeos a mi perfil (demo)','normal') returning id`, [U.pro]);
  await q('insert into support_messages(ticket_id, author_user_id, body) values ($1,$2,$3)', [t.id, U.pro, 'He intentado subir un vídeo y no encuentro la opción.']);
  await q(`insert into reports(reporter_user_id, target_type, target_id, reason, details) values ($1,'profile',$2,'Fotos que no parecen propias (demo)','Incidencia de demostración para probar el panel.')`, [U.client, P['brasa-rodante'].id]);
  for (const id of [U.client, U.pro, U.org]) await q(`insert into notifications(user_id, kind, title, body, link) values ($1,'welcome','Bienvenido a Brindo','Cuenta de prueba con datos de demostración.','panel')`, [id]);

  // ACCESOS-PRUEBA.md (excluido de Git)
  const url = config.appUrl;
  const md = `# Accesos de prueba (DESARROLLO / STAGING)

> Generado por \`npm run seed:dev\` el ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC.
> Archivo excluido de Git. **Nunca** contiene credenciales de producción.
> Estas cuentas usan dominios @example.com y están marcadas como demo: **el servidor las rechaza con NODE_ENV=production**.

Entra en ${url}/#entrar con cualquiera de estas cuentas.

| Rol | Correo | Contraseña inicial | URL de acceso | Panel |
|---|---|---|---|---|
${creds.map(c => `| ${c.roles.join(', ')} | ${c.email} | \`${c.password}\` | ${url}/#entrar | ${c.panel} (${url}/${c.route}) |`).join('\n')}

## Qué probar con cada cuenta

- **Cliente**: «Boda de Marta y Luis» con 4 propuestas para comparar (una reserva pendiente con DJ Tabaiba), una conversación, favoritos y una contratación completada con opinión.
- **Profesional (DJ Tabaiba, fundador n.º 1)**: solicitudes de su categoría, la reserva pendiente para aceptar o rechazar, calendario, servicios, fotos, estadísticas, suscripción y comisiones estimadas.
- **Organizador (comisión de fiestas)**: «Fiestas de San Juan» con 3 propuestas y una reserva confirmada, datos de empresa, colaboradores y gasto registrado.
- **Colaborador**: código BRDEMO1, 3 contactos y 3 profesionales referidos (uno pendiente de aprobación).
- **Administrador**: 1 perfil pendiente (Faro Films), 1 incidencia, 1 ticket, usuarios, contenidos y actividad.
- **Superadministrador**: todo lo anterior y además configuración, tarifas, planes, seguridad, auditoría, finanzas y analítica.

Los 21 profesionales del catálogo son ficticios (\`demo+slug@example.com\`, sin contraseña conocida).
Para recuperar una contraseña en desarrollo, los correos se ven en ${url}/api/dev/outbox.
Para regenerar todo: \`npm run seed:dev -- --reset\` (cambia las contraseñas si no defines DEV_SEED_PASSWORD).
`;
  if (process.env.SEED_WRITE_FILE === 'false') {
    // Staging sin disco persistente (Vercel): no se escribe el archivo ni se muestran contraseñas en los logs.
    console.log('Datos de demostración creados (contraseña: la definida en DEV_SEED_PASSWORD).');
    return;
  }
  fs.writeFileSync(path.join(ROOT, 'ACCESOS-PRUEBA.md'), md, { mode: 0o600 });
  console.log('\nDatos de demostración creados. Credenciales en ACCESOS-PRUEBA.md');
  console.table(creds.map(c => ({ rol: c.roles.join(','), correo: c.email, contraseña: c.password })));
}

main().then(() => pool.end()).catch(e => { console.error(e); pool.end(); process.exit(1); });
