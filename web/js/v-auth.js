/* Brindo · acceso: entrar, crear cuenta, recuperar y cambiar contraseña. */
{
const U = BR.U, UI = BR.UI, esc = U.esc;
const shell = (title, sub, inner, side = '') => `<div class="view auth"><div class="wrap auth-g"><div class="auth-card"><h1>${esc(title)}</h1>${sub ? `<p class="soft">${sub}</p>` : ''}${inner}</div>
  <div class="auth-side" aria-hidden="true">${BR.garland(520, 60, 5, 'on')}${side || `<p class="tagline">Encuentra. Compara. Brinda.</p>`}<div class="ph">${BR.ph('luces')}</div></div></div></div>`;
const afterLogin = (query) => { const next = query.get('next'); location.hash = next && !next.startsWith('entrar') ? next : 'panel'; };

BR.V.entrar = {
  title: 'Entrar · Brindo',
  render: async (app, args, query) => {
    if (BR.me) { afterLogin(query); return; }
    app.innerHTML = shell('Entrar', '¿No tienes cuenta? <a href="#registro">Créala gratis</a>', `<form id="lf" class="stack" novalidate>
      ${UI.field({ name: 'email', label: 'Correo', type: 'email', required: true, autocomplete: 'username' })}
      ${UI.field({ name: 'password', label: 'Contraseña', type: 'password', required: true, autocomplete: 'current-password' })}
      <div id="mfa"></div>
      <button class="btn btn-d" type="submit">Entrar</button>
      <a class="link small" href="#olvido">He olvidado mi contraseña</a></form>`);
    UI.onSubmit(U.$('#lf'), async d => {
      try {
        const r = await BR.post('/auth/login', { email: d.email || '', password: d.password || '', code: d.code || undefined });
        BR.me = r; BR.renderHeader(); U.toast('Hola, ' + r.user.full_name.split(' ')[0]);
        afterLogin(query);
      } catch (e) {
        if (e.code === 'mfa_code_required') { U.$('#mfa').innerHTML = UI.field({ name: 'code', label: 'Código de verificación (6 dígitos)', type: 'text', required: true, autocomplete: 'one-time-code', maxlength: 6, help: 'Ábrelo en tu app autenticadora' }); U.$('#f-code').focus(); return; }
        throw e;
      }
    });
  },
};

BR.V.registro = {
  title: 'Crear cuenta · Brindo',
  render: async (app, [role], query) => {
    if (BR.me) { location.hash = 'panel'; return; }
    const ref = query.get('ref') || '';
    if (!['client', 'professional', 'organizer'].includes(role)) {
      app.innerHTML = shell('Crear cuenta', 'Elige el tipo de cuenta. Podrás completar tus datos después.', `<div class="roles">
        <a class="rolec" href="#registro/client${ref ? '?ref=' + esc(ref) : ''}"><b>Busco profesionales</b><span>Para tu boda, cumpleaños o fiesta privada.</span></a>
        <a class="rolec" href="#registro/organizer${ref ? '?ref=' + esc(ref) : ''}"><b>Organizo eventos para una empresa o entidad</b><span>Empresas, ayuntamientos, hoteles, comisiones de fiestas, asociaciones, productoras.</span></a>
        <a class="rolec" href="#registro/professional${ref ? '?ref=' + esc(ref) : ''}"><b>Soy profesional de eventos</b><span>Música, técnica, catering, animación, fotografía, alquileres…</span></a></div>
        <p class="small soft" style="margin-top:16px">¿Ya tienes cuenta? <a href="#entrar">Entra</a></p>`);
      return;
    }
    const M = BR.meta;
    const titles = { client: 'Cuenta de cliente', professional: 'Cuenta de profesional', organizer: 'Cuenta de empresa u organizador' };
    app.innerHTML = shell(titles[role], '<a href="#registro">Cambiar tipo de cuenta</a>', `<form id="rf" class="stack" novalidate>
      ${role === 'professional' ? UI.fields([{ name: 'professional.business_name', label: 'Nombre comercial', required: true, placeholder: 'Ej.: Orquesta Alisio' },
        { name: 'professional.category_id', label: 'Categoría principal', type: 'select', options: UI.catOpts(true), required: true }]) : ''}
      ${role === 'organizer' ? UI.fields([{ name: 'company.legal_name', label: 'Nombre de la empresa u organización', required: true },
        { name: 'company.kind', label: 'Tipo', type: 'select', required: true, options: [['empresa', 'Empresa'], ['ayuntamiento', 'Ayuntamiento'], ['hotel', 'Hotel'], ['comision_fiestas', 'Comisión de fiestas'], ['asociacion', 'Asociación'], ['productora', 'Productora'], ['discoteca', 'Discoteca o sala'], ['otro', 'Otro']] },
        { name: 'company.tax_id', label: 'CIF/NIF (opcional)', help: 'Lo puedes añadir después' }]) : ''}
      ${UI.fields([{ name: 'full_name', label: role === 'organizer' ? 'Tu nombre (persona de contacto)' : 'Tu nombre', required: true, autocomplete: 'name' },
        { name: 'email', label: 'Correo', type: 'email', required: true, autocomplete: 'email' },
        { name: 'password', label: 'Contraseña', type: 'password', required: true, autocomplete: 'new-password', help: 'Mínimo 10 caracteres, con letras y números' },
        { name: 'phone', label: 'Teléfono (opcional)', type: 'tel', autocomplete: 'tel' },
        { name: 'island_id', label: 'Isla', type: 'select', options: UI.islandOpts(), value: M.islands[0]?.id }])}
      ${ref ? `<input type="hidden" name="referral_code" value="${esc(ref)}"><p class="tiny soft">Código de invitación: ${esc(ref)}</p>` : ''}
      ${UI.field({ name: 'accept_terms', type: 'checkbox', labelHtml: 'Acepto las <a href="#legal/condiciones-uso" target="_blank">condiciones de uso</a>' + (role === 'professional' ? ', las <a href="#legal/condiciones-profesionales" target="_blank">condiciones para profesionales</a>' : '') + ' y la <a href="#legal/privacidad" target="_blank">política de privacidad</a>', label: '' })}
      <button class="btn btn-p" type="submit">Crear cuenta</button></form>`);
    UI.onSubmit(U.$('#rf'), async d => {
      const body = { role, email: d.email || '', password: d.password || '', full_name: d.full_name || '', phone: d.phone, island_id: d.island_id ? Number(d.island_id) : null, accept_terms: d.accept_terms === true, referral_code: d.referral_code };
      if (role === 'professional') body.professional = { business_name: d['professional.business_name'] || '', category_id: Number(d['professional.category_id']) || 0 };
      if (role === 'organizer') body.company = { legal_name: d['company.legal_name'] || '', kind: d['company.kind'] || 'empresa', tax_id: d['company.tax_id'] };
      const r = await BR.post('/auth/register', body);
      BR.me = r; BR.renderHeader();
      U.toast('Cuenta creada. ¡Bienvenido a Brindo!');
      location.hash = role === 'professional' ? 'panel/perfil' : role === 'organizer' ? 'panel/empresa' : (query.get('next') || 'panel');
    });
  },
};

BR.V.olvido = {
  title: 'Recuperar contraseña · Brindo',
  render: async app => {
    app.innerHTML = shell('Recuperar contraseña', 'Te enviaremos un enlace para elegir una nueva. Caduca en 1 hora.', `<form id="of" class="stack">${UI.field({ name: 'email', label: 'Correo de tu cuenta', type: 'email', required: true })}<button class="btn btn-d" type="submit">Enviar enlace</button><a class="link small" href="#entrar">Volver a entrar</a></form>`);
    UI.onSubmit(U.$('#of'), async d => { const r = await BR.post('/auth/password/forgot', { email: d.email || '' }); U.$('#of').innerHTML = `<div class="alert ok">${esc(r.message)}</div><a class="btn btn-s" href="#entrar">Volver</a>`; });
  },
};

BR.V.restablecer = {
  title: 'Nueva contraseña · Brindo',
  render: async (app, [token]) => {
    app.innerHTML = shell('Elige tu nueva contraseña', 'Al guardarla se cerrarán tus sesiones abiertas en otros dispositivos.', `<form id="nf" class="stack">${UI.field({ name: 'password', label: 'Nueva contraseña', type: 'password', required: true, autocomplete: 'new-password', help: 'Mínimo 10 caracteres, con letras y números' })}<button class="btn btn-d" type="submit">Guardar contraseña</button></form>`);
    UI.onSubmit(U.$('#nf'), async d => { await BR.post('/auth/password/reset', { token: token || '', password: d.password || '' }); BR.me = null; BR.renderHeader(); U.toast('Contraseña guardada. Ya puedes entrar.'); location.hash = 'entrar'; });
  },
};

BR.V['cambiar-clave'] = {
  title: 'Cambia tu contraseña · Brindo', auth: true,
  render: async app => {
    app.innerHTML = shell('Cambia tu contraseña', BR.me.user.must_change_password ? 'Tu cuenta tiene una contraseña provisional. Elige una nueva para continuar.' : '', `<form id="cf2" class="stack">
      ${UI.field({ name: 'current', label: 'Contraseña actual', type: 'password', required: true, autocomplete: 'current-password' })}
      ${UI.field({ name: 'password', label: 'Nueva contraseña', type: 'password', required: true, autocomplete: 'new-password', help: 'Mínimo 10 caracteres, con letras y números' })}
      <button class="btn btn-d" type="submit">Guardar</button><button class="btn btn-g" type="button" data-act="logout">Salir</button></form>`);
    UI.onSubmit(U.$('#cf2'), async d => { await BR.post('/auth/password/change', { current: d.current || '', password: d.password || '' }); await BR.loadMe(); U.toast('Contraseña actualizada'); location.hash = 'panel'; });
  },
};
}
