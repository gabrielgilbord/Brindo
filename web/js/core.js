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
U.modal = (html, onMount, { wide = false } = {}) => {
  lastFocus = document.activeElement; const l = U.$('#layer');
  l.innerHTML = `<div class="modal" data-act="mclose-bg"><div class="box${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="mt">${html}</div></div>`;
  const b = U.$('.box', l); const f = b.querySelector('input,select,textarea,button:not(.x)'); f && f.focus(); onMount && onMount(b); document.body.style.overflow = 'hidden';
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
  logout: async () => { try { await BR.post('/auth/logout'); } catch {} BR.me = null; BR.csrf = null; BR.renderHeader(); location.hash = 'inicio'; U.toast('Has cerrado sesión'); },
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
};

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
};

let io = null;
function reveal(root) {
  if (U.reduced() || !('IntersectionObserver' in window)) return; io && io.disconnect();
  io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { rootMargin: '0px 0px -8% 0px' });
  U.$$('[data-rv]', root).forEach(el => { if (el.getBoundingClientRect().top > innerHeight) { el.classList.add('pre'); io.observe(el); } });
}
}
