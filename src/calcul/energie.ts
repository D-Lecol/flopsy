/**
 * Étape 3 — L'énergie : combien d'électricité la requête consomme-t-elle ?
 *
 * Source : ecologits/impacts/llm.py, fonctions gpu_energy, server_energy,
 * request_it_energy et request_energy.
 */
import { partDuServeur } from './materiel.js';
import type { Regression } from './types.js';
import { secondesVersHeures, whVersKwh } from './unites.js';

/**
 * Énergie d'un GPU pour produire un token, en Wh : α·e^(β·B)·P + γ.
 * - plus le modèle est gros (P), plus c'est cher (linéaire) ;
 * - plus le serveur traite de requêtes en même temps (B), moins c'est cher par requête (exponentielle) ;
 * - γ est le coût fixe d'un token.
 */
export const energieParTokenWh = (paramsActifsMd: number, tailleBatch: number, r: Regression): number =>
  r.alpha * Math.exp(r.beta * tailleBatch) * paramsActifsMd + r.gamma;

/** Énergie de tous les GPU utilisés : tokens × énergie par token × nombre de GPU. */
export const energieGpusKwh = (tokens: number, whParToken: number, nbGpu: number): number =>
  nbGpu * whVersKwh(tokens * whParToken);

/**
 * Énergie du reste du serveur (processeur, mémoire, ventilateurs…), en kWh :
 * durée × puissance × part du serveur occupée ÷ requêtes traitées en même temps.
 */
export const energieServeurKwh = (
  latenceS: number,
  puissanceServeurKw: number,
  nbGpu: number,
  gpuParServeur: number,
  tailleBatch: number,
): number => (secondesVersHeures(latenceS) * puissanceServeurKw * partDuServeur(nbGpu, gpuParServeur)) / tailleBatch;

/** Énergie informatique : serveur + GPU. */
export const energieInformatiqueKwh = (serveurKwh: number, gpusKwh: number): number => serveurKwh + gpusKwh;

/** Énergie totale, refroidissement du datacenter compris : énergie informatique × PUE. */
export const energieAvecDatacenterKwh = (informatiqueKwh: number, pue: number): number => informatiqueKwh * pue;
