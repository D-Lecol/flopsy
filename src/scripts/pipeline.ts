/** npm run donnees : télécharger → transformer → charger, en une commande. */
import { migrer } from '../db/migrer.js';
import { chargerTout } from '../donnees/charger.js';
import { SOURCES } from '../donnees/sources.js';
import { telechargerTout } from '../donnees/telecharger.js';
import { transformerTout } from '../donnees/transformer.js';
import { executer } from './executer.js';

await executer(async (pool) => {
  console.log('— 1/3 téléchargement');
  await telechargerTout(SOURCES, process.argv.includes('--forcer'));
  console.log('— 2/3 transformation');
  const donnees = await transformerTout();
  console.log('— 3/3 chargement dans PostgreSQL');
  await migrer(pool());
  await chargerTout(pool(), donnees);
});
