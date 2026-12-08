export class HttpError extends Error {
  constructor(status, code, message, extra) { super(message || code); this.status = status; this.code = code; this.extra = extra; }
}
export const bad = (code, msg, extra) => new HttpError(400, code, msg, extra);
export const unauth = (msg = 'Inicia sesión para continuar') => new HttpError(401, 'unauthenticated', msg);
export const forbidden = (msg = 'No tienes permiso para hacer esto') => new HttpError(403, 'forbidden', msg);
export const notFound = (msg = 'No encontrado') => new HttpError(404, 'not_found', msg);
export const conflict = (code, msg) => new HttpError(409, code, msg);

// Valida con un esquema zod y devuelve los datos limpios o lanza 400 con los campos erróneos.
export function parse(schema, data) {
  const r = schema.safeParse(data ?? {});
  if (!r.success) {
    const fields = {};
    for (const i of r.error.issues) fields[i.path.join('.') || '_'] = i.message;
    throw new HttpError(400, 'validation', 'Revisa los datos del formulario', { fields });
  }
  return r.data;
}
