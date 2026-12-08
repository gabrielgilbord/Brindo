// Pruebas de extremo a extremo en navegador (Playwright + Chromium) contra una BD propia (brindo_e2e).
// Uso: npm run test:e2e   (requiere Playwright instalado: npm i -D playwright && npx playwright install chromium)
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let chromium;
for (const p of ['playwright', process.env.PLAYWRIGHT_PATH, '/home/claude/.npm-global/lib/node_modules/playwright'].filter(Boolean)) { try { ({ chromium } = require(p)); break; } catch {} }
if (!chromium) { console.error('Instala Playwright: npm i -D playwright && npx playwright install chromium'); process.exit(1); }

const PORT = 3100, BASE = `http://localhost:${PORT}`, PW = 'E2e-Pruebas-2026x';
const DB = process.env.E2E_DATABASE_URL || 'postgres://postgres@localhost:5433/brindo_e2e';
const SHOTS = path.join(root, 'e2e', 'capturas'); fs.mkdirSync(SHOTS, { recursive: true });
const env = { ...process.env, NODE_ENV: 'development', DATABASE_URL: DB, APP_URL: BASE, PORT: String(PORT), LOG_LEVEL: 'warn', UPLOAD_DIR: 'uploads-e2e', DEV_SEED_PASSWORD: PW, RATE_LIMIT_MAX: '5000', AUTH_RATE_LIMIT: '200' };

// BD limpia + seed
const admin = new pg.Client({ connectionString: DB.replace(/\/[^/]+$/, '/postgres') }); await admin.connect();
await admin.query('drop database if exists brindo_e2e with (force)'); await admin.query('create database brindo_e2e'); await admin.end();
const acc = path.join(root, 'ACCESOS-PRUEBA.md'); const backup = fs.existsSync(acc) ? fs.readFileSync(acc) : null;
const seed = spawnSync(process.execPath, ['server/scripts/seed-dev.js'], { cwd: root, env, encoding: 'utf8' });
if (backup) fs.writeFileSync(acc, backup); else fs.rmSync(acc, { force: true });
if (seed.status !== 0) { console.error(seed.stderr); process.exit(1); }
const srv = spawn(process.execPath, ['server/src/index.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
let srvLog = ''; srv.stdout.on('data', d => srvLog += d); srv.stderr.on('data', d => srvLog += d);
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/api/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }

const results = []; let failed = 0;
let CUR = null;
async function step(name, fn) { try { await fn(); results.push(['✔', name]); } catch (e) { failed++; results.push(['✖', name + ' — ' + (CUR ? '[' + CUR + '] ' : '') + e.message.split('\n')[0]]); } CUR = null; }
const mark = l => { CUR = l; };
const assert = (c, m) => { if (!c) throw new Error(m); };

const browser = await chromium.launch();
async function session(email, vp = { width: 1360, height: 900 }) {
  const ctx = await browser.newContext({ viewport: vp }); const page = await ctx.newPage();
  page.errors = []; page.on('pageerror', e => page.errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) page.errors.push(m.text()); });
  if (email) {
    await page.goto(BASE + '/#entrar'); await page.fill('#f-email', email); await page.fill('#f-password', PW); await page.click('#lf button[type=submit]');
    await page.waitForFunction(() => location.hash.startsWith('#panel'), null, { timeout: 8000 });
    await page.waitForSelector('#dnav', { state: 'attached' });
  }
  return page;
}
const settle = p => p.waitForFunction(() => !document.querySelector('#dbody .loader, #app > .view > .wrap.band.center-v'), null, { timeout: 8000 }).catch(() => {});

async function visitAllSections(page, label, minSections) {
  const links = await page.$$eval('#dnav a', as => as.map(a => a.getAttribute('href')));
  assert(links.length >= minSections, `${label}: ${links.length} secciones (esperadas ≥ ${minSections})`);
  for (const h of links) {
    await page.goto(BASE + '/' + h); await settle(page); await page.waitForTimeout(250);
    const bad = await page.$('#dbody .alert.bad');
    if (bad) throw new Error(`${label} ${h}: ${(await bad.innerText()).slice(0, 120)}`);
  }
  assert(!page.errors.length, `${label}: errores JS: ${page.errors.join(' | ')}`);
  return links.length;
}

const ROLES = [['cliente@example.com', 'cliente', 7], ['profesional@example.com', 'profesional', 13], ['organizador@example.com', 'organizador', 11], ['colaborador@example.com', 'colaborador', 4], ['admin@example.com', 'admin', 15], ['superadmin@example.com', 'superadmin', 24]];
for (const [email, label, min] of ROLES) {
  await step(`Acceso y todas las secciones del panel: ${label}`, async () => {
    const p = await session(email);
    const n = await visitAllSections(p, label, min);
    await p.goto(BASE + '/#panel'); await settle(p); await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(SHOTS, `panel-${label}.png`), fullPage: false });
    results.push(['  ', `${label}: ${n} secciones sin errores`]);
    await p.context().close();
  });
}

