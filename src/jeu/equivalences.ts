/**
 * Traduit des impacts cumulés en équivalences compréhensibles (piscines, vols, iPhone…),
 * avec les équivalences sourcées du pack et la fonction de conversion du moteur de calcul.
 */
import { convertir, type Grandeur } from '../calcul/equivalences.js';
import type { Pack } from './pack.js';
import type { Impacts } from './simulation.js';

export interface EquivalenceAffichee {
  cle: string;
  libelle: string;
  valeur: number;
  unite: string;
}

const quantite = (i: Impacts, g: Grandeur): number =>
  ({ energie: i.energieKwh, gwp: i.gwpKg, adpe: i.adpeKgSb, eau: i.eauL })[g];

/** Toutes les équivalences d'un total d'impacts (sans le « si 1 % de la planète » : le total est déjà grand). */
export const equivalences = (pack: Pack, impacts: Impacts): EquivalenceAffichee[] =>
  pack.equivalences.map((e) => ({ cle: e.cle, libelle: e.libelle, valeur: convertir(quantite(impacts, e.grandeur), e), unite: e.uniteResultat }));

/** Une équivalence par sa clé (ex. OLYMPIC_POOL). */
export function equivalence(pack: Pack, impacts: Impacts, cle: string): EquivalenceAffichee {
  const e = equivalences(pack, impacts).find((x) => x.cle === cle);
  if (!e) throw new Error(`équivalence inconnue : ${cle}`);
  return e;
}
