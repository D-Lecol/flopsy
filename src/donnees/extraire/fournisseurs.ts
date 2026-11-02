/**
 * Les datacenters par fournisseur, lus dans l'onglet « Providers » du tableur public d'EcoLogits.
 * Chaque valeur y est sourcée (rapports environnementaux de Google, AWS, Microsoft…).
 *
 * Le tableau a deux lignes d'en-tête ; colonnes : fournisseur, cloud (valeur, source), pays (valeur, source),
 * PUE (valeur, source), WUE (valeur, source). Une valeur est un nombre (« 1.20 ») ou une fourchette
 * (« 1.09 - 1.14 ») ; vide, on prend les nombres cités dans la source (« - 1.09 for Google… »).
 */
import type { LigneFournisseur } from '../lignes.js';
import { lireLignesCsv } from './csv.js';

/** Nom dans le tableur → identifiant (celui de l'auteur dans OpenRouter). */
export const FOURNISSEURS: Record<string, string> = {
  OpenAI: 'openai',
  Anthropic: 'anthropic',
  Google: 'google',
  'Mistral AI': 'mistralai',
  Cohere: 'cohere',
  'Hugging Face': 'huggingface',
};

/** Le fournisseur dont la configuration sert pour les modèles ouverts des autres auteurs (servis comme sur Hugging Face). */
export const PAR_DEFAUT = 'huggingface';

export function lireFourchette(valeur: string, source: string, quoi: string): [number, number] {
  const f = /^\s*([\d.]+)\s*-\s*([\d.]+)\s*$/.exec(valeur);
  if (f) return [Number(f[1]), Number(f[2])];
  if (/^\s*[\d.]+\s*$/.test(valeur)) return [Number(valeur), Number(valeur)];
  const cites = [...source.matchAll(/^\s*-\s*([\d.]+)\s+for\b/gm)].map((m) => Number(m[1]));
  if (cites.length === 0) throw new Error(`valeur illisible pour ${quoi} : « ${valeur} »`);
  return [Math.min(...cites), Math.max(...cites)];
}

export function extraireFournisseurs(csv: string, sourceId: string): LigneFournisseur[] {
  const lignes = lireLignesCsv(csv).slice(2);
  const resultat = lignes.flatMap((c) => {
    const id = FOURNISSEURS[c[0]?.trim() ?? ''];
    if (!id) return [];
    const [pue_bas, pue_haut] = lireFourchette(c[5] ?? '', c[6] ?? '', `PUE de ${id}`);
    const [wue_bas, wue_haut] = lireFourchette(c[7] ?? '', c[8] ?? '', `WUE de ${id}`);
    const texte = (i: number) => c[i]?.trim() || null;
    return [{
      id, pays: (c[3] ?? '').trim(), pue_bas, pue_haut, wue_bas, wue_haut,
      pays_source: texte(4), pue_source: texte(6), wue_source: texte(8), configuration_de: null, source_id: sourceId,
    }];
  });
  if (!resultat.some((f) => f.id === PAR_DEFAUT)) throw new Error(`fournisseur ${PAR_DEFAUT} absent du tableur`);
  return resultat;
}

/** Ajoute une ligne pour chaque auteur de modèle sans configuration propre, copiée sur celle de Hugging Face. */
export function completerFournisseurs(fournisseurs: LigneFournisseur[], auteurs: Iterable<string>): LigneFournisseur[] {
  const connus = new Set(fournisseurs.map((f) => f.id));
  const modele = fournisseurs.find((f) => f.id === PAR_DEFAUT)!;
  const ajoutes = [...new Set(auteurs)].filter((a) => !connus.has(a)).sort().map((id) => ({ ...modele, id, configuration_de: PAR_DEFAUT }));
  return [...fournisseurs, ...ajoutes];
}