await step('Sin sesión, el panel redirige a Entrar', async () => {
  const p = await session(null); await p.goto(BASE + '/#panel/usuarios'); await p.waitForTimeout(700);
  assert((await p.evaluate(() => location.hash)).startsWith('#entrar'), 'no redirige'); await p.context().close();
});
await step('Un cliente no puede abrir secciones de otros roles desde la URL', async () => {
  const p = await session('cliente@example.com');
  for (const s of ['solicitudes', 'usuarios', 'configuracion', 'contactos']) {
    await p.goto(BASE + '/#panel/' + s); await settle(p); await p.waitForTimeout(300);
    const txt = await p.innerText('#app');
    assert(/no está disponible/i.test(txt), `#panel/${s} accesible para cliente`);
  }
  await p.context().close();
});

let eventUrl;
await step('Flujo completo: publicar evento → propuesta → comparar → reservar → aceptar → confirmar → mensaje', async () => {
  const c = await session('cliente@example.com');
  mark('publicar'); await c.goto(BASE + '/#publicar'); await c.waitForSelector('[data-type]');
  await c.click('[data-type="Cumpleaños"]');
  const d = new Date(); d.setDate(d.getDate() + 40); const iso = d.toISOString().slice(0, 10);
  await c.fill('#f-event_date', iso); await c.selectOption('#f-municipality_id', { label: 'Telde' }); await c.click('#pn');
  await c.click('[data-svc]:has-text("DJs y música")'); await c.click('#pn');
  await c.fill('#f-title', 'Cumple e2e'); await c.fill('#f-guests', '40'); await c.fill('#f-budget', '900'); await c.click('#pn');
  mark('enviar evento'); await c.click('#pn'); await c.waitForSelector('text=Solicitud publicada', { timeout: 8000 });
  await c.click('text=Ver mi evento'); await c.waitForSelector('text=Cumple e2e'); eventUrl = c.url();
  mark('pro solicitudes'); const pro = await session('profesional@example.com');
  await pro.goto(BASE + '/#panel/solicitudes'); await settle(pro);
  const row = pro.locator('.req', { hasText: 'Cumpleaños' }).filter({ hasText: 'Telde' }).first();
  await row.locator('[data-q=prop]').click();
  await pro.fill('#f-title', 'DJ para el cumple'); await pro.fill('#pp [data-f=d]', 'DJ 4 horas con luces'); await pro.fill('#pp [data-f=p]', '450');
  await pro.fill('#f-cancellation_policy', 'Gratis hasta 30 días antes'); await pro.click('#pp button[type=submit]');
  mark('propuesta enviada'); await pro.waitForSelector('text=Propuesta enviada', { timeout: 8000 });
  mark('comparador'); await c.goto(eventUrl); await c.reload(); await settle(c); await c.waitForSelector('.prop:has-text("DJ 4 horas")');
  const total = await c.locator('.prop:has-text("DJ 4 horas") .amt').innerText();
  assert(/481,5/.test(total), 'total con IGIC 7 % incorrecto: ' + total);
  await c.click('[data-view=table]'); await c.waitForSelector('.tbl'); await c.click('[data-view=cards]');
  await c.locator('.prop:has-text("DJ 4 horas") [data-p=book]').click(); await c.click('#cf button[type=submit]');
  mark('reserva solicitada'); await c.waitForSelector('text=Reserva solicitada');
  await pro.goto(BASE + '/#panel/reservas'); await settle(pro);
  await pro.locator('.req', { hasText: 'Cumple e2e' }).locator('[data-bk]').click(); await pro.click('[data-ba=accept]'); await pro.click('#cf button[type=submit]');
  mark('aceptar'); await pro.waitForSelector('text=Reserva actualizada');
  await c.goto(BASE + '/#panel/reservas'); await settle(c);
  await c.locator('.req', { hasText: 'Cumple e2e' }).locator('[data-bk]').click(); await c.click('[data-ba=confirm]'); await c.click('#cf button[type=submit]');
  mark('confirmar'); await c.waitForSelector('text=Reserva actualizada'); await c.waitForTimeout(500);
  assert(await c.locator('.req', { hasText: 'Cumple e2e' }).locator('text=Confirmada').count(), 'no aparece confirmada');
  mark('mensajes'); await c.goto(BASE + '/#panel/mensajes'); await settle(c); await c.fill('#mtxt', 'Mensaje de prueba e2e'); await c.press('#mtxt', 'Enter');
  await c.waitForSelector('.bub.me:has-text("Mensaje de prueba e2e")');
  assert(!c.errors.length && !pro.errors.length, 'errores JS: ' + [...c.errors, ...pro.errors].join(' | '));
  await c.screenshot({ path: path.join(SHOTS, 'mensajes-cliente.png') });
  await c.context().close(); await pro.context().close();
});

