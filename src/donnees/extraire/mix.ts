/**
 * Les impacts d'un kWh d'électricité par pays, recalculés à partir des sources publiques
 * (comme le décrit la méthodologie EcoLogits) :
 * - CO₂ (gwp) : Our World in Data, `carbon_intensity_elec` de la dernière année connue ;
 * - métaux (adpe) et énergie primaire (pe) : facteurs ADEME Base IMPACTS® donnés par BoaviztAPI
 *   (`adp_factor` et `adpf_factor`) ;
 * - eau (méthode du WRI) : part de chaque technologie dans l'électricité du pays (Our World in Data)
 *   × eau consommée par la technologie (Macknick et al. 2012, dans data/hypotheses.json).
 * Sans donnée pour un pays, on prend la valeur mondiale (WOR) et on le note dans `valeurs_mondiales`.
 */
import type { LigneMix } from '../lignes.js';
import { galParMwhEnLParKwh, TECHNOLOGIES, type Hypotheses, type Technologie } from './hypotheses.js';
import { derniere, lignesParZone } from './owid.js';

interface FacteurBoavizta {
  valeur: number;
  /** COMPLETED = donnée du pays ; DEFAULT = valeur par défaut de BoaviztAPI, faute de donnée. */
  statut: string;
}

export interface Boavizta {
  version: string;
  facteurs: Record<string, { adpe: FacteurBoavizta; adpf: FacteurBoavizta }>;
}

const MONDE = 'WOR';

/** Colonne d'Our World in Data pour la part de chaque technologie (en %). */
const COLONNE_PART: Record<Technologie, string> = {
  coal: 'coal_share_elec',
  gas: 'gas_share_elec',
  oil: 'oil_share_elec',
  nuclear: 'nuclear_share_elec',
  hydro: 'hydro_share_elec',
  solar: 'solar_share_elec',
  wind: 'wind_share_elec',
  biofuel: 'biofuel_share_elec',
  other_renewables: 'other_renewables_share_elec_exc_biofuel',
};

/** Souvent vide dans Our World in Data (géothermie, marée…, une part minime) : 0 si absente. */
const FACULTATIVES: Technologie[] = ['other_renewables'];
const OBLIGATOIRES = TECHNOLOGIES.filter((t) => !FACULTATIVES.includes(t)).map((t) => COLONNE_PART[t]);

/** Les valeurs d'une zone, ou null pour celles qui manquent, avec de quoi refaire le calcul. */
interface Valeurs {
  gwp: number | null;
  anneeGwp: number | null;
  adpe: number | null;
  pe: number | null;
  eau: number | null;
  anneeEau: number | null;
  /** Part de chaque technologie dans l'électricité (%). */
  parts: Record<string, number>;
  statutAdpe: string | null;
  statutPe: string | null;
}

export function extraireMix(csvOwid: string, jsonBoavizta: string, hypotheses: Hypotheses): LigneMix[] {
  const owid = lignesParZone(csvOwid);
  const boavizta = JSON.parse(jsonBoavizta) as Boavizta;
  const eauParTechnologie = Object.fromEntries(
    TECHNOLOGIES.map((t) => [t, galParMwhEnLParKwh(hypotheses.eauParTechnologie.valeurs[t].valeur)]),
  ) as Record<Technologie, number>;

  const valeurs = (zone: string): Valeurs => {
    const lignes = owid.get(zone);
    const carbone = derniere(lignes, ['carbon_intensity_elec']);
    const ligneParts = derniere(lignes, OBLIGATOIRES);
    const parts = ligneParts ? Object.fromEntries(TECHNOLOGIES.map((t) => [t, Number(ligneParts[COLONNE_PART[t]] || 0)])) : {};
    const facteurs = boavizta.facteurs[zone];
    const siDuPays = (f: FacteurBoavizta | undefined) => (f && f.statut !== 'DEFAULT' ? f.valeur : null);
    return {
      gwp: carbone ? Number(carbone.carbon_intensity_elec) / 1000 : null,
      anneeGwp: carbone ? Number(carbone.year) : null,
      adpe: siDuPays(facteurs?.adpe),
      pe: siDuPays(facteurs?.adpf),
      eau: ligneParts ? TECHNOLOGIES.reduce((s, t) => s + (parts[t]! / 100) * eauParTechnologie[t], 0) : null,
      anneeEau: ligneParts ? Number(ligneParts.year) : null,
      parts,
      statutAdpe: facteurs?.adpe.statut ?? null,
      statutPe: facteurs?.adpf.statut ?? null,
    };
  };

  const monde = valeurs(MONDE);
  const manquantes = (['gwp', 'adpe', 'pe', 'eau'] as const).filter((k) => monde[k] === null);
  if (manquantes.length > 0) throw new Error(`pas de valeur mondiale (${MONDE}) pour : ${manquantes.join(', ')}`);

  const zones = new Set([...Object.keys(boavizta.facteurs), ...[...owid.keys()].filter((z) => derniere(owid.get(z), ['carbon_intensity_elec']))]);

  return [...zones].sort().map((zone) => {
    const v = valeurs(zone);
    const valeurOuMonde = (k: 'gwp' | 'adpe' | 'pe' | 'eau') => v[k] ?? monde[k]!;
    const mondiales = (['gwp', 'adpe', 'pe', 'eau'] as const).filter((k) => v[k] === null);
    const eau = v.eau === null ? monde : v;
    return {
      zone,
      gwp_kg_par_kwh: valeurOuMonde('gwp'),
      adpe_kgsb_par_kwh: valeurOuMonde('adpe'),
      pe_mj_par_kwh: valeurOuMonde('pe'),
      eau_l_par_kwh: valeurOuMonde('eau'),
      valeurs_mondiales: mondiales,
      annee_owid: v.anneeGwp ?? monde.anneeGwp,
      source_id: 'owid_energie',
      sources: ['owid_energie', 'boavizta', 'hypotheses'],
      detail: {
        gwp: { annee: (v.anneeGwp ?? monde.anneeGwp)!, mondial: v.gwp === null },
        adpe: { statutBoavizta: v.statutAdpe, mondial: v.adpe === null },
        pe: { statutBoavizta: v.statutPe, mondial: v.pe === null },
        eau: { annee: eau.anneeEau!, mondial: v.eau === null, parts: eau.parts, eauParTechnologie },
      },
    };
  });
}
