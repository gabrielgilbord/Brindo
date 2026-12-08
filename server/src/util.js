import { z } from 'zod';
export function slugify(s) {
  return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'perfil';
}
export function page(query, maxPer = 50) {
  const p = Math.max(1, parseInt(query.page) || 1);
  const per = Math.min(maxPer, Math.max(1, parseInt(query.per) || 20));
  return { page: p, per, offset: (p - 1) * per };
}
// Esquemas comunes
export const zEmail = z.string().trim().toLowerCase().email('Correo no válido').max(200);
export const zText = (max = 200) => z.string().trim().max(max);
export const zOptText = (max = 2000) => z.string().trim().max(max).optional().nullable().transform(v => v || null);
export const zCents = z.coerce.number().int().min(0).max(100_000_000);
export const zEuros = z.coerce.number().min(0).max(1_000_000).transform(v => Math.round(v * 100));
export const zId = z.string().uuid('Identificador no válido');
export const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha no válida');
export const zTime = z.string().regex(/^\d{2}:\d{2}$/, 'Hora no válida').optional().nullable().transform(v => v || null);
export const like = s => '%' + String(s).replace(/[\\%_]/g, m => '\\' + m) + '%';
