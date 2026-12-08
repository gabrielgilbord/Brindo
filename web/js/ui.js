/* Brindo · componentes de interfaz reutilizables: formularios, tablas, listados paginados, confirmaciones, estados. */
{
const U = BR.U, esc = U.esc;
const UI = BR.UI = {};

UI.loading = (t = 'Cargando…') => `<div class="wrap band center-v" role="status"><div class="loader">${BR.garland(220, 40, 3, 'on')}</div><p class="soft">${esc(t)}</p></div>`;
UI.spinner = () => '<span class="spin" aria-hidden="true"></span>';
UI.errorBox = e => `<div class="alert bad" role="alert"><b>${e?.status === 404 ? 'No encontrado' : e?.status === 403 ? 'Sin permiso' : 'Algo ha fallado'}</b><p>${esc(U.errMsg(e))}</p>
  <div class="row-acts"><button class="btn btn-s btn-sm" data-act="reload">Reintentar</button><a class="btn btn-g btn-sm" href="#inicio">Ir al inicio</a></div></div>`;
BR.A.reload = () => BR.route();
UI.empty = (title, text = '', action = '') => `<div class="empty">${BR.garland(220, 40, 3, 'on')}<h3>${esc(title)}</h3>${text ? `<p class="soft">${esc(text)}</p>` : ''}${action}</div>`;
UI.demoTag = (on, t = 'Demo') => on ? `<span class="badge demo-b" title="Dato de demostración, no real">${t}</span>` : '';

const LABELS = {
  pending: ['Pendiente', 'warn'], accepted: ['Aceptada', 'ok'], rejected: ['Rechazada', 'bad'], confirmed: ['Confirmada', 'ok'], cancelled: ['Cancelada', 'bad'],
  completed: ['Completada', 'ok'], disputed: ['En disputa', 'bad'], open: ['Abierto', 'ok'], closed: ['Cerrado', ''], draft: ['Borrador', ''], approved: ['Aprobado', 'ok'],
  suspended: ['Suspendido', 'bad'], sent: ['Enviada', ''], shortlisted: ['Preseleccionada', 'gold'], discarded: ['Descartada', ''], withdrawn: ['Retirada', ''], expired: ['Caducada', ''],
  active: ['Activa', 'ok'], blocked: ['Bloqueada', 'bad'], deactivated: ['Desactivada', 'bad'], published: ['Publicada', 'ok'], reviewing: ['En revisión', 'warn'], resolved: ['Resuelta', 'ok'],
  dismissed: ['Descartada', ''], founder_free: ['Fundador · gratis', 'gold'], pending_payment_setup: ['Pendiente de activar', 'warn'], not_enabled: ['Pagos no activados', ''],
  contacted: ['Contactado', ''], invited: ['Invitado', 'warn'], registered: ['Registrado', 'ok'], declined: ['No interesado', ''], logged: ['Registrado (sin SMTP)', ''], queued: ['En cola', 'warn'], failed: ['Error', 'bad'],
};
UI.status = s => { const [t, c] = LABELS[s] || [s, '']; return `<span class="badge ${c}">${esc(t)}</span>`; };
UI.statusText = s => (LABELS[s] || [s])[0];
UI.ROLE = { client: 'Cliente', professional: 'Profesional', organizer: 'Empresa / organizador', collaborator: 'Colaborador', admin: 'Administrador', superadmin: 'Superadmin' };

/* ---------- formularios ---------- */
UI.field = f => {
  const id = 'f-' + f.name.replace(/\./g, '-');
  const req = f.required ? ' required' : '';
  const val = f.value ?? '';
  const help = f.help ? `<small class="help" id="${id}-h">${esc(f.help)}</small>` : '';
  const desc = f.help ? ` aria-describedby="${id}-h"` : '';
  let input;
  if (f.type === 'select') input = `<select class="inp" id="${id}" name="${f.name}"${req}${desc}>${f.placeholder !== false ? `<option value="">${esc(f.placeholder || 'Elige…')}</option>` : ''}${(f.options || []).map(o => {
    const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(t)}</option>`; }).join('')}</select>`;
  else if (f.type === 'textarea') input = `<textarea class="inp" id="${id}" name="${f.name}" rows="${f.rows || 4}"${req}${desc} maxlength="${f.max || 4000}" placeholder="${esc(f.placeholder || '')}">${esc(val)}</textarea>`;
  else if (f.type === 'checkbox') return `<label class="check${f.full ? ' full' : ''}"><input type="checkbox" id="${id}" name="${f.name}"${val ? ' checked' : ''}${req}> <span>${f.labelHtml || esc(f.label)}</span></label>`;
  else input = `<input class="inp" id="${id}" name="${f.name}" type="${f.type || 'text'}" value="${esc(val)}"${req}${desc}${f.min != null ? ` min="${f.min}"` : ''}${f.max != null ? ` max="${f.max}"` : ''}${f.step ? ` step="${f.step}"` : ''}${f.autocomplete ? ` autocomplete="${f.autocomplete}"` : ''}${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}${f.maxlength ? ` maxlength="${f.maxlength}"` : ''}>`;
  return `<label class="fld${f.full ? ' full' : ''}" for="${id}"><span class="lbl">${esc(f.label)}${f.required ? ' <i aria-hidden="true">*</i>' : ''}</span>${input}${help}<span class="err" id="${id}-e" aria-live="polite"></span></label>`;
};
UI.fields = list => list.map(UI.field).join('');
UI.formData = (form, { numbers = [] } = {}) => {
  const o = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'checkbox') { o[el.name] = el.checked; continue; }
    if (el.type === 'file') continue;
    let v = el.value.trim();
    if (v === '') v = null;
    else if (numbers.includes(el.name) || el.type === 'number') v = Number(v.replace(',', '.'));
    o[el.name] = v;
  }
  return o;
};
UI.clearErrors = form => { U.$$('.err', form).forEach(e => e.textContent = ''); U.$$('[aria-invalid]', form).forEach(e => e.removeAttribute('aria-invalid')); const g = U.$('.ferr', form); g && (g.innerHTML = ''); };
UI.showErrors = (form, e) => {
  UI.clearErrors(form);
  let first = null;
  for (const [k, msg] of Object.entries(e.fields || {})) {
    const id = 'f-' + k.replace(/\./g, '-'); const inp = U.$('#' + id, form); const slot = U.$('#' + id + '-e', form);
    if (inp) { inp.setAttribute('aria-invalid', 'true'); first ||= inp; } if (slot) slot.textContent = msg;
  }
  let g = U.$('.ferr', form);
  if (!g) { g = document.createElement('div'); g.className = 'ferr'; form.prepend(g); }
  g.innerHTML = `<div class="alert bad" role="alert">${esc(U.errMsg(e))}</div>`;
  (first || g).focus?.(); if (!first) g.scrollIntoView({ block: 'nearest' });
};
// Envía un formulario con estado de carga y errores por campo.
UI.onSubmit = (form, handler, { numbers } = {}) => {
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const btn = U.$('button[type=submit]', form); if (btn?.disabled) return;
    UI.clearErrors(form);
    const label = btn?.innerHTML; if (btn) { btn.disabled = true; btn.innerHTML = UI.spinner() + '<span>Enviando…</span>'; }
    try { await handler(UI.formData(form, { numbers }), form); }
    catch (e) { UI.showErrors(form, e); }
    finally { if (btn && document.body.contains(btn)) { btn.disabled = false; btn.innerHTML = label; } }
  });
};
// Botón que ejecuta una acción con spinner y aviso.
UI.run = async (btn, fn, okMsg) => {
  if (btn) { btn.disabled = true; btn.dataset.l = btn.innerHTML; btn.innerHTML = UI.spinner(); }
  try { const r = await fn(); if (okMsg) U.toast(okMsg); return r; }
  catch (e) { U.toast(U.errMsg(e), 'bad'); throw e; }
  finally { if (btn && document.body.contains(btn)) { btn.disabled = false; btn.innerHTML = btn.dataset.l; } }
};

// Confirmación para acciones sensibles (opcionalmente con motivo obligatorio).
UI.confirm = ({ title, text = '', confirm = 'Confirmar', danger = false, reason = false, reasonLabel = 'Motivo', extra = '' }) => new Promise(resolve => {
  U.modal(`<h2 id="mt" class="mt">${esc(title)}</h2>${text ? `<p class="soft" style="margin-top:10px">${esc(text)}</p>` : ''}
    <form class="stack" id="cf" style="margin-top:18px">${extra}${reason ? UI.field({ name: 'reason', label: reasonLabel, type: 'textarea', rows: 3, required: reason === 'required' }) : ''}
    <div class="row-acts"><button class="btn ${danger ? 'btn-danger' : 'btn-d'}" type="submit">${esc(confirm)}</button><button class="btn btn-s" type="button" data-act="mclose">Cancelar</button></div></form>`, box => {
    const f = U.$('#cf', box);
    f.addEventListener('submit', e => { e.preventDefault(); const d = UI.formData(f); if (reason === 'required' && !d.reason) { U.$('#f-reason-e', f).textContent = 'Obligatorio'; return; } U.close(); resolve(d); });
    U.$('[data-act=mclose]', box).addEventListener('click', () => resolve(null));
  });
});

/* ---------- tablas y listados ---------- */
UI.table = (cols, rows, { empty = 'No hay resultados', rowAttr = () => '' } = {}) => rows.length ? `<div class="scroll"><table class="tbl"><thead><tr>${cols.map(c => `<th class="${c.cls || ''}" scope="col">${esc(c.label)}</th>`).join('')}</tr></thead>
  <tbody>${rows.map(r => `<tr ${rowAttr(r)}>${cols.map(c => `<td class="${c.cls || ''}" data-l="${esc(c.label)}">${c.render ? c.render(r) : esc(r[c.k] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<p class="soft pad">${esc(empty)}</p>`;
UI.pager = (total, page, per) => { const pages = Math.max(1, Math.ceil(total / per)); if (pages <= 1) return `<p class="tiny soft">${U.n(total)} resultado${total === 1 ? '' : 's'}</p>`;
  return `<nav class="pager" aria-label="Paginación"><button class="btn btn-s btn-sm" data-pg="${page - 1}" ${page <= 1 ? 'disabled' : ''}>Anterior</button><span class="tiny">Página ${page} de ${pages} · ${U.n(total)} resultados</span><button class="btn btn-s btn-sm" data-pg="${page + 1}" ${page >= pages ? 'disabled' : ''}>Siguiente</button></nav>`; };

// Listado con búsqueda, filtros, paginación y acciones por fila (usado en los paneles de administración).
UI.listView = (el, cfg) => {
  const st = { page: 1, ...(cfg.initial || {}) };
  const filters = cfg.filters || [];
  el.innerHTML = `<form class="lfilters" role="search">${filters.map(f => f.type === 'select'
    ? `<label class="fld sm"><span class="lbl">${esc(f.label)}</span><select class="inp" name="${f.name}">${f.options.map(([v, t]) => `<option value="${esc(v)}"${String(st[f.name] ?? '') === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`
    : `<label class="fld sm grow"><span class="lbl">${esc(f.label)}</span><input class="inp" name="${f.name}" type="search" placeholder="${esc(f.placeholder || '')}" value="${esc(st[f.name] || '')}"></label>`).join('')}</form><div class="lbody">${UI.loading()}</div>`;
  const body = U.$('.lbody', el), form = U.$('.lfilters', el);
  if (!filters.length) form.remove();
  async function load() {
    body.setAttribute('aria-busy', 'true');
    try {
      const params = { ...st, ...(cfg.params || {}) };
      const data = await BR.get(cfg.url + (cfg.url.includes('?') ? '&' : '?') + U.qs(params));
      const rows = data.items || [];
      body.innerHTML = (cfg.head ? cfg.head(data) : '') + UI.table(cfg.cols, rows, { empty: cfg.empty }) + (data.total != null ? UI.pager(data.total, data.page, data.per) : '');
      U.$$('[data-pg]', body).forEach(b => b.addEventListener('click', () => { st.page = +b.dataset.pg; load(); }));
      U.$$('[data-row]', body).forEach(b => b.addEventListener('click', () => cfg.onAction?.(b.dataset.row, rows.find(r => String(r.id) === b.dataset.id), b, load)));
    } catch (e) { body.innerHTML = UI.errorBox(e); }
    body.removeAttribute('aria-busy');
  }
  form.addEventListener('input', U.debounce(e => { const d = UI.formData(form); for (const f of filters) st[f.name] = d[f.name] || ''; st.page = 1; load(); }, 350));
  form.addEventListener('submit', e => e.preventDefault());
  load();
  return load;
};
UI.act = (action, id, label, cls = 'btn-s') => `<button class="btn ${cls} btn-sm" data-row="${action}" data-id="${esc(id)}">${esc(label)}</button>`;

/* ---------- indicadores ---------- */
UI.kpis = items => `<div class="kpis">${items.map(k => `<div class="kpi${k.hot ? ' hot' : ''}"><span class="tiny soft">${esc(k.label)}</span><b class="num">${k.value}</b>${k.sub ? `<span class="tiny soft">${esc(k.sub)}</span>` : ''}</div>`).join('')}</div>`;
UI.bars = (series, label = 'n') => { if (!series.length) return '<p class="soft tiny">Sin datos todavía.</p>'; const max = Math.max(1, ...series.map(s => s[label]));
  return `<div class="bars" style="grid-template-columns:repeat(${series.length},minmax(0,1fr))">${series.map((s, i) => `<div class="${i === series.length - 1 ? 'cur' : ''}" style="height:${Math.max(4, s[label] / max * 100)}%"><span>${s[label]}</span></div>`).join('')}</div>
  <div class="ax" style="grid-template-columns:repeat(${series.length},minmax(0,1fr))">${series.map(s => `<span>${esc(String(s.month || s.label).slice(5) || s.label)}</span>`).join('')}</div>`; };
UI.photo = (url, alt = '', cls = '') => url ? `<img src="${esc(url)}" alt="${esc(alt)}" loading="lazy" decoding="async"${cls ? ` class="${cls}"` : ''}>` : `<div class="noimg" aria-hidden="true">${BR.icon('img', 28)}</div>`;
UI.islandOpts = () => BR.meta.islands.map(i => [i.id, i.name]);
UI.muniOpts = islandId => BR.meta.municipalities.filter(m => !islandId || m.island_id === Number(islandId)).map(m => [m.id, m.name]);
UI.catOpts = (withSubs = false) => { const out = []; for (const c of BR.topCats()) { out.push([c.id, c.name]); if (withSubs) for (const s of BR.subCats(c.id)) out.push([s.id, '— ' + s.name]); } return out; };
// Vincula un select de isla con su select de municipio
UI.linkGeo = (form, islandName = 'island_id', muniName = 'municipality_id') => {
  const i = form.elements[islandName], m = form.elements[muniName]; if (!i || !m) return;
  i.addEventListener('change', () => { const cur = m.value; m.innerHTML = `<option value="">Elige…</option>` + UI.muniOpts(i.value).map(([v, t]) => `<option value="${v}"${String(v) === cur ? ' selected' : ''}>${esc(t)}</option>`).join(''); });
};
UI.euros = c => c == null ? '' : (Number(c) / 100);
}
