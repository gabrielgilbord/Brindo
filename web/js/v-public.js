/* Brindo · vistas públicas: inicio, buscador, perfil, textos legales. */
{
const U = BR.U, UI = BR.UI, esc = U.esc;
const CATPHOTO = { 'grupos-orquestas': 'banda', 'djs-musica': 'dj', 'fotografia-video': 'camara', 'animacion-espectaculos': 'cartas', catering: 'chef', decoracion: 'mesa',
  'sonido-iluminacion': 'escenario', 'escenarios-produccion': 'concierto', 'alquiler-material': 'luces', 'otros-servicios': 'conferencia' };
BR.catPhoto = slug => CATPHOTO[slug] || 'luces';

// Tarjeta de profesional (datos de la API)
BR.card = (p, i = 0) => {
  const favOk = BR.can('favorites:own');
  return `<article class="pcard" style="animation-delay:${Math.min(i, 8) * 50}ms"><div class="ph">${UI.photo(p.cover, p.business_name)}<span class="tag">${esc(p.category || p.headline || '')}</span>${p.founder ? '<span class="fbadge" title="Profesional fundador de Brindo">Fundador</span>' : ''}</div>
  ${favOk ? `<button class="favbtn fav" data-act="fav" data-id="${p.id}" aria-pressed="${!!p.is_favorite}" aria-label="Guardar ${esc(p.business_name)} en favoritos">${BR.icon('heart')}</button>` : ''}
  <div class="bd"><div class="meta"><h3><a href="#perfil/${esc(p.slug)}">${esc(p.business_name)}</a></h3>${p.rating_count ? `<span class="rate"><i></i>${U.rt(p.rating_avg)} <span class="soft">(${p.rating_count})</span></span>` : '<span class="tiny soft">Nuevo</span>'}</div>
  <p class="cat">${esc(p.municipality || p.island || '')}${p.travel_islands?.length ? ' · también ' + esc(p.travel_islands.length >= 4 ? 'otras islas' : p.travel_islands.join(', ')) : ''}</p>
  <p class="price">${p.base_price_cents != null ? `desde ${U.eur(p.base_price_cents)}<small>${p.price_unit && p.price_unit !== 'evento' ? ' /' + esc(p.price_unit) : ''}</small>` : '<span class="soft">Precio a consultar</span>'}</p>
  ${p.is_demo ? '<p class="tiny soft demo">Perfil ficticio de demostración</p>' : ''}</div></article>`;
};
BR.A.fav = async b => {
  if (!BR.me) { location.hash = 'entrar?next=' + encodeURIComponent(location.hash.slice(1)); return; }
  const on = b.getAttribute('aria-pressed') !== 'true';
  try { await (on ? BR.put('/favorites/' + b.dataset.id) : BR.del('/favorites/' + b.dataset.id));
    U.$$(`[data-act=fav][data-id="${b.dataset.id}"]`).forEach(x => x.setAttribute('aria-pressed', String(on))); U.toast(on ? 'Guardado en favoritos' : 'Quitado de favoritos');
  } catch (e) { U.toast(U.errMsg(e), 'bad'); }
};

/* =================== INICIO =================== */
BR.V.inicio = {
  title: 'Brindo · Encuentra. Compara. Brinda.',
  render: async (app) => {
    const M = BR.meta, s = M.settings;
    const [top, counts] = await Promise.all([BR.get('/professionals?per=8'), Promise.all(BR.topCats().map(c => BR.get('/professionals?per=1&cat=' + c.slug).then(r => [c.slug, r.total]).catch(() => [c.slug, 0])))]);
    const cnt = Object.fromEntries(counts);
    const pro = M.plans.find(p => p.code === 'pro'), rate = s.fees.commission_rate, cap = s.fees.commission_cap_cents;
    app.innerHTML = `<div class="view">
<section class="hero" aria-labelledby="h-hero">
 ${BR.garland(1400, 70, 9, 'on')}
 <div class="wrap">
  <div class="txt">
   <p class="tagline">Encuentra. Compara. Brinda.</p>
   <h1 id="h-hero">Contrata todo lo de tu evento en Gran Canaria.</h1>
   <p class="lead">Orquestas, DJs, técnica, carpas, catering y animación. Pide presupuesto a varios profesionales y compáralos en un solo sitio.</p>
   <form class="sbox" id="hsearch" role="search" aria-label="Buscar profesionales">
    <label>Qué necesitas<select id="h-cat"><option value="">Cualquier servicio</option>${BR.topCats().map(c => `<option value="${c.slug}">${esc(c.name)}</option>`).join('')}</select></label>
    <label>Dónde<select id="h-isl"><option value="">Todas las islas</option>${M.islands.map(i => `<option value="${i.id}">${esc(i.name)}</option>`).join('')}</select></label>
    <label>Cuándo<input type="date" id="h-date" min="${U.today()}"></label>
    <button class="btn btn-d" type="submit">${BR.icon('search', 18)}<span>Buscar</span></button>
   </form>
   <p class="alt">¿Prefieres que te escriban ellos? <a href="#publicar">Describe tu evento y recibe propuestas</a></p>
  </div>
  <div>
   <div class="collage"><div class="p1">${BR.ph('luces')}</div><div class="p2">${BR.ph('banda')}</div>
    <div class="hcard" aria-hidden="true"><span class="row"><span class="badge gold">3 propuestas</span><span class="tiny soft">Ejemplo</span></span><b>Fiestas de San Juan del barrio</b><span class="tiny soft">Orquesta, escenario y carpa · Telde</span></div></div>
   <p class="credit">Fotos de stock ilustrativas</p>
  </div>
 </div>
</section>
<section class="band" style="padding-top:clamp(24px,3vw,40px)" aria-labelledby="h-cats"><div class="wrap">
 <div class="sechead" data-rv><div><h2 id="h-cats">Lo que lleva una buena fiesta</h2><p>De la orquesta de la verbena a la carpa, el fotógrafo o el castillo hinchable.</p></div><a class="btn btn-s" href="#buscar">Ver todo</a></div>
 <div class="cats" data-rv>${BR.topCats().map(c => `<a class="catc" href="#buscar?cat=${c.slug}"><span class="ph">${BR.ph(BR.catPhoto(c.slug))}</span><span>${esc(c.name)}<small>${cnt[c.slug] || 0} ${cnt[c.slug] === 1 ? 'perfil' : 'perfiles'}</small></span></a>`).join('')}</div>
</div></section>
${top.items.length ? `<section class="band" style="background:var(--wash)" aria-labelledby="h-top"><div class="wrap">
 <div class="sechead" data-rv><div><h2 id="h-top">Profesionales de la isla</h2><p>${top.items.some(p => p.is_demo) ? '<span class="demo">Incluye perfiles ficticios de demostración</span>' : 'Perfiles revisados por el equipo de Brindo.'}</p></div>
 <div class="railnav"><button data-act="rail" data-rail="rail-top" data-dir="-1" aria-label="Anteriores">${BR.icon('arrow', 18).replace('<svg', '<svg style="transform:scaleX(-1)"')}</button><button data-act="rail" data-rail="rail-top" data-dir="1" aria-label="Siguientes">${BR.icon('arrow', 18)}</button></div></div>
 <div class="rail" id="rail-top" tabindex="0" aria-label="Profesionales destacados">${top.items.map((p, i) => BR.card(p, i)).join('')}</div>
</div></section>` : ''}
<section class="band" id="sec-como-funciona" aria-labelledby="h-how"><div class="wrap">
 <div class="sechead" data-rv><div><h2 id="h-how">Así se contrata con Brindo</h2><p>Busca tú o deja que te escriban. Las propuestas llegan siempre en el mismo formato.</p></div><a class="btn btn-p" href="#publicar">Pedir propuestas</a></div>
 <ol class="steps" data-rv>
  <li><h3>Cuenta qué celebras</h3><p>Fecha, municipio, invitados, servicios y presupuesto. O busca directamente en el catálogo.</p></li>
  <li><h3>Recibe propuestas comparables</h3><p>Precio con IGIC, qué incluye, disponibilidad y condiciones de cancelación, lado a lado.</p></li>
  <li><h3>Elige y reserva</h3><p>Habla con el profesional y solicita la reserva desde tu panel. ${s.fees.payments_enabled ? '' : 'De momento la plataforma no cobra: el pago se acuerda con el profesional.'}</p></li>
 </ol>
</div></section>
<section class="band" id="sec-organizadores" style="padding-top:0" aria-labelledby="h-org"><div class="wrap split flip">
 <div class="ph" data-rv>${BR.ph('hombros')}</div>
 <div data-rv><h2 id="h-org">Para comisiones de fiestas, empresas y ayuntamientos</h2>
  <ul class="ticks"><li>Una sola solicitud para orquesta, escenario, sonido, carpa y seguridad.</li><li>Presupuestos comparables para la junta de la comisión o el expediente.</li><li>Varias personas de tu organización gestionando los mismos eventos.</li><li>Profesionales de otras islas con el suplemento de desplazamiento a la vista.</li></ul>
  <a class="btn btn-d" href="#registro/organizer">Crear cuenta de empresa</a></div>
</div></section>
<section class="pros band" id="sec-profesionales" aria-labelledby="h-pros"><div class="wrap split">
 <div data-rv><h2 id="h-pros">¿Tocas, montas o animas fiestas? Te traemos solicitudes.</h2>
  <p class="soft" style="margin-top:14px;font-size:18px">Perfil gratuito y solicitudes que ya traen fecha, municipio y presupuesto.</p>
  <ul class="ticks"><li>Fotos, vídeos, servicios y tarifas en tu perfil.</li><li>Tu calendario evita peticiones de días ocupados.</li><li>Propuestas con IGIC, condiciones y cancelación en dos minutos.</li><li>Opiniones solo de clientes que te han contratado.</li></ul>
  ${s.launch.founders_enabled ? `<p class="founders">Primeros ${s.launch.founders_limit} profesionales fundadores: Plan Pro gratis ${s.launch.founder_pro_free_months} meses e insignia de fundador.</p>` : ''}
  <a class="btn btn-p" href="#registro/professional">Crear mi perfil gratis</a></div>
 <div class="calc" data-rv aria-labelledby="h-calc"><h3 id="h-calc">Calcula cuánto te quedas</h3>
  <label class="f">Precio medio de tu servicio: <span class="num" id="c-pv"></span><input type="range" id="c-p" min="100" max="3000" step="50" value="600"></label>
  <label class="f">Contrataciones al mes por Brindo: <span class="num" id="c-nv"></span><input type="range" id="c-n" min="1" max="20" value="4"></label>
  <div><div class="row"><span>Perfil gratuito · comisión ${U.rt(rate * 100).replace(',0', '')} %</span><b class="num" id="c-free"></b></div><div class="row"><span>${esc(pro?.name || 'Plan Pro')} · ${U.eur(pro?.price_cents)}/mes + comisión</span><b class="num" id="c-pro"></b></div></div>
  <div><span class="small">Te quedas al mes (antes de impuestos)</span><div class="big num" id="c-best"></div><span class="tiny" id="c-tip"></span></div>
  <p class="tiny" style="color:#5B5F7E">Simulación con las tarifas vigentes. Comisión máxima de ${U.eur(cap)} por contratación, solo en reservas privadas pagadas a través de Brindo cuando se active el pago. ${s.fees.payments_enabled ? '' : 'Hoy no se cobra ninguna comisión.'}</p>
 </div>
</div></section></div>`;
    U.$('#hsearch').addEventListener('submit', e => { e.preventDefault(); location.hash = 'buscar?' + U.qs({ cat: U.$('#h-cat').value, island: U.$('#h-isl').value, date: U.$('#h-date').value }); });
    const p = U.$('#c-p'), n = U.$('#c-n');
    const calc = () => { const pr = +p.value * 100, k = +n.value, com = Math.min(pr * rate, cap) * k, g = pr * k; U.$('#c-pv').textContent = U.eur(pr); U.$('#c-nv').textContent = k;
      U.$('#c-free').textContent = U.eur(g - com); U.$('#c-pro').textContent = U.eur(g - com - (pro?.price_cents || 0)); U.$('#c-best').textContent = U.eur(g - com);
      U.$('#c-tip').textContent = `Comisión estimada: ${U.eur(com)} al mes.`; };
    p.addEventListener('input', calc); n.addEventListener('input', calc); calc();
  },
};

/* =================== BUSCADOR =================== */
BR.V.buscar = {
  title: 'Explorar profesionales · Brindo',
  render: async (app, args, query) => {
    const M = BR.meta;
    const st = Object.fromEntries(['q', 'cat', 'sub', 'island', 'muni', 'date', 'max', 'min_rating', 'igic', 'sort'].map(k => [k, query.get(k) || '']));
    st.page = +query.get('page') || 1;
    const topSel = BR.topCats().find(c => c.slug === st.cat);
    app.innerHTML = `<div class="view">
<section class="shead"><div class="wrap"><h1>Profesionales para tu evento</h1>
 <form class="sq" id="sq" role="search"><span aria-hidden="true">${BR.icon('search', 20)}</span><label class="sr" for="f-q">Buscar</label><input class="inp" id="f-q" name="q" type="search" placeholder="Orquesta, DJ, carpa, Telde…" value="${esc(st.q)}"></form>
 <div class="chips" role="group" aria-label="Categorías">${BR.topCats().map(c => `<a class="chip" href="#buscar?${U.qs({ ...st, cat: st.cat === c.slug ? '' : c.slug, sub: '', page: '' })}" aria-pressed="${st.cat === c.slug}">${esc(c.name)}</a>`).join('')}</div></div></section>
<div class="wrap slay">
 <aside class="filters" id="filters" aria-label="Filtros"><form id="ff" class="stack">
  ${topSel ? UI.field({ name: 'sub', label: 'Especialidad', type: 'select', options: BR.subCats(topSel.id).map(s => [s.slug, s.name]), value: st.sub, placeholder: 'Todas' }) : ''}
  ${UI.field({ name: 'island', label: 'Isla', type: 'select', options: UI.islandOpts(), value: st.island, placeholder: 'Todas las islas' })}
  ${UI.field({ name: 'muni', label: 'Municipio del evento', type: 'select', options: UI.muniOpts(st.island), value: st.muni, placeholder: 'Cualquiera' })}
  ${UI.field({ name: 'date', label: 'Fecha del evento', type: 'date', value: st.date, min: U.today(), help: 'Oculta a quien tenga ese día ocupado' })}
  ${UI.field({ name: 'max', label: 'Precio desde, como máximo (€)', type: 'number', value: st.max, min: 0, step: 50 })}
  ${UI.field({ name: 'min_rating', label: 'Valoración mínima', type: 'select', options: [['4', '4 o más'], ['4.5', '4,5 o más']], value: st.min_rating, placeholder: 'Cualquiera' })}
  ${UI.field({ name: 'igic', label: 'Factura con IGIC', type: 'checkbox', value: st.igic === '1' })}
  <button type="button" class="btn btn-g btn-sm" id="fclear">Quitar filtros</button>
  <button type="button" class="btn btn-d show-m" id="fdone">Ver resultados</button>
 </form></aside>
 <div><div class="restop"><b id="rcount" aria-live="polite"></b><label class="sr" for="f-sort">Ordenar</label><select class="inp sm" id="f-sort">${[['rel', 'Más relevantes'], ['rating', 'Mejor valorados'], ['price_asc', 'Precio: de menor a mayor'], ['price_desc', 'Precio: de mayor a menor'], ['new', 'Más nuevos']].map(([v, t]) => `<option value="${v}"${st.sort === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
  <button class="btn btn-s btn-sm show-m" id="fopen">${BR.icon('filter', 18)} Filtros</button></div>
  <div id="res" class="grid" aria-live="polite"></div><div id="pg"></div></div>
</div></div>`;
    const ff = U.$('#ff'); UI.linkGeo(ff, 'island', 'muni');
    const push = () => { const h = 'buscar?' + U.qs(st); history.replaceState(null, '', '#' + h); load(); };
    async function load() {
      const res = U.$('#res'); res.setAttribute('aria-busy', 'true');
      try {
        const data = await BR.get('/professionals?' + U.qs({ ...st, per: 24 }));
        U.$('#rcount').textContent = `${U.n(data.total)} profesional${data.total === 1 ? '' : 'es'}`;
        res.innerHTML = data.items.length ? data.items.map((p, i) => BR.card(p, i)).join('') : `<div style="grid-column:1/-1">${UI.empty('Nadie encaja con todos esos filtros', 'Prueba a quitar alguno o publica tu evento para que te escriban los profesionales.', '<a class="btn btn-p" href="#publicar">Publicar mi evento</a>')}</div>`;
        U.$('#pg').innerHTML = UI.pager(data.total, data.page, data.per);
        U.$$('[data-pg]').forEach(b => b.addEventListener('click', () => { st.page = +b.dataset.pg; push(); window.scrollTo(0, 0); }));
        if (BR.me && BR.can('favorites:own')) { const favs = new Set((await BR.get('/favorites')).items.map(f => f.id)); U.$$('[data-act=fav]', res).forEach(b => b.setAttribute('aria-pressed', String(favs.has(b.dataset.id)))); }
      } catch (e) { res.innerHTML = UI.errorBox(e); }
      res.removeAttribute('aria-busy');
    }
    U.$('#sq').addEventListener('submit', e => { e.preventDefault(); st.q = U.$('#f-q').value.trim(); st.page = 1; push(); });
    U.$('#f-q').addEventListener('input', U.debounce(() => { st.q = U.$('#f-q').value.trim(); st.page = 1; push(); }, 450));
    ff.addEventListener('change', () => { const d = UI.formData(ff); Object.assign(st, { sub: d.sub || '', island: d.island || '', muni: d.muni || '', date: d.date || '', max: d.max ?? '', min_rating: d.min_rating || '', igic: d.igic ? '1' : '', page: 1 }); push(); });
    U.$('#f-sort').addEventListener('change', e => { st.sort = e.target.value; st.page = 1; push(); });
    U.$('#fclear').addEventListener('click', () => { location.hash = 'buscar?' + U.qs({ cat: st.cat, q: st.q }); });
    U.$('#fopen').addEventListener('click', () => U.$('#filters').classList.add('open'));
    U.$('#fdone').addEventListener('click', () => U.$('#filters').classList.remove('open'));
    load();
  },
};

/* =================== PERFIL =================== */
const embed = url => { const y = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{6,})/); if (y) return `https://www.youtube-nocookie.com/embed/${y[1]}`; const v = url.match(/vimeo\.com\/(\d+)/); return v ? `https://player.vimeo.com/video/${v[1]}` : null; };
BR.V.perfil = {
  title: () => (BR.V.perfil.cur?.business_name || 'Perfil') + ' · Brindo',
  render: async (app, [slug]) => {
    const p = await BR.get('/professionals/' + encodeURIComponent(slug)); BR.V.perfil.cur = p;
    const imgs = p.media.filter(m => m.kind === 'image'), vids = p.media.filter(m => m.kind === 'video');
    const canAsk = BR.can('events:own');
    app.innerHTML = `<div class="view">
${p.status !== 'approved' ? `<div class="wrap"><div class="alert warn" style="margin-top:20px">Vista previa: este perfil no es público (estado: ${UI.statusText(p.status)}).</div></div>` : ''}
<section class="wrap phead"><a class="link" href="#buscar">Volver a resultados</a>
 <h1>${esc(p.business_name)}</h1>
 <div class="pmeta"><span>${esc(p.headline || p.categories[0]?.name || '')}</span>${p.rating_count ? `<span class="rate"><i></i>${U.rt(p.rating_avg)} · ${p.rating_count} opinion${p.rating_count === 1 ? '' : 'es'} verificada${p.rating_count === 1 ? '' : 's'}</span>` : '<span class="soft">Sin opiniones todavía</span>'}
 ${p.founder ? '<span class="badge gold">Profesional fundador</span>' : ''}${p.invoices_igic ? '<span class="badge">Factura con IGIC</span>' : ''}<span class="soft">${esc([p.municipality, p.island].filter(Boolean).join(', '))}</span></div>
 <div class="mosaic">${imgs.slice(0, 3).map((m, i) => `<button class="m${i}" data-gal="${i}" aria-label="Ver foto ${i + 1}">${UI.photo(m.url, m.title || p.business_name)}</button>`).join('') || `<div class="m0">${UI.photo(null)}</div>`}</div>
 ${imgs.some(m => m.is_stock) || p.is_demo ? '<p class="tiny soft demo" style="margin-top:8px">' + (p.is_demo ? 'Perfil ficticio de demostración · ' : '') + 'fotos de stock ilustrativas</p>' : ''}
</section>
<div class="wrap pbody"><div class="stack-l">
 <section><h2>Presentación</h2><p class="prose">${esc(p.description || 'Este profesional todavía no ha escrito su presentación.')}</p>
  ${vids.length ? `<div class="vids">${vids.map(v => embed(v.url) ? `<a class="btn btn-s btn-sm" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">${BR.icon('play', 16)} ${esc(v.title || 'Ver vídeo')}</a>` : '').join('')}</div>` : ''}</section>
 <section><h2>Servicios y tarifas orientativas</h2>${p.services.length ? `<div class="svcs">${p.services.map(s => `<div class="svc"><div><b>${esc(s.name)}</b><p class="soft small">${esc(s.description || '')}</p></div><b class="num">${s.price_cents != null ? U.eur(s.price_cents) + (s.price_unit !== 'evento' ? ' /' + esc(s.price_unit) : '') : 'A consultar'}</b></div>`).join('')}</div>` : '<p class="soft">Sin servicios publicados.</p>'}
  <p class="tiny soft" style="margin-top:10px">El precio final${p.invoices_igic ? ', con IGIC,' : ''} se confirma en la propuesta según fecha, horario y desplazamiento.</p></section>
 <section class="two"><div><h2>Dónde trabaja</h2><p>Base en ${esc(p.municipality || p.island || 'Canarias')}.</p>${p.travel.length ? `<ul class="plain">${p.travel.map(t => `<li>${esc(t.name)}${t.fee_cents ? ` · suplemento orientativo ${U.eur(t.fee_cents)}` : ''}</li>`).join('')}</ul>` : '<p class="soft small">Solo en su isla.</p>'}</div>
  <div><h2>Disponibilidad</h2><div id="cal"></div></div></section>
 <section><h2>Opiniones verificadas</h2>${p.reviews.length ? `<div class="revs">${p.reviews.map(r => `<div class="rev"><div class="row"><b>${esc(r.author)}</b><span class="stars" aria-label="${r.rating} de 5">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span></div><p>${esc(r.body)}</p>${r.reply ? `<p class="reply"><b>Respuesta:</b> ${esc(r.reply)}</p>` : ''}<span class="tiny soft">${U.fd(r.created_at)}</span></div>`).join('')}</div>` : '<p class="soft">Las opiniones solo pueden dejarlas clientes con una contratación completada a través de Brindo.</p>'}</section>
 <p><button class="link" id="report">Denunciar este perfil</button></p>
</div>
<aside class="side"><div class="sticky card-b">
 <span class="tiny soft">Desde</span><div class="big num">${p.base_price_cents != null ? U.eur(p.base_price_cents) : 'A consultar'}</div>
 ${p.contact ? `<div class="contact"><b>Contacto</b>${p.contact.phone ? `<span>${esc(p.contact.phone)}</span>` : ''}${p.contact.email ? `<span>${esc(p.contact.email)}</span>` : ''}${p.contact.website ? `<a href="${esc(p.contact.website)}" target="_blank" rel="noopener noreferrer">Web</a>` : ''}</div>` : '<p class="tiny soft">Los datos de contacto se muestran cuando el profesional acepta tu reserva.</p>'}
 ${p.is_owner ? '<a class="btn btn-d" href="#panel/perfil">Editar mi perfil</a>' : `
 <button class="btn btn-p" id="ask">Pedir presupuesto</button>
 <div class="row-acts"><button class="btn btn-s btn-sm" id="msg">${BR.icon('chat', 16)} Mensaje</button>${BR.can('favorites:own') || !BR.me ? `<button class="btn btn-s btn-sm fav" data-act="fav" data-id="${p.id}" aria-pressed="${p.is_favorite}">${BR.icon('heart', 16)} Guardar</button>` : ''}</div>
 ${p.response_hours ? `<p class="tiny soft">Suele responder en ${p.response_hours} h.</p>` : ''}`}
</div></aside></div>
<div class="mbar">${p.is_owner ? '' : '<button class="btn btn-p" id="ask2">Pedir presupuesto</button>'}</div></div>`;
    // calendario de disponibilidad
    let month = new Date(); month.setDate(1);
    const cal = async () => { const m = U.iso(month).slice(0, 7); let busy = [];
      try { busy = (await BR.get(`/professionals/${p.slug}/availability?month=${m}`)).busy; } catch {}
      U.$('#cal').innerHTML = BR.UI.calendar(month, d => busy.includes(d) ? 'busy' : '', { nav: true });
      U.$('#cal [data-cal="-1"]')?.addEventListener('click', () => { month.setMonth(month.getMonth() - 1); cal(); });
      U.$('#cal [data-cal="1"]')?.addEventListener('click', () => { month.setMonth(month.getMonth() + 1); cal(); }); };
    cal();
    U.$$('[data-gal]').forEach(b => b.addEventListener('click', () => gallery(imgs, +b.dataset.gal)));
    const ask = () => { if (!BR.me) { location.hash = 'entrar?next=' + encodeURIComponent('perfil/' + p.slug); return; } if (!canAsk) { U.toast('Pedir presupuesto es para cuentas de cliente u organizador', 'bad'); return; } askQuote(p); };
    U.$('#ask')?.addEventListener('click', ask); U.$('#ask2')?.addEventListener('click', ask);
    U.$('#msg')?.addEventListener('click', () => { if (!BR.me) { location.hash = 'entrar?next=' + encodeURIComponent('perfil/' + p.slug); return; } if (!BR.can('messages:own')) { U.toast('Tu cuenta no puede enviar mensajes', 'bad'); return; } compose(p); });
    U.$('#report').addEventListener('click', () => report('profile', p.id));
  },
};

function gallery(imgs, i) {
  const show = () => U.modal(`<h2 id="mt" class="sr">Galería</h2><div class="gal">${UI.photo(imgs[i].url, imgs[i].title || '')}</div><div class="row-acts"><button class="btn btn-s btn-sm" id="gp">Anterior</button><span class="tiny soft">${i + 1} de ${imgs.length}</span><button class="btn btn-s btn-sm" id="gn">Siguiente</button><button class="btn btn-g btn-sm" data-act="mclose">Cerrar</button></div>`, b => {
    U.$('#gp', b).addEventListener('click', () => { i = (i - 1 + imgs.length) % imgs.length; show(); }); U.$('#gn', b).addEventListener('click', () => { i = (i + 1) % imgs.length; show(); }); }, { wide: true });
  show();
}

async function askQuote(p) {
  const events = (await BR.get('/events')).items.filter(e => e.status === 'open');
  const cats = p.categories.filter(c => !c.parent_id).concat(p.categories.filter(c => c.parent_id)).slice(0, 6);
  U.modal(`<h2 id="mt" class="mt">Pedir presupuesto a ${esc(p.business_name)}</h2>
   <p class="soft small" style="margin-top:6px">La solicitud le llega directamente a este profesional. Te responderá con una propuesta que podrás comparar.</p>
   <form id="aq" class="stack" style="margin-top:16px">
    ${events.length ? UI.field({ name: 'event_id', label: 'Para qué evento', type: 'select', options: events.map(e => [e.id, `${e.title} · ${U.fd(e.event_date)}`]), required: true, placeholder: 'Elige un evento' }) : '<p class="alert">Aún no tienes eventos publicados.</p>'}
    ${UI.field({ name: 'category_id', label: 'Servicio', type: 'select', options: cats.map(c => [c.id, c.name]), required: true, value: cats[0]?.id, placeholder: false })}
    ${UI.field({ name: 'details', label: 'Qué necesitas exactamente', type: 'textarea', rows: 3, placeholder: 'Horario, duración, número de invitados…' })}
    <div class="row-acts">${events.length ? '<button class="btn btn-p" type="submit">Enviar solicitud</button>' : ''}<a class="btn btn-s" href="#publicar?pro=${esc(p.slug)}">Crear un evento nuevo</a></div></form>`, b => {
    UI.onSubmit(U.$('#aq', b), async d => { await BR.post(`/events/${d.event_id}/requests`, { category_id: Number(d.category_id), details: d.details, target_profile_id: p.id }); U.close(); U.toast('Solicitud enviada'); location.hash = 'panel/eventos/' + d.event_id; });
  });
}
function compose(p) {
  U.modal(`<h2 id="mt" class="mt">Escribir a ${esc(p.business_name)}</h2><form id="cm" class="stack" style="margin-top:14px">${UI.field({ name: 'body', label: 'Mensaje', type: 'textarea', rows: 4, required: true })}
    <p class="tiny soft">No compartas datos bancarios por mensaje.</p><div class="row-acts"><button class="btn btn-p" type="submit">Enviar</button></div></form>`, b => {
    UI.onSubmit(U.$('#cm', b), async d => { const r = await BR.post('/conversations', { profile_id: p.id, body: d.body }); U.close(); U.toast('Mensaje enviado'); location.hash = 'panel/mensajes/' + r.conversation_id; });
  });
}
async function report(type, id) {
  if (!BR.me) { location.hash = 'entrar'; return; }
  const d = await UI.confirm({ title: 'Denunciar', text: 'Cuéntanos qué ocurre. El equipo de Brindo lo revisará.', confirm: 'Enviar', reason: 'required', reasonLabel: 'Motivo' });
  if (!d) return;
  try { await BR.post('/reports', { target_type: type, target_id: id, reason: d.reason.slice(0, 160), details: d.reason }); U.toast('Gracias. Lo revisaremos.'); } catch (e) { U.toast(U.errMsg(e), 'bad'); }
}
BR.report = report;

// Calendario mensual reutilizable
UI.calendar = (month, cls, { nav = false, clickable = false } = {}) => {
  const y = month.getFullYear(), m = month.getMonth(), first = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
  const t = U.today(); let cells = '';
  for (let i = 0; i < first; i++) cells += '<span></span>';
  for (let d = 1; d <= days; d++) { const iso = `${y}-${U.pad(m + 1)}-${U.pad(d)}`; const c = cls(iso); const past = iso < t;
    cells += clickable && !past ? `<button type="button" class="d ${c}" data-day="${iso}" aria-label="${U.fd(iso)}${c ? ' (' + c + ')' : ''}">${d}${c === 'booked' ? '<em>Reserva</em>' : c === 'blocked' ? '<em>Ocupado</em>' : ''}</button>` : `<span class="d ${c}${past ? ' past' : ''}">${d}</span>`; }
  return `<div class="calw">${nav ? `<div class="calh"><button type="button" class="btn btn-g btn-sm" data-cal="-1" aria-label="Mes anterior">${BR.icon('arrow', 16).replace('<svg', '<svg style="transform:scaleX(-1)"')}</button><b>${month.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}</b><button type="button" class="btn btn-g btn-sm" data-cal="1" aria-label="Mes siguiente">${BR.icon('arrow', 16)}</button></div>` : ''}
   <div class="calg">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(x => `<span class="wd">${x}</span>`).join('')}${cells}</div>
   <div class="legend"><span><i class="busy"></i>Ocupado</span><span><i></i>Libre</span></div></div>`;
};

/* =================== LEGAL =================== */
BR.V.legal = {
  title: 'Información legal · Brindo',
  render: async (app, [slug]) => {
    const c = await BR.get('/content/' + encodeURIComponent(slug || 'aviso-legal'));
    app.innerHTML = `<div class="view wrap band narrow"><h1>${esc(c.title)}</h1>${c.needs_legal_review ? '<div class="alert warn" style="margin:18px 0">Borrador pendiente de revisión jurídica antes del lanzamiento.</div>' : ''}<div class="prose pre">${esc(c.body)}</div><p class="tiny soft">Última actualización: ${U.fd(c.updated_at)}</p></div>`;
  },
};
BR.V.noencontrado = { title: 'No encontrado · Brindo', render: async app => { app.innerHTML = `<div class="view wrap band">${UI.empty('Esta página no existe', 'Puede que el enlace esté mal escrito.', '<a class="btn btn-d" href="#inicio">Ir al inicio</a>')}</div>`; } };
}
