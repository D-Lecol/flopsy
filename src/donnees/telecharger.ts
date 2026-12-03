/**
 * Étape A du pipeline : interroger les sources publiques et enregistrer leurs réponses dans data/brut/.
 *
 * Une source déjà récupérée n'est pas redemandée (sauf avec `forcer`). Le manifeste garde la date
 * et l'empreinte SHA-256 de chaque réponse : c'est la « version » des données, les API n'en ayant pas.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { isAbsolute, relative } from 'node:path';
import { MANIFESTE, RACINE } from './chemins.js';
import { cheminBrut, ecrireJson, ecrireTexte, lireJson, lireSourceBrute } from './fichiers.js';
import { source, type Source } from './sources.js';

export interface LigneManifeste {
  id: string;
  url: string;
  fichier: string;
  octets: number;
  sha256: string;
  telechargeLe: string;
}

const sha256 = (contenu: Uint8Array) => createHash('sha256').update(contenu).digest('hex');

const lireManifeste = async () => (existsSync(MANIFESTE) ? lireJson<LigneManifeste[]>(MANIFESTE) : []);

/** Récupère une source si besoin et renvoie sa ligne de manifeste. */
export async function telechargerSource(s: Source, forcer: boolean, precedente?: LigneManifeste): Promise<LigneManifeste> {
  const chemin = cheminBrut(s);
  const aRecuperer = s.recuperer && (forcer || !existsSync(chemin));
  if (aRecuperer) await ecrireTexte(chemin, await s.recuperer!((id) => lireSourceBrute(source(id))));
  const contenu = new Uint8Array(await readFile(chemin));
  const etat = !s.recuperer ? 'local       ' : aRecuperer ? 'récupéré    ' : 'déjà présent';
  console.log(`${etat} ${s.id.padEnd(20)} (${(contenu.length / 1024).toFixed(0)} Ko)`);
  const empreinte = sha256(contenu);
  return {
    id: s.id,
    url: s.url,
    // Chemin relatif au projet : le manifeste est commité, il ne doit pas dépendre de la machine.
    fichier: isAbsolute(s.fichier) ? relative(RACINE, s.fichier) : s.fichier,
    octets: contenu.length,
    sha256: empreinte,
    // La date ne change que si le contenu a changé.
    telechargeLe: precedente?.sha256 === empreinte ? precedente.telechargeLe : new Date().toISOString(),
  };
}

/**
 * Récupère toutes les sources (dans l'ordre : certaines dépendent des précédentes) et écrit le manifeste.
 * `forcer` : true pour tout redemander, ou la liste des sources à redemander.
 */
export async function telechargerTout(sources: Source[], forcer: boolean | string[] = false): Promise<LigneManifeste[]> {
  const avant = await lireManifeste();
  const lignes: LigneManifeste[] = [];
  for (const s of sources) {
    const redemander = forcer === true || (Array.isArray(forcer) && forcer.includes(s.id));
    lignes.push(await telechargerSource(s, redemander, avant.find((l) => l.id === s.id)));
  }
  await ecrireJson(MANIFESTE, lignes);
  return lignes;
}
