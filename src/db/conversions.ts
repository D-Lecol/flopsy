/**
 * Passage des lignes SQL (colonnes en snake_case) aux types du moteur de calcul.
 * Une fonction par type, pour ne faire chaque conversion qu'à un seul endroit.
 */
import { fourchette } from '../calcul/fourchette.js';
import type { Equivalence } from '../calcul/equivalences.js';
import type { Constantes, Datacenter, MixElectrique, Modele } from '../calcul/types.js';
import type { LigneConstante, LigneEquivalence, LigneFournisseur, LigneMix, LigneModele } from '../donnees/lignes.js';

export const versModele = (l: LigneModele): Modele => ({
  fournisseur: l.fournisseur,
  nom: l.nom,
  paramsActifsMd: fourchette(l.params_actifs_bas, l.params_actifs_haut),
  paramsTotalMd: fourchette(l.params_total_bas, l.params_total_haut),
  tokensParSeconde: l.tokens_par_seconde,
  delaiPremierTokenS: l.delai_premier_token_s,
});

export const versDatacenter = (l: LigneFournisseur): Datacenter => ({
  pays: l.pays,
  pue: fourchette(l.pue_bas, l.pue_haut),
  wueLParKwh: fourchette(l.wue_bas, l.wue_haut),
});

export const versMix = (l: LigneMix): MixElectrique => ({
  zone: l.zone,
  parKwh: { gwp: l.gwp_kg_par_kwh, adpe: l.adpe_kgsb_par_kwh, pe: l.pe_mj_par_kwh },
  eauLParKwh: l.eau_l_par_kwh,
});

export const versEquivalence = (l: LigneEquivalence): Equivalence => ({
  cle: l.cle,
  libelle: l.libelle,
  valeur: l.valeur,
  grandeur: l.grandeur,
  operation: l.operation,
  uniteResultat: l.unite_resultat,
  aGrandeEchelle: l.a_grande_echelle,
});

/** Les champs attendus dans Constantes, sous forme de chemins (« regressionEnergie.alpha »). */
export const CHAMPS_CONSTANTES = [
  'bitsParParametre', 'surcoutMemoire', 'memoireGpuGo', 'gpuParServeur', 'puissanceServeurKw', 'tailleBatch',
  'dureeDeVieS',
  'regressionEnergie.alpha', 'regressionEnergie.beta', 'regressionEnergie.gamma',
  'regressionLatence.alpha', 'regressionLatence.beta', 'regressionLatence.gamma',
  'fabricationServeur.gwp', 'fabricationServeur.adpe', 'fabricationServeur.pe',
  'fabricationGpu.gwp', 'fabricationGpu.adpe', 'fabricationGpu.pe',
] as const;

/** Place une valeur dans un objet à partir d'un chemin « a.b ». */
function placer(objet: Record<string, unknown>, chemin: string, valeur: number): void {
  const [tete, ...reste] = chemin.split('.');
  if (reste.length === 0) {
    objet[tete!] = valeur;
    return;
  }
  objet[tete!] ??= {};
  placer(objet[tete!] as Record<string, unknown>, reste.join('.'), valeur);
}

/** Reconstruit l'objet Constantes à partir des lignes de la table `constantes`. */
export function versConstantes(lignes: Pick<LigneConstante, 'cle' | 'valeur'>[]): Constantes {
  const parCle = new Map(lignes.map((l) => [l.cle, l.valeur]));
  const manquantes = CHAMPS_CONSTANTES.filter((c) => !parCle.has(c));
  if (manquantes.length > 0) throw new Error(`constantes manquantes dans la base : ${manquantes.join(', ')}`);
  const objet: Record<string, unknown> = {};
  for (const champ of CHAMPS_CONSTANTES) placer(objet, champ, parCle.get(champ)!);
  return objet as unknown as Constantes;
}
