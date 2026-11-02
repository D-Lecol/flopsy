/**
 * La description lisible de chaque étape du calcul : libellé, formule, unité d'affichage.
 * Utilisée par la ligne de commande et par la page web (via GET /etapes), pour ne l'écrire qu'une fois.
 */
import type { DetailCalcul } from './types.js';

/**
 * Le calcul détaillé d'une étape, avec les vraies valeurs. Dans le texte :
 * - « {cle} » est une valeur d'entrée, avec sa source (voir src/services/provenance.ts) ;
 * - « {=cle} » est le résultat d'une étape précédente (chemin dans DetailCalcul).
 * Avec `si`, on prend `alors` quand la valeur d'entrée `si` existe, sinon `sinon`.
 */
export type CalculDetaille = string | { si: string; alors: string; sinon: string };

export interface Etape {
  groupe: string;
  /** Chemin dans DetailCalcul, ex. « total.gwp ». */
  cle: string;
  libelle: string;
  formule: string;
  /** Unité affichée, et facteur pour y passer depuis l'unité du calcul (kWh → Wh = 1000). */
  unite: string;
  facteur: number;
  /** Unité de la valeur dans le calcul (avant le facteur d'affichage). */
  uniteCalcul: string;
  calcul: CalculDetaille;
}

const e = (
  groupe: string, cle: string, libelle: string, unite: string, facteur: number, formule: string,
  uniteCalcul: string, calcul: CalculDetaille,
): Etape => ({ groupe, cle, libelle, unite, facteur, formule, uniteCalcul, calcul });

/** Fabrication ou total d'un critère : les mêmes formules pour gwp, adpe et pe. */
const fabrication = (c: string) =>
  `{=partDeVieUtilisee} × ({=nbGpu} ÷ {gpuParServeur} × {fabricationServeur.${c}} + {=nbGpu} × {fabricationGpu.${c}})`;

export const ETAPES: Etape[] = [
  e('1. Matériel', 'memoireModeleGo', 'Mémoire du modèle', 'Go', 1, '1,2 × paramètres totaux × 16 bits ÷ 8',
    'Go', '{surcoutMemoire} × {paramsTotalMd} × {bitsParParametre} ÷ 8'),
  e('1. Matériel', 'nbGpu', 'GPU nécessaires', 'GPU', 1, '⌈mémoire ÷ 80 Go⌉, arrondi à 1, 2, 4, 8…',
    'GPU', 'puissance de 2 ≥ ⌈{=memoireModeleGo} ÷ {memoireGpuGo}⌉'),
  e('2. Durée', 'secondesParToken', 'Durée par token', 's', 1, '1 ÷ tokens par seconde (sinon α·P + β·64 + γ)',
    's', { si: 'tokensParSeconde', alors: '1 ÷ {tokensParSeconde}',
      sinon: '{regressionLatence.alpha} × {paramsActifsMd} + {regressionLatence.beta} × {tailleBatch} + {regressionLatence.gamma}' }),
  e('2. Durée', 'latenceS', 'Durée de génération', 's', 1, 'délai du 1er token + tokens × durée par token',
    's', '{delaiPremierTokenS} + {tokens} × {=secondesParToken}'),
  e('3. Énergie', 'energieParTokenUnGpuWh', 'Énergie par token (1 GPU)', 'Wh', 1, 'α·e^(β·64)·paramètres actifs + γ',
    'Wh', '{regressionEnergie.alpha} × e^({regressionEnergie.beta} × {tailleBatch}) × {paramsActifsMd} + {regressionEnergie.gamma}'),
  e('3. Énergie', 'energieGpusKwh', 'Énergie des GPU', 'Wh', 1000, 'GPU × tokens × énergie par token',
    'kWh', '{=nbGpu} × {tokens} × {=energieParTokenUnGpuWh} ÷ 1000'),
  e('3. Énergie', 'energieServeurKwh', 'Énergie du reste du serveur', 'Wh', 1000, 'durée × 1,2 kW × GPU/8 ÷ 64',
    'kWh', '{=latenceS} ÷ 3600 × {puissanceServeurKw} × {=nbGpu} ÷ {gpuParServeur} ÷ {tailleBatch}'),
  e('3. Énergie', 'energieInformatiqueKwh', 'Énergie informatique', 'Wh', 1000, 'GPU + serveur',
    'kWh', '{=energieGpusKwh} + {=energieServeurKwh}'),
  e('3. Énergie', 'energieKwh', 'Énergie avec le datacenter', 'Wh', 1000, 'énergie informatique × PUE',
    'kWh', '{=energieInformatiqueKwh} × {pue}'),
  e('4. Impacts', 'usage.gwp', 'CO₂ de l’électricité', 'gCO2eq', 1000, 'énergie × CO₂ d’un kWh du pays',
    'kgCO2eq', '{=energieKwh} × {mix.gwp}'),
  e('4. Impacts', 'partDeVieUtilisee', 'Part de la vie du matériel', '', 1, 'durée ÷ (3 ans × 64 requêtes)',
    '', '{=latenceS} ÷ ({dureeDeVieS} × {tailleBatch})'),
  e('4. Impacts', 'fabrication.gwp', 'CO₂ de la fabrication', 'gCO2eq', 1000, 'part de vie × (serveur × GPU/8 + GPU × H100)',
    'kgCO2eq', fabrication('gwp')),
  e('4. Impacts', 'total.gwp', 'CO₂ total', 'gCO2eq', 1000, 'usage + fabrication',
    'kgCO2eq', '{=usage.gwp} + {=fabrication.gwp}'),
  e('4. Impacts', 'total.adpe', 'Métaux (épuisement)', 'mgSbeq', 1e6, 'usage + fabrication',
    'kgSbeq', `{=energieKwh} × {mix.adpe} + ${fabrication('adpe')}`),
  e('4. Impacts', 'total.pe', 'Énergie primaire', 'kJ', 1000, 'usage + fabrication',
    'MJ', `{=energieKwh} × {mix.pe} + ${fabrication('pe')}`),
  e('4. Impacts', 'eauL', 'Eau consommée', 'mL', 1000, 'énergie informatique × (WUE site + PUE × WUE du mix)',
    'L', '{=energieInformatiqueKwh} × ({wue} + {pue} × {mix.eau})'),
];

/** Lit une valeur de DetailCalcul par son chemin. */
export const lireEtape = (d: DetailCalcul, cle: string): number =>
  cle.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], d) as number;

/** Valeur de l'étape dans son unité d'affichage. */
export const valeurAffichee = (d: DetailCalcul, etape: Etape): number => lireEtape(d, etape.cle) * etape.facteur;
