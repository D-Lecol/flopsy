/**
 * Le moteur du jeu : l'état d'une partie et son avancée jour par jour.
 *
 * Il ne sait rien de la 3D ni de l'interface. Le coût de chaque requête vient du moteur de calcul
 * (src/calcul/), avec les décisions du joueur comme paramètres : taille du batch, refroidissement
 * (PUE, WUE), pays (mix électrique), modèle choisi pour chaque usage.
 *
 * Le joueur ne répartit pas les machines à la main : chaque jour, le datacenter attribue ses GPU aux modèles
 * selon le travail à faire (voir `repartirGpu`). S'il n'y en a pas assez, des requêtes restent sans réponse.
 *
 * Ce qui relève du game design (rythme des requêtes, part de chaque usage, modèle minimum, attente
 * acceptable, réserve d'eau) vient de data/jeu.json, et l'interface le présente comme tel.
 */
import { memoireModeleGo, nombreDeGpu } from '../calcul/materiel.js';
import { calculerRequete } from '../calcul/requete.js';
import type { DetailCalcul } from '../calcul/types.js';
import { PALIERS, type Pack, type Palier, type UsageDuJeu } from './pack.js';

export const LITRES_PAR_PISCINE = 2_500_000;

export interface Decisions {
  /** Modèle qui répond à chaque usage. */
  routage: Record<string, Palier>;
  /** Requêtes traitées en même temps par un modèle. */
  batch: number;
  refroidissement: string;
}

/** Les impacts cumulés, dans les unités du moteur de calcul. */
export interface Impacts {
  energieKwh: number;
  eauL: number;
  gwpKg: number;
  adpeKgSb: number;
  peMj: number;
}

export const AUCUN_IMPACT: Impacts = { energieKwh: 0, eauL: 0, gwpKg: 0, adpeKgSb: 0, peMj: 0 };

const ajouter = (a: Impacts, b: Impacts, facteur = 1): Impacts => ({
  energieKwh: a.energieKwh + b.energieKwh * facteur,
  eauL: a.eauL + b.eauL * facteur,
  gwpKg: a.gwpKg + b.gwpKg * facteur,
  adpeKgSb: a.adpeKgSb + b.adpeKgSb * facteur,
  peMj: a.peMj + b.peMj * facteur,
});

const impactsDe = (d: DetailCalcul): Impacts => ({
  energieKwh: d.energieKwh, eauL: d.eauL, gwpKg: d.total.gwp, adpeKgSb: d.total.adpe, peMj: d.total.pe,
});

/** Ce que coûte le datacenter : l'électricité payée et l'usure des GPU (leur prix × la part de leur vie utilisée). */
export interface Couts {
  electriciteEuro: number;
  materielEuro: number;
}

export const AUCUN_COUT: Couts = { electriciteEuro: 0, materielEuro: 0 };
export const totalCout = (c: Couts) => c.electriciteEuro + c.materielEuro;
const ajouterCouts = (a: Couts, b: Couts, facteur = 1): Couts =>
  ({ electriciteEuro: a.electriciteEuro + b.electriciteEuro * facteur, materielEuro: a.materielEuro + b.materielEuro * facteur });

/**
 * Le coût d'une requête : son électricité au prix du pays, et l'usure des GPU qu'elle occupe, comptée comme
 * l'impact de fabrication (part de la vie du matériel × nombre de GPU × prix d'un GPU).
 */
export function coutEuro(pack: Pack, zone: string, d: DetailCalcul): Couts {
  const prix = pack.pays.find((p) => p.zone === zone)!.prixElectriciteEuroParKwh;
  return { electriciteEuro: d.energieKwh * prix, materielEuro: d.partDeVieUtilisee * d.nbGpu * pack.prixGpuEuro };
}

