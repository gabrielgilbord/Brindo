import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { resetDb, close, client, registered, makeUser, one, all, q, PNG, multipart, invalidateSettings } from './helpers.js';

let C = {}, meta, cat = {}, ids = {};

before(async () => {
  await resetDb();
  await makeUser('sa@test.dev', ['superadmin']); await makeUser('admin@test.dev', ['admin']);
  C.sa = client(); await C.sa.login('sa@test.dev');
  C.admin = client(); await C.admin.login('admin@test.dev');
  const r = await registered('client', 'cli@test.dev'); C.cli = r.c; meta = r.meta;
  for (const c of meta.categories) cat[c.slug] = c.id;
  C.cli2 = (await registered('client', 'cli2@test.dev')).c;
  C.dj = (await registered('professional', 'dj@test.dev', { business: 'DJ Prueba', category_id: cat['djs-musica-dj'] })).c;
  C.foto = (await registered('professional', 'foto@test.dev', { business: 'Foto Prueba', category_id: cat['fotografia-video'] })).c;
  C.org = (await registered('organizer', 'org@test.dev')).c;
});
after(close);

const GC = () => meta.islands.find(i => i.slug === 'gran-canaria').id;
const TF = () => meta.islands.find(i => i.slug === 'tenerife').id;

test('perfil profesional: edición, validación, fotos y envío a revisión', async () => {
  const incompleto = await C.dj.post('/api/pro/profile/submit');
  assert.equal(incompleto.status, 400); assert.equal(incompleto.body.error, 'incomplete');
  const muni = meta.municipalities.find(m => m.name === 'Telde');
  assert.equal((await C.dj.put('/api/pro/profile', { business_name: 'DJ Prueba', category_ids: [cat['djs-musica-dj']], island_id: TF(), municipality_id: muni.id })).status, 400, 'municipio de otra isla');
  const ok = await C.dj.put('/api/pro/profile', { business_name: 'DJ Prueba', headline: 'DJ para bodas', description: 'Pincho bodas y fiestas en Gran Canaria desde 2015 con equipo propio.',
    category_ids: [cat['djs-musica-dj']], island_id: GC(), municipality_id: muni.id, base_price: 380, price_unit: 'evento', invoices_igic: true });
  assert.equal(ok.status, 200);
  const bad = await C.dj.req('POST', '/api/pro/media', undefined, multipart({ kind: 'image' }, { name: 'x.png', type: 'image/png', data: Buffer.from('no soy una imagen') }));
  assert.equal(bad.status, 400, 'se comprueba el contenido real del archivo');
  const up = await C.dj.req('POST', '/api/pro/media', undefined, multipart({ kind: 'image', title: 'Pista' }, { name: 'pista.png', type: 'image/png', data: PNG }));
  assert.equal(up.status, 201); assert.match(up.body.url, /^\/uploads\/public\//);
  const doc = await C.dj.req('POST', '/api/pro/media', undefined, multipart({ kind: 'document' }, { name: 'alta.png', type: 'image/png', data: PNG }));
  assert.equal(doc.status, 201); assert.equal(doc.body.url, null, 'los documentos no tienen URL pública');
  assert.equal((await C.foto.get('/api/files/' + doc.body.id)).status, 404, 'otro usuario no puede ver el documento');
  assert.equal((await C.dj.get('/api/files/' + doc.body.id)).status, 200);
  assert.equal((await C.admin.get('/api/files/' + doc.body.id)).status, 200, 'el admin sí, para revisar');
  const sub = await C.dj.post('/api/pro/profile/submit');
  assert.equal(sub.status, 200); assert.equal(sub.body.status, 'pending');
  assert.equal((await client().get('/api/professionals/dj-prueba')).status, 404, 'no es público hasta aprobarse');
});

test('administración aprueba o rechaza perfiles con motivo y queda auditado', async () => {
  const list = await C.admin.get('/api/admin/professionals?status=pending');
  const p = list.body.items.find(x => x.business_name === 'DJ Prueba');
  assert.ok(p);
  assert.equal((await C.admin.post(`/api/admin/professionals/${p.id}/reject`, {})).status, 400, 'rechazar exige motivo');
  assert.equal((await C.admin.post(`/api/admin/professionals/${p.id}/approve`, {})).status, 200);
  assert.ok(await one(`select 1 from admin_audit_logs where action='pro.approve' and target_id=$1`, [p.id]));
  const pub = await client().get('/api/professionals/dj-prueba');
  assert.equal(pub.status, 200); assert.equal(pub.body.contact, null, 'el contacto está protegido'); assert.equal(pub.body.contact_protected, true);
  // foto también aprobada para las pruebas siguientes (otra categoría e isla Tenerife)
  await q(`update professional_profiles set status='approved', island_id=$1, description='x' where business_name='Foto Prueba'`, [TF()]);
});

test('buscador: categoría, subcategoría, isla, municipio, fecha, precio, texto, orden y paginación', async () => {
  const s = (qs) => client().get('/api/professionals?' + qs).then(r => r.body);
  assert.equal((await s('cat=djs-musica')).total, 1, 'la categoría padre incluye sus subcategorías');
  assert.equal((await s('sub=djs-musica-dj')).total, 1);
  assert.equal((await s('cat=fotografia-video&island=' + GC())).total, 0, 'el fotógrafo está en Tenerife y no se desplaza');
  await C.foto.put('/api/pro/travel', { zones: [{ island_id: GC(), fee: 150 }] });
  assert.equal((await s('cat=fotografia-video&island=' + GC())).total, 1, 'con zona de desplazamiento sí aparece');
  const telde = meta.municipalities.find(m => m.name === 'Telde').id;
  assert.equal((await s('muni=' + telde)).items[0].business_name, 'DJ Prueba', 'primero los del mismo municipio');
  assert.equal((await s('q=bodas')).total, 1);
  assert.equal((await s('max=100')).items.find(x => x.business_name === 'DJ Prueba'), undefined, 'filtro de precio');
  await C.dj.post('/api/pro/availability/toggle', { day: '2030-07-01' });
  assert.equal((await s('cat=djs-musica&date=2030-07-01')).total, 0, 'ocupado ese día');
  assert.equal((await s('cat=djs-musica&date=2030-07-02')).total, 1);
  const p1 = await s('per=1&page=1&sort=price_asc'); const p2 = await s('per=1&page=2&sort=price_asc');
  assert.equal(p1.items.length, 1); assert.notEqual(p1.items[0].id, p2.items[0]?.id);
  assert.equal((await client().get('/api/professionals?sort=;drop table users')).status, 400, 'parámetros validados');
  assert.equal((await s("q=' or 1=1 --")).total, 0, 'el texto se trata como dato, no como SQL');
});

let eventId, reqDj, propId;
test('publicar evento con varios servicios: solo lo ven los profesionales que encajan', async () => {
  const past = await C.cli.post('/api/events', { title: 'X', event_type: 'Boda', event_date: '2020-01-01', island_id: GC(), requests: [{ category_id: cat['djs-musica'] }] });
  assert.equal(past.status, 400);
  const r = await C.cli.post('/api/events', { title: 'Boda de prueba', event_type: 'Boda', event_date: '2030-09-12', start_time: '18:00', island_id: GC(),
    municipality_id: meta.municipalities.find(m => m.name === 'Santa Brígida').id, guests: 120, budget: 6000, description: 'Boda civil',
    requests: [{ category_id: cat['djs-musica'] }, { category_id: cat['fotografia-video'] }, { category_id: cat['catering'] }] });
  assert.equal(r.status, 201); assert.equal(r.body.requests.length, 3);
  eventId = r.body.event.id;
  const djReq = await C.dj.get('/api/pro/requests');
  assert.equal(djReq.body.items.length, 1); reqDj = djReq.body.items[0];
  assert.equal(reqDj.category, 'DJs y música');
  assert.equal(reqDj.client_first_name, 'Persona', 'solo el nombre de pila del cliente');
  assert.equal(reqDj.email, undefined);
  const fotoReq = await C.foto.get('/api/pro/requests');
  assert.equal(fotoReq.body.items.length, 1, 'el fotógrafo la ve porque se desplaza a Gran Canaria');
  assert.ok(await one(`select 1 from notifications n join users u on u.id=n.user_id where u.email='dj@test.dev' and n.kind='request_new'`), 'aviso al profesional');
  // Con el día ocupado en su calendario deja de verla y no puede proponer; al liberarlo vuelve.
  await C.foto.post('/api/pro/availability/toggle', { day: '2030-09-12' });
  assert.equal((await C.foto.get('/api/pro/requests')).body.items.length, 0, 'día ocupado: no la ve');
  const blocked = await C.foto.post('/api/pro/proposals', { request_id: fotoReq.body.items[0].id, title: 'X', items: [{ description: 'X', quantity: 1, unit_price: 10 }] });
  assert.ok(blocked.status >= 400, 'día ocupado: no puede proponer');
  await C.foto.post('/api/pro/availability/toggle', { day: '2030-09-12' });
  assert.equal((await C.foto.get('/api/pro/requests')).body.items.length, 1, 'día libre de nuevo: la ve');
});

test('propuesta con IGIC, servicios incluidos y no incluidos, validez y cancelación', async () => {
  const r = await C.dj.post('/api/pro/proposals', { request_id: reqDj.id, title: 'DJ 5 h', items: [{ description: 'Fiesta 5 h', quantity: 1, unit_price: 800 }, { description: 'Micro ceremonia', quantity: 1, unit_price: 90 }],
    travel: 0, igic_rate: 7, includes: 'Sonido y luces', excludes: 'Alojamiento', conditions: 'Señal 30 %', cancellation_policy: 'Gratis hasta 45 días antes', deposit_pct: 30, valid_until: '2030-08-01' });
  assert.equal(r.status, 201);
  assert.equal(r.body.subtotal_cents, 89000); assert.equal(r.body.igic_cents, 6230); assert.equal(r.body.total_cents, 95230);
  propId = r.body.id;
  assert.equal((await C.dj.post('/api/pro/proposals', { request_id: reqDj.id, title: 'Otra', subtotal: 1 })).status, 409, 'una propuesta por solicitud');
  const foreign = await C.foto.post('/api/pro/proposals', { request_id: reqDj.id, title: 'Me cuelo', subtotal: 100 });
  assert.equal(foreign.status, 404, 'no puede responder a una solicitud que no es de su categoría');
});

test('comparador: solo el dueño del evento; preseleccionar y descartar', async () => {
  const fotoReq = (await C.foto.get('/api/pro/requests')).body.items[0];
  await C.foto.post('/api/pro/proposals', { request_id: fotoReq.id, title: 'Reportaje', subtotal: 1200, travel: 150, igic_rate: 7 });
  const cmp = await C.cli.get(`/api/events/${eventId}/proposals`);
  assert.equal(cmp.status, 200); assert.equal(cmp.body.items.length, 2);
  assert.equal(cmp.body.items.find(p => p.business_name === 'DJ Prueba').items.length, 2, 'incluye las líneas de la propuesta');
  assert.equal((await C.cli2.get(`/api/events/${eventId}/proposals`)).status, 404);
  assert.equal((await C.dj.get(`/api/events/${eventId}/proposals`)).status, 403);
  assert.equal((await C.cli.post(`/api/proposals/${propId}/shortlist`)).status, 200);
  assert.equal((await one('select status from proposals where id=$1', [propId])).status, 'shortlisted');
  assert.equal((await C.cli2.post(`/api/proposals/${propId}/shortlist`)).status, 404);
});

let convId;
test('mensajería: conversación persistente, leído/no leído y privacidad', async () => {
  const dj = await one(`select id from professional_profiles where business_name='DJ Prueba'`);
  const r = await C.cli.post('/api/conversations', { profile_id: dj.id, event_id: eventId, body: '¿Podéis tocar en el cóctel?' });
  assert.equal(r.status, 201); convId = r.body.conversation_id;
  const djList = await C.dj.get('/api/conversations');
  assert.equal(djList.body.items[0].unread, 1);
  const msgs = await C.dj.get(`/api/conversations/${convId}/messages`);
  assert.equal(msgs.body.messages.length, 1);
  assert.equal((await C.dj.get('/api/conversations')).body.items[0].unread, 0, 'al abrirla se marca como leída');
  await C.dj.post(`/api/conversations/${convId}/messages`, { body: 'Sí, sin problema' });
  const cliMsgs = await C.cli.get(`/api/conversations/${convId}/messages`);
  assert.equal(cliMsgs.body.messages.length, 2); assert.equal(cliMsgs.body.messages[0].read, true, 'el cliente ve que su mensaje se leyó');
  for (const c of [C.cli2, C.foto, C.admin, C.sa]) assert.equal((await c.get(`/api/conversations/${convId}/messages`)).status, 404, 'solo participantes');
  assert.equal((await C.cli2.post(`/api/conversations/${convId}/messages`, { body: 'hola' })).status, 404);
  assert.equal((await C.dj.post('/api/conversations', { event_id: eventId, body: 'Hola' })).status, 201, 'el profesional puede escribir sobre un evento al que respondió');
  const otherEvent = await C.cli2.post('/api/events', { title: 'Otro', event_type: 'Boda', event_date: '2030-10-10', island_id: GC(), requests: [{ category_id: cat['catering'] }] });
  assert.equal((await C.dj.post('/api/conversations', { event_id: otherEvent.body.event.id, body: 'Spam' })).status, 404, 'pero no sobre eventos ajenos');
});

test('favoritos: guardar y quitar', async () => {
  const dj = await one(`select id from professional_profiles where business_name='DJ Prueba'`);
  assert.equal((await C.cli.put('/api/favorites/' + dj.id)).body.favorite, true);
  assert.equal((await C.cli.get('/api/favorites')).body.items.length, 1);
  assert.equal((await C.cli2.get('/api/favorites')).body.items.length, 0);
  assert.equal((await C.cli.del('/api/favorites/' + dj.id)).body.favorite, false);
  assert.equal((await C.cli.get('/api/favorites')).body.items.length, 0);
});

let bookingId;
test('reserva sin cobro: solicitar, aceptar, calendario, confirmar, historial y comisión estimada', async () => {
  const b = await C.cli.post(`/api/proposals/${propId}/book`, { note: 'Confirmamos fecha' });
  assert.equal(b.status, 201); bookingId = b.body.id;
  assert.equal(b.body.status, 'pending'); assert.equal(b.body.payment_status, 'not_enabled');
  assert.equal(b.body.commission_estimated_cents, Math.round(89000 * 0.07), 'la comisión no se aplica al desplazamiento ni al IGIC');
  assert.equal((await C.cli.post(`/api/proposals/${propId}/book`)).status, 409);
  assert.equal((await C.cli.post(`/api/bookings/${bookingId}/accept`)).status, 403, 'aceptar le corresponde al profesional');
  assert.equal((await C.foto.post(`/api/bookings/${bookingId}/accept`)).status, 404, 'otro profesional no la ve');
  assert.equal((await C.dj.post(`/api/bookings/${bookingId}/confirm`)).status, 400, 'no existe confirmar en pendiente');
  assert.equal((await C.dj.post(`/api/bookings/${bookingId}/accept`)).status, 200);
  assert.equal((await one(`select kind from availability_blocks where booking_id=$1`, [bookingId])).kind, 'booked', 'calendario actualizado');
  assert.equal((await C.dj.post('/api/pro/availability/toggle', { day: '2030-09-12' })).status, 400, 'no se puede liberar un día reservado');
  assert.equal((await C.cli.post(`/api/bookings/${bookingId}/complete`)).status, 400, 'no se completa antes del evento');
  assert.equal((await C.cli.post(`/api/bookings/${bookingId}/confirm`)).status, 200);
  const det = await C.cli.get(`/api/bookings/${bookingId}`);
  assert.equal(det.body.booking.status, 'confirmed');
  assert.deepEqual(det.body.history.map(h => h.to_status), ['pending', 'accepted', 'confirmed']);
  assert.ok(det.body.actions.includes('cancel') && det.body.actions.includes('dispute'));
  assert.ok(await one(`select 1 from notifications n join users u on u.id=n.user_id where u.email='cli@test.dev' and n.kind='booking_accepted'`), 'ambas partes reciben aviso');
  assert.equal((await C.cli.post(`/api/bookings/${bookingId}/review`, { rating: 5, body: 'Muy bien todo genial' })).status, 400, 'no se valora sin completar');
  assert.equal((await C.cli.post(`/api/bookings/${bookingId}/cancel`, {})).status, 400, 'cancelar exige motivo');
});

test('opiniones verificadas: solo tras contratación completada, una vez, con moderación', async () => {
  await q(`update events set event_date='2025-01-01' where id=$1`, [eventId]);
  assert.equal((await C.dj.post(`/api/bookings/${bookingId}/review`, { rating: 5, body: 'Me valoro a mí mismo' })).status, 403);
  assert.equal((await C.cli.post(`/api/bookings/${bookingId}/complete`)).status, 200);
  const r = await C.cli.post(`/api/bookings/${bookingId}/review`, { rating: 4, body: 'Puntual y la pista llena toda la noche' });
  assert.equal(r.status, 201); assert.equal(r.body.status, 'pending');
  assert.equal((await C.cli.post(`/api/bookings/${bookingId}/review`, { rating: 5, body: 'Otra opinión más' })).status, 409);
  assert.equal((await client().get('/api/professionals/dj-prueba')).body.reviews.length, 0, 'no se publica sin moderar');
  assert.equal((await C.admin.post(`/api/admin/reviews/${r.body.id}/publish`, {})).status, 200);
  const pub = await client().get('/api/professionals/dj-prueba');
  assert.equal(pub.body.reviews.length, 1); assert.equal(pub.body.rating_avg, 4); assert.equal(pub.body.rating_count, 1);
  assert.notEqual((await C.cli.get('/api/professionals/dj-prueba')).body.contact, null, 'tras contratar, el cliente ve el contacto');
});

test('disputa y resolución por administración', async () => {
  assert.equal((await C.dj.post(`/api/bookings/${bookingId}/dispute`, { reason: 'Falta el pago acordado' })).status, 200);
  assert.equal((await C.cli.post(`/api/admin/bookings/${bookingId}/resolve`, { to: 'completed', note: 'x' })).status, 403);
  assert.equal((await C.admin.post(`/api/admin/bookings/${bookingId}/resolve`, { to: 'completed', note: 'Pago verificado por ambas partes' })).status, 200);
  assert.equal((await one('select status from bookings where id=$1', [bookingId])).status, 'completed');
});

test('superadmin: comisión configurable con tope, exención de fundadores y pagos que no se pueden activar', async () => {
  assert.equal((await C.sa.put('/api/sa/settings/fees', { value: { commission_rate: 0.9 } })).status, 400, 'límites validados');
  assert.equal((await C.sa.put('/api/sa/settings/fees', { value: { payments_enabled: true } })).body.error, 'payments_not_ready');
  assert.equal((await C.sa.put('/api/sa/settings/fees', { value: { commission_rate: 0.05, commission_cap_cents: 5000 } })).status, 200);
  assert.ok(await one(`select 1 from admin_audit_logs where action='settings.update' and target_id='fees'`));
  const { computeCommission } = await import('../src/commission.js');
  const { getSettings } = await import('../src/settings.js');
  invalidateSettings();
  let s = await getSettings();
  assert.equal(computeCommission(200000, s, {}).estimated, 5000, 'tope aplicado');
  assert.equal(computeCommission(40000, s, {}).estimated, 2000);
  assert.equal(computeCommission(200000, s, { founder: true }).estimated, 5000, 'sin aprobar la condición, el fundador paga comisión');
  await C.sa.put('/api/sa/settings/launch', { value: { founder_commission_condition_approved: true } });
  invalidateSettings(); s = await getSettings();
  const f = computeCommission(200000, s, { founder: true });
  assert.equal(f.estimated, 0); assert.match(f.waived, /fundador/);
  const fin = await C.sa.get('/api/sa/finance');
  assert.equal(fin.body.real.revenue_cents, 0, 'sin pagos activos no hay ingresos reales');
  assert.ok('estimated' in fin.body && 'real' in fin.body, 'estimado y real separados');
});

test('superadmin: fundadores con límite, destacados y planes editables sin tocar código', async () => {
  const dj = await one(`select id from professional_profiles where business_name='DJ Prueba'`);
  await C.sa.put('/api/sa/settings/launch', { value: { founders_limit: 1 } });
  assert.equal((await C.sa.post(`/api/sa/professionals/${dj.id}/founder`, { founder: true })).status, 200);
  const foto = await one(`select id from professional_profiles where business_name='Foto Prueba'`);
  assert.equal((await C.sa.post(`/api/sa/professionals/${foto.id}/founder`, { founder: true })).status, 400, 'límite de fundadores');
  assert.equal((await C.admin.post(`/api/sa/professionals/${foto.id}/feature`, { featured: true })).status, 403);
  const plans = (await C.sa.get('/api/sa/plans')).body.items;
  const pro = plans.find(p => p.code === 'pro');
  assert.equal(pro.price_cents, 1900);
  assert.equal((await C.sa.patch('/api/sa/plans/' + pro.id, { name: 'Plan Pro', price_cents: 2400, features: ['Destacado'], active: true })).status, 200);
  assert.equal((await client().get('/api/meta')).body.plans.find(p => p.code === 'pro').price_cents, 2400);
  // Suscripción Pro del fundador: gratis, sin cobro
  const sub = await C.dj.post('/api/pro/subscription/pro');
  assert.equal(sub.body.status, 'founder_free');
  const sub2 = await C.foto.post('/api/pro/subscription/pro');
  assert.equal(sub2.body.status, 'pending_payment_setup', 'sin pagos activos queda pendiente, no se cobra');
});

test('organizador: empresa, colaboradores autorizados y eventos compartidos', async () => {
  const co = await C.org.get('/api/org/company');
  assert.equal(co.status, 200);
  assert.equal((await C.org.put('/api/org/company', { legal_name: 'Eventos Prueba SL', kind: 'empresa', tax_id: 'B-12345678' })).status, 200);
  assert.equal((await one(`select tax_id from companies where legal_name='Eventos Prueba SL'`)).tax_id, 'B12345678');
  assert.equal((await C.org.post('/api/org/members', { email: 'cli@test.dev' })).status, 400, 'no puede capturar cuentas de cliente');
  assert.equal((await C.org.post('/api/org/members', { email: 'socia@test.dev' })).status, 201);
  const { c: socia } = await registered('organizer', 'socia@test.dev', { noCompany: true });
  const ev = await C.org.post('/api/events', { title: 'Cena de empresa', event_type: 'Evento de empresa', event_date: '2030-12-18', island_id: GC(), requests: [{ category_id: cat['catering'] }] });
  assert.equal(ev.status, 201);
  assert.equal((await socia.get('/api/events/' + ev.body.event.id)).status, 200, 'la colaboradora autorizada gestiona los eventos de la empresa');
  assert.equal((await socia.put('/api/org/company', { legal_name: 'Cambio', kind: 'empresa' })).status, 403, 'pero no los datos fiscales');
  assert.equal((await C.cli.get('/api/events/' + ev.body.event.id)).status, 404);
});

test('colaborador comercial: contactos, invitación y referidos atribuidos', async () => {
  const id = await makeUser('colab@test.dev', ['collaborator']);
  await q(`insert into collaborator_profiles(user_id, referral_code) values ($1,'BRCOLAB')`, [id]);
  const c = client(); await c.login('colab@test.dev');
  const ct = await c.post('/api/collab/contacts', { name: 'Rosa', business_name: 'Batucada', email: 'rosa@test.dev', category_id: cat['grupos-orquestas'] });
  assert.equal(ct.status, 201);
  assert.equal((await c.post(`/api/collab/contacts/${ct.body.id}/invite`)).status, 200);
  assert.match((await one(`select body from mail_outbox where to_email='rosa@test.dev'`)).body, /ref=BRCOLAB/);
  await registered('professional', 'rosa@test.dev', { business: 'Batucada Rosa', body: { referral_code: 'brcolab' } });
  const ref = await c.get('/api/collab/referrals');
  assert.equal(ref.body.items.length, 1); assert.equal(ref.body.items[0].name, 'Batucada Rosa');
  assert.equal((await one('select status from referral_contacts where id=$1', [ct.body.id])).status, 'registered');
  const sum = await c.get('/api/collab/summary');
  assert.equal(sum.body.commissions.enabled, false, 'comisiones desactivadas por defecto');
  assert.equal((await C.sa.patch('/api/sa/collaborators/' + id, { commission_enabled: true })).status, 400, 'no se activan sin el ajuste global');
});

test('RGPD: exportar mis datos y borrar la cuenta (anonimización)', async () => {
  const exp = await C.cli2.get('/api/me/export');
  assert.equal(exp.status, 200); assert.equal(exp.body.user.email, 'cli2@test.dev');
  assert.equal(exp.body.user.password_hash, undefined);
  assert.equal((await C.cli2.post('/api/me/delete', { password: 'mala' })).status, 400);
  assert.equal((await C.cli2.post('/api/me/delete', { password: 'Contrasena-Segura-2026' })).status, 200);
  const u = await one(`select email, full_name, status from users where full_name='Usuario eliminado' and email like 'eliminado-%'`);
  assert.ok(u); assert.equal(u.status, 'deactivated');
  assert.equal((await client().post('/api/auth/login', { email: 'cli2@test.dev', password: 'Contrasena-Segura-2026' })).status, 401);
});

test('soporte e incidencias: el usuario abre, el admin responde y el usuario lo ve', async () => {
  const t = await C.dj.post('/api/support/tickets', { subject: 'No me llegan solicitudes', body: '¿Qué hago?' });
  assert.equal(t.status, 201);
  assert.equal((await C.admin.post(`/api/admin/tickets/${t.body.id}/messages`, { body: 'Nota interna', internal: true })).status, 201);
  assert.equal((await C.admin.post(`/api/admin/tickets/${t.body.id}/messages`, { body: 'Revisa tu zona de desplazamiento' })).status, 201);
  const mine = await C.dj.get('/api/support/tickets/' + t.body.id);
  assert.equal(mine.body.messages.length, 2, 'el usuario no ve las notas internas');
  assert.equal((await C.foto.get('/api/support/tickets/' + t.body.id)).status, 404);
  const rep = await C.cli.post('/api/reports', { target_type: 'profile', reason: 'Fotos dudosas' });
  assert.equal(rep.status, 201);
  assert.equal((await C.admin.patch('/api/admin/reports/' + rep.body.id, { status: 'resolved', resolution: 'Revisado' })).status, 200);
});

test('analítica del superadmin distingue datos reales y de demostración', async () => {
  await q(`update events set is_demo=true where title='Cena de empresa'`);
  const real = (await C.sa.get('/api/sa/analytics')).body.kpis.events;
  const all_ = (await C.sa.get('/api/sa/analytics?include_demo=1')).body.kpis.events;
  assert.equal(all_ - real, 1);
  assert.equal((await C.admin.get('/api/sa/analytics')).status, 403);
});
