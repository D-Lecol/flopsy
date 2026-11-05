/** Conversions d'unités utilisées par les formules. */

export const SECONDES_PAR_HEURE = 3600;
export const WH_PAR_KWH = 1000;

export const whVersKwh = (wh: number): number => wh / WH_PAR_KWH;
export const secondesVersHeures = (s: number): number => s / SECONDES_PAR_HEURE;