/** Ce qu'un type de question (mails, code…) a consommé, et combien de questions sont allées à chaque IA. */
export interface PartUsage { questions: number; parPalier: Record<Palier, number>; impacts: Impacts; couts: Couts }
/** Une journée passée, telle qu'elle figure sur la facture. */
export interface LigneDuJour { jour: number; servies: number; refusees: number; impacts: Impacts; couts: Couts }
/** Le mois en cours, remis à zéro à chaque facture : les totaux, puis le détail par type de question et par jour. */
export interface Mois {
  impacts: Impacts; impactsSobres: Impacts; recettesDollar: number; couts: Couts; coutsSobres: Couts; servies: number;
  parUsage: Record<string, PartUsage>;
  jours: LigneDuJour[];
}
const AUCUN_MOIS: Mois = { impacts: AUCUN_IMPACT, impactsSobres: AUCUN_IMPACT, recettesDollar: 0, couts: AUCUN_COUT, coutsSobres: AUCUN_COUT, servies: 0, parUsage: {}, jours: [] };
const AUCUN_USAGE: PartUsage = { questions: 0, parPalier: { petit: 0, moyen: 0, grand: 0 }, impacts: AUCUN_IMPACT, couts: AUCUN_COUT };
const ajouterUsages = (a: Record<string, PartUsage>, b: Record<string, PartUsage>): Record<string, PartUsage> => ({
  ...a,
  ...Object.fromEntries(Object.entries(b).map(([id, u]) => {
    const v = a[id] ?? AUCUN_USAGE;
    return [id, { questions: v.questions + u.questions, impacts: ajouter(v.impacts, u.impacts), couts: ajouterCouts(v.couts, u.couts),
      parPalier: { petit: v.parPalier.petit + u.parPalier.petit, moyen: v.parPalier.moyen + u.parPalier.moyen, grand: v.parPalier.grand + u.parPalier.grand } }];
  })),
});

/** Ce qui s'est passé pendant un jour. */
export interface Journee {
  jour: number;
  demande: number;
  servies: number;
  refusees: number;
  /** Part des requêtes bien servies : assez bon modèle, à temps. */
  qualite: number;
  recettesDollar: number;
  couts: Couts;
  impacts: Impacts;
  /** Les mêmes requêtes servies chacune par le plus petit modèle qui suffit. */
  impactsSobres: Impacts;
  coutsSobres: Couts;
  /** Le détail par type de question. */
  parUsage: Record<string, PartUsage>;
  /** Requêtes servies par modèle, pour l'animation des racks. */
  chargeParPalier: Record<Palier, number>;
  /** GPU attribués à chaque modèle ce jour-là. */
  gpuParPalier: Record<Palier, number>;
  /** GPU qu'il aurait fallu ÷ GPU du datacenter (au-delà de 1, le datacenter est saturé). */
  occupation: number;
}

export type Fin = 'eau' | 'budget' | 'clients' | 'terminee';

export interface Partie {
  zone: string;
  decisions: Decisions;
  jour: number;
  satisfaction: number;
  /** Jours de suite sous la satisfaction minimale. */
  joursInsatisfaits: number;
  recettesDollar: number;
  couts: Couts;
  coutsSobres: Couts;
  total: Impacts;
  totalSobre: Impacts;
  mois: Mois;
  derniereJournee: Journee | null;
  /** Les réglages de chaque jour passé : de quoi refaire sa facture (voir `journeePassee`). Vide si on ne les a pas gardés. */
  decisionsPassees: (Decisions | null)[];
  fin: Fin | null;
}

export function nouvellePartie(pack: Pack, zone: string): Partie {
  const routage = Object.fromEntries(pack.usages.map((u) => [u.id, 'grand' as Palier]));
  return {
    zone,
    decisions: { routage, batch: pack.constantes.tailleBatch, refroidissement: pack.refroidissements[0]!.id },
    jour: 0,
    satisfaction: 1,
    joursInsatisfaits: 0,
    recettesDollar: 0,
    couts: AUCUN_COUT,
    coutsSobres: AUCUN_COUT,
    total: AUCUN_IMPACT,
    totalSobre: AUCUN_IMPACT,
    mois: AUCUN_MOIS,
    derniereJournee: null,
    decisionsPassees: [],
    fin: null,
  };
}

/** GPU nécessaires pour charger un modèle en mémoire (étape 1 du calcul). */
export function gpuParCopie(pack: Pack, palier: Palier): number {
  const m = modeleDe(pack, palier).modele;
  return nombreDeGpu(memoireModeleGo(m.paramsTotalMd.haut, pack.constantes.bitsParParametre, pack.constantes.surcoutMemoire), pack.constantes.memoireGpuGo);
}

export const modeleDe = (pack: Pack, palier: Palier) => pack.modeles.find((m) => m.palier === palier)!;

/** Tous les GPU du datacenter : emplacements × serveurs par rack × GPU par serveur. */
export const gpuDuDatacenter = (pack: Pack) =>
  pack.reglages.emplacementsDeRacks * pack.reglages.serveursParRack * pack.constantes.gpuParServeur;

