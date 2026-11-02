/**
 * Étape 4 — Les impacts : que coûte cette énergie et ce matériel à la planète ?
 *
 * Source : ecologits/impacts/llm.py, fonctions request_usage_*, server_gpu_embodied_*,
 * request_embodied_*. Les trois critères (gwp, adpe, pe) suivent exactement les mêmes formules.
 */
import { parCritere } from './criteres.js';
import { partDuServeur } from './materiel.js';
import type { MixElectrique, ParCritere } from './types.js';

/** Impact d'usage d'un critère : énergie × impact d'un kWh dans le pays. */
export const impactUsage = (energieKwh: number, facteurParKwh: number): number => energieKwh * facteurParKwh;

/** Impacts d'usage pour les trois critères. */
export const impactsUsage = (energieKwh: number, mix: MixElectrique): ParCritere =>
  parCritere((c) => impactUsage(energieKwh, mix.parKwh[c]));

/**
 * Part de la vie du matériel consacrée à la requête :
 * durée ÷ (durée de vie × requêtes traitées en même temps).
 */
export const partDeVieUtilisee = (latenceS: number, dureeDeVieS: number, tailleBatch: number): number =>
  latenceS / (dureeDeVieS * tailleBatch);

/**
 * Impact de fabrication du matériel occupé par le modèle, pour un critère :
 * la part du serveur occupée + les GPU utilisés.
 */
export const fabricationMaterielOccupe = (
  nbGpu: number,
  gpuParServeur: number,
  impactServeur: number,
  impactGpu: number,
): number => partDuServeur(nbGpu, gpuParServeur) * impactServeur + nbGpu * impactGpu;

/** Impacts de fabrication attribués à la requête, pour les trois critères. */
export const impactsFabrication = (
  partDeVie: number,
  nbGpu: number,
  gpuParServeur: number,
  serveur: ParCritere,
  gpu: ParCritere,
): ParCritere => parCritere((c) => partDeVie * fabricationMaterielOccupe(nbGpu, gpuParServeur, serveur[c], gpu[c]));