await step('Registro público de profesional y envío a revisión incompleto avisa de lo que falta', async () => {
  const p = await session(null);
  await p.goto(BASE + '/#registro/professional');
  await p.fill('#f-professional-business_name', 'Batucada E2E'); await p.selectOption('#f-professional-category_id', { index: 1 });
  await p.fill('#f-full_name', 'Rosa Prueba'); await p.fill('#f-email', 'rosa-e2e@pruebas.dev'); await p.fill('#f-password', 'Clave-Rosa-2026'); await p.check('#f-accept_terms');
  await p.click('#rf button[type=submit]'); await p.waitForFunction(() => location.hash === '#panel/perfil', null, { timeout: 8000 }); await settle(p);
  await p.click('#submit'); await p.waitForSelector('text=Falta completar');
  await p.context().close();
});

await step('Superadmin cambia la comisión desde Configuración y queda en auditoría', async () => {
  const p = await session('superadmin@example.com');
  await p.goto(BASE + '/#panel/configuracion?t=fees'); await settle(p);
  await p.fill('#f-commission_rate', '0.06'); await p.click('#sf button[type=submit]'); await p.click('#cf button[type=submit]');
  await p.waitForSelector('text=Configuración guardada');
  await p.goto(BASE + '/#panel/auditoria'); await settle(p); await p.waitForSelector('code:has-text("settings.update")');
  await p.screenshot({ path: path.join(SHOTS, 'auditoria-superadmin.png') });
  await p.context().close();
});

await step('Admin no ve Configuración ni Auditoría (ni en el menú ni por URL)', async () => {
  const p = await session('admin@example.com');
  const links = await p.$$eval('#dnav a', as => as.map(a => a.dataset.k));
  assert(!links.includes('configuracion') && !links.includes('auditoria'), 'menú con secciones de superadmin');
  await p.goto(BASE + '/#panel/configuracion'); await settle(p); await p.waitForTimeout(300);
  assert(/no está disponible/i.test(await p.innerText('#app')), 'accesible por URL');
  await p.context().close();
});

await step('Responsive (390 px): sin desbordamiento horizontal en páginas públicas y paneles', async () => {
  const pages = ['inicio', 'buscar', 'perfil/dj-tabaiba', 'publicar', 'entrar', 'registro/organizer'];
  const anon = await session(null, { width: 390, height: 844 });
  for (const h of pages) { await anon.goto(BASE + '/#' + h); await anon.waitForTimeout(900);
    const ow = await anon.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(ow <= 0, `${h}: desborda ${ow}px`);
    await anon.screenshot({ path: path.join(SHOTS, `movil-${h.replace(/\W/g, '_')}.png`) }); }
  await anon.context().close();
  for (const [email, label] of ROLES) {
    const p = await session(email, { width: 390, height: 844 });
    for (const h of await p.$$eval('#dnav a', as => as.slice(0, 6).map(a => a.getAttribute('href')))) {
      await p.goto(BASE + '/' + h); await settle(p); await p.waitForTimeout(250);
      const ow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(ow <= 0, `${label} ${h}: desborda ${ow}px`);
    }
    assert(await p.isVisible('#tabbar'), `${label}: barra inferior visible en móvil`);
    await p.click('#tabbar [data-act=more]'); await p.waitForSelector('.mtiles'); assert(await p.locator('.mtile').count() > 0, `${label}: el menú Más lista secciones`);
    await p.screenshot({ path: path.join(SHOTS, `movil-mas-${label}.png`) }); await p.click('.mx');
    await p.screenshot({ path: path.join(SHOTS, `movil-panel-${label}.png`) });
    await p.context().close();
  }
});

await step('Capturas de páginas públicas (escritorio)', async () => {
  const p = await session(null);
  for (const h of ['inicio', 'buscar', 'perfil/orquesta-alisio-mayor', 'publicar', 'registro']) { await p.goto(BASE + '/#' + h); await p.waitForTimeout(1000); await p.screenshot({ path: path.join(SHOTS, `web-${h.replace(/\W/g, '_')}.png`) }); }
  assert(!p.errors.length, p.errors.join(' | ')); await p.context().close();
});

await browser.close(); srv.kill();
for (const [m, n] of results) console.log(m, n);
console.log(`\n${results.filter(r => r[0] === '✔').length} correctas, ${failed} fallidas`);
if (failed) { console.log('\nRegistro del servidor:\n' + srvLog.slice(-3000)); process.exit(1); }
