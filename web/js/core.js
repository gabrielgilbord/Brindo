/* Brindo · núcleo: utilidades, cliente de la API, estado de sesión, router, modales y avisos. */
window.BR = window.BR || {};
{
const U = BR.U = {};
U.$ = (s, r = document) => r.querySelector(s); U.$$ = (s, r = document) => [...r.querySelectorAll(s)];
U.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf0 = new Intl.NumberFormat('es-ES', { useGrouping: 'always', maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('es-ES', { useGrouping: 'always', minimumFractionDigits: 0, maximumFractionDigits: 2 });
U.n = n => nf0.format(n || 0);
U.eur = c => c == null ? '—' : nf2.format(Number(c) / 100) + ' €';   // céntimos -> texto
U.rt = r => Number(r || 0).toFixed(1).replace('.', ',');
U.pad = n => String(n).padStart(2, '0');
U.iso = d => d.getFullYear() + '-' + U.pad(d.getMonth() + 1) + '-' + U.pad(d.getDate());
U.today = () => U.iso(new Date());
U.fd = (iso, o = { day: 'numeric', month: 'short', year: 'numeric' }) => { if (!iso) return ''; const d = new Date(String(iso).length === 10 ? iso + 'T12:00:00' : iso); return isNaN(d) ? '' : d.toLocaleDateString('es-ES', o); };
U.fdt = iso => { if (!iso) return ''; const d = new Date(iso); return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }); };
U.reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
U.qs = o => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null && v !== false)).toString();
U.debounce = (f, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };

/* ---------- API ---------- */
class ApiError extends Error { constructor(status, body) { super(body?.message || 'Error de conexión'); this.status = status; this.code = body?.error; this.fields = body?.fields || {}; this.body = body; } }
BR.ApiError = ApiError;
BR.csrf = null;
BR.api = async function api(method, url, body, { form = null, retried = false } = {}) {
  const headers = {};
  if (BR.csrf) headers['x-csrf-token'] = BR.csrf;
  let payload;
  if (form) payload = form; else if (body !== undefined) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  let res;
  try { res = await fetch('/api' + url, { method, headers, body: payload, credentials: 'same-origin' }); }
  catch { throw new ApiError(0, { error: 'network', message: 'No hay conexión con el servidor. Revisa tu conexión e inténtalo de nuevo.' }); }
  let data = null; try { data = await res.json(); } catch {}
  if (data?.csrf) BR.csrf = data.csrf;
  if (!res.ok) {
    if (res.status === 403 && data?.error === 'csrf' && !retried) { await BR.loadMe(); return api(method, url, body, { form, retried: true }); }
    if (data?.error === 'password_change_required') { BR.me && (BR.me.user.must_change_password = true); location.hash = 'cambiar-clave'; }
    if (data?.error === 'mfa_required') { location.hash = 'panel/cuenta'; }
    if (res.status === 401 && BR.me && method !== 'GET' && !url.startsWith('/auth/')) { BR.me = null; BR.renderHeader(); }
    throw new ApiError(res.status, data);
  }
  return data;
};
BR.get = u => BR.api('GET', u); BR.post = (u, b = {}) => BR.api('POST', u, b); BR.put = (u, b) => BR.api('PUT', u, b);
BR.patch = (u, b) => BR.api('PATCH', u, b); BR.del = u => BR.api('DELETE', u);

/* ---------- sesión y metadatos ---------- */
BR.me = null; BR.meta = null;
BR.loadMe = async () => { try { const r = await BR.get('/auth/me'); BR.me = r.user ? r : null; } catch { BR.me = null; } BR.renderHeader(); return BR.me; };
BR.loadMeta = async () => { if (!BR.meta) BR.meta = await BR.get('/meta'); return BR.meta; };
BR.has = r => !!BR.me && BR.me.user.roles.includes(r);
BR.can = p => !!BR.me && BR.me.user.permissions.includes(p);
BR.isStaff = () => BR.has('admin') || BR.has('superadmin');
BR.island = id => BR.meta?.islands.find(i => i.id === id)?.name || '';
BR.muni = id => BR.meta?.municipalities.find(m => m.id === id)?.name || '';
BR.catName = id => BR.meta?.categories.find(c => c.id === id)?.name || '';
BR.topCats = () => (BR.meta?.categories || []).filter(c => !c.parent_id);
BR.subCats = pid => (BR.meta?.categories || []).filter(c => c.parent_id === pid);

