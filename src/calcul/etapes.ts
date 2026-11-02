/**
 * La description lisible de chaque étape du calcul : libellé, formule, unité d'affichage.
 * Utilisée par la ligne de commande et par la page web (via GET /etapes), pour ne l'écrire qu'une fois.
 */
import type { DetailCalcul } from './types.js';

export interface Etape {
  groupe: string;
  /** Chemin dans DetailCalcul, ex. « total.gwp ». */
  cle: string;
  libelle: string;
  formule: string;
  /** Unité affichée, et facteur pour y passer depuis l'unité du calcul (kWh → Wh = 1000). */
  unite: string;
  facteur: number;
}

const e = (groupe: string, cle: string, libelle: string, unite: string, facteur: number, formule: string): Etape => ({
  groupe, cle, libelle, unite, facteur, formule,
});

export const ETAPES: Etape[] = [
  e('1. Matériel', 'memoireModeleGo', 'Mémoire du modèle', 'Go', 1, '1,2 × paramètres totaux × 16 bits ÷ 8'),
  e('1. Matériel', 'nbGpu', 'GPU nécessaires', 'GPU', 1, '⌈mémoire ÷ 80 Go⌉, arrondi à 1, 2, 4, 8…'),
  e('2. Durée', 'secondesParToken', 'Durée par token', 's', 1, '1 ÷ tokens par seconde (sinon α·P + β·64 + γ)'),
  e('2. Durée', 'latenceS', 'Durée de génération', 's', 1, 'délai du 1er token + tokens × durée par token'),
  e('3. Énergie', 'energieParTokenUnGpuWh', 'Énergie par token (1 GPU)', 'Wh', 1, 'α·e^(β·64)·paramètres actifs + γ'),
  e('3. Énergie', 'energieGpusKwh', 'Énergie des GPU', 'Wh', 1000, 'GPU × tokens × énergie par token'),
  e('3. Énergie', 'energieServeurKwh', 'Énergie du reste du serveur', 'Wh', 1000, 'durée × 1,2 kW × GPU/8 ÷ 64'),
  e('3. Énergie', 'energieInformatiqueKwh', 'Énergie informatique', 'Wh', 1000, 'GPU + serveur'),
  e('3. Énergie', 'energieKwh', 'Énergie avec le datacenter', 'Wh', 1000, 'énergie informatique × PUE'),
  e('4. Impacts', 'usage.gwp', 'CO₂ de l’électricité', 'gCO2eq', 1000, 'énergie × CO₂ d’un kWh du pays'),
  e('4. Impacts', 'partDeVieUtilisee', 'Part de la vie du matériel', '', 1, 'durée ÷ (3 ans × 64 requêtes)'),
  e('4. Impacts', 'fabrication.gwp', 'CO₂ de la fabrication', 'gCO2eq', 1000, 'part de vie × (serveur × GPU/8 + GPU × H100)'),
  e('4. Impacts', 'total.gwp', 'CO₂ total', 'gCO2eq', 1000, 'usage + fabrication'),
  e('4. Impacts', 'total.adpe', 'Métaux (épuisement)', 'mgSbeq', 1e6, 'usage + fabrication'),
  e('4. Impacts', 'total.pe', 'Énergie primaire', 'kJ', 1000, 'usage + fabrication'),
  e('4. Impacts', 'eauL', 'Eau consommée', 'mL', 1000, 'énergie informatique × (WUE site + PUE × WUE du mix)'),
];

/** Lit une valeur de DetailCalcul par son chemin. */
export const lireEtape = (d: DetailCalcul, cle: string): number =>
  cle.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], d) as number;

/** Valeur de l'étape dans son unité d'affichage. */
export const valeurAffichee = (d: DetailCalcul, etape: Etape): number => lireEtape(d, etape.cle) * etape.facteur;
