// Catálogo público: metadatos, buscador y perfiles.
import { z } from 'zod';
import { one, all, q } from '../db.js';
import { parse, notFound } from '../errors.js';
import { getSettings, publicSettings } from '../settings.js';
import { isStaff } from '../auth.js';
import { page, like, zDate } from '../util.js';

export const COVER_SQL = `(select coalesce(m.url, '/uploads/' || m.storage_key) from media m where m.profile_id=p.id and m.kind='image' and m.is_public order by m.sort, m.created_at limit 1)`;

export default async function publicRoutes(app) {
  app.get('/api/meta', async () => {
    const s = await getSettings();
    return {
      islands: await all('select id, slug, name from islands where active order by sort, name'),
      municipalities: await all('select id, island_id, name from municipalities where active order by name'),
      categories: await all('select id, parent_id, slug, name from categories where active order by sort, name'),
      plans: await all('select code, audience, name, price_cents, interval, features from plans where active order by sort'),
      settings: publicSettings(s),
      event_types: ['Boda', 'Cumpleaños', 'Comunión', 'Bautizo', 'Despedida', 'Fiesta privada', 'Evento de empresa', 'Fiestas populares', 'Hotel o turismo', 'Discoteca o sala', 'Congreso o feria', 'Otro'],
    };
  });

  app.get('/api/professionals', async (req) => {
    const Q = parse(z.object({
      q: z.string().trim().max(80).optional(), cat: z.string().max(60).optional(), sub: z.string().max(60).optional(),
      island: z.coerce.number().int().optional(), muni: z.coerce.number().int().optional(), date: zDate.optional(),
      max: z.coerce.number().min(0).max(1e6).optional(), min_rating: z.coerce.number().min(0).max(5).optional(),
      igic: z.enum(['1']).optional(), sort: z.enum(['rel', 'rating', 'price_asc', 'price_desc', 'new']).optional(),
      page: z.coerce.number().optional(), per: z.coerce.number().optional(),
    }), req.query);
    const s = await getSettings();
    const where = [`p.status='approved'`, `u.status='active'`, `u.deleted_at is null`];
    const args = [];
    const a = v => { args.push(v); return '$' + args.length; };
    if (Q.cat) where.push(`exists (select 1 from professional_categories pc join categories c on c.id=pc.category_id left join categories cp on cp.id=c.parent_id where pc.profile_id=p.id and (c.slug=${a(Q.cat)} or cp.slug=$${args.length}))`);
    if (Q.sub) where.push(`exists (select 1 from professional_categories pc join categories c on c.id=pc.category_id where pc.profile_id=p.id and c.slug=${a(Q.sub)})`);
    let island = Q.island;
    if (Q.muni) { const m = await one('select island_id from municipalities where id=$1', [Q.muni]); if (m) island = m.island_id; }
    if (island) where.push(`(p.island_id=${a(island)} or exists (select 1 from professional_travel t where t.profile_id=p.id and t.island_id=$${args.length}))`);
    if (Q.date) where.push(`not exists (select 1 from availability_blocks b where b.profile_id=p.id and b.day=${a(Q.date)})`);
    if (Q.max !== undefined) where.push(`(p.base_price_cents is null or p.base_price_cents <= ${a(Math.round(Q.max * 100))})`);
    if (Q.min_rating) where.push(`p.rating_avg >= ${a(Q.min_rating)}`);
    if (Q.igic) where.push(`p.invoices_igic`);
    if (Q.q) where.push(`(p.business_name ilike ${a(like(Q.q))} or p.headline ilike $${args.length} or p.description ilike $${args.length}
      or exists (select 1 from services sv where sv.profile_id=p.id and sv.active and sv.name ilike $${args.length}))`);
    const from = `from professional_profiles p join users u on u.id=p.user_id where ${where.join(' and ')}`;
    const total = (await one(`select count(*)::int n ${from}`, args)).n;
    const rank = `(p.priority + case when p.founder then ${Number(s.launch.founder_priority) || 0} else 0 end + case when p.featured then 5 else 0 end)`;
    const sameMuni = Q.muni ? `case when p.municipality_id=${a(Q.muni)} then 1 else 0 end desc,` : '';
    const order = { rel: `${sameMuni} ${rank} desc, p.rating_avg desc, p.rating_count desc`, rating: 'p.rating_avg desc, p.rating_count desc',
      price_asc: 'p.base_price_cents asc nulls last', price_desc: 'p.base_price_cents desc nulls last', new: 'p.created_at desc' }[Q.sort || 'rel'];
    const { per, offset, page: pg } = page(Q, 48);
    const rows = await all(`select p.id, p.slug, p.business_name, p.headline, p.base_price_cents, p.price_unit, p.rating_avg, p.rating_count,
        p.featured, p.founder, p.invoices_igic, p.is_demo,
        (select name from categories where id=p.category_id) category,
        (select name from islands where id=p.island_id) island, (select name from municipalities where id=p.municipality_id) municipality,
        (select coalesce(array_agg(i.name order by i.sort), '{}') from professional_travel t join islands i on i.id=t.island_id where t.profile_id=p.id) travel_islands,
        ${COVER_SQL} cover
      ${from} order by ${order}, p.id limit ${per} offset ${offset}`, args);
    return { total, page: pg, per, items: rows };
  });

  app.get('/api/professionals/:slug', async (req) => {
    const p = await one(`select p.*, u.status user_status, (select name from islands where id=p.island_id) island,
        (select name from municipalities where id=p.municipality_id) municipality from professional_profiles p join users u on u.id=p.user_id where p.slug=$1`, [req.params.slug]);
    if (!p) throw notFound('Perfil no encontrado');
    const owner = req.user && req.user.id === p.user_id;
    if ((p.status !== 'approved' || p.user_status !== 'active') && !owner && !isStaff(req.user)) throw notFound('Perfil no encontrado');
    let contactVisible = owner || isStaff(req.user);
    if (!contactVisible && req.user) {
      contactVisible = !!(await one(`select 1 from bookings where profile_id=$1 and client_user_id=$2 and status in ('accepted','confirmed','completed')`, [p.id, req.user.id]));
    }
    if (!owner && !isStaff(req.user) && p.status === 'approved')
      q(`insert into profile_views_daily(profile_id, day, views) values ($1, current_date, 1) on conflict (profile_id, day) do update set views=profile_views_daily.views+1`, [p.id]).catch(() => {});
    const out = {
      id: p.id, slug: p.slug, business_name: p.business_name, headline: p.headline, description: p.description,
      island: p.island, municipality: p.municipality, island_id: p.island_id, municipality_id: p.municipality_id,
      base_price_cents: p.base_price_cents, price_unit: p.price_unit, invoices_igic: p.invoices_igic, response_hours: p.response_hours,
      status: p.status, featured: p.featured, founder: p.founder, rating_avg: p.rating_avg, rating_count: p.rating_count, is_demo: p.is_demo,
      categories: await all(`select c.id, c.slug, c.name, c.parent_id from professional_categories pc join categories c on c.id=pc.category_id where pc.profile_id=$1 order by c.parent_id nulls first, c.name`, [p.id]),
      services: await all(`select id, name, description, price_cents, price_unit from services where profile_id=$1 and active order by sort, created_at`, [p.id]),
      media: await all(`select id, kind, coalesce(url, '/uploads/' || storage_key) url, title, is_stock from media where profile_id=$1 and is_public and kind in ('image','video') order by sort, created_at`, [p.id]),
      travel: await all(`select i.id island_id, i.name, t.fee_cents from professional_travel t join islands i on i.id=t.island_id where t.profile_id=$1 order by i.sort`, [p.id]),
      reviews: await all(`select r.id, r.rating, r.body, r.reply, r.created_at, split_part(u.full_name, ' ', 1) author from reviews r join users u on u.id=r.author_user_id
        where r.profile_id=$1 and r.status='published' order by r.created_at desc limit 20`, [p.id]),
      contact: contactVisible ? { email: p.contact_email, phone: p.contact_phone, website: p.website } : null,
      contact_protected: !contactVisible,
      is_favorite: req.user ? !!(await one('select 1 from favorites where user_id=$1 and profile_id=$2', [req.user.id, p.id])) : false,
      is_owner: owner,
    };
    return out;
  });

  app.get('/api/professionals/:slug/availability', async (req) => {
    const { month } = parse(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }), req.query);
    const p = await one(`select id from professional_profiles where slug=$1 and status='approved'`, [req.params.slug]);
    if (!p) throw notFound();
    const days = await all(`select day from availability_blocks where profile_id=$1 and to_char(day,'YYYY-MM')=$2 order by day`, [p.id, month]);
    return { month, busy: days.map(d => d.day) };
  });

  app.get('/api/content/:slug', async (req) => {
    const c = await one('select slug, title, body, status, needs_legal_review, updated_at from content_pages where slug=$1', [req.params.slug]);
    if (!c) throw notFound();
    return c;
  });
}
