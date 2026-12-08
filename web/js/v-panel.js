/* Brindo · panel: estructura por rol y secciones de cliente, organizador, colaborador y cuenta. */
{
const U = BR.U, UI = BR.UI, esc = U.esc;
BR.S = {}; // secciones del panel: { label, icon, render(el, id, query) }

const MENUS = {
  client: ['resumen', 'eventos', 'reservas', 'mensajes', 'favoritos'],
  organizer: ['resumen', 'eventos', 'reservas', 'mensajes', 'favoritos', 'empresa', 'equipo', 'gasto', 'plan'],
  professional: ['pro-resumen', 'solicitudes', 'propuestas', 'reservas', 'calendario', 'mensajes', 'perfil', 'servicios', 'opiniones', 'suscripcion', 'comisiones'],
  collaborator: ['colab-resumen', 'contactos', 'referidos'],
  admin: ['adm-resumen', 'usuarios', 'profesionales', 'categorias', 'servicios-cat', 'eventos-adm', 'solicitudes-adm', 'propuestas-adm', 'reservas-adm', 'conversaciones', 'opiniones-adm', 'incidencias', 'contenidos', 'promociones', 'actividad'],
  superadmin: ['sa-resumen', 'usuarios', 'profesionales', 'clientes', 'empresas', 'organizadores', 'colaboradores', 'categorias', 'servicios-cat', 'eventos-adm', 'solicitudes-adm', 'propuestas-adm',
    'conversaciones', 'reservas-adm', 'pagos', 'suscripciones', 'comisiones-sa', 'promociones', 'opiniones-adm', 'incidencias', 'analitica', 'configuracion', 'seguridad', 'auditoria'],
};
const TAIL = ['avisos', 'soporte', 'cuenta'];
function menuFor() {
  const r = BR.me.user.roles;
  if (r.includes('superadmin')) return [...MENUS.superadmin, 'contenidos', 'avisos', 'cuenta'];
  if (r.includes('admin')) return [...MENUS.admin, 'avisos', 'cuenta'];
  const keys = [];
  for (const role of ['organizer', 'client', 'professional', 'collaborator']) if (r.includes(role)) for (const k of MENUS[role]) if (!keys.includes(k)) keys.push(k);
  for (const k of TAIL) if (k !== 'soporte' || BR.can('support:own')) keys.push(k);
  return keys;
}
BR.panelMenu = () => (BR.me ? menuFor().filter(k => BR.S[k]) : []);
const ALIAS = { resumen: null }; // 'panel' sin sección → primera del menú

BR.V.panel = {
  auth: true, keep: true,
  title: () => 'Mi panel · Brindo',
  render: async (app, [section, id, sub], query, { same }) => {
    await BR.loadMe();
    if (!BR.me) { location.hash = 'entrar'; return; }
    const menu = menuFor().filter(k => BR.S[k]);
    const key = section && BR.S[section] && menu.includes(section) ? section : menu[0];
    if (section && !menu.includes(section) && BR.S[section]) { app.innerHTML = `<div class="view wrap band">${UI.errorBox(new BR.ApiError(403, { message: 'Esta sección no está disponible para tu cuenta.' }))}</div>`; return; }
    if (!same || !U.$('#dbody')) {
      const u = BR.me.user;
      const roleText = u.roles.map(r => UI.ROLE[r]).join(' · ');
      app.innerHTML = `<div class="view"><div class="dhead"><div class="wrap"><div><span class="demo">${esc(roleText)}${u.is_demo ? ' · cuenta de prueba' : ''}</span><h1 style="margin-top:10px">Hola, ${esc(u.full_name.split(' ')[0])}</h1></div>
        ${BR.can('events:own') ? '<a class="btn btn-p btn-sm" href="#publicar">Nuevo evento</a>' : BR.has('professional') ? `<a class="btn btn-s btn-sm" href="#perfil/${esc(BR.me.professional?.slug || '')}">Ver mi perfil público</a>` : ''}</div></div>
        <div class="wrap dash"><nav class="dnav" id="dnav" aria-label="Secciones del panel">${menu.map(k => `<a href="#panel/${k}" data-k="${k}" class="dn">${BR.icon(BR.S[k].icon || 'list', 20)}<span>${esc(BR.S[k].label)}</span>${k === 'avisos' && BR.me.unread?.notifications ? `<span class="n">${BR.me.unread.notifications}</span>` : ''}${k === 'mensajes' && BR.me.unread?.messages ? `<span class="n">${BR.me.unread.messages}</span>` : ''}</a>`).join('')}</nav>
        <section id="dbody" tabindex="-1" aria-live="polite"></section></div></div>`;
    }
    U.$$('#dnav a').forEach(a => a.setAttribute('aria-current', a.dataset.k === key ? 'page' : 'false'));
    U.$('#dnav a[aria-current=page]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    const body = U.$('#dbody');
    body.innerHTML = UI.loading();
    clearInterval(BR.poll);
    try { await BR.S[key].render(body, id, query, sub); }
    catch (e) { body.innerHTML = UI.errorBox(e); }
    if (same) window.scrollTo({ top: 0 });
  },
};
BR.panelNav = (k, id) => { location.hash = 'panel/' + k + (id ? '/' + id : ''); };
const H = (t, extra = '') => `<div class="sh"><h2>${esc(t)}</h2>${extra}</div>`;
BR.H = H;

/* =================== CLIENTE / ORGANIZADOR =================== */
BR.S.resumen = { label: 'Resumen', icon: 'home', render: async el => {
  const [ev, bk, nt] = await Promise.all([BR.get('/events'), BR.get('/bookings'), BR.get('/notifications')]);
  const open = ev.items.filter(e => e.status === 'open'); const mine = bk.items.filter(b => b.side === 'client');
  const props = open.reduce((s, e) => s + e.proposals_count, 0);
  el.innerHTML = H('Resumen') + UI.kpis([{ label: 'Eventos abiertos', value: open.length }, { label: 'Propuestas recibidas', value: props, hot: props > 0 },
    { label: 'Reservas en curso', value: mine.filter(b => ['pending', 'accepted', 'confirmed'].includes(b.status)).length }, { label: 'Contrataciones completadas', value: mine.filter(b => b.status === 'completed').length }]) +
    `<div class="two" style="margin-top:28px"><div><h3>Tus eventos</h3>${open.length ? `<div class="list">${open.slice(0, 4).map(e => `<a class="req link-row" href="#panel/eventos/${e.id}"><div><b>${esc(e.title)}</b><div class="d"><span>${U.fd(e.event_date)}</span><span>${esc(e.municipality || e.island)}</span></div></div><span class="badge ${e.proposals_count ? 'gold' : ''}">${e.proposals_count} propuesta${e.proposals_count === 1 ? '' : 's'}</span></a>`).join('')}</div>` : UI.empty('Aún no has publicado eventos', '', '<a class="btn btn-p" href="#publicar">Publicar mi primer evento</a>')}</div>
    <div><h3>Últimos avisos</h3>${nt.items.length ? `<ul class="notes">${nt.items.slice(0, 6).map(n => `<li class="${n.read_at ? '' : 'unread'}"><a href="#${esc(n.link || 'panel')}"><b>${esc(n.title)}</b><span>${esc(n.body || '')}</span><small>${U.fdt(n.created_at)}</small></a></li>`).join('')}</ul>` : '<p class="soft">No tienes avisos.</p>'}</div></div>`;
} };

BR.S.eventos = { label: 'Eventos', icon: 'cal', render: async (el, id) => {
  if (id) return eventDetail(el, id);
  const ev = await BR.get('/events');
  el.innerHTML = H('Mis eventos', '<a class="btn btn-p btn-sm" href="#publicar">Nuevo evento</a>') + (ev.items.length ? `<div class="list">${ev.items.map(e => `<a class="req link-row" href="#panel/eventos/${e.id}">
    <div><b class="lg">${esc(e.title)}</b> ${UI.demoTag(e.is_demo)}<div class="d"><span>${U.fd(e.event_date)}</span><span>${esc(e.municipality || e.island)}</span><span>${esc(e.categories.join(', '))}</span>${e.budget_cents ? `<span>${U.eur(e.budget_cents)}</span>` : ''}</div></div>
    <div class="row-acts"><span class="badge ${e.proposals_count ? 'gold' : ''}">${e.proposals_count} propuesta${e.proposals_count === 1 ? '' : 's'}</span>${UI.status(e.status)}</div></a>`).join('')}</div>`
    : UI.empty('Aún no has publicado eventos', 'Describe lo que necesitas y los profesionales te enviarán propuestas.', '<a class="btn btn-p" href="#publicar">Publicar evento</a>'));
} };

async function eventDetail(el, id) {
  const [{ event: e, requests }, cmp] = await Promise.all([BR.get('/events/' + id), BR.get(`/events/${id}/proposals`)]);
  const props = cmp.items;
  const view = sessionStorage.getItem('cmp-view') || 'cards';
  const byCat = {}; for (const p of props) (byCat[p.category] ||= []).push(p);
  el.innerHTML = `<a class="link small" href="#panel/eventos">Todos mis eventos</a>` + H(e.title, `<div class="row-acts">${UI.status(e.status)}${e.status === 'open' ? '<button class="btn btn-s btn-sm" id="ev-edit">Editar</button><button class="btn btn-g btn-sm" id="ev-cancel">Cancelar evento</button>' : ''}</div>`) +
    `<div class="evsum"><span>${BR.icon('cal', 16)} ${U.fd(e.event_date)}${e.start_time ? ' · ' + e.start_time.slice(0, 5) : ''}</span><span>${BR.icon('pin', 16)} ${esc([e.venue, BR.muni(e.municipality_id), BR.island(e.island_id)].filter(Boolean).join(', '))}</span>${e.guests ? `<span>${BR.icon('user', 16)} ${e.guests} invitados</span>` : ''}${e.budget_cents ? `<span>Presupuesto ${U.eur(e.budget_cents)}</span>` : ''}${UI.demoTag(e.is_demo)}</div>
    <h3 style="margin-top:26px">Servicios solicitados</h3><div class="chips">${requests.map(r => `<span class="chip static">${esc(r.category)}${r.target_name ? ' · a ' + esc(r.target_name) : ''} ${UI.status(r.status)}</span>`).join('')}${e.status === 'open' ? '<button class="chip" id="add-req">+ Añadir servicio</button>' : ''}</div>
    <div class="sh" style="margin-top:30px"><h3>Propuestas (${props.length})</h3>${props.length ? `<div class="seg" role="group" aria-label="Vista"><button data-view="cards" aria-pressed="${view === 'cards'}">Tarjetas</button><button data-view="table" aria-pressed="${view === 'table'}">Tabla</button></div>` : ''}</div>
    ${!props.length ? UI.empty('Todavía no hay propuestas', 'Te avisaremos en cuanto llegue la primera. Suelen tardar unas horas.') : view === 'table' ? cmpTable(props) : Object.entries(byCat).map(([c, list]) => `<h4 class="cat-h">${esc(c)}</h4><div class="props">${list.map(propCard).join('')}</div>`).join('')}
    <p class="tiny soft">${BR.meta.settings.fees.payments_enabled ? '' : 'Los pagos online no están activados: solicitar reserva envía la petición al profesional, sin ningún cobro.'}</p>`;
  U.$$('[data-view]', el).forEach(b => b.addEventListener('click', () => { sessionStorage.setItem('cmp-view', b.dataset.view); eventDetail(el, id); }));
  U.$('#add-req', el)?.addEventListener('click', () => U.modal(`<h2 id="mt" class="mt">Añadir un servicio</h2><form id="ar" class="stack" style="margin-top:14px">${UI.field({ name: 'category_id', label: 'Servicio', type: 'select', options: UI.catOpts(true), required: true })}${UI.field({ name: 'details', label: 'Detalles', type: 'textarea', rows: 3 })}<button class="btn btn-p" type="submit">Pedir propuestas</button></form>`, b => {
    UI.onSubmit(U.$('#ar', b), async d => { await BR.post(`/events/${id}/requests`, { category_id: Number(d.category_id), details: d.details }); U.close(); U.toast('Servicio añadido'); eventDetail(el, id); }); }));
  U.$('#ev-cancel', el)?.addEventListener('click', async () => { if (!(await UI.confirm({ title: '¿Cancelar este evento?', text: 'Se avisará a los profesionales que te han enviado propuesta.', confirm: 'Cancelar evento', danger: true }))) return;
    try { await BR.post(`/events/${id}/cancel`); U.toast('Evento cancelado'); eventDetail(el, id); } catch (er) { U.toast(U.errMsg(er), 'bad'); } });
  U.$('#ev-edit', el)?.addEventListener('click', () => editEvent(e, () => eventDetail(el, id)));
  U.$$('[data-p]', el).forEach(b => b.addEventListener('click', () => propAction(b.dataset.p, props.find(p => p.id === b.dataset.id), e, () => eventDetail(el, id), b)));
}
function propCard(p) {
  const st = p.booking_status;
  return `<article class="prop${p.status === 'shortlisted' ? ' sel' : ''}${p.status === 'discarded' ? ' off' : ''}"><div class="who"><span class="ava">${UI.photo(p.cover, '')}</span><div><b><a href="#perfil/${esc(p.slug)}">${esc(p.business_name)}</a></b><br>${p.rating_count ? `<span class="rate tiny"><i></i>${U.rt(p.rating_avg)} · ${p.rating_count}</span>` : '<span class="tiny soft">Sin opiniones</span>'}${p.founder ? ' <span class="badge gold">Fundador</span>' : ''}</div></div>
   <div><div class="amt num">${U.eur(p.total_cents)}</div><span class="tiny soft">${Number(p.igic_rate) ? `IGIC ${p.igic_rate} % incluido (${U.eur(p.igic_cents)})` : 'Sin IGIC'}${p.travel_cents ? ` · desplazamiento ${U.eur(p.travel_cents)}` : ''}</span></div>
   <b>${esc(p.title)}</b>
   ${p.items.length ? `<ul>${p.items.map(i => `<li>${esc(i.description)}${Number(i.quantity) !== 1 ? ' × ' + i.quantity : ''} · ${U.eur(i.unit_price_cents * i.quantity)}</li>`).join('')}</ul>` : ''}
   ${p.includes ? `<p class="small"><b>Incluye:</b> ${esc(p.includes)}</p>` : ''}${p.excludes ? `<p class="small"><b>No incluye:</b> ${esc(p.excludes)}</p>` : ''}
   <p class="small soft">${p.availability_confirmed ? 'Disponible en tu fecha' : 'Disponibilidad por confirmar'}${p.deposit_pct ? ` · señal ${p.deposit_pct} %` : ''}${p.valid_until ? ` · válida hasta ${U.fd(p.valid_until)}` : ''}</p>
   ${p.cancellation_policy ? `<p class="small soft"><b>Cancelación:</b> ${esc(p.cancellation_policy)}</p>` : ''}${p.conditions ? `<p class="small soft"><b>Condiciones:</b> ${esc(p.conditions)}</p>` : ''}
   <div class="acts">${st ? `${UI.status(st)} <a class="btn btn-s btn-sm" href="#panel/reservas">Ver reserva</a>` : `<button class="btn btn-p btn-sm" data-p="book" data-id="${p.id}">Solicitar reserva</button>
    <button class="btn btn-s btn-sm" data-p="shortlist" data-id="${p.id}">${p.status === 'shortlisted' ? 'Quitar de preselección' : 'Preseleccionar'}</button><button class="btn btn-g btn-sm" data-p="discard" data-id="${p.id}">${p.status === 'discarded' ? 'Recuperar' : 'Descartar'}</button>`}
    <button class="btn btn-g btn-sm" data-p="msg" data-id="${p.id}" aria-label="Escribir a ${esc(p.business_name)}">${BR.icon('chat', 16)}</button></div>
  </article>`;
}
function cmpTable(props) {
  return UI.table([{ label: 'Profesional', render: p => `<a href="#perfil/${esc(p.slug)}">${esc(p.business_name)}</a><br><span class="tiny soft">${esc(p.category)}</span>` },
    { label: 'Propuesta', render: p => esc(p.title) }, { label: 'Total', cls: 'r', render: p => `<b class="num">${U.eur(p.total_cents)}</b>` },
    { label: 'IGIC', cls: 'r', render: p => Number(p.igic_rate) ? p.igic_rate + ' %' : '—' }, { label: 'Desplaz.', cls: 'r', render: p => p.travel_cents ? U.eur(p.travel_cents) : '—' },
    { label: 'Valoración', render: p => p.rating_count ? U.rt(p.rating_avg) + ` (${p.rating_count})` : '—' }, { label: 'Señal', render: p => p.deposit_pct ? p.deposit_pct + ' %' : '—' },
    { label: 'Válida hasta', render: p => p.valid_until ? U.fd(p.valid_until) : '—' }, { label: 'Estado', render: p => p.booking_status ? UI.status(p.booking_status) : UI.status(p.status) },
    { label: '', render: p => p.booking_status ? '' : `<button class="btn btn-p btn-sm" data-p="book" data-id="${p.id}">Reservar</button>` }], props);
}
async function propAction(a, p, e, done, btn) {
  try {
    if (a === 'shortlist' || a === 'discard') { await UI.run(btn, () => BR.post(`/proposals/${p.id}/${a}`)); return done(); }
    if (a === 'msg') { const r = p.conversation_id ? { conversation_id: p.conversation_id } : null; if (r) return BR.panelNav('mensajes', r.conversation_id);
      const d = await UI.confirm({ title: `Escribir a ${p.business_name}`, confirm: 'Enviar', reason: 'required', reasonLabel: 'Mensaje' }); if (!d) return;
      const c = await BR.post('/conversations', { profile_id: p.profile_id, event_id: e.id, body: d.reason }); return BR.panelNav('mensajes', c.conversation_id); }
    if (a === 'book') {
      const d = await UI.confirm({ title: 'Solicitar reserva', text: `${p.business_name} · ${U.eur(p.total_cents)}. El profesional tendrá que aceptarla. ${BR.meta.settings.fees.payments_enabled ? '' : 'No se cobra nada a través de Brindo.'}`, confirm: 'Solicitar reserva', reason: true, reasonLabel: 'Mensaje para el profesional (opcional)' });
      if (!d) return; await BR.post(`/proposals/${p.id}/book`, { note: d.reason }); U.toast('Reserva solicitada'); return done();
    }
  } catch (er) { U.toast(U.errMsg(er), 'bad'); }
}
function editEvent(e, done) {
  U.modal(`<h2 id="mt" class="mt">Editar evento</h2><form id="ee" class="fgrid" style="margin-top:14px">${UI.fields([
    { name: 'title', label: 'Nombre', required: true, value: e.title, full: true }, { name: 'event_type', label: 'Tipo', type: 'select', options: BR.meta.event_types, value: e.event_type, required: true, placeholder: false },
    { name: 'event_date', label: 'Fecha', type: 'date', value: e.event_date, required: true, min: U.today() }, { name: 'start_time', label: 'Inicio', type: 'time', value: e.start_time?.slice(0, 5) }, { name: 'end_time', label: 'Fin', type: 'time', value: e.end_time?.slice(0, 5) },
    { name: 'island_id', label: 'Isla', type: 'select', options: UI.islandOpts(), value: e.island_id, required: true, placeholder: false }, { name: 'municipality_id', label: 'Municipio', type: 'select', options: UI.muniOpts(e.island_id), value: e.municipality_id },
    { name: 'venue', label: 'Lugar', value: e.venue }, { name: 'guests', label: 'Invitados', type: 'number', value: e.guests }, { name: 'budget', label: 'Presupuesto (€)', type: 'number', value: UI.euros(e.budget_cents) },
    { name: 'description', label: 'Descripción', type: 'textarea', value: e.description, full: true }, { name: 'extra_info', label: 'Información adicional', type: 'textarea', rows: 2, value: e.extra_info, full: true }])}
    <div class="row-acts full"><button class="btn btn-p" type="submit">Guardar</button></div></form>`, b => {
    const f = U.$('#ee', b); UI.linkGeo(f);
    UI.onSubmit(f, async d => { await BR.patch('/events/' + e.id, { ...d, island_id: Number(d.island_id), municipality_id: d.municipality_id ? Number(d.municipality_id) : null }); U.close(); U.toast('Evento actualizado'); done(); });
  }, { wide: true });
}

/* ---- reservas (cliente y profesional) ---- */
const ACTION_LABEL = { accept: 'Aceptar', reject: 'Rechazar', confirm: 'Confirmar', complete: 'Marcar como completada', cancel: 'Cancelar', dispute: 'Abrir disputa' };
BR.S.reservas = { label: 'Reservas', icon: 'book', render: async el => {
  const { items } = await BR.get('/bookings');
  el.innerHTML = H('Reservas') + `<p class="soft small">${BR.meta.settings.fees.payments_enabled ? '' : 'Los pagos online no están activados: las reservas registran el acuerdo y no cobran nada. La comisión que aparece es una estimación.'}</p>` +
    (items.length ? `<div class="list">${items.map(b => `<div class="req"><div><b class="lg">${esc(b.event_title)}</b> ${UI.demoTag(b.is_demo)}<div class="d"><span>${U.fd(b.event_date)}</span><span>${b.side === 'pro' ? 'Cliente: ' + esc(b.client_name) : esc(b.business_name)}</span><span>${esc(b.proposal_title)}</span><b class="num">${U.eur(b.amount_cents)}</b></div></div>
      <div class="row-acts">${UI.status(b.status)}<button class="btn btn-s btn-sm" data-bk="${b.id}">Gestionar</button></div></div>`).join('')}</div>` : UI.empty('No tienes reservas', BR.has('professional') ? 'Cuando un cliente solicite reserva con una de tus propuestas aparecerá aquí.' : 'Elige una propuesta en tus eventos y solicita la reserva.'));
  U.$$('[data-bk]', el).forEach(b => b.addEventListener('click', () => bookingModal(b.dataset.bk, () => BR.S.reservas.render(el))));
} };
async function bookingModal(id, done) {
  const { booking: b, side, actions, history } = await BR.get('/bookings/' + id);
  U.modal(`<h2 id="mt" class="mt">${esc(b.event_title)}</h2><p class="soft">${esc(b.business_name)} · ${U.fd(b.event_date)} · ${UI.status(b.status)}</p>
    <dl class="review"><dt>Importe acordado</dt><dd class="num">${U.eur(b.amount_cents)}</dd>${side === 'pro' ? `<dt>Comisión estimada</dt><dd>${U.eur(b.commission_estimated_cents)}${b.commission_waived_reason ? ' · ' + esc(b.commission_waived_reason) : ''} <span class="tiny soft">(no se cobra mientras los pagos no estén activos)</span></dd>` : ''}
    <dt>Pago</dt><dd>${UI.status(b.payment_status)}</dd>${b.note ? `<dt>Mensaje</dt><dd>${esc(b.note)}</dd>` : ''}${b.cancel_reason ? `<dt>Motivo de cancelación</dt><dd>${esc(b.cancel_reason)}</dd>` : ''}${b.dispute_reason ? `<dt>Disputa</dt><dd>${esc(b.dispute_reason)}</dd>` : ''}</dl>
    <h3 style="margin-top:16px">Historial</h3><ol class="hist">${history.map(h => `<li><b>${UI.statusText(h.to_status)}</b> · ${U.fdt(h.created_at)}${h.by_name ? ' · ' + esc(h.by_name.split(' ')[0]) : ''}${h.note ? `<br><span class="small soft">${esc(h.note)}</span>` : ''}</li>`).join('')}</ol>
    <div class="row-acts" style="margin-top:18px">${actions.map(a => `<button class="btn ${['accept', 'confirm', 'complete'].includes(a) ? 'btn-p' : a === 'cancel' || a === 'dispute' || a === 'reject' ? 'btn-g' : 'btn-s'} btn-sm" data-ba="${a}">${ACTION_LABEL[a]}</button>`).join('')}
    ${side === 'client' && b.status === 'completed' ? '<button class="btn btn-d btn-sm" data-ba="review">Valorar</button>' : ''}<button class="btn btn-g btn-sm" data-act="mclose">Cerrar</button></div>`, box => {
    U.$$('[data-ba]', box).forEach(btn => btn.addEventListener('click', async () => {
      const a = btn.dataset.ba;
      if (a === 'review') return reviewModal(b, done);
      const need = a === 'cancel' || a === 'dispute';
      const d = await UI.confirm({ title: ACTION_LABEL[a] + ' la reserva', text: a === 'complete' ? 'Confirma que el servicio se ha prestado.' : a === 'accept' ? 'Ese día quedará reservado en tu calendario.' : '', confirm: ACTION_LABEL[a], danger: ['cancel', 'dispute', 'reject'].includes(a), reason: need ? 'required' : a === 'reject', reasonLabel: 'Motivo' });
      if (!d) return;
      try { await BR.post(`/bookings/${b.id}/${a}`, { reason: d.reason }); U.toast('Reserva actualizada'); done(); } catch (e) { U.toast(U.errMsg(e), 'bad'); }
    }));
  });
}
function reviewModal(b, done) {
  U.modal(`<h2 id="mt" class="mt">Valorar a ${esc(b.business_name)}</h2><form id="rv" class="stack" style="margin-top:14px">
    <fieldset class="stars-in"><legend class="lbl">Puntuación</legend>${[5, 4, 3, 2, 1].map(n => `<label><input type="radio" name="rating" value="${n}" ${n === 5 ? 'checked' : ''}> ${n} ★</label>`).join('')}</fieldset>
    ${UI.field({ name: 'body', label: 'Tu opinión', type: 'textarea', rows: 4, required: true, help: 'Se publicará tras una revisión del equipo de Brindo.' })}<button class="btn btn-p" type="submit">Enviar opinión</button></form>`, box => {
    UI.onSubmit(U.$('#rv', box), async d => { await BR.post(`/bookings/${b.id}/review`, { rating: Number(U.$('[name=rating]:checked', box).value), body: d.body || '' }); U.close(); U.toast('Gracias. Tu opinión se publicará tras revisarla.'); done(); });
  });
}

/* ---- mensajes ---- */
BR.S.mensajes = { label: 'Mensajes', icon: 'chat', render: async (el, id) => {
  const { items } = await BR.get('/conversations');
  if (!items.length) { el.innerHTML = H('Mensajes') + UI.empty('No tienes conversaciones', BR.has('professional') ? 'Podrás escribir a los clientes de las solicitudes a las que respondas.' : 'Escribe a un profesional desde su perfil o desde una propuesta.'); return; }
  const cur = id || items[0].id;
  el.innerHTML = H('Mensajes') + `<div class="thread"><div class="ls" role="list">${items.map(c => `<a role="listitem" href="#panel/mensajes/${c.id}" aria-current="${c.id === cur}"><span class="ava">${BR.icon(c.i_am_pro ? 'user' : 'music', 22)}</span><span><b>${esc(c.i_am_pro ? c.client_name : c.business_name)}</b>${c.unread ? ` <span class="n">${c.unread}</span>` : ''}<br><span class="tiny soft">${esc(c.event_title || 'Consulta')}</span></span></a>`).join('')}</div>
    <div class="msgs" id="msgs">${UI.loading()}</div></div>`;
  const box = U.$('#msgs', el);
  const draw = async (scroll = true) => {
    const r = await BR.get(`/conversations/${cur}/messages`);
    const c = r.conversation;
    box.innerHTML = `<div class="mh"><b>${esc(c.i_am_pro ? items.find(x => x.id === cur)?.client_name : c.business_name)}</b>${c.event ? ` · <span class="soft">${esc(c.event.title)} (${U.fd(c.event.event_date)})</span>` : ''}${!c.i_am_pro ? ` · <a href="#perfil/${esc(c.slug)}">Ver perfil</a>` : ''}</div>
      <div class="sc" id="sc">${r.messages.map(m => `<div class="bub ${m.mine ? 'me' : 'th'}">${esc(m.body)}<small>${U.fdt(m.created_at)}${m.mine ? (m.read ? ' · leído' : ' · enviado') : ''}</small></div>`).join('')}</div>
      <form id="mf"><label class="sr" for="mtxt">Mensaje</label><input class="inp" id="mtxt" name="body" autocomplete="off" placeholder="Escribe un mensaje…" maxlength="4000" required><button class="btn btn-d" type="submit">${BR.icon('send', 18)}<span class="sr">Enviar</span></button></form>`;
    const sc = U.$('#sc', box); if (scroll) sc.scrollTop = sc.scrollHeight;
    U.$('#mf', box).addEventListener('submit', async e => { e.preventDefault(); const t = U.$('#mtxt', box); const v = t.value.trim(); if (!v) return; t.disabled = true;
      try { await BR.post(`/conversations/${cur}/messages`, { body: v }); t.value = ''; await draw(); } catch (er) { U.toast(U.errMsg(er), 'bad'); } t.disabled = false; U.$('#mtxt', box)?.focus(); });
  };
  await draw();
  BR.poll = setInterval(() => { if (document.hidden || !document.body.contains(box) || U.$('#mtxt', box)?.value) return; draw(false).catch(() => {}); }, 15000);
  BR.loadMe();
} };

BR.S.favoritos = { label: 'Favoritos', icon: 'heart', render: async el => {
  const { items } = await BR.get('/favorites');
  el.innerHTML = H('Favoritos') + (items.length ? `<div class="grid">${items.map((p, i) => BR.card({ ...p, is_favorite: true }, i)).join('')}</div>` : UI.empty('No has guardado a nadie todavía', 'Pulsa el corazón en un perfil para guardarlo aquí.', '<a class="btn btn-s" href="#buscar">Explorar profesionales</a>'));
} };

BR.S.avisos = { label: 'Avisos', icon: 'inbox', render: async el => {
  const { items } = await BR.get('/notifications');
  el.innerHTML = H('Avisos', items.some(n => !n.read_at) ? '<button class="btn btn-s btn-sm" id="rall">Marcar todo como leído</button>' : '') + (items.length ? `<ul class="notes">${items.map(n => `<li class="${n.read_at ? '' : 'unread'}"><a href="#${esc(n.link || 'panel')}"><b>${esc(n.title)}</b><span>${esc(n.body || '')}</span><small>${U.fdt(n.created_at)}</small></a></li>`).join('')}</ul>` : UI.empty('No tienes avisos'));
  U.$('#rall', el)?.addEventListener('click', async () => { await BR.post('/notifications/read-all'); await BR.loadMe(); BR.S.avisos.render(el); });
} };

/* ---- soporte ---- */
BR.S.soporte = { label: 'Ayuda', icon: 'shield', render: async (el, id) => {
  if (id) {
    const { ticket: t, messages } = await BR.get('/support/tickets/' + id);
    el.innerHTML = `<a class="link small" href="#panel/soporte">Todas mis consultas</a>` + H(t.subject, UI.status(t.status)) + `<div class="tk">${messages.map(m => `<div class="bub ${m.mine ? 'me' : 'th'}">${esc(m.body)}<small>${U.fdt(m.created_at)}${m.mine ? '' : ' · Equipo Brindo'}</small></div>`).join('')}</div>
      <form id="tr" class="stack" style="margin-top:16px">${UI.field({ name: 'body', label: 'Responder', type: 'textarea', rows: 3, required: true })}<button class="btn btn-d" type="submit">Enviar</button></form>`;
    UI.onSubmit(U.$('#tr', el), async d => { await BR.post(`/support/tickets/${id}/messages`, { body: d.body || '' }); BR.S.soporte.render(el, id); });
    return;
  }
  const { items } = await BR.get('/support/tickets');
  el.innerHTML = H('Ayuda y soporte') + `<form id="nt" class="fgrid card-b">${UI.fields([{ name: 'subject', label: 'Asunto', required: true, full: true }, { name: 'body', label: '¿En qué te ayudamos?', type: 'textarea', required: true, full: true }])}<div class="row-acts full"><button class="btn btn-p" type="submit">Enviar consulta</button></div></form>
    <h3 style="margin-top:26px">Mis consultas</h3>${items.length ? `<div class="list">${items.map(t => `<a class="req link-row" href="#panel/soporte/${t.id}"><div><b>${esc(t.subject)}</b><div class="d"><span>${U.fdt(t.updated_at)}</span></div></div>${UI.status(t.status)}</a>`).join('')}</div>` : '<p class="soft">No has abierto ninguna consulta.</p>'}`;
  UI.onSubmit(U.$('#nt', el), async d => { const t = await BR.post('/support/tickets', { subject: d.subject || '', body: d.body || '' }); U.toast('Consulta enviada'); BR.panelNav('soporte', t.id); });
} };

/* ---- cuenta ---- */
BR.S.cuenta = { label: 'Mi cuenta', icon: 'user', render: async el => {
  const u = BR.me.user;
  const { sessions } = await BR.get('/auth/sessions');
  el.innerHTML = H('Mi cuenta') + `<div class="stack-l">
   <form id="acc" class="fgrid card-b"><h3 class="full">Datos personales</h3>${UI.fields([{ name: 'full_name', label: 'Nombre', value: u.full_name, required: true }, { name: 'email', label: 'Correo', value: u.email, type: 'email' },
    { name: 'phone', label: 'Teléfono', value: u.phone || '', type: 'tel' }, { name: 'island_id', label: 'Isla', type: 'select', options: UI.islandOpts(), value: u.island_id }, { name: 'municipality_id', label: 'Municipio', type: 'select', options: UI.muniOpts(u.island_id), value: u.municipality_id }])}
    <div class="row-acts full"><button class="btn btn-d" type="submit">Guardar</button><span class="tiny soft">Para cambiar el correo escribe a soporte.</span></div></form>
   <form id="pw" class="fgrid card-b"><h3 class="full">Contraseña</h3>${UI.fields([{ name: 'current', label: 'Actual', type: 'password', required: true, autocomplete: 'current-password' }, { name: 'password', label: 'Nueva', type: 'password', required: true, autocomplete: 'new-password', help: 'Mínimo 10 caracteres, con letras y números' }])}<div class="row-acts full"><button class="btn btn-d" type="submit">Cambiar contraseña</button></div></form>
   <div class="card-b"><h3>Verificación en dos pasos</h3><p class="soft small">Protege tu cuenta con un código de una app autenticadora (Google Authenticator, Authy, 1Password…).${BR.isStaff() ? ' Recomendado para cuentas de administración.' : ''}</p><div id="mfa">${u.mfa_enabled ? `<p>${UI.status('active')} Activada</p><button class="btn btn-s btn-sm" id="mfa-off">Desactivar</button>` : '<button class="btn btn-d btn-sm" id="mfa-on">Activar</button>'}</div></div>
   <div class="card-b"><h3>Sesiones abiertas</h3>${UI.table([{ label: 'Dispositivo', render: s => esc((s.user_agent || '').slice(0, 60) || 'Desconocido') + (s.current ? ' <span class="badge ok">Esta</span>' : '') }, { label: 'IP', k: 'ip' }, { label: 'Último uso', render: s => U.fdt(s.last_seen_at) },
     { label: '', render: s => s.current ? '' : `<button class="btn btn-g btn-sm" data-ses="${s.id}">Cerrar</button>` }], sessions)}<button class="btn btn-s btn-sm" id="out-all" style="margin-top:12px">Cerrar todas las sesiones</button></div>
   <div class="card-b"><h3>Tus datos</h3><p class="soft small">Descarga una copia de tus datos o borra tu cuenta. Los datos de reservas se conservan anonimizados el tiempo que exige la ley.</p><div class="row-acts"><a class="btn btn-s btn-sm" href="/api/me/export" download>Descargar mis datos</a>${u.roles.includes('superadmin') ? '' : '<button class="btn btn-g btn-sm danger" id="del">Borrar mi cuenta</button>'}</div></div></div>`;
  const acc = U.$('#acc', el); U.$('[name=email]', acc).disabled = true; UI.linkGeo(acc);
  UI.onSubmit(acc, async d => { await BR.patch('/me', { full_name: d.full_name, phone: d.phone, island_id: d.island_id ? Number(d.island_id) : null, municipality_id: d.municipality_id ? Number(d.municipality_id) : null }); await BR.loadMe(); U.toast('Datos guardados'); });
  UI.onSubmit(U.$('#pw', el), async (d, f) => { await BR.post('/auth/password/change', { current: d.current || '', password: d.password || '' }); f.reset(); U.toast('Contraseña cambiada. Se han cerrado tus otras sesiones.'); });
  U.$('#mfa-on', el)?.addEventListener('click', async () => {
    const s = await BR.post('/auth/mfa/setup');
    U.$('#mfa', el).innerHTML = `<ol class="small"><li>Añade una cuenta en tu app autenticadora con esta clave: <code class="key">${esc(s.secret.match(/.{1,4}/g).join(' '))}</code> <span class="tiny soft">(o abre <a href="${esc(s.otpauth)}">este enlace</a> en el móvil)</span></li><li>Escribe el código de 6 dígitos que muestra la app.</li></ol>
      <form id="mfa-f" class="row-acts">${UI.field({ name: 'code', label: 'Código', maxlength: 6, autocomplete: 'one-time-code', required: true })}<button class="btn btn-d btn-sm" type="submit">Activar</button></form>`;
    UI.onSubmit(U.$('#mfa-f', el), async d => { await BR.post('/auth/mfa/enable', { code: d.code || '' }); await BR.loadMe(); U.toast('Verificación en dos pasos activada'); BR.S.cuenta.render(el); });
  });
  U.$('#mfa-off', el)?.addEventListener('click', () => U.modal(`<h2 id="mt" class="mt">Desactivar la verificación en dos pasos</h2><form id="mo" class="stack" style="margin-top:14px">${UI.field({ name: 'password', label: 'Contraseña', type: 'password', required: true })}${UI.field({ name: 'code', label: 'Código actual', required: true, maxlength: 6 })}<button class="btn btn-d" type="submit">Desactivar</button></form>`, b => {
    UI.onSubmit(U.$('#mo', b), async d => { await BR.post('/auth/mfa/disable', { password: d.password || '', code: d.code || '' }); U.close(); await BR.loadMe(); U.toast('Desactivada'); BR.S.cuenta.render(el); }); }));
  U.$$('[data-ses]', el).forEach(b => b.addEventListener('click', async () => { await UI.run(b, () => BR.del('/auth/sessions/' + b.dataset.ses), 'Sesión cerrada'); BR.S.cuenta.render(el); }));
  U.$('#out-all', el).addEventListener('click', async () => { if (!(await UI.confirm({ title: '¿Cerrar todas las sesiones?', text: 'Tendrás que volver a entrar en todos tus dispositivos, también en este.', confirm: 'Cerrar todas' }))) return; await BR.post('/auth/logout-all'); BR.me = null; BR.renderHeader(); location.hash = 'entrar'; });
  U.$('#del', el)?.addEventListener('click', () => U.modal(`<h2 id="mt" class="mt">Borrar mi cuenta</h2><p class="soft">Se anonimizarán tus datos personales y no podrás volver a entrar. Esta acción no se puede deshacer.</p><form id="dl" class="stack" style="margin-top:14px">${UI.field({ name: 'password', label: 'Escribe tu contraseña para confirmar', type: 'password', required: true })}<button class="btn btn-danger" type="submit">Borrar definitivamente</button></form>`, b => {
    UI.onSubmit(U.$('#dl', b), async d => { await BR.post('/me/delete', { password: d.password || '' }); U.close(); BR.me = null; BR.renderHeader(); location.hash = 'inicio'; U.toast('Tu cuenta se ha borrado'); }); }));
} };

/* =================== ORGANIZADOR =================== */
const KINDS = [['empresa', 'Empresa'], ['ayuntamiento', 'Ayuntamiento'], ['hotel', 'Hotel'], ['comision_fiestas', 'Comisión de fiestas'], ['asociacion', 'Asociación'], ['productora', 'Productora'], ['discoteca', 'Discoteca o sala'], ['otro', 'Otro']];
BR.KINDS = KINDS;
BR.S.empresa = { label: 'Empresa', icon: 'briefcase', render: async el => {
  const { company: c } = await BR.get('/org/company');
  const owner = c.member_role === 'owner';
  el.innerHTML = H('Datos de la empresa') + `<form id="co" class="fgrid card-b">${UI.fields([{ name: 'legal_name', label: 'Razón social o nombre', value: c.legal_name, required: true }, { name: 'trade_name', label: 'Nombre comercial', value: c.trade_name },
    { name: 'kind', label: 'Tipo', type: 'select', options: KINDS, value: c.kind, placeholder: false }, { name: 'tax_id', label: 'CIF/NIF', value: c.tax_id }, { name: 'address', label: 'Dirección fiscal', value: c.address, full: true },
    { name: 'island_id', label: 'Isla', type: 'select', options: UI.islandOpts(), value: c.island_id }, { name: 'municipality_id', label: 'Municipio', type: 'select', options: UI.muniOpts(c.island_id), value: c.municipality_id },
    { name: 'phone', label: 'Teléfono', value: c.phone }, { name: 'email', label: 'Correo de facturación', type: 'email', value: c.email }])}
    <div class="row-acts full">${owner ? '<button class="btn btn-d" type="submit">Guardar</button>' : '<p class="tiny soft">Solo la persona titular puede editar estos datos.</p>'}</div></form>`;
  const f = U.$('#co', el); UI.linkGeo(f); if (!owner) U.$$('input,select', f).forEach(i => i.disabled = true);
  UI.onSubmit(f, async d => { await BR.put('/org/company', { ...d, island_id: d.island_id ? Number(d.island_id) : null, municipality_id: d.municipality_id ? Number(d.municipality_id) : null }); U.toast('Datos guardados'); });
} };
BR.S.equipo = { label: 'Equipo', icon: 'user', render: async el => {
  const r = await BR.get('/org/members');
  el.innerHTML = H('Personas autorizadas') + `<p class="soft small">Pueden publicar y gestionar los eventos de la empresa, ver propuestas y reservas. Solo la persona titular edita los datos fiscales y el equipo.</p>` +
    UI.table([{ label: 'Nombre', k: 'full_name' }, { label: 'Correo', k: 'email' }, { label: 'Rol', render: m => m.member_role === 'owner' ? 'Titular' : 'Colaborador/a' }, { label: 'Desde', render: m => U.fd(m.created_at) },
      { label: '', render: m => r.can_manage && m.member_role !== 'owner' ? `<button class="btn btn-g btn-sm" data-rm="${m.id}">Quitar</button>` : '' }], r.members) +
    (r.invites.length ? `<h3 style="margin-top:20px">Invitaciones pendientes</h3>${UI.table([{ label: 'Correo', k: 'email' }, { label: 'Enviada', render: i => U.fd(i.created_at) }, { label: '', render: i => r.can_manage ? `<button class="btn btn-g btn-sm" data-inv="${i.id}">Anular</button>` : '' }], r.invites)}` : '') +
    (r.can_manage ? `<form id="inv" class="row-acts card-b" style="margin-top:20px">${UI.field({ name: 'email', label: 'Invitar por correo', type: 'email', required: true })}<button class="btn btn-d" type="submit">Invitar</button></form>` : '');
  UI.onSubmit(U.$('#inv', el) || document.createElement('form'), async d => { await BR.post('/org/members', { email: d.email || '' }); U.toast('Invitación enviada'); BR.S.equipo.render(el); });
  U.$$('[data-rm]', el).forEach(b => b.addEventListener('click', async () => { if (!(await UI.confirm({ title: '¿Quitar a esta persona?', text: 'Dejará de ver los eventos de la empresa.', confirm: 'Quitar', danger: true }))) return; await UI.run(b, () => BR.del('/org/members/' + b.dataset.rm), 'Persona quitada'); BR.S.equipo.render(el); }));
  U.$$('[data-inv]', el).forEach(b => b.addEventListener('click', async () => { await UI.run(b, () => BR.del('/org/invites/' + b.dataset.inv), 'Invitación anulada'); BR.S.equipo.render(el); }));
} };
BR.S.gasto = { label: 'Gasto registrado', icon: 'bars', render: async el => {
  const s = await BR.get('/org/summary');
  el.innerHTML = H('Gasto registrado') + UI.kpis([{ label: 'Eventos', value: s.events.total }, { label: 'Abiertos', value: s.events.open }, { label: 'Gasto registrado', value: U.eur(s.spend_registered_cents), sub: 'Reservas confirmadas o completadas' }]) +
    `<div class="two" style="margin-top:24px"><div><h3>Por evento</h3>${UI.table([{ label: 'Evento', render: e => `<a href="#panel/eventos/${e.id}">${esc(e.title)}</a>` }, { label: 'Fecha', render: e => U.fd(e.event_date) }, { label: 'Gasto', cls: 'r', render: e => U.eur(e.spend_cents) }], s.by_event, { empty: 'Sin eventos' })}</div>
    <div><h3>Profesionales contratados</h3>${UI.table([{ label: 'Profesional', render: p => `<a href="#perfil/${esc(p.slug)}">${esc(p.business_name)}</a>` }, { label: 'Reservas', k: 'bookings' }, { label: 'Importe', cls: 'r', render: p => U.eur(p.amount_cents) }], s.hired, { empty: 'Aún no has contratado a nadie' })}</div></div>
    <p class="tiny soft">Importes acordados en las reservas. ${BR.meta.settings.fees.payments_enabled ? '' : 'No son pagos procesados por Brindo.'}</p>`;
} };
BR.S.plan = { label: 'Plan Organizador', icon: 'star', render: async el => {
  const s = await BR.get('/org/subscription'); const p = s.plans[0];
  el.innerHTML = H('Plan Organizador') + (s.current ? `<div class="card-b"><p>Estado: ${UI.status(s.current.status)} · ${esc(s.current.name)}</p>${s.current.status === 'pending_payment_setup' ? '<p class="soft small">Hemos recibido tu solicitud. Como los pagos online aún no están activos, el equipo de Brindo se pondrá en contacto contigo para activarlo. No se ha cobrado nada.</p>' : ''}</div>` : '') +
    (p ? `<div class="plan card-b"><h3>${esc(p.name)} · ${U.eur(p.price_cents)}/mes</h3><ul class="ticks">${p.features.map(f => `<li>${esc(f)}</li>`).join('')}</ul>${!s.current && BR.me.company?.member_role === 'owner' ? '<button class="btn btn-p" id="req">Solicitar el plan</button>' : ''}<p class="tiny soft">${s.payments_enabled ? '' : 'Sin cobro online por ahora: al solicitarlo, el equipo te contactará.'}</p></div>` : '<p class="soft">No hay planes disponibles.</p>');
  U.$('#req', el)?.addEventListener('click', async b => { await UI.run(b.currentTarget, () => BR.post('/org/subscription/request'), 'Solicitud enviada'); BR.S.plan.render(el); });
} };

/* =================== COLABORADOR =================== */
BR.S['colab-resumen'] = { label: 'Resumen', icon: 'home', render: async el => {
  const s = await BR.get('/collab/summary'); const c = Object.fromEntries(s.contacts.map(x => [x.status, x.n]));
  el.innerHTML = H('Resumen comercial') + UI.kpis([{ label: 'Contactos', value: s.contacts.reduce((a, x) => a + x.n, 0) }, { label: 'Invitados', value: c.invited || 0 }, { label: 'Profesionales dados de alta', value: s.referred.total, hot: s.referred.total > 0 },
    { label: 'Aprobados', value: s.referred.approved }, { label: 'Propuestas de tus referidos', value: s.activity.proposals }, { label: 'Contrataciones de tus referidos', value: s.activity.bookings }]) +
    `<div class="card-b" style="margin-top:24px"><h3>Tu enlace de invitación</h3><p class="soft small">Quien se registre con este enlace queda asociado a ti. Código: <b>${esc(s.referral_code)}</b></p><div class="row-acts"><input class="inp" readonly value="${esc(s.invite_url)}" id="iurl" aria-label="Enlace de invitación"><button class="btn btn-d btn-sm" id="copy">Copiar</button></div></div>
    <div class="card-b" style="margin-top:16px"><h3>Comisiones</h3><p class="soft small">${s.commissions.enabled ? 'Activadas: ' + esc(s.commissions.rule) : 'Las comisiones para colaboradores están desactivadas hasta que se aprueben sus condiciones por escrito.'}</p></div>`;
  U.$('#copy', el).addEventListener('click', async () => { try { await navigator.clipboard.writeText(U.$('#iurl').value); U.toast('Enlace copiado'); } catch { U.$('#iurl').select(); } });
} };
BR.S.contactos = { label: 'Contactos', icon: 'list', render: async el => {
  const { items } = await BR.get('/collab/contacts');
  el.innerHTML = H('Contactos', '<button class="btn btn-p btn-sm" id="new">Nuevo contacto</button>') + UI.table([{ label: 'Nombre', render: c => `<b>${esc(c.name)}</b><br><span class="tiny soft">${esc(c.business_name || '')}</span>` }, { label: 'Categoría', render: c => esc(c.category || '—') },
    { label: 'Contacto', render: c => esc([c.phone, c.email].filter(Boolean).join(' · ') || '—') }, { label: 'Estado', render: c => UI.status(c.status) },
    { label: '', render: c => `<div class="row-acts">${c.email && !['registered', 'approved'].includes(c.status) ? `<button class="btn btn-s btn-sm" data-c="invite" data-id="${c.id}">Invitar</button>` : ''}<button class="btn btn-g btn-sm" data-c="edit" data-id="${c.id}">Editar</button><button class="btn btn-g btn-sm" data-c="del" data-id="${c.id}">Borrar</button></div>` }], items, { empty: 'Aún no has registrado contactos' }) +
    '<p class="tiny soft">Registra solo contactos que hayan aceptado que les escribamos.</p>';
  const form = (c = {}) => U.modal(`<h2 id="mt" class="mt">${c.id ? 'Editar' : 'Nuevo'} contacto</h2><form id="cf" class="fgrid" style="margin-top:14px">${UI.fields([{ name: 'name', label: 'Nombre', required: true, value: c.name }, { name: 'business_name', label: 'Negocio', value: c.business_name },
    { name: 'category_id', label: 'Categoría', type: 'select', options: UI.catOpts(), value: c.category_id }, { name: 'island_id', label: 'Isla', type: 'select', options: UI.islandOpts(), value: c.island_id },
    { name: 'phone', label: 'Teléfono', value: c.phone }, { name: 'email', label: 'Correo', type: 'email', value: c.email }, ...(c.id ? [{ name: 'status', label: 'Estado', type: 'select', options: [['contacted', 'Contactado'], ['invited', 'Invitado'], ['declined', 'No interesado']], value: c.status, placeholder: false }] : []),
    { name: 'notes', label: 'Notas', type: 'textarea', rows: 2, value: c.notes, full: true }])}<div class="row-acts full"><button class="btn btn-p" type="submit">Guardar</button></div></form>`, b => {
    UI.onSubmit(U.$('#cf', b), async d => { const body = { ...d, category_id: d.category_id ? Number(d.category_id) : null, island_id: d.island_id ? Number(d.island_id) : null };
      await (c.id ? BR.patch('/collab/contacts/' + c.id, body) : BR.post('/collab/contacts', body)); U.close(); U.toast('Contacto guardado'); BR.S.contactos.render(el); }); });
  U.$('#new', el).addEventListener('click', () => form());
  U.$$('[data-c]', el).forEach(b => b.addEventListener('click', async () => { const c = items.find(x => x.id === b.dataset.id);
    if (b.dataset.c === 'edit') return form(c);
    if (b.dataset.c === 'invite') { await UI.run(b, () => BR.post(`/collab/contacts/${c.id}/invite`), 'Invitación enviada'); return BR.S.contactos.render(el); }
    if (await UI.confirm({ title: '¿Borrar este contacto?', confirm: 'Borrar', danger: true })) { await BR.del('/collab/contacts/' + c.id); BR.S.contactos.render(el); } }));
} };
BR.S.referidos = { label: 'Referidos', icon: 'star', render: async el => {
  const { items } = await BR.get('/collab/referrals');
  el.innerHTML = H('Profesionales referidos') + '<p class="soft small">Ves el estado de alta y la actividad agregada. Las conversaciones y los datos de clientes son privados.</p>' +
    UI.table([{ label: 'Profesional', render: r => r.slug && r.profile_status === 'approved' ? `<a href="#perfil/${esc(r.slug)}">${esc(r.name)}</a>` : esc(r.name) }, { label: 'Categoría', render: r => esc(r.category || '—') },
      { label: 'Alta', render: r => U.fd(r.created_at) }, { label: 'Perfil', render: r => r.profile_status ? UI.status(r.profile_status) : '—' }, { label: 'Propuestas', k: 'proposals', cls: 'r' }, { label: 'Contrataciones', k: 'bookings', cls: 'r' }], items, { empty: 'Todavía no hay profesionales registrados con tu enlace' });
} };
}
