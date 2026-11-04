/**
 * Le « pack » de données du jeu : tout ce qu'il faut pour jouer, dans un seul fichier JSON,
 * produit par `npm run jeu:pack` à partir de data/propre/ (sources publiques) et data/jeu.json
 * (réglages de game design). Le jeu le lit tel quel, sans serveur.
 */
import type { Echelle, Equivalence } from '../calcul/equivalences.js';
import type { Constantes, MixElectrique, Modele } from '../calcul/types.js';
import type { ValeurSourcee } from '../services/provenance.js';

export type Palier = 'petit' | 'moyen' | 'grand';
export const PALIERS: Palier[] = ['petit', 'moyen', 'grand'];

export interface ModeleDuJeu {
  palier: Palier;
  libelle: string;
  modele: Modele;
  /** Prix de vente d'un token généré (OpenRouter), en dollars. */
  prixParTokenDollar: number;
}

export interface PaysDuJeu {
  zone: string;
  nom: string;
  mix: MixElectrique;
}

export interface Refroidissement {
  id: string;
  nom: string;
  description: string;
  pue: number;
  wueLParKwh: number;
}

export interface UsageDuJeu {
  id: string;
  libelle: string;
  tokens: number;
  /** Part de la demande (game design). */
  part: number;
  /** Plus petit modèle qui répond bien (game design). */
  palierMinimum: Palier;
  /** Au-delà, le client trouve la réponse trop lente (game design). */
  attenteMaxS: number;
}

export interface ReglagesDeJeu {
  secondesReellesParJour: number;
  joursParMois: number;
  moisParPartie: number;
  requetesParJourAuDepart: number;
  croissanceParJour: number;
  batchs: number[];
  emplacementsDeRacks: number;
  /** Serveurs de 8 GPU par rack (game design). */
  serveursParRack: number;
  reserveEauPiscines: number;
  satisfactionMinimale: number;
}

export interface Pack {
  genereLe: string;
  constantes: Constantes;
  modeles: ModeleDuJeu[];
  pays: PaysDuJeu[];
  refroidissements: Refroidissement[];
  usages: UsageDuJeu[];
  equivalences: Equivalence[];
  echelle: Echelle;
  reglages: ReglagesDeJeu;
  /**
   * La provenance de chaque valeur affichée, pour les infobulles « D'où vient ce chiffre ? ».
   * Clés : `modele.<palier>.<champ>`, `pays.<zone>.mix.<critère>`, `refroidissement.<id>.<pue|wue>`,
   * `eq.<clé d'équivalence>`, `usage.<id>`, ou la clé d'une constante.
   */
  references: Record<string, ValeurSourcee>;
}
