/* Brindo · paneles de administración y superadministración. */
{
const U = BR.U, UI = BR.UI, esc = U.esc, H = BR.H;
const isSA = () => BR.has('superadmin');
const yesno = [['', 'Todos'], ['0', 'Solo reales'], ['1', 'Incluir demo']];
const demoCol = { label: '', render: r => UI.demoTag(r.is_demo) };
const userCell = r => `<b>${esc(r.full_name)}</b><br><span class="tiny soft">${esc(r.email)}</span>`;
const rolesCell = r => (r.roles || []).map(x => `<span class="badge">${esc(UI.ROLE[x] || x)}</span>`).join(' ');
const sensitive = async (title, text, opts = {}) => UI.confirm({ title, text, confirm: opts.confirm || 'Confirmar', danger: opts.danger, reason: opts.reason ?? true, reasonLabel: opts.reasonLabel || 'Motivo (queda en el registro de auditoría)' });

/* ---------- resúmenes ---------- */
BR.S['adm-resumen'] = { label: 'Resumen', icon: 'home', render: async el => {
  const o = await BR.get('/admin/overview');
  el.innerHTML = H('Administración') + UI.kpis([{ label: 'Perfiles pendientes', value: o.pros_pending, hot: o.pros_pending > 0 }, { label: 'Incidencias abiertas', value: o.reports_open, hot: o.reports_open > 0 },
    { label: 'Tickets abiertos', value: o.tickets_open, hot: o.tickets_open > 0 }, { label: 'Opiniones por moderar', value: o.reviews_pending, hot: o.reviews_pending > 0 }, { label: 'Reservas en disputa', value: o.bookings_disputed, hot: o.bookings_disputed > 0 },
    { label: 'Usuarios nuevos (7 días, sin demo)', value: o.users_new_7d }, { label: 'Usuarios totales', value: o.users_total }]) +
    `<div class="quick"><a class="btn btn-s btn-sm" href="#panel/profesionales">Revisar perfiles</a><a class="btn btn-s btn-sm" href="#panel/incidencias">Incidencias y soporte</a><a class="btn btn-s btn-sm" href="#panel/opiniones-adm">Moderar opiniones</a><a class="btn btn-s btn-sm" href="#panel/reservas-adm">Reservas</a></div>`;
} };
BR.S['sa-resumen'] = { label: 'Resumen', icon: 'home', render: async (el, _, q) => {
  const demo = q.get('demo') === '1';
  const [a, f, o] = await Promise.all([BR.get('/sa/analytics' + (demo ? '?include_demo=1' : '')), BR.get('/sa/finance' + (demo ? '?include_demo=1' : '')), BR.get('/admin/overview')]);
  const k = a.kpis;
  el.innerHTML = H('Centro de control', `<a class="btn btn-s btn-sm" href="#panel/sa-resumen${demo ? '' : '?demo=1'}">${demo ? 'Ver solo datos reales' : 'Incluir datos de demostración'}</a>`) +
    `<p class="${demo ? 'alert warn' : 'soft small'}">${demo ? 'Mostrando datos reales + datos de demostración.' : 'Solo datos reales (sin cuentas ni registros de demostración).'}</p>` +
    UI.kpis([{ label: 'Usuarios totales', value: U.n(k.users_total) }, { label: 'Profesionales activos', value: U.n(k.pros_active) }, { label: 'Clientes activos', value: U.n(k.clients_active) },
      { label: 'Eventos publicados', value: U.n(k.events) }, { label: 'Solicitudes', value: U.n(k.requests) }, { label: 'Propuestas', value: U.n(k.proposals) }, { label: 'Reservas', value: U.n(k.bookings) },
      { label: 'Contrataciones completadas', value: U.n(k.bookings_completed) }, { label: 'Conversión solicitud → reserva', value: k.conversion_request_to_booking_pct + ' %' }, { label: 'Cancelaciones', value: k.cancellation_pct + ' %' }]) +
    `<div class="two" style="margin-top:24px"><div class="card-b"><h3>Economía estimada</h3><p class="tiny soft">${esc(f.estimated.note)}</p><dl class="review"><dt>Volumen bruto (GMV)</dt><dd class="num">${U.eur(f.estimated.gmv_cents)}</dd><dt>Comisiones estimadas</dt><dd class="num">${U.eur(f.estimated.commission_cents)}</dd>
      <dt>Suscripciones activas de pago</dt><dd>${f.estimated.subscriptions_active_paid} · MRR ${U.eur(f.estimated.subscriptions_mrr_cents)}</dd><dt>Solicitudes de plan pendientes</dt><dd>${f.estimated.subscriptions_pending} (${U.eur(f.estimated.subscriptions_pending_potential_cents)}/mes potencial)</dd></dl></div>
     <div class="card-b"><h3>Economía real</h3><p class="tiny soft">${esc(f.real.note)}</p><dl class="review"><dt>Ingresos cobrados</dt><dd class="num">${U.eur(f.real.revenue_cents)}</dd><dt>Importe procesado</dt><dd class="num">${U.eur(f.real.processed_cents)}</dd><dt>Pagos online</dt><dd>${f.payments_enabled ? UI.status('active') : UI.status('not_enabled')}</dd></dl></div></div>
    <h3 style="margin-top:24px">Pendiente de atender</h3><div class="quick"><a class="btn btn-s btn-sm" href="#panel/profesionales">${o.pros_pending} perfiles</a><a class="btn btn-s btn-sm" href="#panel/incidencias">${o.reports_open} incidencias · ${o.tickets_open} tickets</a><a class="btn btn-s btn-sm" href="#panel/opiniones-adm">${o.reviews_pending} opiniones</a><a class="btn btn-s btn-sm" href="#panel/reservas-adm">${o.bookings_disputed} disputas</a><a class="btn btn-s btn-sm" href="#panel/suscripciones">${f.estimated.subscriptions_pending} planes por activar</a></div>`;
} };

/* ---------- usuarios ---------- */
function usersSection(label, fixed = {}, icon = 'user') {
  return { label, icon, render: async el => {
    el.innerHTML = H(label, isSA() ? '<button class="btn btn-p btn-sm" id="nu">Crear usuario</button>' : '') + '<div id="lv"></div>';
    const reload = UI.listView(U.$('#lv', el), { url: '/admin/users', params: fixed,
      filters: [{ name: 'q', label: 'Buscar', placeholder: 'Nombre o correo' }, ...(fixed.role ? [] : [{ name: 'role', label: 'Rol', type: 'select', options: [['', 'Todos'], ...Object.entries(UI.ROLE)] }]),
        { name: 'status', label: 'Estado', type: 'select', options: [['', 'Todos'], ['active', 'Activa'], ['blocked', 'Bloqueada'], ['deactivated', 'Desactivada']] }, { name: 'demo', label: 'Datos', type: 'select', options: yesno.slice(0, 2) }],
      cols: [{ label: 'Usuario', render: userCell }, { label: 'Roles', render: rolesCell }, { label: 'Estado', render: r => UI.status(r.status) + (r.mfa_enabled ? ' <span class="badge ok">MFA</span>' : '') },
        { label: 'Alta', render: r => U.fd(r.created_at) }, { label: 'Último acceso', render: r => r.last_login_at ? U.fdt(r.last_login_at) : '—' }, demoCol, { label: '', render: r => UI.act('view', r.id, 'Ver') }],
      onAction: (a, r) => userModal(r.id, reload) });
    U.$('#nu', el)?.addEventListener('click', () => createUser(reload));
  } };
}
BR.S.usuarios = usersSection('Usuarios');
BR.S.clientes = usersSection('Clientes', { role: 'client' });
BR.S.empresas = usersSection('Empresas', { account_type: 'company' }, 'briefcase');
BR.S.organizadores = usersSection('Organizadores', { role: 'organizer' }, 'briefcase');

async function userModal(id, reload) {
  const d = await BR.get('/admin/users/' + id); const u = d.user;
  const protectedU = u.roles.includes('superadmin'), self = u.id === BR.me.user.id, staffT = u.roles.includes('admin');
  const canMod = !protectedU && !self && (!staffT || isSA());
  U.modal(`<h2 id="mt" class="mt">${esc(u.full_name)}</h2><p class="soft">${esc(u.email)} ${UI.status(u.status)} ${UI.demoTag(u.is_demo)}</p>
    <dl class="review"><dt>Roles</dt><dd>${rolesCell(u)}</dd><dt>Tipo</dt><dd>${u.account_type === 'company' ? 'Empresa' : 'Particular'}</dd><dt>Alta</dt><dd>${U.fdt(u.created_at)}</dd><dt>Último acceso</dt><dd>${u.last_login_at ? U.fdt(u.last_login_at) : '—'}</dd>
    <dt>MFA</dt><dd>${u.mfa_enabled ? 'Activada' : 'No'}</dd><dt>Sesiones activas</dt><dd>${d.counts.active_sessions}</dd><dt>Eventos</dt><dd>${d.counts.events}</dd>
    ${d.professional ? `<dt>Perfil profesional</dt><dd><a href="#perfil/${esc(d.professional.slug)}">${esc(d.professional.business_name)}</a> ${UI.status(d.professional.status)}</dd>` : ''}${d.company ? `<dt>Empresa</dt><dd>${esc(d.company.legal_name)} ${d.company.tax_id ? '· ' + esc(d.company.tax_id) : ''}</dd>` : ''}</dl>
    ${d.login_attempts ? `<h3>Últimos intentos de acceso</h3>${UI.table([{ label: 'Fecha', render: a => U.fdt(a.created_at) }, { label: 'Resultado', render: a => a.success ? UI.status('active') : `<span class="badge bad">${esc(a.reason)}</span>` }, { label: 'IP', k: 'ip' }], d.login_attempts.slice(0, 8), { empty: 'Sin intentos' })}` : ''}
    ${d.activity.length ? `<h3>Actividad reciente</h3><ul class="plain small">${d.activity.slice(0, 8).map(a => `<li>${U.fdt(a.created_at)} · ${esc(a.action)}</li>`).join('')}</ul>` : ''}
    ${protectedU ? '<p class="alert">Cuenta de superadministrador protegida: no se modifica desde el panel.</p>' : ''}
    ${isSA() && !protectedU ? `<h3>Roles</h3><div class="chips">${['client', 'professional', 'organizer', 'collaborator', 'admin'].map(r => `<label class="chip"><input type="checkbox" data-role="${r}" ${u.roles.includes(r) ? 'checked' : ''}> ${UI.ROLE[r]}</label>`).join('')}</div><p class="tiny soft">El rol de superadministrador solo se crea con el comando seguro del servidor.</p>` : ''}
    <div class="row-acts" style="margin-top:18px">${canMod ? `${u.status === 'active' ? '<button class="btn btn-s btn-sm" data-u="block">Bloquear</button>' : '<button class="btn btn-s btn-sm" data-u="unblock">Desbloquear</button>'}
      ${u.status !== 'deactivated' ? '<button class="btn btn-g btn-sm" data-u="deactivate">Desactivar</button>' : ''}<button class="btn btn-s btn-sm" data-u="send-reset">Enviar enlace de acceso</button>` : ''}
      ${isSA() && !protectedU ? '<button class="btn btn-s btn-sm" data-u="edit">Editar datos</button><button class="btn btn-g btn-sm" data-u="sessions">Cerrar sesiones</button><button class="btn btn-g btn-sm" data-u="force">Obligar a cambiar contraseña</button>' : ''}
      <button class="btn btn-g btn-sm" data-act="mclose">Cerrar</button></div>`, box => {
    U.$$('[data-role]', box).forEach(cb => cb.addEventListener('change', async () => {
      const grant = cb.checked; const ok = await sensitive(`${grant ? 'Dar' : 'Quitar'} el rol ${UI.ROLE[cb.dataset.role]}`, `${u.full_name} (${u.email})`, { reason: false, confirm: grant ? 'Dar rol' : 'Quitar rol', danger: cb.dataset.role === 'admin' });
      if (!ok) { cb.checked = !grant; return; }
      try { await BR.post(`/sa/users/${u.id}/roles`, { role: cb.dataset.role, action: grant ? 'grant' : 'revoke' }); U.toast('Roles actualizados'); reload(); } catch (e) { cb.checked = !grant; U.toast(U.errMsg(e), 'bad'); }
    }));
    U.$$('[data-u]', box).forEach(b => b.addEventListener('click', async () => {
      const a = b.dataset.u;
      try {
        if (a === 'edit') return editUser(u, reload);
        if (a === 'sessions') { if (!(await sensitive('Cerrar todas sus sesiones', u.email, { reason: false }))) return; await BR.post(`/sa/users/${u.id}/revoke-sessions`); U.toast('Sesiones cerradas'); return; }
        if (a === 'force') { if (!(await sensitive('Obligar a cambiar la contraseña', 'En su próximo acceso tendrá que elegir una nueva.', { reason: false }))) return; await BR.post(`/sa/users/${u.id}/force-password-change`); U.toast('Hecho'); return; }
        const labels = { block: 'Bloquear la cuenta', unblock: 'Desbloquear la cuenta', deactivate: 'Desactivar la cuenta', 'send-reset': 'Enviar enlace para restablecer la contraseña' };
        const r = await sensitive(labels[a], u.email, { danger: a !== 'unblock' && a !== 'send-reset', reason: a === 'block' || a === 'deactivate' ? 'required' : false });
        if (!r) return; await BR.post(`/admin/users/${u.id}/${a}`, { reason: r.reason }); U.toast('Hecho'); U.close(); reload();
      } catch (e) { U.toast(U.errMsg(e), 'bad'); }
    }));
  }, { wide: true });
}
function createUser(reload) {
  U.modal(`<h2 id="mt" class="mt">Crear usuario</h2><p class="soft small">Recibirá un correo con un enlace para elegir su contraseña (caduca en 72 h). No se crean contraseñas por el panel.</p>
    <form id="cu" class="stack" style="margin-top:14px">${UI.fields([{ name: 'full_name', label: 'Nombre', required: true }, { name: 'email', label: 'Correo', type: 'email', required: true }, { name: 'phone', label: 'Teléfono', type: 'tel' }])}
    <fieldset><legend class="lbl">Roles</legend><div class="chips">${['client', 'professional', 'organizer', 'collaborator', 'admin'].map(r => `<label class="chip"><input type="checkbox" name="r-${r}"> ${UI.ROLE[r]}</label>`).join('')}</div><span class="err" id="f-roles-e"></span></fieldset>
    <button class="btn btn-p" type="submit">Crear y enviar enlace</button></form>`, b => {
    UI.onSubmit(U.$('#cu', b), async d => { const roles = Object.keys(d).filter(k => k.startsWith('r-') && d[k]).map(k => k.slice(2));
      if (roles.includes('admin') && !(await sensitive('Crear un administrador', d.email, { reason: false }))) return;
      await BR.post('/sa/users', { full_name: d.full_name || '', email: d.email || '', phone: d.phone, roles }); U.close(); U.toast('Usuario creado'); reload(); });
  });
}
function editUser(u, reload) {
  U.modal(`<h2 id="mt" class="mt">Editar usuario</h2><form id="eu" class="stack" style="margin-top:14px">${UI.fields([{ name: 'full_name', label: 'Nombre', required: true, value: u.full_name }, { name: 'email', label: 'Correo', type: 'email', required: true, value: u.email }, { name: 'phone', label: 'Teléfono', value: u.phone }])}<button class="btn btn-p" type="submit">Guardar</button></form>`, b => {
    UI.onSubmit(U.$('#eu', b), async d => { await BR.patch('/sa/users/' + u.id, { full_name: d.full_name || '', email: d.email || '', phone: d.phone }); U.close(); U.toast('Guardado'); reload(); }); });
}

/* ---------- profesionales ---------- */
BR.S.profesionales = { label: 'Profesionales', icon: 'music', render: async el => {
  el.innerHTML = H('Profesionales') + '<div id="lv"></div>';
  const reload = UI.listView(U.$('#lv', el), { url: '/admin/professionals', initial: {},
    filters: [{ name: 'q', label: 'Buscar', placeholder: 'Nombre o correo' }, { name: 'status', label: 'Estado', type: 'select', options: [['', 'Todos'], ['pending', 'Pendientes'], ['approved', 'Aprobados'], ['draft', 'Borrador'], ['rejected', 'Rechazados'], ['suspended', 'Suspendidos']] },
      { name: 'founder', label: 'Fundadores', type: 'select', options: [['', 'Todos'], ['1', 'Solo fundadores']] }, { name: 'demo', label: 'Datos', type: 'select', options: yesno.slice(0, 2) }],
    cols: [{ label: 'Profesional', render: p => `<b>${esc(p.business_name)}</b><br><span class="tiny soft">${esc(p.email)}</span>` }, { label: 'Categoría', render: p => esc(p.category || '—') }, { label: 'Isla', render: p => esc(p.island || '—') },
      { label: 'Estado', render: p => UI.status(p.status) + (p.founder ? ` <span class="badge gold">Fundador ${p.founder_number}</span>` : '') + (p.featured ? ' <span class="badge">Destacado</span>' : '') },
      { label: 'Docs', render: p => p.documents ? `${p.documents}` : '—' }, { label: 'Actualizado', render: p => U.fd(p.updated_at) }, demoCol, { label: '', render: p => UI.act('view', p.id, p.status === 'pending' ? 'Revisar' : 'Ver', p.status === 'pending' ? 'btn-p' : 'btn-s') }],
    onAction: (a, p) => proModal(p.id, reload) });
} };
async function proModal(id, reload) {
  const d = await BR.get('/admin/professionals/' + id); const p = d.profile;
  U.modal(`<h2 id="mt" class="mt">${esc(p.business_name)}</h2><p class="soft">${esc(p.full_name)} · ${esc(p.email)} · ${UI.status(p.status)} ${UI.demoTag(p.is_demo)}</p>
    <dl class="review"><dt>Categorías</dt><dd>${d.categories.map(c => esc(c.name)).join(', ') || '—'}</dd><dt>Descripción</dt><dd>${esc(p.description || '—')}</dd><dt>Precio desde</dt><dd>${U.eur(p.base_price_cents)}</dd>
    <dt>IGIC</dt><dd>${p.invoices_igic ? 'Sí' : 'No'}</dd><dt>Desplazamiento</dt><dd>${d.travel.map(t => `${esc(t.name)} (${U.eur(t.fee_cents)})`).join(', ') || 'Solo su isla'}</dd><dt>Contacto</dt><dd>${esc([p.contact_phone, p.contact_email, p.website].filter(Boolean).join(' · ') || '—')}</dd>
    ${p.review_note ? `<dt>Última nota</dt><dd>${esc(p.review_note)}</dd>` : ''}</dl>
    <h3>Servicios</h3>${UI.table([{ label: 'Servicio', k: 'name' }, { label: 'Precio', render: s => U.eur(s.price_cents) }, { label: 'Activo', render: s => s.active ? 'Sí' : 'No' }], d.services, { empty: 'Sin servicios' })}
    <h3>Fotos y documentos</h3><div class="gal-ed">${d.media.filter(m => m.kind === 'image').map(m => `<figure>${UI.photo(m.url, '')}${m.is_stock ? '<figcaption class="tiny">Stock</figcaption>' : ''}</figure>`).join('') || '<p class="soft small">Sin fotos</p>'}</div>
    ${d.media.filter(m => m.kind === 'document').map(m => `<p><a href="/api/files/${m.id}" target="_blank" rel="noopener">${esc(m.title || 'Documento')}</a> <span class="tiny soft">(el acceso queda registrado)</span></p>`).join('') || '<p class="soft small">Sin documentación aportada.</p>'}
    <div class="row-acts" style="margin-top:18px">${['pending', 'draft', 'rejected'].includes(p.status) ? '<button class="btn btn-p btn-sm" data-pa="approve">Aprobar</button>' : ''}${p.status === 'pending' ? '<button class="btn btn-s btn-sm" data-pa="reject">Rechazar</button>' : ''}
     ${p.status === 'approved' ? '<button class="btn btn-g btn-sm" data-pa="suspend">Suspender</button>' : ''}${p.status === 'suspended' ? '<button class="btn btn-s btn-sm" data-pa="reinstate">Reactivar</button>' : ''}
     ${isSA() ? `<button class="btn btn-s btn-sm" data-sa="founder">${p.founder ? 'Quitar insignia de fundador' : 'Hacer fundador'}</button><button class="btn btn-s btn-sm" data-sa="feature">${p.featured ? 'Quitar destacado' : 'Destacar'}</button><button class="btn btn-g btn-sm" data-sa="priority">Prioridad (${p.priority})</button>` : ''}
     <a class="btn btn-g btn-sm" href="#perfil/${esc(p.slug)}">Ver perfil</a></div>`, box => {
    U.$$('[data-pa]', box).forEach(b => b.addEventListener('click', async () => { const a = b.dataset.pa;
      const r = await sensitive({ approve: 'Aprobar y publicar el perfil', reject: 'Rechazar el perfil', suspend: 'Suspender el perfil', reinstate: 'Reactivar el perfil' }[a], 'El profesional recibirá un aviso con la nota.', { reason: a === 'reject' || a === 'suspend' ? 'required' : true, reasonLabel: 'Nota para el profesional', danger: a === 'suspend' });
      if (!r) return; try { await BR.post(`/admin/professionals/${p.id}/${a}`, { note: r.reason }); U.close(); U.toast('Hecho'); reload(); } catch (e) { U.toast(U.errMsg(e), 'bad'); } }));
    U.$$('[data-sa]', box).forEach(b => b.addEventListener('click', async () => { const a = b.dataset.sa;
      try {
        if (a === 'priority') { const r = await UI.confirm({ title: 'Prioridad en el buscador', extra: UI.field({ name: 'v', label: 'Valor (-100 a 100)', type: 'number', value: p.priority }), confirm: 'Guardar' }); if (!r) return; await BR.post(`/sa/professionals/${p.id}/priority`, { priority: Number(r.v) || 0 }); }
        else { if (!(await sensitive(b.textContent, p.business_name, { reason: false }))) return; await BR.post(`/sa/professionals/${p.id}/${a}`, a === 'founder' ? { founder: !p.founder } : { featured: !p.featured }); }
        U.close(); U.toast('Hecho'); reload();
      } catch (e) { U.toast(U.errMsg(e), 'bad'); } }));
  }, { wide: true });
}

BR.S.colaboradores = { label: 'Colaboradores', icon: 'star', render: async el => {
  const { items } = await BR.get('/sa/collaborators');
  el.innerHTML = H('Colaboradores comerciales', '<button class="btn btn-p btn-sm" id="nc">Dar de alta colaborador</button>') + '<p class="soft small">Los colaboradores no pueden registrarse por su cuenta: se crean aquí. Sus comisiones solo se activan si están habilitadas en Configuración y aprobadas por escrito.</p>' +
    UI.table([{ label: 'Colaborador', render: userCell }, { label: 'Código', render: c => `<code>${esc(c.referral_code)}</code>` }, { label: 'Zona', render: c => esc(c.zone || '—') }, { label: 'Contactos', k: 'contacts', cls: 'r' },
      { label: 'Referidos', k: 'referred', cls: 'r' }, { label: 'Aprobados', k: 'referred_approved', cls: 'r' }, { label: 'Comisión', render: c => c.commission_enabled ? UI.status('active') : '<span class="badge">No</span>' }, { label: '', render: c => `<button class="btn btn-s btn-sm" data-ce="${c.id}">Editar</button>` }], items, { empty: 'Aún no hay colaboradores' });
  U.$('#nc', el).addEventListener('click', () => createUser(() => BR.S.colaboradores.render(el)));
  U.$$('[data-ce]', el).forEach(b => b.addEventListener('click', () => { const c = items.find(x => x.id === b.dataset.ce);
    U.modal(`<h2 id="mt" class="mt">${esc(c.full_name)}</h2><form id="ce" class="stack" style="margin-top:14px">${UI.fields([{ name: 'zone', label: 'Zona', value: c.zone }, { name: 'notes', label: 'Notas internas', type: 'textarea', value: c.notes }, { name: 'commission_enabled', label: 'Comisión habilitada (requiere ajuste global)', type: 'checkbox', value: c.commission_enabled }])}<button class="btn btn-p" type="submit">Guardar</button></form>`, bx => {
      UI.onSubmit(U.$('#ce', bx), async d => { await BR.patch('/sa/collaborators/' + c.id, { zone: d.zone, notes: d.notes, commission_enabled: !!d.commission_enabled }); U.close(); U.toast('Guardado'); BR.S.colaboradores.render(el); }); }); }));
} };

/* ---------- catálogo ---------- */
BR.S.categorias = { label: 'Categorías', icon: 'list', render: async el => {
  const { items } = await BR.get('/admin/categories');
  const tops = items.filter(c => !c.parent_id);
  el.innerHTML = H('Categorías y subcategorías', '<button class="btn btn-p btn-sm" id="nc">Nueva</button>') + UI.table([{ label: 'Nombre', render: c => c.parent_id ? `<span class="soft">—</span> ${esc(c.name)}` : `<b>${esc(c.name)}</b>` }, { label: 'Identificador', render: c => `<code>${esc(c.slug)}</code>` },
    { label: 'Profesionales', k: 'professionals', cls: 'r' }, { label: 'Orden', k: 'sort', cls: 'r' }, { label: 'Estado', render: c => c.active ? UI.status('active') : '<span class="badge">Oculta</span>' }, { label: '', render: c => `<button class="btn btn-s btn-sm" data-c="${c.id}">Editar</button>` }], items);
  const form = (c = {}) => U.modal(`<h2 id="mt" class="mt">${c.id ? 'Editar' : 'Nueva'} categoría</h2><form id="cf" class="stack" style="margin-top:14px">${UI.fields([{ name: 'name', label: 'Nombre', required: true, value: c.name },
    { name: 'parent_id', label: 'Categoría padre (vacío = principal)', type: 'select', options: tops.filter(t => t.id !== c.id).map(t => [t.id, t.name]), value: c.parent_id, placeholder: 'Ninguna (principal)' }, { name: 'sort', label: 'Orden', type: 'number', value: c.sort ?? 0 },
    { name: 'active', label: 'Visible', type: 'checkbox', value: c.active ?? true }])}<button class="btn btn-p" type="submit">Guardar</button></form>`, b => {
    UI.onSubmit(U.$('#cf', b), async d => { const body = { name: d.name || '', parent_id: d.parent_id ? Number(d.parent_id) : null, sort: Number(d.sort) || 0, active: !!d.active };
      await (c.id ? BR.patch('/admin/categories/' + c.id, body) : BR.post('/admin/categories', body)); U.close(); U.toast('Guardado'); BR.meta = null; await BR.loadMeta(); BR.S.categorias.render(el); }); });
  U.$('#nc', el).addEventListener('click', () => form());
  U.$$('[data-c]', el).forEach(b => b.addEventListener('click', () => form(items.find(x => String(x.id) === b.dataset.c))));
} };
BR.S['servicios-cat'] = { label: 'Servicios', icon: 'list', render: async el => {
  el.innerHTML = H('Servicios publicados') + '<div id="lv"></div>';
  UI.listView(U.$('#lv', el), { url: '/admin/services', filters: [{ name: 'q', label: 'Buscar', placeholder: 'Servicio o profesional' }],
    cols: [{ label: 'Servicio', k: 'name' }, { label: 'Profesional', render: s => `<a href="#perfil/${esc(s.slug)}">${esc(s.business_name)}</a>` }, { label: 'Precio', cls: 'r', render: s => U.eur(s.price_cents) }, { label: 'Estado', render: s => s.active ? UI.status('active') : '<span class="badge">Oculto</span>' },
      { label: '', render: s => UI.act('toggle', s.id, s.active ? 'Ocultar' : 'Mostrar') }],
    onAction: async (a, s, b, reload) => { if (!(await sensitive(`${s.active ? 'Ocultar' : 'Mostrar'} el servicio`, s.name, { reason: false }))) return; await UI.run(b, () => BR.post(`/admin/services/${s.id}/toggle`), 'Hecho'); reload(); } });
} };

/* ---------- actividad del marketplace ---------- */
const simpleList = (label, url, cols, extra = {}) => ({ label, icon: extra.icon || 'list', render: async el => { el.innerHTML = H(label) + (extra.note ? `<p class="soft small">${extra.note}</p>` : '') + '<div id="lv"></div>'; UI.listView(U.$('#lv', el), { url, cols, filters: extra.filters, onAction: extra.onAction }); } });
BR.S['eventos-adm'] = simpleList('Eventos', '/admin/events', [{ label: 'Evento', render: e => `<b>${esc(e.title)}</b><br><span class="tiny soft">${esc(e.event_type)} · ${esc(e.owner)} (${e.account_type === 'company' ? 'empresa' : 'particular'})</span>` },
  { label: 'Fecha', render: e => U.fd(e.event_date) }, { label: 'Lugar', render: e => esc([e.municipality, e.island].filter(Boolean).join(', ')) }, { label: 'Servicios', k: 'requests', cls: 'r' }, { label: 'Estado', render: e => UI.status(e.status) }, demoCol],
  { icon: 'cal', filters: [{ name: 'status', label: 'Estado', type: 'select', options: [['', 'Todos'], ['open', 'Abiertos'], ['closed', 'Cerrados'], ['cancelled', 'Cancelados'], ['completed', 'Completados']] }, { name: 'demo', label: 'Datos', type: 'select', options: yesno.slice(0, 2) }] });
BR.S['solicitudes-adm'] = simpleList('Solicitudes', '/admin/requests', [{ label: 'Servicio', k: 'category' }, { label: 'Evento', render: r => `${esc(r.event_title)}<br><span class="tiny soft">${U.fd(r.event_date)}</span>` }, { label: 'Directa a', render: r => esc(r.target || '—') }, { label: 'Propuestas', k: 'proposals', cls: 'r' }, { label: 'Estado', render: r => UI.status(r.status) }, demoCol], { icon: 'inbox' });
BR.S['propuestas-adm'] = simpleList('Propuestas', '/admin/proposals', [{ label: 'Propuesta', k: 'title' }, { label: 'Profesional', k: 'business_name' }, { label: 'Evento', k: 'event_title' }, { label: 'Total', cls: 'r', render: p => U.eur(p.total_cents) }, { label: 'Estado', render: p => UI.status(p.status) }, { label: 'Fecha', render: p => U.fd(p.created_at) }, demoCol], { icon: 'send' });
BR.S['reservas-adm'] = { label: 'Reservas', icon: 'book', render: async el => {
  el.innerHTML = H('Reservas') + `<p class="soft small">Los pagos online no están activados. Importes y comisiones son acuerdos y estimaciones registrados, no cobros.</p><div id="lv"></div>`;
  UI.listView(U.$('#lv', el), { url: '/admin/bookings', filters: [{ name: 'status', label: 'Estado', type: 'select', options: [['', 'Todas'], ['pending', 'Pendientes'], ['accepted', 'Aceptadas'], ['confirmed', 'Confirmadas'], ['completed', 'Completadas'], ['cancelled', 'Canceladas'], ['disputed', 'En disputa'], ['rejected', 'Rechazadas']] }],
    cols: [{ label: 'Evento', render: b => `<b>${esc(b.event_title)}</b><br><span class="tiny soft">${U.fd(b.event_date)} · ${esc(b.client)}</span>` }, { label: 'Profesional', k: 'business_name' }, { label: 'Importe', cls: 'r', render: b => U.eur(b.amount_cents) },
      { label: 'Comisión est.', cls: 'r', render: b => U.eur(b.commission_estimated_cents) }, { label: 'Estado', render: b => UI.status(b.status) + (b.dispute_reason ? `<br><span class="tiny">${esc(b.dispute_reason)}</span>` : '') }, demoCol,
      { label: '', render: b => b.status === 'disputed' ? UI.act('resolve', b.id, 'Resolver', 'btn-p') : '' }],
    onAction: async (a, b, btn, reload) => {
      const r = await UI.confirm({ title: 'Resolver disputa', text: `${b.event_title} · ${b.business_name}`, extra: UI.field({ name: 'to', label: 'Resultado', type: 'select', options: [['completed', 'Dar por completada'], ['cancelled', 'Cancelar la reserva']], placeholder: false }), reason: 'required', reasonLabel: 'Resolución (se envía a ambas partes)', confirm: 'Resolver' });
      if (!r) return; try { await BR.post(`/admin/bookings/${b.id}/resolve`, { to: r.to, note: r.reason }); U.toast('Disputa resuelta'); reload(); } catch (e) { U.toast(U.errMsg(e), 'bad'); } } });
} };
BR.S.conversaciones = simpleList('Conversaciones', '/admin/conversations', [{ label: 'Profesional', k: 'business_name' }, { label: 'Cliente', k: 'client' }, { label: 'Evento', render: c => esc(c.event_title || '—') }, { label: 'Mensajes', k: 'messages', cls: 'r' }, { label: 'Último mensaje', render: c => c.last_message_at ? U.fdt(c.last_message_at) : '—' }],
  { icon: 'chat', note: 'Solo metadatos. El contenido de los mensajes es privado y no es accesible desde el panel. Si hace falta revisarlo por una incidencia, el usuario debe aportarlo en un ticket.' });

/* ---------- moderación ---------- */
BR.S['opiniones-adm'] = { label: 'Opiniones', icon: 'star', render: async el => {
  el.innerHTML = H('Moderación de opiniones') + '<p class="soft small">Cada opinión está ligada a una reserva completada. Revisa señales de fraude: autor con muchas opiniones, importes muy bajos, textos repetidos.</p><div id="lv"></div>';
  UI.listView(U.$('#lv', el), { url: '/admin/reviews', initial: { status: 'pending' }, filters: [{ name: 'status', label: 'Estado', type: 'select', options: [['pending', 'Pendientes'], ['published', 'Publicadas'], ['rejected', 'Rechazadas'], ['', 'Todas']] }],
    cols: [{ label: 'Opinión', render: r => `<span class="stars">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span><br>${esc(r.body)}` }, { label: 'Profesional', k: 'business_name' },
      { label: 'Autor', render: r => `${esc(r.author)}<br><span class="tiny soft">${esc(r.author_email)} · ${r.author_reviews} opinión(es)</span>` }, { label: 'Reserva', render: r => `${U.eur(r.amount_cents)}<br><span class="tiny soft">completada ${U.fd(r.completed_at)}</span>` },
      { label: 'Estado', render: r => UI.status(r.status) }, { label: '', render: r => r.status !== 'published' ? `<div class="row-acts">${UI.act('publish', r.id, 'Publicar', 'btn-p')}${r.status === 'pending' ? UI.act('reject', r.id, 'Rechazar', 'btn-g') : ''}</div>` : UI.act('reject', r.id, 'Retirar', 'btn-g') }],
    onAction: async (a, r, b, reload) => { const d = await sensitive(a === 'publish' ? 'Publicar opinión' : 'Rechazar opinión', '', { reason: a === 'reject' ? 'required' : false }); if (!d) return; await UI.run(b, () => BR.post(`/admin/reviews/${r.id}/${a}`, { note: d.reason }), 'Hecho'); reload(); } });
} };

BR.S.incidencias = { label: 'Incidencias', icon: 'shield', render: async (el, id, q) => {
  const tab = q.get('t') || 'tickets';
  el.innerHTML = H('Incidencias y soporte') + `<div class="seg" role="tablist"><a role="tab" href="#panel/incidencias?t=tickets" aria-selected="${tab === 'tickets'}">Tickets de soporte</a><a role="tab" href="#panel/incidencias?t=reports" aria-selected="${tab === 'reports'}">Denuncias e incidencias</a></div><div id="lv" style="margin-top:16px"></div>`;
  if (tab === 'tickets') UI.listView(U.$('#lv', el), { url: '/admin/tickets', filters: [{ name: 'status', label: 'Estado', type: 'select', options: [['', 'Todos'], ['open', 'Abiertos'], ['pending', 'Esperando al usuario'], ['resolved', 'Resueltos'], ['closed', 'Cerrados']] }],
    cols: [{ label: 'Asunto', render: t => `<b>${esc(t.subject)}</b><br><span class="tiny soft">${esc(t.full_name)} · ${esc(t.email)}</span>` }, { label: 'Prioridad', k: 'priority' }, { label: 'Asignado', render: t => esc(t.assignee || '—') }, { label: 'Estado', render: t => UI.status(t.status) }, { label: 'Actualizado', render: t => U.fdt(t.updated_at) }, { label: '', render: t => UI.act('open', t.id, 'Abrir') }],
    onAction: (a, t, b, reload) => ticketModal(t.id, reload) });
  else UI.listView(U.$('#lv', el), { url: '/admin/reports', filters: [{ name: 'status', label: 'Estado', type: 'select', options: [['', 'Todas'], ['open', 'Abiertas'], ['reviewing', 'En revisión'], ['resolved', 'Resueltas'], ['dismissed', 'Descartadas']] }],
    cols: [{ label: 'Motivo', render: r => `<b>${esc(r.reason)}</b><br><span class="tiny soft">${esc(r.details || '')}</span>` }, { label: 'Sobre', render: r => `${esc(r.target_type)}${r.target_id ? `<br><code class="tiny">${esc(r.target_id.slice(0, 8))}</code>` : ''}` }, { label: 'Denunciante', render: r => esc(r.reporter || '—') },
      { label: 'Estado', render: r => UI.status(r.status) }, { label: 'Fecha', render: r => U.fd(r.created_at) }, { label: '', render: r => UI.act('handle', r.id, 'Gestionar') }],
    onAction: async (a, r, b, reload) => { const d = await UI.confirm({ title: 'Gestionar incidencia', text: r.reason, extra: UI.field({ name: 'status', label: 'Estado', type: 'select', options: [['reviewing', 'En revisión'], ['resolved', 'Resuelta'], ['dismissed', 'Descartada']], value: r.status, placeholder: false }), reason: true, reasonLabel: 'Resolución (se envía al denunciante al cerrarla)', confirm: 'Guardar' });
      if (!d) return; await BR.patch('/admin/reports/' + r.id, { status: d.status, resolution: d.reason }); U.toast('Guardado'); reload(); } });
} };
async function ticketModal(id, reload) {
  const { ticket: t, messages } = await BR.get('/admin/tickets/' + id);
  U.modal(`<h2 id="mt" class="mt">${esc(t.subject)}</h2><p class="soft small">${esc(t.full_name)} · ${esc(t.email)} · ${UI.status(t.status)}</p>
    <div class="tk">${messages.map(m => `<div class="bub ${m.internal ? 'int' : m.author === t.full_name ? 'th' : 'me'}">${m.internal ? '<b class="tiny">Nota interna · </b>' : ''}${esc(m.body)}<small>${esc(m.author || '')} · ${U.fdt(m.created_at)}</small></div>`).join('')}</div>
    <form id="tr" class="stack" style="margin-top:14px">${UI.field({ name: 'body', label: 'Respuesta', type: 'textarea', rows: 3, required: true })}${UI.field({ name: 'internal', label: 'Nota interna (no la ve el usuario)', type: 'checkbox' })}
    <div class="row-acts"><button class="btn btn-p" type="submit">Enviar</button>${UI.field({ name: 'st', label: 'Estado', type: 'select', options: [['open', 'Abierto'], ['pending', 'Esperando al usuario'], ['resolved', 'Resuelto'], ['closed', 'Cerrado']], value: t.status, placeholder: false })}</div></form>`, box => {
    UI.onSubmit(U.$('#tr', box), async d => { await BR.post(`/admin/tickets/${t.id}/messages`, { body: d.body || '', internal: !!d.internal }); U.toast('Enviado'); U.close(); reload(); });
    U.$('[name=st]', box).addEventListener('change', async e => { await BR.patch('/admin/tickets/' + t.id, { status: e.target.value }); U.toast('Estado actualizado'); reload(); });
  }, { wide: true });
}

BR.S.contenidos = { label: 'Contenidos', icon: 'book', render: async el => {
  const { items } = await BR.get('/admin/content');
  el.innerHTML = H('Contenidos y textos legales') + '<div class="alert warn">Los textos legales son borradores. Deben revisarse por un abogado antes del lanzamiento (identificación del titular, plazos de conservación, encargados del tratamiento, responsabilidad, jurisdicción, condiciones de cancelación).</div>' +
    UI.table([{ label: 'Página', render: c => `<b>${esc(c.title)}</b><br><code class="tiny">${esc(c.slug)}</code>` }, { label: 'Estado', render: c => UI.status(c.status) + (c.needs_legal_review ? ' <span class="badge warn">Revisión jurídica pendiente</span>' : '') },
      { label: 'Actualizado', render: c => U.fd(c.updated_at) }, { label: '', render: c => `<div class="row-acts"><a class="btn btn-g btn-sm" href="#legal/${esc(c.slug)}">Ver</a><button class="btn btn-s btn-sm" data-c="${esc(c.slug)}">Editar</button></div>` }], items);
  U.$$('[data-c]', el).forEach(b => b.addEventListener('click', async () => { const c = await BR.get('/admin/content/' + b.dataset.c);
    U.modal(`<h2 id="mt" class="mt">Editar «${esc(c.title)}»</h2><form id="ct" class="stack" style="margin-top:14px">${UI.fields([{ name: 'title', label: 'Título', required: true, value: c.title }, { name: 'body', label: 'Texto', type: 'textarea', rows: 16, value: c.body, max: 100000 },
      { name: 'status', label: 'Estado', type: 'select', options: [['draft', 'Borrador'], ['published', 'Publicado']], value: c.status, placeholder: false }, { name: 'needs_legal_review', label: 'Pendiente de revisión jurídica', type: 'checkbox', value: c.needs_legal_review }])}<button class="btn btn-p" type="submit">Guardar</button></form>`, bx => {
      UI.onSubmit(U.$('#ct', bx), async d => { await BR.put('/admin/content/' + c.slug, { title: d.title || '', body: d.body || '', status: d.status, needs_legal_review: !!d.needs_legal_review }); U.close(); U.toast('Guardado'); BR.S.contenidos.render(el); }); }, { wide: true }); }));
} };

BR.S.promociones = { label: 'Promociones', icon: 'sparkle', render: async el => {
  const { items } = await BR.get('/admin/promotions');
  el.innerHTML = H('Promociones', isSA() ? '<button class="btn btn-p btn-sm" id="np">Nueva promoción</button>' : '') + '<p class="soft small">Las condiciones del programa de fundadores que aplica el sistema (límite, meses gratis, exención de comisión) se configuran en Configuración › Lanzamiento.</p>' +
    UI.table([{ label: 'Promoción', render: p => `<b>${esc(p.name)}</b><br><code class="tiny">${esc(p.code)}</code>` }, { label: 'Descripción', render: p => `<span class="small">${esc(p.description || '')}</span>` }, { label: 'Tipo', k: 'kind' },
      { label: 'Estado', render: p => p.active ? UI.status('active') : '<span class="badge">Inactiva</span>' }, { label: '', render: p => `<div class="row-acts"><button class="btn btn-s btn-sm" data-t="${p.id}">${p.active ? 'Desactivar' : 'Activar'}</button>${isSA() ? `<button class="btn btn-g btn-sm" data-e="${p.id}">Editar</button>` : ''}</div>` }], items, { empty: 'Sin promociones' });
  U.$$('[data-t]', el).forEach(b => b.addEventListener('click', async () => { const p = items.find(x => String(x.id) === b.dataset.t); if (!(await sensitive(`${p.active ? 'Desactivar' : 'Activar'} «${p.name}»`, '', { reason: false }))) return; await UI.run(b, () => BR.post(`/admin/promotions/${p.id}/toggle`), 'Hecho'); BR.S.promociones.render(el); }));
  const form = (p = {}) => U.modal(`<h2 id="mt" class="mt">${p.id ? 'Editar' : 'Nueva'} promoción</h2><form id="pf" class="stack" style="margin-top:14px">${p.id ? '' : UI.field({ name: 'code', label: 'Código (MAYÚSCULAS)', required: true })}${UI.fields([{ name: 'name', label: 'Nombre', required: true, value: p.name }, { name: 'description', label: 'Descripción', type: 'textarea', value: p.description },
    { name: 'kind', label: 'Tipo', type: 'select', options: [['founder', 'Fundadores'], ['free_months', 'Meses gratis'], ['discount_pct', 'Descuento %']], value: p.kind, placeholder: false }, { name: 'config', label: 'Configuración (JSON)', type: 'textarea', rows: 3, value: JSON.stringify(p.config || {}) },
    { name: 'active', label: 'Activa', type: 'checkbox', value: p.active }])}<button class="btn btn-p" type="submit">Guardar</button></form>`, bx => {
    UI.onSubmit(U.$('#pf', bx), async d => { let cfg; try { cfg = JSON.parse(d.config || '{}'); } catch { throw new BR.ApiError(400, { message: 'La configuración no es JSON válido', fields: { config: 'JSON no válido' } }); }
      const body = { name: d.name || '', description: d.description, kind: d.kind, config: cfg, active: !!d.active };
      await (p.id ? BR.patch('/sa/promotions/' + p.id, body) : BR.post('/sa/promotions', { ...body, code: d.code || '' })); U.close(); U.toast('Guardado'); BR.S.promociones.render(el); }); });
  U.$('#np', el)?.addEventListener('click', () => form());
  U.$$('[data-e]', el).forEach(b => b.addEventListener('click', () => form(items.find(x => String(x.id) === b.dataset.e))));
} };

BR.S.actividad = simpleList('Actividad', '/admin/activity', [{ label: 'Fecha', render: l => U.fdt(l.created_at) }, { label: 'Quién', render: l => esc(l.actor || 'Sistema') }, { label: 'Acción', render: l => `<code>${esc(l.action)}</code>` }, { label: 'Sobre', render: l => esc([l.target_type, l.target_id?.slice(0, 8)].filter(Boolean).join(' ')) }, { label: 'Detalle', render: l => l.details ? `<span class="tiny">${esc(JSON.stringify(l.details).slice(0, 140))}</span>` : '' }], { icon: 'clock', note: 'Acciones de administración. Los eventos de seguridad solo los ve el superadministrador en Auditoría.' });

/* ---------- economía (superadmin) ---------- */
BR.S.pagos = { label: 'Pagos', icon: 'scale', render: async el => {
  const p = await BR.get('/sa/payments');
  el.innerHTML = H('Pagos') + `<div class="alert ${p.payments_enabled ? '' : 'warn'}"><b>${p.payments_enabled ? 'Pagos activados.' : 'Los pagos online no están activados.'}</b> Proveedor previsto: Stripe Connect · ${p.provider_configured ? 'credenciales configuradas' : 'sin credenciales (STRIPE_SECRET_KEY y STRIPE_WEBHOOK_SECRET)'}. Brindo no almacena datos de tarjetas: el cobro se hará en la página segura del proveedor y solo se registrarán pagos confirmados por webhooks verificados.</div>` +
    UI.table([{ label: 'Fecha', render: x => U.fdt(x.created_at) }, { label: 'Tipo', k: 'kind' }, { label: 'Importe', cls: 'r', render: x => U.eur(x.amount_cents) }, { label: 'Estado', k: 'status' }, { label: 'Referencia', k: 'provider_ref' }], p.items, { empty: 'No hay pagos registrados: no se ha procesado ningún cobro.' });
} };
BR.S.suscripciones = { label: 'Suscripciones', icon: 'star', render: async el => {
  const plans = (await BR.get('/sa/plans')).items;
  el.innerHTML = H('Planes y suscripciones') + `<h3>Planes</h3>${UI.table([{ label: 'Plan', render: p => `<b>${esc(p.name)}</b><br><code class="tiny">${esc(p.code)}</code> · ${p.audience === 'professional' ? 'Profesionales' : 'Organizadores'}` }, { label: 'Precio', cls: 'r', render: p => U.eur(p.price_cents) + '/' + (p.interval === 'month' ? 'mes' : 'año') },
    { label: 'Ventajas', render: p => `<span class="small">${p.features.map(esc).join(' · ')}</span>` }, { label: 'Activas', k: 'active_subscriptions', cls: 'r' }, { label: 'Estado', render: p => p.active ? UI.status('active') : '<span class="badge">Inactivo</span>' }, { label: '', render: p => `<button class="btn btn-s btn-sm" data-pl="${p.id}">Editar</button>` }], plans)}
    <h3 style="margin-top:26px">Suscripciones</h3><p class="soft small">Sin pagos online, un plan de pago queda «pendiente de activar». Puedes activarlo a mano (por ejemplo, tras una transferencia) indicando la referencia: no genera ningún cobro.</p><div id="lv"></div>`;
  U.$$('[data-pl]', el).forEach(b => b.addEventListener('click', () => { const p = plans.find(x => String(x.id) === b.dataset.pl);
    U.modal(`<h2 id="mt" class="mt">Editar ${esc(p.name)}</h2><form id="pl" class="stack" style="margin-top:14px">${UI.fields([{ name: 'name', label: 'Nombre', value: p.name, required: true }, { name: 'price', label: 'Precio (€)', type: 'number', min: 0, step: '0.01', value: p.price_cents / 100 },
      { name: 'interval', label: 'Periodo', type: 'select', options: [['month', 'Mensual'], ['year', 'Anual']], value: p.interval, placeholder: false }, { name: 'features', label: 'Ventajas (una por línea)', type: 'textarea', rows: 5, value: p.features.join('\n') },
      { name: 'sort', label: 'Orden', type: 'number', value: p.sort }, { name: 'active', label: 'Activo', type: 'checkbox', value: p.active }])}<button class="btn btn-p" type="submit">Guardar</button></form>`, bx => {
      UI.onSubmit(U.$('#pl', bx), async d => { if (!(await sensitive('Cambiar el plan', `${p.name}: ${U.eur(p.price_cents)} → ${U.eur(Math.round((d.price || 0) * 100))}`, { reason: false }))) return;
        await BR.patch('/sa/plans/' + p.id, { name: d.name || '', price_cents: Math.round((d.price || 0) * 100), interval: d.interval, features: String(d.features || '').split('\n').map(s => s.trim()).filter(Boolean), sort: Number(d.sort) || 0, active: !!d.active });
        U.close(); U.toast('Plan actualizado'); BR.meta = null; BR.S.suscripciones.render(el); }); }); }));
  UI.listView(U.$('#lv', el), { url: '/sa/subscriptions', filters: [{ name: 'status', label: 'Estado', type: 'select', options: [['', 'Todas'], ['pending_payment_setup', 'Pendientes de activar'], ['active', 'Activas'], ['founder_free', 'Fundador'], ['cancelled', 'Canceladas']] }],
    cols: [{ label: 'Usuario', render: userCell }, { label: 'Plan', render: s => `${esc(s.plan)} · ${U.eur(s.price_cents)}` }, { label: 'Estado', render: s => UI.status(s.status) }, { label: 'Origen', k: 'source' }, { label: 'Desde', render: s => U.fd(s.started_at) }, { label: 'Hasta', render: s => s.ends_at ? U.fd(s.ends_at) : '—' }, demoCol,
      { label: '', render: s => s.status === 'pending_payment_setup' ? UI.act('activate', s.id, 'Activar', 'btn-p') : ['active', 'founder_free'].includes(s.status) && s.price_cents ? UI.act('cancel', s.id, 'Cancelar', 'btn-g') : '' }],
    onAction: async (a, s, b, reload) => { const d = await sensitive(a === 'activate' ? 'Activar suscripción manualmente' : 'Cancelar suscripción', `${s.full_name} · ${s.plan}`, { reason: 'required', reasonLabel: a === 'activate' ? 'Referencia del pago externo o motivo' : 'Motivo' }); if (!d) return;
      try { await BR.post(`/sa/subscriptions/${s.id}/${a}`, { note: d.reason }); U.toast('Hecho'); reload(); } catch (e) { U.toast(U.errMsg(e), 'bad'); } } });
} };
BR.S['comisiones-sa'] = { label: 'Comisiones', icon: 'scale', render: async el => {
  el.innerHTML = H('Comisiones') + '<div id="lv"></div>';
  UI.listView(U.$('#lv', el), { url: '/sa/commissions', head: d => `<div class="alert">${d.rule.payments_enabled ? '' : '<b>Estimaciones: no se cobra nada mientras los pagos estén desactivados.</b> '}Regla actual: ${U.rt(d.rule.rate * 100)} % con tope de ${U.eur(d.rule.cap_cents)}. Cada reserva guarda la regla vigente cuando se solicitó. <a href="#panel/configuracion">Cambiar</a></div>`,
    cols: [{ label: 'Evento', render: b => `${esc(b.event_title)}<br><span class="tiny soft">${U.fd(b.event_date)}</span>` }, { label: 'Profesional', k: 'business_name' }, { label: 'Estado', render: b => UI.status(b.status) }, { label: 'Importe', cls: 'r', render: b => U.eur(b.amount_cents) },
      { label: 'Regla', render: b => `${U.rt(b.commission_rate * 100)} % · tope ${U.eur(b.commission_cap_cents)}` }, { label: 'Comisión est.', cls: 'r', render: b => U.eur(b.commission_estimated_cents) + (b.commission_waived_reason ? `<br><span class="tiny soft">${esc(b.commission_waived_reason)}</span>` : '') }, demoCol] });
} };
BR.S.analitica = { label: 'Analítica', icon: 'bars', render: async (el, _, q) => {
  const demo = q.get('demo') === '1';
  const a = await BR.get('/sa/analytics' + (demo ? '?include_demo=1' : ''));
  el.innerHTML = H('Analítica', `<a class="btn btn-s btn-sm" href="#panel/analitica${demo ? '' : '?demo=1'}">${demo ? 'Solo datos reales' : 'Incluir demo'}</a>`) + `<p class="${demo ? 'alert warn' : 'soft small'}">${demo ? 'Incluye datos de demostración.' : 'Solo datos reales.'}</p>` +
    UI.kpis([{ label: 'GMV (confirmadas y completadas)', value: U.eur(a.kpis.gmv_cents) }, { label: 'Comisiones estimadas', value: U.eur(a.kpis.commission_estimated_cents) }, { label: 'Conversión', value: a.kpis.conversion_request_to_booking_pct + ' %' }, { label: 'Cancelaciones', value: a.kpis.cancellation_pct + ' %' }]) +
    `<div class="two" style="margin-top:24px"><div class="card-b"><h3>Eventos creados por mes</h3>${UI.bars(a.monthly, 'events')}</div><div class="card-b"><h3>Altas por mes</h3>${UI.bars(a.signups_monthly, 'users')}</div></div>
    <div class="two" style="margin-top:20px"><div><h3>Por isla</h3>${UI.table([{ label: 'Isla', k: 'name' }, { label: 'Eventos', k: 'events', cls: 'r' }, { label: 'Reservas', k: 'bookings', cls: 'r' }], a.by_island)}</div>
    <div><h3>Municipios con más eventos</h3>${UI.table([{ label: 'Municipio', render: m => `${esc(m.name)} <span class="tiny soft">${esc(m.island)}</span>` }, { label: 'Eventos', k: 'events', cls: 'r' }], a.by_municipality, { empty: 'Sin eventos' })}</div></div>`;
} };

/* ---------- configuración global ---------- */
const SET_LABELS = {
  platform: ['Plataforma', { name: 'Nombre', tagline: 'Lema', logo_url: 'URL del logotipo', colors: 'Colores', support_email: 'Correo de soporte' }],
  fees: ['Tarifas y comisiones', { commission_rate: 'Comisión (0,07 = 7 %)', commission_cap_cents: 'Tope de comisión (céntimos)', payments_enabled: 'Pagos online activados', payments_activated_at: 'Fecha de activación de pagos', igic_default_rate: 'IGIC por defecto (%)' }],
  launch: ['Lanzamiento y fundadores', { founders_enabled: 'Programa de fundadores activo', founders_limit: 'Número máximo de fundadores', founder_pro_free_months: 'Meses de Plan Pro gratis', founder_commission_free_months: 'Meses sin comisión desde la activación de pagos', founder_commission_condition_approved: 'Exención de comisión aprobada', founder_priority: 'Prioridad extra en el buscador' }],
  features: ['Funciones activas', { registrations_open: 'Registro abierto', bookings_enabled: 'Reservas', reviews_enabled: 'Opiniones', messaging_enabled: 'Mensajería', professional_auto_approve: 'Aprobar perfiles automáticamente'}],
  publishing: ['Publicación', { max_requests_per_event: 'Servicios máximos por evento', min_days_ahead: 'Días mínimos de antelación', max_events_per_day_per_user: 'Eventos máximos por usuario y día' }],
  security: ['Seguridad', { mfa_required_for_staff: 'MFA obligatoria para administración', session_days: 'Duración de la sesión (días)', max_failed_logins: 'Intentos fallidos antes de bloquear', lock_minutes: 'Minutos de bloqueo', ip_max_failures_15m: 'Fallos máximos por IP en 15 min' }],
  emails: ['Correos de notificación', { notify_new_request: 'Aviso de nueva solicitud', notify_new_proposal: 'Aviso de nueva propuesta', notify_booking: 'Avisos de reservas', notify_message: 'Aviso de mensaje nuevo' }],
  collaborators: ['Colaboradores comerciales', { commissions_enabled: 'Comisiones habilitadas', commission_rule: 'Condiciones aprobadas' }],
};
BR.S.configuracion = { label: 'Configuración', icon: 'filter', render: async (el, id, q) => {
  const tab = q.get('t') || 'fees';
  const r = await BR.get('/sa/settings'); const s = r.settings;
  const tabs = [...Object.keys(SET_LABELS), 'geo', 'correo'];
  const tabName = k => k === 'geo' ? 'Islas y municipios' : k === 'correo' ? 'Correos enviados' : SET_LABELS[k][0];
  el.innerHTML = H('Configuración global') + `<div class="seg wrapx" role="tablist">${tabs.map(k => `<a role="tab" href="#panel/configuracion?t=${k}" aria-selected="${tab === k}">${esc(tabName(k))}</a>`).join('')}</div><div id="cfg" style="margin-top:18px"></div>`;
  const box = U.$('#cfg', el);
  if (SET_LABELS[tab]) {
    const [title, labels] = SET_LABELS[tab]; const v = s[tab];
    const flds = Object.entries(labels).map(([k, label]) => {
      const val = v[k];
      if (k === 'colors') return `<fieldset class="full"><legend class="lbl">${label}</legend><div class="row-acts">${Object.entries(val).map(([ck, cv]) => `<label class="fld sm"><span class="lbl">${ck}</span><input class="inp" type="color" name="color-${ck}" value="${esc(cv)}"></label>`).join('')}</div></fieldset>`;
      if (typeof r.defaults[tab][k] === 'boolean') return UI.field({ name: k, label, type: 'checkbox', value: val, full: true });
      if (typeof r.defaults[tab][k] === 'number') return UI.field({ name: k, label, type: 'number', value: val, step: 'any' });
      return UI.field({ name: k, label, value: val ?? '', full: k === 'commission_rule' });
    }).join('');
    box.innerHTML = `<form id="sf" class="fgrid card-b"><h3 class="full">${esc(title)}</h3>${tab === 'fees' ? `<p class="full alert ${r.payments_provider_ready ? '' : 'warn'}">${r.payments_provider_ready ? 'Proveedor de pagos marcado como listo.' : 'Los pagos no se pueden activar hasta integrar y probar el proveedor (Stripe Connect) en sandbox.'}</p>` : ''}
      ${tab === 'emails' ? `<p class="full tiny soft">Envío de correo: ${r.smtp_configured ? 'SMTP configurado' : 'sin SMTP (los correos se registran pero no se envían)'}.</p>` : ''}${flds}
      <div class="row-acts full"><button class="btn btn-d" type="submit">Guardar cambios</button><span class="tiny soft">Cada cambio queda en el registro de auditoría.</span></div></form>`;
    UI.onSubmit(U.$('#sf', box), async d => {
      const value = {};
      for (const k of Object.keys(labels)) {
        const def = r.defaults[tab][k];
        if (k === 'colors') { value.colors = Object.fromEntries(Object.keys(v.colors).map(ck => [ck, d['color-' + ck]])); continue; }
        if (typeof def === 'boolean') value[k] = !!d[k]; else if (typeof def === 'number') value[k] = Number(d[k]); else value[k] = d[k] ?? (def === null ? null : '');
      }
      const changes = Object.keys(value).filter(k => JSON.stringify(value[k]) !== JSON.stringify(v[k]));
      if (!changes.length) { U.toast('No hay cambios'); return; }
      if (!(await sensitive('Guardar configuración', `Cambias: ${changes.map(k => labels[k]).join(', ')}`, { reason: false, confirm: 'Guardar' }))) return;
      await BR.put('/sa/settings/' + tab, { value: Object.fromEntries(changes.map(k => [k, value[k]])) }); BR.meta = null; U.toast('Configuración guardada'); BR.S.configuracion.render(el, null, q);
    });
  } else if (tab === 'geo') {
    await BR.loadMeta(); const M = BR.meta;
    box.innerHTML = `<div class="two"><div class="card-b"><h3>Islas</h3>${UI.table([{ label: 'Isla', k: 'name' }, { label: 'Municipios', render: i => M.municipalities.filter(m => m.island_id === i.id).length }], M.islands)}
      <form id="ni" class="row-acts">${UI.field({ name: 'name', label: 'Nueva isla o zona', required: true })}<button class="btn btn-s btn-sm" type="submit">Añadir</button></form></div>
      <div class="card-b"><h3>Municipios</h3><form id="nm" class="stack">${UI.fields([{ name: 'island_id', label: 'Isla', type: 'select', options: UI.islandOpts(), required: true }, { name: 'name', label: 'Nuevo municipio', required: true }])}<button class="btn btn-s btn-sm" type="submit">Añadir municipio</button></form>
      <p class="tiny soft">Están cargados los 88 municipios de Canarias.</p></div></div>`;
    UI.onSubmit(U.$('#ni', box), async d => { await BR.post('/sa/islands', { name: d.name || '' }); BR.meta = null; U.toast('Isla añadida'); BR.S.configuracion.render(el, null, q); });
    UI.onSubmit(U.$('#nm', box), async d => { await BR.post('/sa/municipalities', { name: d.name || '', island_id: Number(d.island_id) }); BR.meta = null; U.toast('Municipio añadido'); BR.S.configuracion.render(el, null, q); });
  } else {
    box.innerHTML = '<p class="soft small">Registro de correos de la plataforma. El contenido no se muestra porque puede incluir enlaces de acceso de un solo uso.</p><div id="lv"></div>';
    UI.listView(U.$('#lv', box), { url: '/sa/emails', cols: [{ label: 'Fecha', render: m => U.fdt(m.created_at) }, { label: 'Para', k: 'to_email' }, { label: 'Asunto', k: 'subject' }, { label: 'Estado', render: m => UI.status(m.status) + (m.error ? `<br><span class="tiny">${esc(m.error)}</span>` : '') }] });
  }
} };

/* ---------- seguridad y auditoría ---------- */
BR.S.seguridad = { label: 'Seguridad', icon: 'shield', render: async (el, id, q) => {
  const tab = q.get('t') || 'staff';
  el.innerHTML = H('Seguridad') + `<div class="seg" role="tablist">${[['staff', 'Administradores'], ['sessions', 'Sesiones activas'], ['attempts', 'Intentos de acceso']].map(([k, t]) => `<a role="tab" href="#panel/seguridad?t=${k}" aria-selected="${tab === k}">${t}</a>`).join('')}</div><div id="lv" style="margin-top:16px"></div>`;
  const lv = U.$('#lv', el);
  if (tab === 'staff') { const { items } = await BR.get('/sa/security/staff');
    lv.innerHTML = `<p class="soft small">Para crear un administrador: Usuarios › Crear usuario con rol Administrador. Para un superadministrador adicional hace falta el comando seguro del servidor (<code>npm run bootstrap:superadmin -- --additional</code>).</p>` + UI.table([{ label: 'Persona', render: userCell }, { label: 'Roles', render: rolesCell }, { label: 'Estado', render: u => UI.status(u.status) },
      { label: 'MFA', render: u => u.mfa_enabled ? UI.status('active') : '<span class="badge warn">Sin MFA</span>' }, { label: 'Último acceso', render: u => u.last_login_at ? U.fdt(u.last_login_at) : '—' }], items) +
      `<p class="small" style="margin-top:12px">Exigir MFA a todo el equipo: <a href="#panel/configuracion?t=security">Configuración › Seguridad</a>.</p>`; }
  if (tab === 'sessions') UI.listView(lv, { url: '/sa/security/sessions', cols: [{ label: 'Usuario', render: userCell }, { label: 'Roles', render: rolesCell }, { label: 'IP', k: 'ip' }, { label: 'Dispositivo', render: s => `<span class="tiny">${esc((s.user_agent || '').slice(0, 50))}</span>` }, { label: 'Último uso', render: s => U.fdt(s.last_seen_at) }, { label: '', render: s => UI.act('revoke', s.id, 'Revocar', 'btn-g') }],
    onAction: async (a, s, b, reload) => { if (!(await sensitive('Revocar la sesión', s.email, { reason: false, danger: true }))) return; await UI.run(b, () => BR.post(`/sa/security/sessions/${s.id}/revoke`), 'Sesión revocada'); reload(); } });
  if (tab === 'attempts') UI.listView(lv, { url: '/sa/security/attempts', filters: [{ name: 'email', label: 'Correo', placeholder: 'Buscar correo' }, { name: 'success', label: 'Resultado', type: 'select', options: [['', 'Todos'], ['0', 'Solo fallidos']] }],
    cols: [{ label: 'Fecha', render: a => U.fdt(a.created_at) }, { label: 'Correo', k: 'email' }, { label: 'IP', k: 'ip' }, { label: 'Resultado', render: a => a.success ? UI.status('active') : `<span class="badge bad">${esc(a.reason)}</span>` }] });
} };
BR.S.auditoria = { label: 'Auditoría', icon: 'clock', render: async el => {
  el.innerHTML = H('Registro de auditoría') + '<p class="soft small">Todas las acciones sensibles: cambios de rol, configuración, bloqueos, moderación, accesos a documentos privados, exportaciones y borrados de datos.</p><div id="lv"></div>';
  UI.listView(U.$('#lv', el), { url: '/sa/audit', filters: [{ name: 'action', label: 'Acción', type: 'select', options: [['', 'Todas'], ['roles.', 'Roles'], ['settings.', 'Configuración'], ['security.', 'Seguridad'], ['user.', 'Usuarios'], ['pro.', 'Profesionales'], ['review.', 'Opiniones'], ['gdpr.', 'RGPD'], ['auth.', 'Autenticación'], ['plans.', 'Planes']] }, { name: 'actor', label: 'Quién', placeholder: 'Correo' }],
    cols: [{ label: 'Fecha', render: l => U.fdt(l.created_at) }, { label: 'Quién', render: l => `${esc(l.actor || 'Sistema')}<br><span class="tiny soft">${esc(l.actor_email || '')}</span>` }, { label: 'Acción', render: l => `<code>${esc(l.action)}</code>` },
      { label: 'Sobre', render: l => esc([l.target_type, l.target_id?.slice(0, 12)].filter(Boolean).join(' ')) }, { label: 'Detalle', render: l => l.details ? `<span class="tiny">${esc(JSON.stringify(l.details).slice(0, 200))}</span>` : '' }, { label: 'IP', k: 'ip' }] });
} };
}
