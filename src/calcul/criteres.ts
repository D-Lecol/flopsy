/** Outils pour les trois critères (gwp, adpe, pe), qui se calculent tous de la même façon. */
import type { Critere, ParCritere } from './types.js';

export const CRITERES: readonly Critere[] = ['gwp', 'adpe', 'pe'];

export const UNITES_CRITERES: ParCritere<string> = { gwp: 'kgCO2eq', adpe: 'kgSbeq', pe: 'MJ' };

/** Construit un objet { gwp, adpe, pe } en appelant `fn` pour chaque critère. */
export function parCritere<T>(fn: (c: Critere) => T): ParCritere<T> {
  return { gwp: fn('gwp'), adpe: fn('adpe'), pe: fn('pe') };
}

/** Additionne deux objets { gwp, adpe, pe } critère par critère. */
export const additionner = (a: ParCritere, b: ParCritere): ParCritere => parCritere((c) => a[c] + b[c]);
