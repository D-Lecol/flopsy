/** npm run donnees:charger : data/propre/*.json → PostgreSQL (crée les tables si besoin). */
import { migrer } from '../db/migrer.js';
import { chargerTout } from '../donnees/charger.js';
import { lireDonneesPropres } from '../donnees/transformer.js';
import { executer } from './executer.js';

await executer(async (pool) => {
  await migrer(pool());
  await chargerTout(pool(), await lireDonneesPropres());
});
