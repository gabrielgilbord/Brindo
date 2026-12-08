// Empaqueta la función de Vercel en un único archivo ESM (evita require() de paquetes ESM en el runtime de Vercel).
import { build } from 'esbuild';
const common = {
  bundle: true, platform: 'node', format: 'esm', target: 'node22', external: ['@node-rs/argon2', 'pg-native'],
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: 'info',
};
await build({ ...common, entryPoints: ['server/vercel/entry.js'], outfile: 'api/index.js' });
await build({ ...common, entryPoints: ['server/scripts/seed-dev.js'], outfile: 'api/_lib/seed.mjs' });
