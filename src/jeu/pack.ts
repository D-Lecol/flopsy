/**
 * Le « pack » de données du jeu : tout ce qu'il faut pour jouer, dans un seul fichier JSON,
 * produit par `bun run jeu:pack` à partir de data/propre/ (sources publiques) et data/jeu.json
 * (réglages de game design). Le jeu le lit tel quel, sans serveur.
 */
import type { Echelle, Equivalence } from '../calcul/equivalences.js';
import type { Constantes, MixElectrique, Modele } from '../calcul/types.js';
import type { ValeurSourcee } from '../services/provenance.js';

export type Palier = 'petit' | 'moyen' | 'grand';
export const PALIERS: Palier[] = ['petit', 'moyen', 'grand'];

/** Les équivalences que l'interface affiche par leur clé (fenetres.ts, panneaux.ts) : un pack doit les contenir. */
export const EQUIVALENCES_DU_JEU = ['WATER_PERSON_DAY', 'WATER_DROP', 'BEER_PINT', 'EV_ENERGY_EQ', 'THERMIC_VEHICLE_GHG_EQ', 'STREAMING_GWP_EQ', 'IPHONE'] as const;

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
  const manque = (quoi: string): never => { throw new Error(`ce fichier n’est pas une partie Flopsy jouable : ${quoi}`); };
  const objet = (v: unknown, quoi: string) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : manque(`${quoi} absent`));
  const liste = (v: unknown, quoi: string) => (Array.isArray(v) && v.length > 0 ? (v as unknown[]) : manque(`${quoi} absents`));
  const texte = (v: unknown, quoi: string) => (typeof v === 'string' && v.trim() !== '' ? v : manque(`${quoi} absent`));
  // Les identifiants finissent dans des attributs HTML : un format strict empêche d'y glisser du code.
  const ident = (v: unknown, motif: RegExp, quoi: string) => (typeof v === 'string' && motif.test(v) ? v : manque(`${quoi} invalide (${String(v).slice(0, 20)})`));
  const nombre = (v: unknown, quoi: string, min = -Infinity, strict = false) =>
    typeof v === 'number' && Number.isFinite(v) && (strict ? v > min : v >= min) ? v : manque(`${quoi} doit être un nombre${min > -Infinity ? (strict ? ` > ${min}` : ` ≥ ${min}`) : ''}`);
  const positif = (v: unknown, quoi: string) => nombre(v, quoi, 0, true);
  const entier = (v: unknown, quoi: string, min = 1) => (Number.isInteger(v) && (v as number) >= min ? (v as number) : manque(`${quoi} doit être un entier ≥ ${min}`));
  const fourchette = (v: unknown, quoi: string) => { const f = objet(v, quoi); nombre(f.bas, `${quoi} (bas)`, 0); nombre(f.haut, `${quoi} (haut)`, 0); };
  const parCritere = (v: unknown, quoi: string) => { const c = objet(v, quoi); for (const k of ['gwp', 'adpe', 'pe']) nombre(c[k], `${quoi}.${k}`, 0); };
  const regression = (v: unknown, quoi: string) => { const r = objet(v, quoi); for (const k of ['alpha', 'beta', 'gamma']) nombre(r[k], `${quoi}.${k}`); };

  const p = objet(o, 'contenu JSON');
  const references = objet(p.references, 'sources (references)');
  const source = (cle: string) => objet(references[cle], `source « ${cle} »`);

  const c = objet(p.constantes, 'constantes');
  for (const k of ['bitsParParametre', 'surcoutMemoire', 'memoireGpuGo', 'puissanceServeurKw', 'dureeDeVieS']) positif(c[k], `constantes.${k}`);
  entier(c.gpuParServeur, 'constantes.gpuParServeur');
  entier(c.tailleBatch, 'constantes.tailleBatch');
  regression(c.regressionEnergie, 'constantes.regressionEnergie');
  regression(c.regressionLatence, 'constantes.regressionLatence');
  parCritere(c.fabricationServeur, 'constantes.fabricationServeur');
  parCritere(c.fabricationGpu, 'constantes.fabricationGpu');

  const modeles = liste(p.modeles, 'modèles');
  for (const palier of PALIERS) {
    const m = objet(modeles.find((x) => (x as Record<string, unknown> | null)?.palier === palier), `modèle « ${palier} »`);
    texte(m.libelle, `nom du modèle « ${palier} »`);
    positif(m.prixParTokenDollar, `prix de vente du modèle « ${palier} »`);
    const mm = objet(m.modele, `modèle « ${palier} »`);
    fourchette(mm.paramsActifsMd, `modèle « ${palier} » : paramsActifsMd`);
    fourchette(mm.paramsTotalMd, `modèle « ${palier} » : paramsTotalMd`);
    // null (ou absent) : pas de mesure publiée, le moteur estime à partir de la taille.
    if (mm.tokensParSeconde != null) positif(mm.tokensParSeconde, `modèle « ${palier} » : tokensParSeconde`);
    if (mm.delaiPremierTokenS != null) nombre(mm.delaiPremierTokenS, `modèle « ${palier} » : delaiPremierTokenS`, 0);
    for (const champ of ['paramsActifsMd', 'paramsTotalMd', 'tokensParSeconde', 'delaiPremierTokenS', 'prix']) source(`modele.${palier}.${champ}`);
  }

  for (const x of liste(p.pays, 'pays')) {
    const pays = objet(x, 'pays');
    const zone = ident(pays.zone, /^[A-Z]{3}$/, 'code de pays');
    texte(pays.nom, `nom du pays ${zone}`);
    positif(pays.prixElectriciteEuroParKwh, `prix de l’électricité (${zone})`);
    const mix = objet(pays.mix, `mix électrique (${zone})`);
    parCritere(mix.parKwh, `mix électrique (${zone})`);
    nombre(mix.eauLParKwh, `mix électrique (${zone}) : eau`, 0);
    for (const k of ['mix.gwp', 'mix.adpe', 'mix.pe', 'mix.eau', 'prix']) source(`pays.${zone}.${k}`);
  }

  for (const x of liste(p.refroidissements, 'refroidissements')) {
    const f = objet(x, 'refroidissement');
    const id = ident(f.id, /^[a-z0-9_-]{1,40}$/, 'identifiant de refroidissement');
    texte(f.nom, `nom du refroidissement ${id}`);
    texte(f.description, `description du refroidissement ${id}`);
    nombre(f.pue, `PUE du refroidissement ${id}`, 1);
    nombre(f.wueLParKwh, `WUE du refroidissement ${id}`, 0);
    source(`refroidissement.${id}.pue`);
    source(`refroidissement.${id}.wue`);
  }

  let parts = 0;
  for (const x of liste(p.usages, 'usages')) {
    const u = objet(x, 'usage');
    const id = ident(u.id, /^[a-z0-9_-]{1,60}$/, 'identifiant d’usage');
    texte(u.libelle, `nom de l’usage ${id}`);
    entier(u.tokens, `tokens de l’usage ${id}`);
    parts += nombre(u.part, `part de l’usage ${id}`, 0);
    if (!PALIERS.includes(u.palierMinimum as Palier)) manque(`palierMinimum de l’usage ${id} : « ${String(u.palierMinimum)} »`);
    positif(u.attenteMaxS, `attente maximale de l’usage ${id}`);
    source(`usage.${id}`);
  }
  if (Math.abs(parts - 1) > 0.01) manque(`les parts des usages doivent faire 100 % (${Math.round(parts * 100)} %)`);

  const cles = new Set<string>();
  for (const x of liste(p.equivalences, 'équivalences')) {
    const e = objet(x, 'équivalence');
    const cle = texte(e.cle, 'clé d’équivalence');
    cles.add(cle);
    texte(e.libelle, `nom de l’équivalence « ${cle} »`);
    texte(e.uniteResultat, `unité de l’équivalence « ${cle} »`);
    // Une équivalence sert de diviseur : 0 donnerait « Infinity » à l'écran.
    positif(e.valeur, `équivalence « ${cle} »`);
    if (!['diviser', 'multiplier'].includes(e.operation as string)) manque(`équivalence « ${cle} » : opération inconnue`);
    if (!['energie', 'gwp', 'adpe', 'eau'].includes(e.grandeur as string)) manque(`équivalence « ${cle} » : grandeur inconnue`);
    if (typeof e.aGrandeEchelle !== 'boolean') manque(`équivalence « ${cle} » : aGrandeEchelle absent`);
  }
  for (const cle of EQUIVALENCES_DU_JEU) if (!cles.has(cle)) manque(`équivalence « ${cle} » absente (le jeu l’affiche)`);
  const echelle = objet(p.echelle, 'échelle');
  positif(echelle.personnes, 'échelle.personnes');
  positif(echelle.jours, 'échelle.jours');
  positif(p.prixGpuEuro, 'prix du GPU');
  // Le taux sert à convertir les recettes (en dollars) en euros sur la facture.
  positif(objet(source('prix.dollarsParEuro').valeur, 'taux dollar / euro').bas, 'taux dollar / euro (prix.dollarsParEuro)');

  const r = objet(p.reglages, 'réglages');
  positif(r.secondesReellesParJour, 'reglages.secondesReellesParJour');
  for (const k of ['joursParMois', 'moisParPartie', 'emplacementsDeRacks', 'serveursParRack']) entier(r[k], `reglages.${k}`);
  positif(r.requetesParJourAuDepart, 'reglages.requetesParJourAuDepart');
  nombre(r.croissanceParJour, 'reglages.croissanceParJour', 0);
  for (const b of liste(r.batchs, 'reglages.batchs')) entier(b, 'reglages.batchs');
  positif(r.reserveEauPiscines, 'reglages.reserveEauPiscines');
  if (nombre(r.satisfactionMinimale, 'reglages.satisfactionMinimale', 0) > 1) manque('reglages.satisfactionMinimale doit être ≤ 1');
  positif(r.budgetEuro, 'reglages.budgetEuro');
  return p as unknown as Pack;
}
