/**
 * Les équivalences du calculateur EcoLogits : traduire des Wh et des grammes de CO₂ en choses
 * parlantes (km en voiture, minutes de streaming, gouttes d'eau…).
 *
 * Source : mlco2/ecologits-calculator, src/core/equivalences.py.
 * Chaque équivalence a une valeur ramenée à une unité de base (kWh, kgCO2eq, kgSbeq, L) :
 * - « diviser »    : 0,17 kWh par km  → énergie ÷ 0,17 = km ;
 * - « multiplier » : 15,6 h par kgCO2 → CO₂ × 15,6 = heures.
 * Certaines (piscines, réacteurs…) n'ont de sens que « si tout le monde le faisait » :
 * le calculateur multiplie alors l'impact par 1 % de la population mondiale × 365 jours.
 */
import type { DetailCalcul } from './types.js';

/** La grandeur d'un résultat à laquelle s'applique une équivalence. */
export type Grandeur = 'energie' | 'gwp' | 'adpe' | 'eau';

export interface Equivalence {
  cle: string;
  libelle: string;
  /** Valeur exprimée dans l'unité de base de la grandeur. */
  valeur: number;
  grandeur: Grandeur;
  operation: 'diviser' | 'multiplier';
  /** Unité du résultat (km, h, piscines…). */
  uniteResultat: string;
  /** Vrai pour les équivalences pensées pour un impact multiplié (piscines, réacteurs…). */
  aGrandeEchelle: boolean;
}

/** « Si tout le monde le faisait » : combien de personnes, pendant combien de jours. */
export interface Echelle {
  personnes: number;
  jours: number;
}

export interface ResultatEquivalence {
  cle: string;
  libelle: string;
  valeur: number;
  unite: string;
  aGrandeEchelle: boolean;
}

/** La valeur d'un calcul dans l'unité de base de chaque grandeur. */
export const valeurDeLaGrandeur = (d: DetailCalcul, g: Grandeur): number =>
  ({ energie: d.energieKwh, gwp: d.total.gwp, adpe: d.total.adpe, eau: d.eauL })[g];

/** Impact multiplié par un nombre de personnes et de jours. */
export const siToutLeMondeLeFaisait = (impactUnitaire: number, e: Echelle): number =>
  impactUnitaire * e.personnes * e.jours;

/** Convertit une quantité avec une équivalence. */
export const convertir = (quantite: number, e: Equivalence): number =>
  e.operation === 'diviser' ? quantite / e.valeur : quantite * e.valeur;

/** Une équivalence appliquée à un calcul (à grande échelle si elle est faite pour ça). */
export function equivalence(d: DetailCalcul, e: Equivalence, echelle: Echelle): ResultatEquivalence {
  const quantite = valeurDeLaGrandeur(d, e.grandeur);
  return {
    cle: e.cle,
    libelle: e.libelle,
    valeur: convertir(e.aGrandeEchelle ? siToutLeMondeLeFaisait(quantite, echelle) : quantite, e),
    unite: e.uniteResultat,
    aGrandeEchelle: e.aGrandeEchelle,
  };
}

/** Toutes les équivalences d'un calcul. */
export const equivalencesDuCalcul = (d: DetailCalcul, liste: Equivalence[], echelle: Echelle): ResultatEquivalence[] =>
  liste.map((e) => equivalence(d, e, echelle));
