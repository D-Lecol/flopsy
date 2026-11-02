/** Lecture et écriture des fichiers de données (texte et JSON). */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { DOSSIER_BRUT, DOSSIER_PROPRE } from './chemins.js';
import type { Source } from './sources.js';

export async function ecrireTexte(chemin: string, contenu: string | Uint8Array): Promise<void> {
  await mkdir(dirname(chemin), { recursive: true });
  await writeFile(chemin, contenu);
}

export const ecrireJson = (chemin: string, objet: unknown) => ecrireTexte(chemin, JSON.stringify(objet, null, 2) + '\n');

export const lireTexte = (chemin: string) => readFile(chemin, 'utf-8');

export const lireJson = async <T>(chemin: string): Promise<T> => JSON.parse(await lireTexte(chemin)) as T;

/** Où est enregistré le contenu d'une source : data/brut/, ou le fichier du projet pour une source locale. */
export const cheminBrut = (s: Source) => (s.recuperer ? join(DOSSIER_BRUT, s.fichier) : s.fichier);

/** Le contenu brut d'une source. */
export const lireSourceBrute = (s: Source) => lireTexte(cheminBrut(s));

/** Un fichier transformé de data/propre/. */
export const cheminPropre = (nom: string) => join(DOSSIER_PROPRE, `${nom}.json`);
