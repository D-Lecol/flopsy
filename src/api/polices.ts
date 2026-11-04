/**
 * Les polices des pages de l'API (/prof), servies par l'API elle-même : aucune requête vers Google Fonts,
 * donc l'adresse IP des élèves et des professeurs ne part pas chez un autre site.
 * Seul le sous-ensemble « latin » est servi : il contient tous les caractères du français (é, œ, ’, €…).
 */
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/** Nom public du fichier → fichier dans node_modules (liste fermée : on ne sert rien d'autre). */
const FICHIERS: Record<string, string> = {
  'titre.woff2': '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-opsz-normal.woff2',
  'corps-400.woff2': '@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-400-normal.woff2',
  'corps-700.woff2': '@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-700-normal.woff2',
  'chiffre-500.woff2': '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2',
};

const face = (famille: string, fichier: string, poids: string) =>
  `@font-face{font-family:'${famille}';font-style:normal;font-display:swap;font-weight:${poids};src:url(/polices/${fichier}) format('woff2')}`;

/** La feuille de style qui déclare les polices (mêmes noms de famille que dans les pages). */
export const CSS_POLICES = [
  face('Bricolage Grotesque', 'titre.woff2', '200 800'),
  face('Atkinson Hyperlegible', 'corps-400.woff2', '400'),
  face('Atkinson Hyperlegible', 'corps-700.woff2', '700'),
  face('IBM Plex Mono', 'chiffre-500.woff2', '500'),
].join('\n');

/** Le contenu d'une police, ou null si le nom n'est pas dans la liste. */
export async function lirePolice(nom: string): Promise<Buffer | null> {
  const chemin = Object.hasOwn(FICHIERS, nom) ? FICHIERS[nom]! : null;
  return chemin ? readFile(require.resolve(chemin)) : null;
}
