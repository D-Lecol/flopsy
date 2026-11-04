/**
 * Le prix de l'électricité pour un datacenter, par pays, en €/kWh hors TVA :
 * - Europe : Eurostat (nrg_pc_205), entreprises consommant 20 à 70 GWh par an, dernier semestre publié ;
 * - États-Unis : EIA, prix moyen pour l'industrie (« Industrial »), dernier mois publié, converti en euros
 *   avec le taux de référence de la BCE.
 */
import type { LigneConstante, LignePrixElectricite } from '../lignes.js';
import { lireCsv } from './csv.js';

/** Codes pays d'Eurostat (ISO 3166-1 alpha-2, avec EL pour la Grèce) → codes ISO à 3 lettres des mix électriques. */
export const ISO3: Record<string, string> = {
  AL: 'ALB', AT: 'AUT', BA: 'BIH', BE: 'BEL', BG: 'BGR', CY: 'CYP', CZ: 'CZE', DE: 'DEU', DK: 'DNK', EE: 'EST',
  EL: 'GRC', ES: 'ESP', FI: 'FIN', FR: 'FRA', HR: 'HRV', HU: 'HUN', IE: 'IRL', IS: 'ISL', IT: 'ITA', LT: 'LTU',
  LU: 'LUX', LV: 'LVA', ME: 'MNE', MK: 'MKD', MT: 'MLT', NL: 'NLD', NO: 'NOR', PL: 'POL', PT: 'PRT', RO: 'ROU',
  RS: 'SRB', SE: 'SWE', SI: 'SVN', SK: 'SVK', TR: 'TUR',
};

/** Le nom français d'un pays à partir de son code ISO à 3 lettres (pour les pays qui ont un prix d'électricité). */
export function nomFrancais(zone: string): string | undefined {
  if (zone === 'USA') return 'États-Unis';
  const iso2 = Object.entries(ISO3).find(([, z]) => z === zone)?.[0];
  return iso2 ? new Intl.DisplayNames(['fr'], { type: 'region' }).of(iso2 === 'EL' ? 'GR' : iso2) : undefined;
}

interface JsonStat {
  value: Record<string, number>;
  dimension: { geo: { category: { index: Record<string, number> } }; time: { category: { label: Record<string, string> } } };
}

export function extrairePrixEurostat(json: string, sourceId: string): LignePrixElectricite[] {
  const d = JSON.parse(json) as JsonStat;
  const periode = Object.keys(d.dimension.time.category.label)[0] ?? '';
  return Object.entries(d.dimension.geo.category.index).flatMap(([geo, i]) => {
    const zone = ISO3[geo], prix = d.value[String(i)];
    return zone && prix !== undefined ? [{ zone, prix_eur_par_kwh: prix, periode, source_id: sourceId }] : [];
  });
}

/** Le taux dollar / euro (combien de dollars pour un euro). */
export function extraireTauxDollarEuro(csv: string, sourceId: string): LigneConstante {
  const ligne = lireCsv(csv)[0];
  // Number('') vaut 0 : une cellule vide doit être refusée, pas lue comme un taux nul.
  const taux = ligne?.OBS_VALUE?.trim() ? Number(ligne.OBS_VALUE) : NaN;
  if (!ligne || !Number.isFinite(taux) || taux <= 0) throw new Error('BCE : taux dollar / euro introuvable');
  return {
    cle: 'prix.dollarsParEuro', valeur: taux, unite: '$ / €', description: `Taux de référence dollar / euro du ${ligne.TIME_PERIOD}`,
    nom_origine: 'EXR.D.USD.EUR.SP00.A', source_id: sourceId, reference: 'Banque centrale européenne', reference_url: 'https://data.ecb.europa.eu/data/datasets/EXR',
  };
}

const sansBalises = (t: string) => t.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();

/** EIA : la ligne « U.S. Total » du tableau, colonne « Industrial » du dernier mois (cents de dollar par kWh). */
export function extrairePrixEia(html: string, dollarsParEuro: number, sourceId: string): LignePrixElectricite {
  const entete = [...html.slice(html.indexOf('<thead'), html.indexOf('</thead>')).matchAll(/<th[^>]*>(.*?)<\/th>/gs)].map((m) => sansBalises(m[1]!));
  const debut = html.indexOf('U.S. Total');
  if (debut < 0) throw new Error('EIA : ligne « U.S. Total » introuvable');
  const cellules = [...html.slice(debut, debut + 3000).matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map((m) => sansBalises(m[1]!));
  // Colonnes : Résidentiel, Commercial, Industriel, Transport, Tous (chacune : mois récent, même mois un an avant).
  const secteurs = entete.slice(1, 6);
  const industriel = secteurs.indexOf('Industrial');
  const mois = entete.find((t) => /^[A-Z][a-z]+ \d{4}$/.test(t)) ?? '';
  const cellule = industriel < 0 ? '' : (cellules[industriel * 2] ?? '');
  const centimes = cellule.trim() ? Number(cellule) : NaN;
  if (!Number.isFinite(centimes) || centimes <= 0) throw new Error('EIA : prix industriel introuvable');
  return { zone: 'USA', prix_eur_par_kwh: centimes / 100 / dollarsParEuro, periode: mois, source_id: sourceId };
}
