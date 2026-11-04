/** Mise en forme des nombres à la française (virgule décimale, espace pour les milliers). */

export const nombre = (v: number, chiffres = 3): string => {
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toLocaleString('fr-FR', { maximumSignificantDigits: chiffres })} milliards`;
  if (a >= 1e6) return `${(v / 1e6).toLocaleString('fr-FR', { maximumSignificantDigits: chiffres })} millions`;
  if (a >= 0.001) return v.toLocaleString('fr-FR', { maximumSignificantDigits: chiffres });
  return v.toExponential(1).replace('.', ',');
};

export const entier = (v: number) => Math.round(v).toLocaleString('fr-FR');

export const dollars = (v: number) => `${v.toLocaleString('fr-FR', { maximumFractionDigits: v < 100 ? 2 : 0 })} $`;

export const pourcent = (v: number) => `${Math.round(v * 100)} %`;

export const esc = (t: unknown) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const lien = (url: string, texte: string) =>
  /^https?:\/\//.test(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(texte)}</a>` : esc(texte);

export const date = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : null;

/** Une unité d'affichage : à partir de `seuil` (dans l'unité de base), on divise par `facteur`. */
export interface Echelon { seuil: number; facteur: number; unite: string }

/** Échelles des jauges, de la plus petite unité à la plus grande. */
export const ECHELLES = {
  euros: [{ seuil: 0, facteur: 1, unite: '€' }, { seuil: 1e3, facteur: 1e3, unite: 'k€' }, { seuil: 1e6, facteur: 1e6, unite: 'M€' }],
  dollars: [{ seuil: 0, facteur: 1, unite: '$' }, { seuil: 1e3, facteur: 1e3, unite: 'k$' }, { seuil: 1e6, facteur: 1e6, unite: 'M$' }],
  energieKwh: [{ seuil: 0, facteur: 1e-3, unite: 'Wh' }, { seuil: 1, facteur: 1, unite: 'kWh' }, { seuil: 1e3, facteur: 1e3, unite: 'MWh' }, { seuil: 1e6, facteur: 1e6, unite: 'GWh' }],
  co2Kg: [{ seuil: 0, facteur: 1e-3, unite: 'g' }, { seuil: 1, facteur: 1, unite: 'kg' }, { seuil: 1e3, facteur: 1e3, unite: 't' }, { seuil: 1e6, facteur: 1e6, unite: 'kt' }],
  metauxKg: [{ seuil: 0, facteur: 1e-6, unite: 'mg' }, { seuil: 1e-3, facteur: 1e-3, unite: 'g' }, { seuil: 1, facteur: 1, unite: 'kg' }, { seuil: 1e3, facteur: 1e3, unite: 't' }],
  sansUnite: [{ seuil: 0, facteur: 1, unite: '' }, { seuil: 1e3, facteur: 1e3, unite: 'mille' }, { seuil: 1e6, facteur: 1e6, unite: 'millions' }, { seuil: 1e9, facteur: 1e9, unite: 'milliards' }],
} satisfies Record<string, Echelon[]>;

/**
 * Un nombre de largeur fixe pour les compteurs : toujours 3 chiffres significatifs (« 168 », « 1,23 », « 12,4 »),
 * et c'est l'unité qui change quand le nombre grandit (168 $ → 1,23 k$).
 */
export function compact(v: number, echelle: Echelon[]): { nombre: string; unite: string } {
  const e = [...echelle].reverse().find((x) => Math.abs(v) >= x.seuil) ?? echelle[0]!;
  const n = v / e.facteur;
  const nombre = n === 0 ? '0,00' : n.toLocaleString('fr-FR', { minimumSignificantDigits: 3, maximumSignificantDigits: 3, useGrouping: false });
  return { nombre, unite: e.unite };
}
