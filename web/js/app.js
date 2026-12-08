/* Brindo · arranque */
document.addEventListener('DOMContentLoaded', async () => {
  const U = BR.U;
  U.$('#logo-mark').innerHTML = BR.LOGO; U.$('#logo-mark-2').innerHTML = BR.LOGO;
  const bg = U.$('#burger'); bg.innerHTML = BR.icon('menu', 24);
  bg.addEventListener('click', () => { const n = U.$('#nav'), o = n.classList.toggle('open'); bg.setAttribute('aria-expanded', String(o)); bg.innerHTML = BR.icon(o ? 'x' : 'menu', 24); });
  const hdr = U.$('#hdr'); addEventListener('scroll', () => hdr.classList.toggle('scrolled', scrollY > 8), { passive: true });
  await BR.loadMe();
  addEventListener('hashchange', BR.route);
  BR.route();
  // refresca contadores de avisos cada minuto si hay sesión
  setInterval(() => { if (BR.me && !document.hidden) BR.loadMe(); }, 60000);
});
