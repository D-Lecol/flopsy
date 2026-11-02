/**
 * L'électricité par pays et par année, lue dans owid-energy-data.csv (Our World in Data).
 * Sert à l'intensité carbone et à l'eau des mix électriques, à la population mondiale, et à l'historique.
 */
import type { LigneElectriciteOwid } from '../lignes.js';
import { lireCsv, nombreOuNull } from './csv.js';

export const PREMIERE_ANNEE = 1990;

type LigneCsv = Record<string, string>;

/** Code de zone : le code ISO du pays, WOR pour le monde et EEE pour l'Europe (codes de BoaviztAPI et d'EcoLogits). */
const AGREGATS: Record<string, string> = { World: 'WOR', Europe: 'EEE' };
const zone = (r: LigneCsv) => AGREGATS[r.country ?? ''] ?? r.iso_code ?? '';

const estPaysOuAgregat = (r: LigneCsv) => /^[A-Z]{3}$/.test(zone(r));

/** Les lignes de chaque zone, de la plus récente à la plus ancienne. */
export function lignesParZone(csv: string): Map<string, LigneCsv[]> {
  const parZone = new Map<string, LigneCsv[]>();
  for (const r of lireCsv(csv).filter(estPaysOuAgregat)) parZone.set(zone(r), [...(parZone.get(zone(r)) ?? []), r]);
  for (const lignes of parZone.values()) lignes.sort((a, b) => Number(b.year) - Number(a.year));
  return parZone;
}

/** La ligne la plus récente où toutes les colonnes demandées sont renseignées. */
export const derniere = (lignes: LigneCsv[] | undefined, colonnes: string[]): LigneCsv | undefined =>
  lignes?.find((r) => colonnes.every((c) => nombreOuNull(r[c]) !== null));

export function extraireElectriciteOwid(csv: string, sourceId: string): LigneElectriciteOwid[] {
  return [...lignesParZone(csv)].flatMap(([z, lignes]) =>
    lignes
      .filter((r) => Number(r.year) >= PREMIERE_ANNEE)
      .reverse()
      .map((r) => ({
        zone: z,
        pays: r.country ?? '',
        annee: Number(r.year),
        intensite_carbone_g_par_kwh: nombreOuNull(r.carbon_intensity_elec),
        demande_twh: nombreOuNull(r.electricity_demand),
        demande_kwh_par_habitant: nombreOuNull(r.electricity_demand_per_capita),
        part_nucleaire_pct: nombreOuNull(r.nuclear_share_elec),
        part_bas_carbone_pct: nombreOuNull(r.low_carbon_share_elec),
        population: nombreOuNull(r.population),
        source_id: sourceId,
      })),
  );
}
