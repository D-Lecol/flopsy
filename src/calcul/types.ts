/**
 * Les types du moteur de calcul.
 *
 * Toutes les grandeurs sont nommées avec leur unité (Kwh, Wh, S, Go, L…) pour qu'on ne
 * se trompe jamais d'unité en lisant une formule.
 */

/** Une estimation basse et une estimation haute. EcoLogits donne toujours ses résultats ainsi. */
export interface Fourchette<T> {
  bas: T;
  haut: T;
}

/**
 * Les trois impacts environnementaux qui se calculent de la même façon :
 * - gwp  : réchauffement climatique, en kgCO2eq
 * - adpe : épuisement des ressources abiotiques (métaux), en kgSbeq (kg d'antimoine équivalent)
 * - pe   : énergie primaire, en MJ
 * L'eau se calcule autrement (voir eau.ts).
 */
export type Critere = 'gwp' | 'adpe' | 'pe';

/** Une valeur pour chacun des trois critères. */
export type ParCritere<T = number> = Record<Critere, T>;

/** Une droite ou une exponentielle ajustée sur des mesures : y = α·e^(β·B)·P + γ ou y = α·P + β·B + γ. */
export interface Regression {
  alpha: number;
  beta: number;
  gamma: number;
}

/** Les hypothèses du calcul (méthodologie EcoLogits), lues dans la base (table `constantes`). */
export interface Constantes {
  /** Bits par poids du modèle (16 = modèle non compressé). */
  bitsParParametre: number;
  /** Mémoire en plus des poids pour faire tourner le modèle (1,2 = +20 %). */
  surcoutMemoire: number;
  /** Mémoire d'un GPU, en Go (H100 = 80). */
  memoireGpuGo: number;
  /** Nombre de GPU dans un serveur. */
  gpuParServeur: number;
  /** Puissance du serveur sans ses GPU, en kW. */
  puissanceServeurKw: number;
  /** Nombre de requêtes traitées en même temps par un serveur. */
  tailleBatch: number;
  /** Durée de vie du matériel, en secondes. */
  dureeDeVieS: number;
  /** Énergie par token d'un GPU (Wh), en fonction des paramètres actifs et du batch. */
  regressionEnergie: Regression;
  /** Durée par token (s), utilisée seulement si on ne connaît pas la vitesse réelle du modèle. */
  regressionLatence: Regression;
  /** Impacts de fabrication d'un serveur sans ses GPU. */
  fabricationServeur: ParCritere;
  /** Impacts de fabrication d'un GPU. */
  fabricationGpu: ParCritere;
}

/** Un modèle d'IA, avec sa taille en milliards de paramètres. */
export interface Modele {
  fournisseur: string;
  nom: string;
  /** Paramètres utilisés pour chaque token (= total pour un modèle dense). */
  paramsActifsMd: Fourchette<number>;
  /** Paramètres à charger en mémoire. */
  paramsTotalMd: Fourchette<number>;
  /** Vitesse mesurée en tokens par seconde, si connue. */
  tokensParSeconde: number | null;
  /** Délai avant le premier token, en secondes, si connu. */
  delaiPremierTokenS: number | null;
}

/** Les caractéristiques d'un datacenter. */
export interface Datacenter {
  /** Code pays ISO 3166-1 alpha-3 (USA, FRA…), qui donne le mix électrique par défaut. */
  pays: string;
  /** Power Usage Effectiveness : énergie totale ÷ énergie des serveurs (1,2 = +20 % pour refroidir). */
  pue: Fourchette<number>;
  /** Water Usage Effectiveness : litres d'eau consommés sur place par kWh des serveurs. */
  wueLParKwh: Fourchette<number>;
}

/** Ce que coûte 1 kWh d'électricité dans un pays. */
export interface MixElectrique {
  zone: string;
  /** Par kWh : kgCO2eq (gwp), kgSbeq (adpe), MJ (pe). */
  parKwh: ParCritere;
  /** Litres d'eau consommés pour produire 1 kWh. */
  eauLParKwh: number;
}

/** Une requête avec des valeurs précises (pas de fourchette). */
export interface Requete {
  paramsActifsMd: number;
  paramsTotalMd: number;
  tokens: number;
  tokensParSeconde?: number | null;
  delaiPremierTokenS?: number | null;
  /** Durée réelle mesurée, qui plafonne la durée estimée. */
  latenceMesureeS?: number;
}

/** Un datacenter avec des valeurs précises. */
export interface DatacenterPrecis {
  pue: number;
  wueLParKwh: number;
}

/** Tout le détail d'un calcul, étape par étape. */
export interface DetailCalcul {
  // 1. Matériel
  memoireModeleGo: number;
  nbGpu: number;
  // 2. Durée
  secondesParToken: number;
  latenceS: number;
  // 3. Énergie
  energieParTokenUnGpuWh: number;
  energieGpusKwh: number;
  energieServeurKwh: number;
  energieInformatiqueKwh: number;
  energieKwh: number;
  // 4. Impacts
  usage: ParCritere;
  partDeVieUtilisee: number;
  fabrication: ParCritere;
  total: ParCritere;
  eauL: number;
}

// --- Provenance -------------------------------------------------------------------
// D'où vient chaque nombre (infobulles « D'où vient ce chiffre ? »). Ces types sont ici, au plus bas niveau,
// pour que le jeu (src/jeu) et l'interface les utilisent sans dépendre de l'API (src/services).

export interface SourceCitee {
  id: string;
  nom: string;
  page: string;
  licence: string;
  recupereLe: string | null;
}

export interface Lien {
  texte: string;
  url: string;
}

export interface ValeurSourcee {
  libelle: string;
  /** null = pas de valeur (ex. vitesse non mesurée). */
  valeur: Fourchette<number | null>;
  unite: string;
  sources: SourceCitee[];
  /** Comment la valeur a été obtenue, en une ou deux phrases. */
  precision: string;
  liens: Lien[];
}