/**
 * Attribue les GPU du datacenter aux modèles. Chaque modèle reçoit les copies qu'il lui faut pour servir
 * sa demande ; s'il n'y a pas assez de GPU, chacun reçoit une part proportionnelle à son besoin.
 * `besoinS` = secondes de calcul demandées à chaque modèle (une copie traite `batch` requêtes à la fois).
 */
export function repartirGpu(pack: Pack, batch: number, besoinS: Record<Palier, number>) {
  const total = gpuDuDatacenter(pack);
  const necessaires = Object.fromEntries(PALIERS.map((p) => [p, Math.ceil(besoinS[p] / (batch * 86_400)) * gpuParCopie(pack, p)])) as Record<Palier, number>;
  const somme = PALIERS.reduce((s, p) => s + necessaires[p], 0);
  const facteur = somme <= total ? 1 : total / somme;
  const gpu = Object.fromEntries(PALIERS.map((p) => {
    const parCopie = gpuParCopie(pack, p);
    return [p, Math.floor((necessaires[p] * facteur) / parCopie) * parCopie];
  })) as Record<Palier, number>;
  return { gpu, occupation: somme / total };
}

/** Le détail du calcul d'une requête, pour un usage, un modèle et les décisions en cours. */
export function coutRequete(pack: Pack, zone: string, d: Decisions, palier: Palier, usage: UsageDuJeu): DetailCalcul {
  const m = modeleDe(pack, palier).modele;
  const froid = pack.refroidissements.find((r) => r.id === d.refroidissement)!;
  const mix = pack.pays.find((p) => p.zone === zone)!.mix;
  return calculerRequete(
    { ...pack.constantes, tailleBatch: d.batch },
    {
      paramsActifsMd: m.paramsActifsMd.haut,
      paramsTotalMd: m.paramsTotalMd.haut,
      tokens: usage.tokens,
      tokensParSeconde: m.tokensParSeconde,
      delaiPremierTokenS: m.delaiPremierTokenS,
    },
    { pue: froid.pue, wueLParKwh: froid.wueLParKwh },
    mix,
  );
}

export const demandeDuJour = (pack: Pack, jour: number) =>
  Math.round(pack.reglages.requetesParJourAuDepart * (1 + pack.reglages.croissanceParJour) ** jour);

const rang = (p: Palier) => PALIERS.indexOf(p);

/** Simule une journée : les requêtes de chaque usage vont au modèle choisi, dans la limite de sa capacité. */
export function simulerJournee(pack: Pack, partie: Partie): Journee {
  const { decisions: d, zone } = partie;
  const demande = demandeDuJour(pack, partie.jour);
  const parPalier = PALIERS.map((palier) => {
    const usages = pack.usages.filter((u) => d.routage[u.id] === palier);
    const requetes = usages.map((u) => ({ usage: u, detail: coutRequete(pack, zone, d, palier, u), nombre: demande * u.part }));
    return { palier, requetes, besoinS: requetes.reduce((s, c) => s + c.nombre * c.detail.latenceS, 0) };
  });
  const besoinS = Object.fromEntries(parPalier.map((x) => [x.palier, x.besoinS])) as Record<Palier, number>;
  const { gpu, occupation } = repartirGpu(pack, d.batch, besoinS);

  let servies = 0, bienServies = 0, recettes = 0;
  let impacts = AUCUN_IMPACT, impactsSobres = AUCUN_IMPACT;
  let couts = AUCUN_COUT, coutsSobres = AUCUN_COUT;
  const parUsage: Record<string, PartUsage> = {};
  const chargeParPalier = { petit: 0, moyen: 0, grand: 0 } as Record<Palier, number>;
  for (const { palier, requetes, besoinS: b } of parPalier) {
    // Chaque copie traite `batch` requêtes à la fois, 24 h sur 24.
    const capaciteS = (gpu[palier] / gpuParCopie(pack, palier)) * d.batch * 86_400;
    const servi = b === 0 ? 0 : Math.min(1, capaciteS / b);
    for (const { usage, detail, nombre } of requetes) {
      const n = nombre * servi;
      servies += n;
      chargeParPalier[palier] += n;
      if (rang(palier) >= rang(usage.palierMinimum) && detail.latenceS <= usage.attenteMaxS) bienServies += n;
      recettes += n * usage.tokens * modeleDe(pack, palier).prixParTokenDollar;
      const u: PartUsage = { questions: n, parPalier: { ...AUCUN_USAGE.parPalier, [palier]: n }, impacts: ajouter(AUCUN_IMPACT, impactsDe(detail), n), couts: ajouterCouts(AUCUN_COUT, coutEuro(pack, zone, detail), n) };
      parUsage[usage.id] = u;
      impacts = ajouter(impacts, u.impacts);
      couts = ajouterCouts(couts, u.couts);
      const sobre = coutRequete(pack, zone, d, usage.palierMinimum, usage);
      impactsSobres = ajouter(impactsSobres, impactsDe(sobre), n);
      coutsSobres = ajouterCouts(coutsSobres, coutEuro(pack, zone, sobre), n);
    }
  }
  return {
    jour: partie.jour,
    demande,
    servies,
    refusees: demande - servies,
    qualite: demande === 0 ? 1 : bienServies / demande,
    recettesDollar: recettes,
    couts,
    impacts,
    impactsSobres,
    coutsSobres,
    parUsage,
    chargeParPalier,
    gpuParPalier: gpu,
    occupation,
  };
}