/* ---------- modal, avisos ---------- */
let lastFocus = null;
/* Ventana modal. En móvil es una hoja que sube desde abajo y se cierra deslizándola hacia abajo.
   Estructura: cabecera fija (título, subtítulo y cerrar), cuerpo con scroll y botones fijos abajo. */
U.modal = (html, onMount, { wide = false } = {}) => {
  lastFocus = document.activeElement; const l = U.$('#layer');
  l.innerHTML = `<div class="modal" data-act="mclose-bg"><div class="box${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="mt"><div class="mbody">${html}</div></div></div>`;
  const b = U.$('.box', l), body = U.$('.mbody', b);
  const head = document.createElement('div'); head.className = 'mhead';
  head.innerHTML = '<span class="grab" aria-hidden="true"></span>';
  const t = U.$('#mt', body);
  if (t) { const txt = document.createElement('div'); txt.className = 'mht'; txt.append(t); const sub = body.firstElementChild;
    if (sub && sub.tagName === 'P' && sub.classList.contains('soft')) txt.append(sub); head.append(txt); }
  const x = document.createElement('button'); x.className = 'mx'; x.type = 'button'; x.dataset.act = 'mclose'; x.setAttribute('aria-label', 'Cerrar'); x.innerHTML = BR.icon('x', 20); head.append(x);
  b.prepend(head);
  // la última fila de botones queda fija abajo
  const last = body.lastElementChild;
  const acts = last?.classList.contains('row-acts') ? last : (last?.tagName === 'FORM' && last.lastElementChild?.classList.contains('row-acts') ? last.lastElementChild : null);
  if (acts) acts.classList.add('mfoot');
  U.$$('.mfoot [data-act=mclose]', b).forEach(c => { if (c.textContent.trim() === 'Cerrar') c.remove(); });
  // deslizar hacia abajo para cerrar (móvil)
  let y0 = null, dy = 0;
  head.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; dy = 0; b.style.transition = 'none'; }, { passive: true });
  head.addEventListener('touchmove', e => { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); b.style.transform = `translateY(${dy}px)`; }, { passive: true });
  head.addEventListener('touchend', () => { b.style.transition = ''; if (dy > 110) U.close(); else b.style.transform = ''; y0 = null; });
  const f = body.querySelector('input:not([type=hidden]),select,textarea'); if (f && matchMedia('(min-width:701px)').matches) f.focus(); else x.focus({ preventScroll: true });
  onMount && onMount(b); document.body.style.overflow = 'hidden';
  return b;
};
U.close = () => { U.$('#layer').innerHTML = ''; document.body.style.overflow = ''; lastFocus && lastFocus.focus && lastFocus.focus(); };
U.toast = (t, kind = '') => { U.$$('.toast').forEach(x => x.remove()); const el = document.createElement('div'); el.className = 'toast ' + kind; el.setAttribute('role', 'status');
  el.innerHTML = `<svg class="spark" viewBox="0 0 22 22" aria-hidden="true"><path d="M1 3 Q11 14 21 3"/><circle cx="11" cy="14" r="4"/></svg><span>${U.esc(t)}</span>`; document.body.append(el); setTimeout(() => el.remove(), 3600); };
U.live = t => { const l = U.$('#live'); l.textContent = ''; setTimeout(() => l.textContent = t, 30); };
U.errMsg = e => e instanceof ApiError ? e.message : 'Ha ocurrido un error inesperado.';

/* ---------- acciones por delegación ---------- */
BR.A = {
  mclose: () => U.close(),
  'mclose-bg': (b, e) => { if (e.target === b) U.close(); },
  go: b => { location.hash = b.dataset.to; },
  logout: async () => { U.close(); try { await BR.post('/auth/logout'); } catch {} BR.me = null; BR.csrf = null; BR.renderHeader(); location.hash = 'inicio'; U.toast('Has cerrado sesión'); },
  rail: b => { const r = U.$('#' + b.dataset.rail); r && r.scrollBy({ left: (b.dataset.dir === '1' ? 1 : -1) * r.clientWidth * .8, behavior: U.reduced() ? 'auto' : 'smooth' }); },
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b) return; const f = BR.A[b.dataset.act]; if (f) { f(b, e); } });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && U.$('#layer .modal')) U.close();
  if (e.key === 'Tab') { const box = U.$('#layer .box'); if (!box) return; const fs = U.$$('a[href],button:not([disabled]),input,select,textarea', box); if (!fs.length) return; const a = fs[0], z = fs.at(-1);
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
});

