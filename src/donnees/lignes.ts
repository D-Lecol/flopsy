/**
 * Le format des données propres : une interface par table de la base.
 * Les noms des champs sont ceux des colonnes SQL (voir src/db/migrations/001_schema.sql),
 * ce qui permet de charger n'importe quelle table avec la même fonction.
 */

export interface LigneSource {
  id: string;
  nom: string;
  url: string;
  page: string;
  licence: string;
  version: string;
  sha256: string | null;
  telecharge_le: string | null;
}

export interface LigneConstante {
  cle: string;
  valeur: number;
  unite: string;
  description: string;
  /** Nom de la constante dans le code d'origine (ex. GPU_ENERGY_ALPHA). */
  nom_origine: string;
  /** Fichier d'où la valeur a été lue. */
  source_id: string;
  /** D'où vient le chiffre à l'origine (étude, base de données…). */
  reference: string;
  reference_url: string;
}

export interface LigneFournisseur {
  id: string;
  pays: string;
  pue_bas: number;
  pue_haut: number;
  wue_bas: number;
  wue_haut: number;
  /** Justifications citées dans le tableur (rapports environnementaux…). */
  pays_source: string | null;
  pue_source: string | null;
  wue_source: string | null;
  /** Fournisseur dont la configuration est reprise, faute de configuration propre (sinon null). */
  configuration_de: string | null;
  source_id: string;
}

export interface LigneModele {
  fournisseur: string;
  nom: string;
  /** Si ce nom est un alias, le nom du modèle d'origine. */
  alias_de: string | null;
  architecture: 'dense' | 'moe';
  params_actifs_bas: number;
  params_actifs_haut: number;
  params_total_bas: number;
  params_total_haut: number;
  tokens_par_seconde: number | null;
  delai_premier_token_s: number | null;
  architecture_publiee: boolean;
  multimodal: boolean;
  liens: string[];
  /** Prix de vente d'un token généré sur OpenRouter, en dollars (null si non publié). */
  prix_sortie_dollar_par_token: number | null;
  /** Source principale (le catalogue). */
  source_id: string;
  /** Toutes les sources utilisées pour la ligne. */
  sources: string[];
  detail: DetailModele;
}

/** D'où viennent la taille et la vitesse d'un modèle. */
export interface DetailModele {
  taille:
    /** configLue : faux si config.json est inaccessible (dépôt protégé) ; l'architecture vient alors du nom. */
    | { source: 'huggingface'; depot: string; parametres: number; experts: CalculExperts | null; configLue: boolean }
    | { source: 'tableur'; ligne: string; misAJour: string; notes: string };
  vitesse: { hebergeurs: string[] } | null;
}

/** Le compte des paramètres actifs d'un modèle à experts (MoE), à partir de son config.json. */
export interface CalculExperts {
  methode: 'config' | 'nom';
  couchesExperts?: number;
  experts?: number;
  expertsActifs?: number;
  largeur?: number;
  intermediaire?: number;
  inutilisesMd?: number;
}

export interface LigneMix {
  zone: string;
  gwp_kg_par_kwh: number;
  adpe_kgsb_par_kwh: number;
  pe_mj_par_kwh: number;
  eau_l_par_kwh: number;
  /** Facteurs remplacés par la valeur mondiale faute de donnée (gwp, adpe, pe, eau). */
  valeurs_mondiales: string[];
  /** Année de l'intensité carbone lue dans Our World in Data. */
  annee_owid: number | null;
  /** Source principale. */
  source_id: string;
  /** Toutes les sources utilisées pour la ligne. */
  sources: string[];
  detail: DetailMix;
}

/** D'où vient chaque facteur d'un mix électrique. */
export interface DetailMix {
  gwp: { annee: number; mondial: boolean };
  adpe: { statutBoavizta: string | null; mondial: boolean };
  pe: { statutBoavizta: string | null; mondial: boolean };
  /** Parts de chaque technologie (%) et eau consommée par technologie (L/kWh). */
  eau: { annee: number; mondial: boolean; parts: Record<string, number>; eauParTechnologie: Record<string, number> };
}

export interface LigneElectriciteOwid {
  zone: string;
  pays: string;
  annee: number;
  intensite_carbone_g_par_kwh: number | null;
  demande_twh: number | null;
  demande_kwh_par_habitant: number | null;
  part_nucleaire_pct: number | null;
  part_bas_carbone_pct: number | null;
  population: number | null;
  source_id: string;
}

export interface LigneScenario {
  id: string;
  libelle: string;
  tokens: number;
  source_id: string;
}

export interface LigneEquivalence {
  cle: string;
  libelle: string;
  valeur_origine: number;
  unite_origine: string;
  /** Valeur dans l'unité de base (kWh, kgCO2eq, kgSbeq, L). */
  valeur: number;
  grandeur: 'energie' | 'gwp' | 'adpe' | 'eau';
  operation: 'diviser' | 'multiplier';
  unite_resultat: string;
  commentaire: string;
  reference_url: string | null;
  /** À appliquer après « si tout le monde le faisait » (piscines, réacteurs…) plutôt qu'à une requête. */
  a_grande_echelle: boolean;
  source_id: string;
}

export interface LignePrixElectricite {
  zone: string;
  /** Prix pour un gros consommateur, hors TVA. */
  prix_eur_par_kwh: number;
  /** Période des données (ex. « 2026-S1 », « August 2026 »). */
  periode: string;
  source_id: string;
}

/** Toutes les données propres, table par table, dans l'ordre de chargement. */
export interface DonneesPropres {
  sources: LigneSource[];
  constantes: LigneConstante[];
  fournisseurs: LigneFournisseur[];
  modeles: LigneModele[];
  mix_electriques: LigneMix[];
  prix_electricite: LignePrixElectricite[];
  electricite_owid: LigneElectriciteOwid[];
  scenarios: LigneScenario[];
  equivalences: LigneEquivalence[];
}
