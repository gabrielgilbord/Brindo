import { buildApp } from './app.js';
import { config } from './config.js';
import { migrate } from './migrate.js';

if (process.env.AUTO_MIGRATE !== 'false') await migrate({ log: m => console.log(m) });
const app = await buildApp();
await app.listen({ port: config.port, host: config.host });
console.log(`Brindo escuchando en ${config.appUrl} (${config.env})`);