/**
 * Un jour déjà joué, refait à l'identique : le même jour avec les mêmes réglages donne toujours les mêmes chiffres.
 * On ne garde donc que les réglages. `null` si on ne les connaît pas (partie commencée avec une ancienne version).
 */
export function journeePassee(pack: Pack, partie: Partie, jour: number): Journee | null {
  const decisions = jour < partie.jour ? partie.decisionsPassees[jour] : null;
  if (!decisions || !pack.refroidissements.some((r) => r.id === decisions.refroidissement)) return null;
  return simulerJournee(pack, { ...partie, jour, decisions });
}

/** Avance d'un jour. Renvoie la nouvelle partie (l'ancienne n'est pas modifiée). */
export function avancer(pack: Pack, partie: Partie): Partie {
  if (partie.fin) return partie;
  const j = simulerJournee(pack, partie);
  // La satisfaction réagit en quelques jours, pas d'un coup.
  const satisfaction = partie.satisfaction * 0.7 + j.qualite * 0.3;
  const joursInsatisfaits = satisfaction < pack.reglages.satisfactionMinimale ? partie.joursInsatisfaits + 1 : 0;
  const total = ajouter(partie.total, j.impacts);
  const couts = ajouterCouts(partie.couts, j.couts);
  const jour = partie.jour + 1;
  const decisionsPassees = Array.from({ length: jour }, (_, i) => (i === partie.jour ? partie.decisions : partie.decisionsPassees[i] ?? null));
  const fin: Fin | null =
    total.eauL >= pack.reglages.reserveEauPiscines * LITRES_PAR_PISCINE ? 'eau'
      : totalCout(couts) >= pack.reglages.budgetEuro ? 'budget'
        : joursInsatisfaits >= 7 ? 'clients'
          : jour >= pack.reglages.joursParMois * pack.reglages.moisParPartie ? 'terminee'
            : null;
  return {
    ...partie,
    jour,
    satisfaction,
    joursInsatisfaits,
    recettesDollar: partie.recettesDollar + j.recettesDollar,
    couts,
    coutsSobres: ajouterCouts(partie.coutsSobres, j.coutsSobres),
    total,
    totalSobre: ajouter(partie.totalSobre, j.impactsSobres),
    mois: {
      impacts: ajouter(partie.mois.impacts, j.impacts),
      impactsSobres: ajouter(partie.mois.impactsSobres, j.impactsSobres),
      recettesDollar: partie.mois.recettesDollar + j.recettesDollar,
      couts: ajouterCouts(partie.mois.couts, j.couts),
      coutsSobres: ajouterCouts(partie.mois.coutsSobres, j.coutsSobres),
      servies: partie.mois.servies + j.servies,
      parUsage: ajouterUsages(partie.mois.parUsage, j.parUsage),
      jours: [...partie.mois.jours, { jour: j.jour, servies: j.servies, refusees: j.refusees, impacts: j.impacts, couts: j.couts }],
    },
    derniereJournee: j,
    decisionsPassees,
    fin,
  };
}

export const finDeMois = (pack: Pack, partie: Partie) => partie.jour > 0 && partie.jour % pack.reglages.joursParMois === 0;

export const nouveauMois = (partie: Partie): Partie => ({
  ...partie,
  mois: AUCUN_MOIS,
});

/** Change une décision. */
export const decider = (_pack: Pack, partie: Partie, changement: Partial<Decisions>): Partie =>
  ({ ...partie, decisions: { ...partie.decisions, ...changement } });
