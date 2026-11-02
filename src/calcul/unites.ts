/** Conversions d'unités utilisées par les formules. */

export const SECONDES_PAR_HEURE = 3600;
export const WH_PAR_KWH = 1000;

export const whVersKwh = (wh: number): number => wh / WH_PAR_KWH;
export const kwhVersWh = (kwh: number): number => kwh * WH_PAR_KWH;
export const secondesVersHeures = (s: number): number => s / SECONDES_PAR_HEURE;
export const kgVersG = (kg: number): number => kg * 1000;
export const litresVersMl = (l: number): number => l * 1000;
export const ansVersSecondes = (ans: number): number => ans * 365 * 24 * SECONDES_PAR_HEURE;
