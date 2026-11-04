/** bun run donnees:telecharger [-- --forcer] : télécharge les sources dans data/brut/. */
import { SOURCES } from '../donnees/sources.js';
import { telechargerTout } from '../donnees/telecharger.js';
import { executer } from './executer.js';

await executer(async () => {
  await telechargerTout(SOURCES, process.argv.includes('--forcer'));
});
