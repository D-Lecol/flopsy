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
  /** Prix de l'électricité pour un datacenter (gros consommateur, hors TVA). */
  prixElectriciteEuroParKwh: number;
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
  /** Budget de fonctionnement pour toute la partie (game design). */
  budgetEuro: number;
}

export interface Pack {
  /** Nom de la partie (pour une partie préparée par un professeur). */
  nom?: string;
  genereLe: string;
  constantes: Constantes;
  modeles: ModeleDuJeu[];
  pays: PaysDuJeu[];
  refroidissements: Refroidissement[];
  usages: UsageDuJeu[];
  equivalences: Equivalence[];
  echelle: Echelle;
  /** Prix d'achat d'un GPU, converti en euros (hypothèse sourcée × taux de la BCE). */
  prixGpuEuro: number;
  reglages: ReglagesDeJeu;
  /**
   * La provenance de chaque valeur affichée, pour les infobulles « D'où vient ce chiffre ? ».
   * Clés : `modele.<palier>.<champ>`, `pays.<zone>.mix.<critère>`, `refroidissement.<id>.<pue|wue>`,
   * `eq.<clé d'équivalence>`, `usage.<id>`, ou la clé d'une constante.
   */
  references: Record<string, ValeurSourcee>;
}

/**
 * Vérifie un pack chargé depuis un fichier (partie préparée par un professeur) avant de jouer avec.
 * Renvoie le pack, ou lève une erreur qui dit ce qui manque.
 */
export function verifierPack(o: unknown): Pack {
  const p = o as Partial<Pack> | null;
  const manque = (quoi: string) => { throw new Error(`ce fichier n’est pas une partie Flopsy : ${quoi}`); };
  if (!p || typeof p !== 'object') manque('ce n’est pas un objet JSON');
  if (!p!.constantes || typeof p!.constantes.tailleBatch !== 'number') manque('constantes absentes');
  for (const palier of PALIERS) if (!p!.modeles?.some((m) => m.palier === palier && m.modele?.paramsTotalMd)) manque(`modèle « ${palier} » absent`);
  if (!p!.pays?.length || p!.pays.some((x) => !x.mix || typeof x.prixElectriciteEuroParKwh !== 'number')) manque('pays absents ou incomplets');
  if (!p!.refroidissements?.length) manque('refroidissements absents');
  if (!p!.usages?.length) manque('usages absents');
  if (!p!.equivalences?.length || !p!.references) manque('équivalences ou sources absentes');
  if (!p!.reglages || typeof p!.reglages.budgetEuro !== 'number') manque('réglages absents');
  if (typeof p!.prixGpuEuro !== 'number') manque('prix du GPU absent');
  return p as Pack;
}
