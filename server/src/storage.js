// Almacenamiento de archivos. Driver 'local' (disco). Para producción se puede añadir un driver S3
// (Supabase Storage, Cloudflare R2, AWS S3) implementando put/remove/publicUrl con la misma firma.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';

const TYPES = {
  'image/jpeg': { ext: 'jpg', magic: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff, max: 6e6 },
  'image/png': { ext: 'png', magic: b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), max: 6e6 },
  'image/webp': { ext: 'webp', magic: b => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP', max: 6e6 },
  'application/pdf': { ext: 'pdf', magic: b => b.subarray(0, 5).toString() === '%PDF-', max: 10e6 },
};

export function sniff(buf, allowed) {
  for (const [mime, t] of Object.entries(TYPES)) {
    if (allowed.includes(mime) && t.magic(buf)) return { mime, ...t };
  }
  return null;
}

export async function put(buf, mime, folder) {
  const t = TYPES[mime];
  const key = `${folder}/${crypto.randomUUID()}.${t.ext}`;
  const file = path.join(config.uploadDir, key);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, buf, { mode: 0o640 });
  return key;
}
export async function remove(key) { if (key) await fs.rm(path.join(config.uploadDir, key), { force: true }); }
export const publicUrl = key => `/uploads/${key}`;
export const filePath = key => path.join(config.uploadDir, key);
