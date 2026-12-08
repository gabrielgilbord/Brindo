/* Brindo · publicar una necesidad (evento con uno o varios servicios). */
{
const U = BR.U, UI = BR.UI, esc = U.esc;
const KEY = 'brindo-borrador-evento';
const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { return null; } };
const save = d => { try { sessionStorage.setItem(KEY, JSON.stringify(d)); } catch {} };

BR.V.publicar = {
  title: 'Pedir propuestas · Brindo',
  render: async (app, args, query) => {
    if (BR.me && !BR.can('events:own')) {
      app.innerHTML = `<div class="view wrap band">${UI.empty('Esta sección es para clientes y organizadores', 'Tu cuenta no publica eventos. Si también organizas eventos, crea una cuenta de cliente con otro correo.', '<a class="btn btn-d" href="#panel">Ir a mi panel</a>')}</div>`; return;
    }
    const M = BR.meta;
    let target = null;
    if (query.get('pro')) { try { target = await BR.get('/professionals/' + encodeURIComponent(query.get('pro'))); } catch {} }
    const d = load() || { step: 1, event_type: '', event_date: '', start_time: '', end_time: '', island_id: M.islands[0]?.id, municipality_id: '', venue: '', services: [], details: {}, title: '', guests: '', budget: '', description: '', extra_info: '' };
    if (target && !d.services.includes(target.categories[0]?.parent_id || target.categories[0]?.id)) d.services = [target.categories.find(c => !c.parent_id)?.id || target.categories[0]?.id].filter(Boolean);
    const STEPS = ['Tipo de evento', 'Fecha y lugar', 'Servicios', 'Detalles', 'Revisar y publicar'];

    const draw = () => {
      save(d);
      const s = d.step;
      let body = '';
      if (s === 1) body = `<h2>¿Qué celebras?</h2><div class="opts">${M.event_types.map(t => `<button type="button" class="opt" data-type="${esc(t)}" aria-pressed="${d.event_type === t}">${BR.icon(BR.EVICON[t] || 'sparkle', 22)}<span>${esc(t)}</span></button>`).join('')}</div>`;
      if (s === 2) body = `<h2>¿Cuándo y dónde?</h2><form id="pf" class="fgrid">${UI.fields([
        { name: 'event_date', label: 'Fecha', type: 'date', required: true, value: d.event_date, min: U.today() },
        { name: 'start_time', label: 'Hora de inicio', type: 'time', value: d.start_time }, { name: 'end_time', label: 'Hora de fin', type: 'time', value: d.end_time },
        { name: 'island_id', label: 'Isla', type: 'select', required: true, options: UI.islandOpts(), value: d.island_id, placeholder: false },
        { name: 'municipality_id', label: 'Municipio', type: 'select', options: UI.muniOpts(d.island_id), value: d.municipality_id },
        { name: 'venue', label: 'Lugar (opcional)', value: d.venue, placeholder: 'Finca, plaza, hotel…', full: true }])}</form>`;
      if (s === 3) body = `<h2>¿Qué servicios necesitas?</h2><p class="soft">Puedes pedir varios para el mismo evento. A cada profesional solo le llega lo que encaja con lo suyo.</p>
        <div class="opts">${BR.topCats().map(c => `<button type="button" class="opt" data-svc="${c.id}" aria-pressed="${d.services.includes(c.id)}">${BR.ph(BR.catPhoto(c.slug), 'mini')}<span>${esc(c.name)}</span></button>`).join('')}</div>
        ${target ? `<p class="alert" style="margin-top:14px">También se enviará directamente a <b>${esc(target.business_name)}</b>.</p>` : ''}
        ${d.services.length ? `<div class="stack" style="margin-top:18px">${d.services.map(id => UI.field({ name: 'det-' + id, label: `Detalles para ${BR.catName(id)} (opcional)`, type: 'textarea', rows: 2, value: d.details[id] || '' })).join('')}</div>` : ''}`;
      if (s === 4) body = `<h2>Cuéntanos un poco más</h2><form id="pf" class="fgrid">${UI.fields([
        { name: 'title', label: 'Nombre del evento', required: true, value: d.title || `${d.event_type}${d.municipality_id ? ' en ' + BR.muni(Number(d.municipality_id)) : ''}`, full: true },
        { name: 'guests', label: 'Número de invitados', type: 'number', min: 0, value: d.guests }, { name: 'budget', label: 'Presupuesto total aproximado (€)', type: 'number', min: 0, step: 50, value: d.budget },
        { name: 'description', label: 'Descripción', type: 'textarea', rows: 4, value: d.description, full: true, placeholder: 'Qué tipo de evento es, ambiente, horarios…' },
        { name: 'extra_info', label: 'Información adicional (opcional)', type: 'textarea', rows: 2, value: d.extra_info, full: true, placeholder: 'Accesos, aparcamiento, restricciones de ruido…' }])}</form>`;
      if (s === 5) body = `<h2>Revisa tu solicitud</h2><dl class="review">
        <dt>Evento</dt><dd>${esc(d.title)} · ${esc(d.event_type)}</dd><dt>Fecha</dt><dd>${U.fd(d.event_date)}${d.start_time ? ' · ' + esc(d.start_time) : ''}${d.end_time ? '–' + esc(d.end_time) : ''}</dd>
        <dt>Lugar</dt><dd>${esc([d.venue, BR.muni(Number(d.municipality_id)), BR.island(Number(d.island_id))].filter(Boolean).join(', '))}</dd>
        <dt>Servicios</dt><dd>${d.services.map(id => esc(BR.catName(id))).join(', ')}</dd><dt>Invitados</dt><dd>${esc(d.guests || '—')}</dd><dt>Presupuesto</dt><dd>${d.budget ? U.eur(d.budget * 100) : '—'}</dd></dl>
        ${!BR.me ? `<div class="alert" style="margin-top:16px">Para publicar necesitas una cuenta. Guardamos lo que has escrito mientras entras.</div>` : ''}<div id="perr"></div>`;
      app.innerHTML = `<div class="view wrap band pub"><span class="demo">${BR.me ? 'Las solicitudes se guardan en tu cuenta' : 'Puedes rellenarlo sin cuenta'}</span>
        <h1>Describe tu evento y recibe propuestas</h1>
        <div class="prog" role="progressbar" aria-valuemin="1" aria-valuemax="5" aria-valuenow="${s}" aria-label="Paso ${s} de 5"><i style="width:${(s - 1) / 4 * 100}%"></i></div>
        <p class="tiny soft">Paso ${s} de 5 · ${STEPS[s - 1]}</p>${body}
        <div class="row-acts pnav">${s > 1 ? '<button class="btn btn-s" id="pb">Atrás</button>' : ''}<button class="btn btn-p" id="pn">${s < 5 ? 'Continuar' : BR.me ? 'Publicar y pedir propuestas' : 'Entrar para publicar'}</button></div></div>`;
      U.$$('[data-type]').forEach(b => b.addEventListener('click', () => { d.event_type = b.dataset.type; d.step = 2; draw(); }));
      U.$$('[data-svc]').forEach(b => b.addEventListener('click', () => { const id = +b.dataset.svc; d.services = d.services.includes(id) ? d.services.filter(x => x !== id) : [...d.services, id]; collect(); draw(); }));
      const f = U.$('#pf'); if (f) UI.linkGeo(f);
      U.$('#pb')?.addEventListener('click', () => { collect(); d.step--; draw(); });
      U.$('#pn').addEventListener('click', next);
    };
    function collect() {
      const f = U.$('#pf'); if (f) Object.assign(d, UI.formData(f));
      U.$$('[name^="det-"]').forEach(t => { d.details[t.name.slice(4)] = t.value.trim(); });
    }
    function invalid(msg, field) { const e = new BR.ApiError(400, { message: msg, fields: field ? { [field]: msg } : {} }); const f = U.$('#pf'); if (f) UI.showErrors(f, e); else U.toast(msg, 'bad'); }
    async function next() {
      collect();
      if (d.step === 1 && !d.event_type) return U.toast('Elige un tipo de evento', 'bad');
      if (d.step === 2) { if (!d.event_date) return invalid('Indica la fecha', 'event_date'); if (d.event_date < U.today()) return invalid('La fecha debe ser futura', 'event_date'); }
      if (d.step === 3 && !d.services.length) return U.toast('Elige al menos un servicio', 'bad');
      if (d.step === 4 && !d.title) return invalid('Ponle un nombre', 'title');
      if (d.step < 5) { d.step++; draw(); return; }
      if (!BR.me) { location.hash = 'entrar?next=' + encodeURIComponent('publicar' + (target ? '?pro=' + target.slug : '')); return; }
      const btn = U.$('#pn');
      try {
        const reqs = d.services.map(id => ({ category_id: id, details: d.details[id] || null }));
        if (target) reqs.push({ category_id: target.categories[0].id, target_profile_id: target.id, details: 'Solicitud directa desde su perfil' });
        const r = await UI.run(btn, () => BR.post('/events', { title: d.title, event_type: d.event_type, event_date: d.event_date, start_time: d.start_time || null, end_time: d.end_time || null,
          island_id: Number(d.island_id), municipality_id: d.municipality_id ? Number(d.municipality_id) : null, venue: d.venue, guests: d.guests === '' || d.guests == null ? null : Number(d.guests),
          budget: d.budget === '' || d.budget == null ? null : Number(d.budget), description: d.description, extra_info: d.extra_info, requests: reqs }));
        sessionStorage.removeItem(KEY);
        app.innerHTML = `<div class="view wrap band center">${BR.garland(520, 60, 7, 'on burst')}<h1>Solicitud publicada</h1><p class="lead soft">Hemos avisado a los profesionales que encajan. Las propuestas llegarán a tu panel y te avisaremos por correo.</p>
          <div class="row-acts" style="justify-content:center"><a class="btn btn-p" href="#panel/eventos/${r.event.id}">Ver mi evento</a><a class="btn btn-s" href="#buscar">Explorar profesionales</a></div></div>`;
      } catch (e) { U.$('#perr').innerHTML = `<div class="alert bad">${esc(U.errMsg(e))}</div>`; }
    }
    draw();
  },
};
}
