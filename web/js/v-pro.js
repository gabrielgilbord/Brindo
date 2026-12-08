/* Brindo · panel del profesional. */
{
const U = BR.U, UI = BR.UI, esc = U.esc, H = BR.H;
const UNITS = [['evento', 'por evento'], ['hora', 'por hora'], ['persona', 'por persona'], ['dia', 'por día']];

BR.S['pro-resumen'] = { label: 'Resumen', icon: 'home', render: async el => {
  const [st, prof, rq] = await Promise.all([BR.get('/pro/stats'), BR.get('/pro/profile'), BR.get('/pro/requests')]);
  const p = prof.profile; const pend = rq.items.filter(r => !r.proposal_id && !r.declined).length;
  const statusMsg = { draft: 'Tu perfil está en borrador. Complétalo y envíalo a revisión para recibir solicitudes.', pending: 'Tu perfil está en revisión. Te avisaremos cuando esté publicado.',
    rejected: 'Tu perfil necesita cambios: ' + (p.review_note || ''), suspended: 'Tu perfil está suspendido: ' + (p.review_note || ''), approved: '' }[p.status];
  el.innerHTML = H('Resumen', `${UI.status(p.status)}${p.founder ? ` <span class="badge gold">Fundador n.º ${p.founder_number}</span>` : ''}`) +
    (statusMsg ? `<div class="alert ${p.status === 'approved' ? '' : 'warn'}">${esc(statusMsg)} <a href="#panel/perfil">Ir a mi perfil</a></div>` : '') +
    UI.kpis([{ label: 'Solicitudes por responder', value: pend, hot: pend > 0 }, { label: 'Visitas al perfil (30 días)', value: U.n(st.views_30d) }, { label: 'Propuestas enviadas', value: st.proposals_sent },
      { label: 'Tasa de contratación', value: st.conversion_pct + ' %', sub: `${st.bookings_won} reservas` }, { label: 'Ingresos registrados', value: U.eur(st.revenue_registered_cents), sub: 'Reservas confirmadas o completadas' }]) +
    `<div class="two" style="margin-top:26px"><div class="card-b"><h3>Propuestas enviadas por mes</h3>${UI.bars(st.proposals_monthly)}</div>
     <div class="card-b"><h3>Reservas por estado</h3>${st.bookings_by_status.length ? `<ul class="plain">${st.bookings_by_status.map(b => `<li>${UI.status(b.status)} ${b.n}</li>`).join('')}</ul>` : '<p class="soft small">Aún no tienes reservas.</p>'}</div></div>
    ${st.is_demo ? '<p class="tiny soft">Cuenta de demostración: las cifras salen de datos de prueba.</p>' : ''}`;
} };

/* ---- solicitudes y propuestas ---- */
BR.S.solicitudes = { label: 'Solicitudes', icon: 'inbox', render: async el => {
  const r = await BR.get('/pro/requests');
  if (r.notice) { el.innerHTML = H('Solicitudes') + `<div class="alert warn">${esc(r.notice)} <a href="#panel/perfil">Completar perfil</a></div>`; return; }
  const items = r.items;
  el.innerHTML = H('Solicitudes de tu categoría y zona') + (items.length ? `<div class="list">${items.map(q => `<div class="req${q.declined ? ' off' : ''}"><div>
    <b class="lg">${esc(q.event_type)} · ${esc(q.category)}</b> ${q.direct ? '<span class="badge gold">Te la piden a ti</span>' : ''}
    <div class="d"><span>${U.fd(q.event_date)}${q.start_time ? ' · ' + q.start_time.slice(0, 5) : ''}</span><span>${esc([q.municipality, q.island].filter(Boolean).join(', '))}</span>${q.guests ? `<span>${q.guests} invitados</span>` : ''}${q.event_budget_cents ? `<span>Presupuesto total ${U.eur(q.event_budget_cents)}</span>` : ''}<span>${esc(q.client_first_name)} · ${q.account_type === 'company' ? 'empresa' : 'particular'}</span></div>
    ${q.description ? `<p class="small soft" style="margin-top:6px">${esc(q.description)}</p>` : ''}${q.details ? `<p class="small"><b>Detalles:</b> ${esc(q.details)}</p>` : ''}</div>
    <div class="row-acts">${q.proposal_id ? UI.status(q.proposal_status) : q.declined ? '<span class="badge">Descartada</span>' : `<button class="btn btn-p btn-sm" data-q="prop" data-id="${q.id}">Enviar propuesta</button><button class="btn btn-g btn-sm" data-q="decline" data-id="${q.id}">No me interesa</button>`}
    ${q.proposal_id ? `<button class="btn btn-g btn-sm" data-q="msg" data-id="${q.id}" aria-label="Escribir al cliente">${BR.icon('chat', 16)}</button>` : ''}</div></div>`).join('')}</div>` : UI.empty('No hay solicitudes abiertas ahora mismo', 'Te avisaremos cuando un cliente pida un servicio de tu categoría en tu zona. Revisa tus zonas de desplazamiento para recibir más.'));
  U.$$('[data-q]', el).forEach(b => b.addEventListener('click', async () => {
    const q = items.find(x => x.id === b.dataset.id);
    if (b.dataset.q === 'prop') return proposalForm(q, null, () => BR.S.solicitudes.render(el));
    if (b.dataset.q === 'decline') { await UI.run(b, () => BR.post(`/pro/requests/${q.id}/decline`), 'Solicitud descartada'); return BR.S.solicitudes.render(el); }
    if (b.dataset.q === 'msg') { const d = await UI.confirm({ title: 'Escribir al cliente', confirm: 'Enviar', reason: 'required', reasonLabel: 'Mensaje' }); if (!d) return;
      try { const c = await BR.post('/conversations', { event_id: q.event_id, body: d.reason }); BR.panelNav('mensajes', c.conversation_id); } catch (e) { U.toast(U.errMsg(e), 'bad'); } }
  }));
} };

function proposalForm(q, existing, done) {
  const rate = existing ? existing.igic_rate : BR.meta.settings.fees.igic_default_rate;
  const e = existing || {};
  U.modal(`<h2 id="mt" class="mt">${existing ? 'Editar propuesta' : 'Propuesta para ' + esc(q.event_type)}</h2><p class="soft small">${q ? `${U.fd(q.event_date)} · ${esc(q.municipality || q.island || '')} · ${esc(q.category)}` : ''}</p>
   <form id="pp" class="fgrid" style="margin-top:14px">
    ${UI.field({ name: 'title', label: 'Título', required: true, value: e.title || '', full: true, placeholder: 'Ej.: DJ y luces para boda, 5 h' })}
    <fieldset class="full items"><legend class="lbl">Conceptos</legend><div id="its"></div><button type="button" class="btn btn-g btn-sm" id="addit">+ Añadir concepto</button></fieldset>
    ${UI.fields([{ name: 'travel', label: 'Desplazamiento (€)', type: 'number', min: 0, step: 1, value: UI.euros(e.travel_cents) || 0 },
      { name: 'igic_rate', label: 'IGIC', type: 'select', options: [['0', 'Sin IGIC (exento o no aplica)'], ['3', '3 %'], ['7', '7 %'], ['9.5', '9,5 %'], ['15', '15 %']], value: String(Number(rate)), placeholder: false },
      { name: 'includes', label: 'Qué incluye', type: 'textarea', rows: 2, value: e.includes, full: true }, { name: 'excludes', label: 'Qué no incluye', type: 'textarea', rows: 2, value: e.excludes, full: true },
      { name: 'availability_confirmed', label: 'Confirmo que tengo disponible esa fecha', type: 'checkbox', value: e.availability_confirmed ?? true, full: true },
      { name: 'conditions', label: 'Condiciones (pago, señal, montaje…)', type: 'textarea', rows: 2, value: e.conditions, full: true },
      { name: 'cancellation_policy', label: 'Política de cancelación', type: 'textarea', rows: 2, value: e.cancellation_policy, full: true, placeholder: 'Ej.: cancelación gratuita hasta 45 días antes; después se pierde la señal' },
      { name: 'deposit_pct', label: 'Señal (%)', type: 'number', min: 0, max: 100, value: e.deposit_pct }, { name: 'valid_until', label: 'Válida hasta', type: 'date', value: e.valid_until, min: U.today() }])}
    <div class="full totals" id="tot"></div>
    <div class="row-acts full"><button class="btn btn-p" type="submit">${existing ? 'Guardar cambios' : 'Enviar propuesta'}</button></div></form>`, box => {
    const f = U.$('#pp', box), its = U.$('#its', box);
    const items = (e.items?.length ? e.items.map(i => ({ d: i.description, q: Number(i.quantity), p: i.unit_price_cents / 100 })) : [{ d: e.title || '', q: 1, p: e.subtotal_cents ? e.subtotal_cents / 100 : '' }]);
    const drawItems = () => { its.innerHTML = items.map((it, i) => `<div class="itrow"><input class="inp" aria-label="Concepto ${i + 1}" data-i="${i}" data-f="d" value="${esc(it.d)}" placeholder="Concepto"><input class="inp sm" type="number" aria-label="Cantidad" min="1" step="1" data-i="${i}" data-f="q" value="${it.q}"><input class="inp sm" type="number" aria-label="Precio (€)" min="0" step="1" data-i="${i}" data-f="p" value="${it.p}" placeholder="€">${items.length > 1 ? `<button type="button" class="btn btn-g btn-sm" data-rm="${i}" aria-label="Quitar">${BR.icon('x', 16)}</button>` : ''}</div>`).join(''); tot(); };
    const tot = () => { const sub = items.reduce((s, i) => s + Math.round((Number(i.p) || 0) * 100) * (Number(i.q) || 1), 0); const tr = Math.round((Number(f.elements.travel.value) || 0) * 100); const r = Number(f.elements.igic_rate.value) || 0; const ig = Math.round((sub + tr) * r / 100);
      U.$('#tot', box).innerHTML = `<span>Subtotal ${U.eur(sub)}</span><span>Desplazamiento ${U.eur(tr)}</span><span>IGIC ${U.eur(ig)}</span><b>Total ${U.eur(sub + tr + ig)}</b>`; };
    its.addEventListener('input', ev => { const t = ev.target; if (t.dataset.i == null) return; items[t.dataset.i][t.dataset.f] = t.value; tot(); });
    its.addEventListener('click', ev => { const b = ev.target.closest('[data-rm]'); if (b) { items.splice(+b.dataset.rm, 1); drawItems(); } });
    U.$('#addit', box).addEventListener('click', () => { items.push({ d: '', q: 1, p: '' }); drawItems(); });
    f.addEventListener('input', ev => { if (['travel', 'igic_rate'].includes(ev.target.name)) tot(); });
    drawItems();
    UI.onSubmit(f, async d => {
      const body = { title: d.title || '', items: items.filter(i => i.d && i.p !== '').map(i => ({ description: i.d, quantity: Number(i.q) || 1, unit_price: Number(i.p) })), travel: Number(d.travel) || 0, igic_rate: Number(d.igic_rate) || 0,
        includes: d.includes, excludes: d.excludes, availability_confirmed: !!d.availability_confirmed, conditions: d.conditions, cancellation_policy: d.cancellation_policy, deposit_pct: d.deposit_pct ?? null, valid_until: d.valid_until };
      if (!body.items.length) throw new BR.ApiError(400, { message: 'Añade al menos un concepto con precio' });
      if (existing) await BR.patch('/pro/proposals/' + existing.id, body); else await BR.post('/pro/proposals', { ...body, request_id: q.id });
      U.close(); U.toast(existing ? 'Propuesta actualizada' : 'Propuesta enviada'); done();
    });
  }, { wide: true });
}

BR.S.propuestas = { label: 'Propuestas', icon: 'send', render: async el => {
  const { items } = await BR.get('/pro/proposals');
  el.innerHTML = H('Propuestas enviadas') + UI.table([{ label: 'Evento', render: p => `<b>${esc(p.event_title)}</b><br><span class="tiny soft">${esc(p.event_type)} · ${esc(p.category)} · ${U.fd(p.event_date)}</span>` },
    { label: 'Propuesta', render: p => esc(p.title) }, { label: 'Total', cls: 'r', render: p => `<b class="num">${U.eur(p.total_cents)}</b>` }, { label: 'Estado', render: p => UI.status(p.booking_status || p.status) },
    { label: 'Enviada', render: p => U.fd(p.created_at) },
    { label: '', render: p => !p.booking_id && ['sent', 'shortlisted'].includes(p.status) ? `<div class="row-acts"><button class="btn btn-s btn-sm" data-pp="edit" data-id="${p.id}">Editar</button><button class="btn btn-g btn-sm" data-pp="withdraw" data-id="${p.id}">Retirar</button></div>` : p.booking_id ? '<a class="btn btn-s btn-sm" href="#panel/reservas">Reserva</a>' : '' }], items, { empty: 'Aún no has enviado propuestas' });
  U.$$('[data-pp]', el).forEach(b => b.addEventListener('click', async () => { const p = items.find(x => x.id === b.dataset.id);
    if (b.dataset.pp === 'edit') { const full = (await BR.get('/pro/proposals')).items.find(x => x.id === p.id); return proposalForm({ event_type: p.event_type, event_date: p.event_date, municipality: p.municipality, category: p.category }, { ...full, items: [] }, () => BR.S.propuestas.render(el)); }
    if (await UI.confirm({ title: '¿Retirar la propuesta?', text: 'El cliente dejará de verla.', confirm: 'Retirar', danger: true })) { await UI.run(b, () => BR.post(`/pro/proposals/${p.id}/withdraw`), 'Propuesta retirada'); BR.S.propuestas.render(el); } }));
} };

/* ---- calendario ---- */
BR.S.calendario = { label: 'Calendario', icon: 'cal', render: async el => {
  let month = new Date(); month.setDate(1);
  const draw = async () => {
    const m = U.iso(month).slice(0, 7); const { days } = await BR.get('/pro/availability?month=' + m);
    const map = Object.fromEntries(days.map(d => [d.day, d.kind]));
    el.innerHTML = H('Calendario') + '<p class="soft small">Pulsa un día para marcarlo como ocupado o libre. Los días con reserva aceptada se bloquean solos. Los clientes que buscan por fecha no te verán los días ocupados.</p>' +
      `<div class="bigcal">${BR.UI.calendar(month, d => map[d] || '', { nav: true, clickable: true })}</div>`;
    U.$('[data-cal="-1"]', el).addEventListener('click', () => { month.setMonth(month.getMonth() - 1); draw(); });
    U.$('[data-cal="1"]', el).addEventListener('click', () => { month.setMonth(month.getMonth() + 1); draw(); });
    U.$$('[data-day]', el).forEach(b => b.addEventListener('click', async () => { try { const r = await BR.post('/pro/availability/toggle', { day: b.dataset.day }); U.toast(r.blocked ? 'Día marcado como ocupado' : 'Día libre'); draw(); } catch (e) { U.toast(U.errMsg(e), 'bad'); } }));
  };
  await draw();
} };

/* ---- perfil ---- */
BR.S.perfil = { label: 'Mi perfil', icon: 'user', render: async el => {
  const r = await BR.get('/pro/profile'); const p = r.profile;
  const imgs = r.media.filter(m => m.kind === 'image'), vids = r.media.filter(m => m.kind === 'video'), docs = r.media.filter(m => m.kind === 'document');
  el.innerHTML = H('Mi perfil profesional', `<div class="row-acts">${UI.status(p.status)}<a class="btn btn-s btn-sm" href="#perfil/${esc(p.slug)}">Vista previa</a>${['draft', 'rejected'].includes(p.status) ? '<button class="btn btn-p btn-sm" id="submit">Enviar a revisión</button>' : ''}</div>`) +
    (p.review_note && ['rejected', 'suspended'].includes(p.status) ? `<div class="alert warn">Nota del equipo: ${esc(p.review_note)}</div>` : '') +
    `<form id="pf" class="fgrid card-b"><h3 class="full">Datos del perfil</h3>${UI.fields([
      { name: 'business_name', label: 'Nombre comercial', required: true, value: p.business_name }, { name: 'headline', label: 'Especialidad (frase corta)', value: p.headline, placeholder: 'Ej.: Orquesta de verbena' },
      { name: 'description', label: 'Presentación', type: 'textarea', rows: 5, value: p.description, full: true, help: 'Mínimo 40 caracteres. Cuenta qué haces, experiencia y qué te diferencia.' },
      { name: 'island_id', label: 'Isla base', type: 'select', options: UI.islandOpts(), value: p.island_id, required: true }, { name: 'municipality_id', label: 'Municipio', type: 'select', options: UI.muniOpts(p.island_id), value: p.municipality_id },
      { name: 'base_price', label: 'Precio orientativo desde (€)', type: 'number', min: 0, value: UI.euros(p.base_price_cents) }, { name: 'price_unit', label: 'Unidad', type: 'select', options: UNITS, value: p.price_unit, placeholder: false },
      { name: 'contact_phone', label: 'Teléfono de contacto', value: p.contact_phone, help: 'Solo lo ven clientes con reserva aceptada' }, { name: 'contact_email', label: 'Correo de contacto', type: 'email', value: p.contact_email },
      { name: 'website', label: 'Web o Instagram (URL)', type: 'url', value: p.website }, { name: 'response_hours', label: 'Tiempo de respuesta habitual (horas)', type: 'number', min: 1, value: p.response_hours },
      { name: 'invoices_igic', label: 'Emito factura con IGIC', type: 'checkbox', value: p.invoices_igic, full: true }])}
      <fieldset class="full"><legend class="lbl">Categorías (la primera es la principal)</legend><div class="catpick">${BR.topCats().map(c => `<div><b class="small">${esc(c.name)}</b>${BR.subCats(c.id).map(s => `<label class="check"><input type="checkbox" name="cat" value="${s.id}" ${r.category_ids.includes(s.id) ? 'checked' : ''}> ${esc(s.name)}</label>`).join('')}</div>`).join('')}</div><span class="err" id="f-category_ids-e"></span></fieldset>
      <div class="row-acts full"><button class="btn btn-d" type="submit">Guardar perfil</button></div></form>
    <div class="card-b"><h3>Zonas de desplazamiento</h3><p class="soft small">Islas a las que te desplazas además de la tuya, con el suplemento orientativo. Recibirás solicitudes de esas islas.</p>
      <form id="tz" class="tz">${BR.meta.islands.filter(i => i.id !== p.island_id).map(i => { const t = r.travel.find(x => x.island_id === i.id); return `<div class="tzr"><label class="check"><input type="checkbox" name="isl" value="${i.id}" ${t ? 'checked' : ''}> ${esc(i.name)}</label><input class="inp sm" type="number" min="0" name="fee-${i.id}" value="${t ? t.fee_cents / 100 : ''}" placeholder="Suplemento €" aria-label="Suplemento para ${esc(i.name)}"></div>`; }).join('')}
      <div class="row-acts"><button class="btn btn-d btn-sm" type="submit">Guardar zonas</button></div></form></div>
    <div class="card-b"><h3>Fotos (${imgs.length}/20)</h3><div class="gal-ed">${imgs.map(m => `<figure>${UI.photo(m.url, m.title || '')}${m.is_stock ? '<figcaption class="tiny">Stock (demo)</figcaption>' : ''}<button class="btn btn-g btn-sm" data-del="${m.id}" aria-label="Borrar foto">${BR.icon('x', 16)}</button></figure>`).join('') || '<p class="soft small">Sube al menos una foto de tu trabajo.</p>'}</div>
      <form id="up" class="row-acts"><label class="btn btn-s btn-sm file">${BR.icon('img', 16)} Elegir foto<input type="file" name="file" accept="image/jpeg,image/png,image/webp" hidden></label><span class="tiny soft">JPG, PNG o WebP · máx. 6 MB · fotos tuyas o con permiso</span></form></div>
    <div class="card-b"><h3>Vídeos</h3>${vids.map(v => `<p class="row-acts"><a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">${esc(v.title || v.url)}</a><button class="btn btn-g btn-sm" data-del="${v.id}">Quitar</button></p>`).join('')}
      <form id="vid" class="row-acts">${UI.field({ name: 'url', label: 'Enlace de YouTube o Vimeo', type: 'url', required: true })}<button class="btn btn-s btn-sm" type="submit">Añadir</button></form></div>
    <div class="card-b"><h3>Documentación (privada)</h3><p class="soft small">Alta como autónomo o sociedad, seguro de responsabilidad civil… Solo la ve el equipo de Brindo para verificar tu perfil.</p>
      ${docs.map(d => `<p class="row-acts"><a href="/api/files/${d.id}" target="_blank" rel="noopener">${esc(d.title || 'Documento')}</a> <span class="tiny soft">${U.fd(d.created_at)}</span><button class="btn btn-g btn-sm" data-del="${d.id}">Borrar</button></p>`).join('')}
      <form id="doc" class="row-acts"><input class="inp sm" name="title" placeholder="Nombre del documento" aria-label="Nombre del documento"><label class="btn btn-s btn-sm file">Subir PDF o imagen<input type="file" name="file" accept="application/pdf,image/jpeg,image/png" hidden></label></form></div>`;
  const f = U.$('#pf', el); UI.linkGeo(f);
  UI.onSubmit(f, async d => {
    const cats = U.$$('[name=cat]:checked', f).map(i => Number(i.value));
    await BR.put('/pro/profile', { business_name: d.business_name, headline: d.headline, description: d.description, category_ids: cats, island_id: d.island_id ? Number(d.island_id) : null, municipality_id: d.municipality_id ? Number(d.municipality_id) : null,
      base_price: d.base_price ?? null, price_unit: d.price_unit || 'evento', invoices_igic: !!d.invoices_igic, contact_phone: d.contact_phone, contact_email: d.contact_email || '', website: d.website || '', response_hours: d.response_hours ?? null });
    U.toast('Perfil guardado'); BR.loadMe();
  });
  U.$('#tz', el).addEventListener('submit', async ev => { ev.preventDefault(); const fm = ev.target; const zones = U.$$('[name=isl]:checked', fm).map(i => ({ island_id: Number(i.value), fee: Number(fm.elements['fee-' + i.value].value) || 0 }));
    await UI.run(U.$('button', fm), () => BR.put('/pro/travel', { zones }), 'Zonas guardadas'); });
  const upload = async (input, kind, title) => { const file = input.files[0]; if (!file) return; const fd = new FormData(); fd.append('kind', kind); if (title) fd.append('title', title); fd.append('file', file);
    try { U.toast('Subiendo…'); await BR.api('POST', '/pro/media', undefined, { form: fd }); U.toast('Archivo subido'); BR.S.perfil.render(el); } catch (e) { U.toast(U.errMsg(e), 'bad'); } };
  U.$('#up input', el).addEventListener('change', e => upload(e.target, 'image'));
  U.$('#doc input[type=file]', el).addEventListener('change', e => upload(e.target, 'document', U.$('#doc [name=title]', el).value));
  UI.onSubmit(U.$('#vid', el), async d => { await BR.post('/pro/media/video', { url: d.url || '' }); U.toast('Vídeo añadido'); BR.S.perfil.render(el); });
  U.$$('[data-del]', el).forEach(b => b.addEventListener('click', async () => { if (!(await UI.confirm({ title: '¿Borrar este archivo?', confirm: 'Borrar', danger: true }))) return; await UI.run(b, () => BR.del('/pro/media/' + b.dataset.del), 'Borrado'); BR.S.perfil.render(el); }));
  U.$('#submit', el)?.addEventListener('click', async ev => { try { const r2 = await UI.run(ev.currentTarget, () => BR.post('/pro/profile/submit')); U.toast(r2.status === 'approved' ? 'Perfil publicado' : 'Enviado a revisión'); BR.S.perfil.render(el); } catch (e) { if (e.body?.missing) U.modal(`<h2 id="mt" class="mt">Falta completar</h2><ul class="ticks">${e.body.missing.map(m => `<li>${esc(m)}</li>`).join('')}</ul><button class="btn btn-d" data-act="mclose">Entendido</button>`); } });
} };

BR.S.servicios = { label: 'Servicios', icon: 'list', render: async el => {
  const { services } = await BR.get('/pro/profile');
  el.innerHTML = H('Servicios y tarifas', '<button class="btn btn-p btn-sm" id="new">Nuevo servicio</button>') + UI.table([{ label: 'Servicio', render: s => `<b>${esc(s.name)}</b><br><span class="tiny soft">${esc(s.description || '')}</span>` },
    { label: 'Precio', cls: 'r', render: s => s.price_cents != null ? U.eur(s.price_cents) + ' ' + (UNITS.find(u => u[0] === s.price_unit)?.[1] || '') : 'A consultar' }, { label: 'Estado', render: s => s.active ? UI.status('active') : '<span class="badge">Oculto</span>' },
    { label: '', render: s => `<div class="row-acts"><button class="btn btn-s btn-sm" data-s="edit" data-id="${s.id}">Editar</button><button class="btn btn-g btn-sm" data-s="del" data-id="${s.id}">Borrar</button></div>` }], services, { empty: 'Añade tus servicios con su precio orientativo' });
  const form = (s = {}) => U.modal(`<h2 id="mt" class="mt">${s.id ? 'Editar' : 'Nuevo'} servicio</h2><form id="sf" class="fgrid" style="margin-top:14px">${UI.fields([{ name: 'name', label: 'Nombre', required: true, value: s.name, full: true },
    { name: 'description', label: 'Descripción', type: 'textarea', rows: 2, value: s.description, full: true }, { name: 'price', label: 'Precio (€)', type: 'number', min: 0, value: UI.euros(s.price_cents) },
    { name: 'price_unit', label: 'Unidad', type: 'select', options: UNITS, value: s.price_unit || 'evento', placeholder: false }, { name: 'active', label: 'Visible en mi perfil', type: 'checkbox', value: s.active ?? true, full: true }])}
    <div class="row-acts full"><button class="btn btn-p" type="submit">Guardar</button></div></form>`, b => {
    UI.onSubmit(U.$('#sf', b), async d => { const body = { name: d.name || '', description: d.description, price: d.price ?? null, price_unit: d.price_unit || 'evento', active: !!d.active };
      await (s.id ? BR.patch('/pro/services/' + s.id, body) : BR.post('/pro/services', body)); U.close(); U.toast('Servicio guardado'); BR.S.servicios.render(el); }); });
  U.$('#new', el).addEventListener('click', () => form());
  U.$$('[data-s]', el).forEach(b => b.addEventListener('click', async () => { const s = services.find(x => x.id === b.dataset.id);
    if (b.dataset.s === 'edit') return form(s);
    if (await UI.confirm({ title: '¿Borrar este servicio?', confirm: 'Borrar', danger: true })) { await BR.del('/pro/services/' + s.id); BR.S.servicios.render(el); } }));
} };

BR.S.opiniones = { label: 'Opiniones', icon: 'star', render: async el => {
  const { items } = await BR.get('/pro/reviews');
  el.innerHTML = H('Opiniones') + '<p class="soft small">Solo pueden valorarte clientes con una contratación completada. El equipo de Brindo revisa cada opinión antes de publicarla.</p>' + (items.length ? `<div class="revs">${items.map(r => `<div class="rev"><div class="row"><span class="stars">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span>${UI.status(r.status)}</div><p>${esc(r.body)}</p>
    ${r.reply ? `<p class="reply"><b>Tu respuesta:</b> ${esc(r.reply)}</p>` : r.status === 'published' ? `<button class="btn btn-s btn-sm" data-rep="${r.id}">Responder</button>` : ''}<span class="tiny soft">${U.fd(r.created_at)}</span></div>`).join('')}</div>` : UI.empty('Aún no tienes opiniones'));
  U.$$('[data-rep]', el).forEach(b => b.addEventListener('click', async () => { const d = await UI.confirm({ title: 'Responder a la opinión', confirm: 'Publicar respuesta', reason: 'required', reasonLabel: 'Respuesta' }); if (!d) return;
    await UI.run(b, () => BR.post(`/reviews/${b.dataset.rep}/reply`, { reply: d.reason }), 'Respuesta publicada'); BR.S.opiniones.render(el); }));
} };

BR.S.suscripcion = { label: 'Suscripción', icon: 'star', render: async el => {
  const s = await BR.get('/pro/subscription'); const c = s.current;
  el.innerHTML = H('Suscripción') + (s.founder.is_founder ? `<div class="alert gold-a">Eres profesional fundador n.º ${s.founder.number}: Plan Pro gratis durante ${s.founder.program.founder_pro_free_months} meses${s.founder.program.founder_commission_condition_approved ? ` y sin comisión los ${s.founder.program.founder_commission_free_months} primeros meses desde que se active el pago` : ''}.</div>` : '') +
    (c ? `<p>Plan actual: <b>${esc(c.name)}</b> ${UI.status(c.status)}${c.ends_at ? ` · hasta ${U.fd(c.ends_at)}` : ''}</p>` : '') +
    (c?.status === 'pending_payment_setup' ? '<p class="soft small">Solicitud recibida. Los pagos online aún no están activos: el equipo de Brindo te contactará para activarlo. No se ha cobrado nada.</p>' : '') +
    `<div class="plans">${s.plans.map(p => `<div class="plan card-b${c?.code === p.code ? ' cur' : ''}"><h3>${esc(p.name)}</h3><div class="big num">${p.price_cents ? U.eur(p.price_cents) + '<small>/mes</small>' : 'Gratis'}</div><ul class="ticks">${p.features.map(f => `<li>${esc(f)}</li>`).join('')}</ul>
      ${c?.code === p.code ? '<span class="badge ok">Tu plan</span>' : p.code === 'pro' ? '<button class="btn btn-p" id="pro">Pasar a Pro</button>' : c?.code === 'pro' ? '<button class="btn btn-g" id="cancel">Volver al gratuito</button>' : ''}</div>`).join('')}</div>
    <p class="tiny soft">${s.payments_enabled ? '' : 'Ningún plan se cobra online todavía.'}</p>`;
  U.$('#pro', el)?.addEventListener('click', async ev => { await UI.run(ev.currentTarget, () => BR.post('/pro/subscription/pro')); U.toast('Solicitud registrada'); BR.S.suscripcion.render(el); });
  U.$('#cancel', el)?.addEventListener('click', async () => { if (!(await UI.confirm({ title: '¿Volver al perfil gratuito?', text: 'Tu perfil dejará de aparecer destacado.', confirm: 'Volver al gratuito' }))) return; await BR.post('/pro/subscription/cancel'); BR.S.suscripcion.render(el); });
} };

BR.S.comisiones = { label: 'Comisiones', icon: 'scale', render: async el => {
  const c = await BR.get('/pro/commissions');
  const total = c.items.filter(i => ['confirmed', 'completed'].includes(i.status)).reduce((s, i) => s + i.commission_estimated_cents, 0);
  el.innerHTML = H('Comisiones') + `<div class="alert">${c.payments_enabled ? '' : '<b>No se cobra ninguna comisión mientras los pagos online no estén activados.</b> '}Regla vigente: ${U.rt(c.rule.rate * 100).replace(',0', '')} % del precio del servicio (sin desplazamiento ni IGIC), con un máximo de ${U.eur(c.rule.cap_cents)} por reserva privada pagada a través de Brindo.</div>` +
    UI.kpis([{ label: 'Comisión estimada (reservas confirmadas o completadas)', value: U.eur(total) }]) +
    UI.table([{ label: 'Evento', render: i => `${esc(i.event_title)}<br><span class="tiny soft">${U.fd(i.event_date)}</span>` }, { label: 'Estado', render: i => UI.status(i.status) }, { label: 'Importe', cls: 'r', render: i => U.eur(i.amount_cents) },
      { label: 'Comisión estimada', cls: 'r', render: i => U.eur(i.commission_estimated_cents) + (i.commission_waived_reason ? `<br><span class="tiny soft">${esc(i.commission_waived_reason)}</span>` : '') }, { label: 'Pago', render: i => UI.status(i.payment_status) }], c.items, { empty: 'Sin reservas todavía' });
} };
}
