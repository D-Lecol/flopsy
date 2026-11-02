/** npm run api : démarre l'API sur http://localhost:3000 (PORT pour changer). */
import { creerPool } from '../db/client.js';
import { migrer } from '../db/migrer.js';
import { creerApp } from './app.js';

const pool = creerPool();
// Crée les tables si besoin, pour que l'API réponde même avant le premier chargement.
await migrer(pool);
const { rows } = await pool.query<{ n: number }>('SELECT count(*)::int AS n FROM modeles');
if (rows[0]!.n === 0) console.warn('⚠ base vide : lancer « npm run donnees:charger » (ou « npm run donnees ») pour la remplir');
const app = creerApp(pool);
const port = Number(process.env.PORT ?? 3000);
const hote = process.env.HOST ?? '0.0.0.0';

await app.listen({ port, host: hote });
console.log(`API EcoLogits : http://localhost:${port}`);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close();
    await pool.end();
    process.exit(0);
  });
}
