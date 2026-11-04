/** npm run jeu:pack : data/propre/ + data/jeu.json → interface/public/pack.json (les données du jeu). */
import { join } from 'node:path';
import { RACINE } from '../donnees/chemins.js';
import { ecrireJson, lireJson, lireSourceBrute } from '../donnees/fichiers.js';
import { construirePack, lirePrixOpenRouter, type ReglagesJson } from '../donnees/pack-jeu.js';
import { source } from '../donnees/sources.js';
import { lireDonneesPropres } from '../donnees/transformer.js';
import { executer } from './executer.js';

export const PACK = join(RACINE, 'interface', 'public', 'pack.json');

await executer(async () => {
  const pack = construirePack(
    await lireDonneesPropres(),
    await lireJson<ReglagesJson>(join(RACINE, 'data', 'jeu.json')),
    lirePrixOpenRouter(await lireSourceBrute(source('openrouter_modeles'))),
  );
  await ecrireJson(PACK, pack);
  console.log(`pack du jeu : ${pack.modeles.length} modèles, ${pack.pays.length} pays, ${Object.keys(pack.references).length} valeurs sourcées → interface/public/pack.json`);
});
