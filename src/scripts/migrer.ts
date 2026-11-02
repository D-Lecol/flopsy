/** npm run db:migrer : crée ou met à jour les tables. */
import { migrer } from '../db/migrer.js';
import { executer } from './executer.js';

await executer(async (pool) => {
  await migrer(pool());
});