/* ---------- cabecera según la sesión ---------- */
BR.renderHeader = () => {
  const a = U.$('#hdr-acts'); if (!a) return;
  const burger = U.$('#burger');
  let html;
  if (BR.me) {
    const n = (BR.me.unread?.notifications || 0) + (BR.me.unread?.messages || 0);
    html = `<a class="btn btn-g btn-sm bell" href="#panel/avisos" aria-label="Avisos${n ? ': ' + n + ' sin leer' : ''}">${BR.icon('inbox', 20)}${n ? `<span class="dot">${n > 9 ? '9+' : n}</span>` : ''}</a>
      <a class="btn btn-d btn-sm" href="#panel">${BR.isStaff() ? 'Panel' : 'Mi panel'}</a>
      <button class="btn btn-g btn-sm hide-m" data-act="logout">Salir</button>`;
  } else html = `<a class="btn btn-g btn-sm" href="#entrar">Entrar</a><a class="btn btn-d btn-sm" href="#registro">Crear cuenta</a>`;
  a.innerHTML = html; a.append(burger);
  BR.renderTabbar();
};

/* ---------- barra inferior (móvil) ---------- */
const SHORT = { 'resumen': 'Inicio', 'pro-resumen': 'Inicio', 'colab-resumen': 'Inicio', 'adm-resumen': 'Inicio', 'sa-resumen': 'Inicio', 'opiniones-adm': 'Opiniones', 'configuracion': 'Ajustes', 'solicitudes': 'Solicitudes' };
BR.tabs = () => {
  if (!BR.me) return [{ href: '#inicio', icon: 'home', label: 'Inicio' }, { href: '#buscar', icon: 'search', label: 'Explorar' },
    { href: '#publicar', icon: 'plus', label: 'Pedir', fab: true }, { href: '#entrar', icon: 'user', label: 'Entrar' }, { more: true }];
  const r = BR.me.user.roles, m = BR.panelMenu ? BR.panelMenu() : [];
  const pick = ks => ks.filter(k => m.includes(k)).map(k => ({ href: '#panel/' + k, k, icon: BR.S[k].icon || 'list', label: SHORT[k] || BR.S[k].label }));
  let t;
  if (r.includes('superadmin')) t = pick(['sa-resumen', 'usuarios', 'profesionales', 'configuracion']);
  else if (r.includes('admin')) t = pick(['adm-resumen', 'profesionales', 'incidencias', 'opiniones-adm']);
  else if (r.includes('professional')) t = pick(['pro-resumen', 'solicitudes', 'reservas', 'mensajes']);
  else if (r.includes('collaborator') && !r.includes('client') && !r.includes('organizer')) t = pick(['colab-resumen', 'contactos', 'referidos', 'avisos']);
  else { t = pick(['resumen', 'eventos', 'mensajes', 'reservas']); t.splice(2, 0, { href: '#publicar', icon: 'plus', label: 'Nuevo', fab: true }); t = t.slice(0, 4); }
  return [...t, { more: true }];
};
BR.renderTabbar = () => {
  const bar = U.$('#tabbar'); if (!bar) return;
  const n = { mensajes: BR.me?.unread?.messages || 0, avisos: BR.me?.unread?.notifications || 0 };
  const moreN = BR.me ? (BR.tabs().some(t => t.k === 'avisos') ? 0 : n.avisos) : 0;
  bar.innerHTML = BR.tabs().map(t => t.more
    ? `<button type="button" class="tab" data-act="more">${BR.icon('menu', 22)}<span>Más</span>${moreN ? `<i class="tn">${moreN > 9 ? '9+' : moreN}</i>` : ''}</button>`
    : `<a class="tab${t.fab ? ' fab' : ''}" href="${t.href}" data-k="${t.k || ''}">${t.fab ? `<b>${BR.icon(t.icon, 24)}</b>` : BR.icon(t.icon, 22)}<span>${U.esc(t.label)}</span>${t.k && n[t.k] ? `<i class="tn">${n[t.k] > 9 ? '9+' : n[t.k]}</i>` : ''}</a>`).join('');
  BR.markTab();
};
BR.markTab = () => {
  const h = location.hash || '#inicio', tabs = U.$$('#tabbar a.tab');
  let best = null; tabs.forEach(a => { const href = a.getAttribute('href'); if (h === href || h.startsWith(href + '/') || h.startsWith(href + '?')) best = a; });
  if (!best && /^#panel\/?$/.test(h)) best = tabs[0];
  tabs.forEach(a => a === best ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  U.$('#tabbar [data-act=more]')?.classList.toggle('on', !best && h.startsWith('#panel'));
};
BR.A.more = () => {
  const links = [['#buscar', 'search', 'Explorar profesionales'], ['#publicar', 'plus', 'Pedir propuestas'], ['#como-funciona', 'list', 'Cómo funciona'], ['#organizadores', 'briefcase', 'Para organizadores'], ['#profesionales', 'music', 'Para profesionales']];
  const inTabs = BR.tabs().map(t => t.k).filter(Boolean);
  const tile = (href, icon, label, extra = '') => `<a class="mtile" href="${href}" data-act="mclose-go">${BR.icon(icon, 22)}<span>${U.esc(label)}</span>${extra}</a>`;
  const n = { mensajes: BR.me?.unread?.messages || 0, avisos: BR.me?.unread?.notifications || 0 };
  const panel = BR.me ? BR.panelMenu().filter(k => !inTabs.includes(k)) : [];
  U.modal(`<h2 id="mt" class="mt">${BR.me ? U.esc(BR.me.user.full_name.split(' ')[0]) : 'Brindo'}</h2><p class="soft">${BR.me ? U.esc(BR.me.user.email) : 'Encuentra. Compara. Brinda.'}</p>
    ${panel.length ? `<h3>Tu panel</h3><div class="mtiles">${panel.map(k => tile('#panel/' + k, BR.S[k].icon || 'list', BR.S[k].label, n[k] ? `<i class="tn">${n[k]}</i>` : '')).join('')}</div>` : ''}
    <h3>${BR.me ? 'La web' : 'Descubre'}</h3><div class="mtiles">${links.map(l => tile(...l)).join('')}</div>
    <div class="row-acts">${BR.me ? '<button class="btn btn-s" data-act="logout">Cerrar sesión</button>' : '<a class="btn btn-p" href="#registro" data-act="mclose-go">Crear cuenta</a><a class="btn btn-s" href="#entrar" data-act="mclose-go">Entrar</a>'}</div>`);
};
BR.A['mclose-go'] = (b, e) => { e.preventDefault(); const to = b.getAttribute('href'); U.close(); location.hash = to.slice(1); };

/* ---------- router ---------- */
BR.V = {};
BR.route = async () => {
  const raw = decodeURIComponent(location.hash.slice(1)) || 'inicio';
  const [path, qstr] = raw.split('?');
  const parts = path.split('/').filter(Boolean);
  let name = parts[0] || 'inicio', args = parts.slice(1), anchor = null;
  if (['como-funciona', 'profesionales', 'organizadores'].includes(name)) { anchor = name; name = 'inicio'; }
  const query = new URLSearchParams(qstr || '');
  const v = BR.V[name] || BR.V.noencontrado;
  if (BR.me?.user.must_change_password && name !== 'cambiar-clave' && v.auth) { location.hash = 'cambiar-clave'; return; }
  if (v.auth && !BR.me) { location.hash = 'entrar?next=' + encodeURIComponent(raw); return; }
  const app = U.$('#app');
  U.$('#nav').classList.remove('open'); U.$('#burger').setAttribute('aria-expanded', 'false'); U.$('#burger').innerHTML = BR.icon('menu', 24);
  U.$$('#nav a').forEach(a => { if (a.getAttribute('href') === '#' + raw) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const token = (BR.route.n = (BR.route.n || 0) + 1);
  BR.route.cur = token;
  const same = BR.route.lastView === name && v.keep;
  if (!same) { app.innerHTML = `<div class="view">${BR.UI.loading()}</div>`; }
  try {
    await BR.loadMeta();
    if (BR.route.cur !== token) return;
    await v.render(app, args, query, { same });
    BR.route.lastView = name;
    document.title = (typeof v.title === 'function' ? v.title(args) : v.title) || 'Brindo · Encuentra. Compara. Brinda.';
  } catch (e) {
    if (BR.route.cur !== token) return;
    app.innerHTML = `<div class="view wrap band">${BR.UI.errorBox(e)}</div>`;
  }
  if (!same) { if (anchor) { const t = U.$('#sec-' + anchor); t && setTimeout(() => t.scrollIntoView({ behavior: U.reduced() ? 'auto' : 'smooth' }), 60); } else window.scrollTo(0, 0); }
  reveal(app);
  BR.markTab();
};

// Las secciones aparecen sin animación de entrada: la portada concentra el único momento animado.
function reveal() {}
}
