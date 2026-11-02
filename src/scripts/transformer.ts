/** npm run donnees:transformer : data/brut/ → data/propre/*.json. */
import { transformerTout } from '../donnees/transformer.js';
import { executer } from './executer.js';

await executer(async () => {
  await transformerTout();
});
