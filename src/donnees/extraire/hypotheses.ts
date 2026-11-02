/** Lecture de data/hypotheses.json : les valeurs sans source ouverte, chacune avec sa référence. */
import type { LigneConstante } from '../lignes.js';

export const TECHNOLOGIES = ['coal', 'gas', 'oil', 'nuclear', 'hydro', 'solar', 'wind', 'biofuel', 'other_renewables'] as const;
export type Technologie = (typeof TECHNOLOGIES)[number];

interface Parametre {
  valeur: number;
  description: string;
  reference_url: string;
}

export interface EquivalenceHypothese {
  cle: string;
  libelle: string;
  unite?: string;
  /** Quantité avec son unité, ex. « 294 kJ / km ». */
  quantite: string;
  commentaire: string;
  reference_url: string | null;
  a_grande_echelle: boolean;
}

export interface Hypotheses {
  constantes: Omit<LigneConstante, 'source_id'>[];
  eauParTechnologie: {
    description: string;
    unite: 'gal/MWh';
    reference: string;
    reference_url: string;
    methode_url: string;
    valeurs: Record<Technologie, { valeur: number; ligne: string }>;
  };
  parametres: { partPopulation: Parametre; parisNewYorkKm: Parametre; passagersAvion: Parametre };
  scenarios: { id: string; libelle: string; tokens: number }[];
  equivalences: EquivalenceHypothese[];
}

export function lireHypotheses(json: string): Hypotheses {
  const h = JSON.parse(json) as Hypotheses;
  const manquantes = TECHNOLOGIES.filter((t) => !(t in h.eauParTechnologie.valeurs));
  if (manquantes.length > 0) throw new Error(`hypotheses.json : eau manquante pour ${manquantes.join(', ')}`);
  return h;
}

/** 1 gallon US = 3,785411784 L ; gal/MWh → L/kWh. */
export const GALLON_L = 3.785411784;
export const galParMwhEnLParKwh = (gal: number) => (gal * GALLON_L) / 1000;
