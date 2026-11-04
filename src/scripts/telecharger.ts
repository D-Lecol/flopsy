/**
 * bun run donnees:telecharger [-- --forcer] [-- --source huggingface --source …] : télécharge les sources dans data/brut/.
 * --forcer redemande tout ; --source <id> ne redemande que cette source (les autres sont gardées si présentes).
 */
import { SOURCES } from '../donnees/sources.js';
import { telechargerTout } from '../donnees/telecharger.js';
import { executer } from './executer.js';

const args = process.argv.slice(2);
const choisies = args.flatMap((a, i) => (a === '--source' && args[i + 1] ? [args[i + 1]!] : []));
const inconnues = choisies.filter((id) => !SOURCES.some((s) => s.id === id));

await executer(async () => {
  if (inconnues.length > 0) throw new Error(`source inconnue : ${inconnues.join(', ')} (voir src/donnees/sources.ts)`);
  await telechargerTout(SOURCES, args.includes('--forcer') || choisies);
});
