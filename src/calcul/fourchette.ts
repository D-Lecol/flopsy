/** Outils pour calculer sur des fourchettes (bas / haut) sans répéter le code deux fois. */
import type { Fourchette } from './types.js';

export const fourchette = <T>(bas: T, haut: T): Fourchette<T> => ({ bas, haut });

/** Une valeur sûre : bas = haut. */
export const valeurUnique = <T>(v: T): Fourchette<T> => fourchette(v, v);

/** Applique la même fonction au bas et au haut. */
export const appliquer = <T, R>(f: Fourchette<T>, fn: (v: T, borne: keyof Fourchette<T>) => R): Fourchette<R> =>
  fourchette(fn(f.bas, 'bas'), fn(f.haut, 'haut'));

/** Prend la borne demandée d'une fourchette. */
export const borne = <T>(f: Fourchette<T>, b: keyof Fourchette<T>): T => f[b];
