/**
 * La partie en cours, gardée dans le téléphone (ou l'ordinateur) pour la retrouver en rouvrant le jeu,
 * et pour ne rien perdre pendant une mise à jour.
 *
 * Ici, seulement la mise en texte et la vérification (sans DOM, donc testables) ; main.ts l'écrit dans localStorage.
 * Une sauvegarde qui ne correspond plus aux données du jeu (pays, usage ou refroidissement disparus après une mise à
 * jour des données) est ignorée : mieux vaut recommencer une partie que planter.
 */
import { verifierPack, type Pack } from '../../../src/jeu/pack.js';
import { finDeMois, type Impacts, type Partie } from '../../../src/jeu/simulation.js';

export const CLE_SAUVEGARDE = 'flopsy.partie';

export interface Reprise {
  /** Le pack de la partie : celui du professeur s'il y en avait un, sinon le pack standard. */
  pack: Pack;
  /** Vrai si la partie venait d'un fichier de professeur. */
  deProf: boolean;
  partie: Partie;
  historique: Impacts[];
  /** La part écoulée du jour en cours (0 à 1). */
  fraction: number;
  dejaDit: string[];
  indexVitesse: number;
  enregistreeLe: string;
}

interface Sauvegarde extends Omit<Reprise, 'pack' | 'deProf'> {
  v: 1;
  /** Le pack du professeur, ou null pour le pack standard (inutile de le recopier). */
  packProf: unknown;
}

export function versTexte(r: Omit<Reprise, 'enregistreeLe'>, maintenant = new Date()): string {
  const s: Sauvegarde = {
    v: 1,
    packProf: r.deProf ? r.pack : null,
    partie: r.partie,
    historique: r.historique,
    fraction: r.fraction,
    dejaDit: r.dejaDit,
    indexVitesse: r.indexVitesse,
    enregistreeLe: maintenant.toISOString(),
  };
  return JSON.stringify(s);
}

/** Relit une sauvegarde ; null si elle est absente, abîmée, terminée ou plus jouable avec ces données. */
export function depuisTexte(texte: string | null, packStandard: Pack): Reprise | null {
  if (!texte) return null;
  try {
    const s = JSON.parse(texte) as Sauvegarde;
    if (s?.v !== 1 || !s.partie || s.partie.fin) return null;
    const pack = s.packProf ? verifierPack(s.packProf) : packStandard;
    const p = s.partie;
    const jouable =
      pack.pays.some((x) => x.zone === p.zone) &&
      pack.refroidissements.some((x) => x.id === p.decisions?.refroidissement) &&
      pack.usages.every((u) => p.decisions.routage[u.id] !== undefined) &&
      Number.isInteger(p.jour) && p.jour >= 0 && p.jour < pack.reglages.joursParMois * pack.reglages.moisParPartie;
    if (!jouable) return null;
    return {
      pack,
      deProf: Boolean(s.packProf),
      // Une partie gardée avant la facture détaillée (0.4 et avant) n'a pas le détail de son mois, ni (0.5 et avant) les
      // réglages de ses jours passés : ils commencent maintenant.
      partie: { ...p, mois: { ...p.mois, parUsage: p.mois.parUsage ?? {}, jours: p.mois.jours ?? [] }, decisionsPassees: Array.isArray(p.decisionsPassees) ? p.decisionsPassees : [] },
      historique: Array.isArray(s.historique) ? s.historique : [],
      fraction: Math.min(0.99, Math.max(0, Number(s.fraction) || 0)),
      dejaDit: Array.isArray(s.dejaDit) ? s.dejaDit : [],
      indexVitesse: Number.isInteger(s.indexVitesse) ? s.indexVitesse : 1,
      enregistreeLe: String(s.enregistreeLe),
    };
  } catch {
    return null;
  }
}

/** La facture de fin de mois était ouverte (pas encore réglée) : on la remontre en reprenant. */
export const factureEnAttente = (pack: Pack, p: Partie) => finDeMois(pack, p) && p.mois.servies > 0;

/** Où en est la partie, en clair : mois 2, jour 14. */
export function ouEnEst(pack: Pack, p: Partie): { mois: number; jour: number } {
  const n = pack.reglages.joursParMois;
  // Facture pas encore réglée : on est encore au dernier jour du mois d'avant.
  if (factureEnAttente(pack, p)) return { mois: p.jour / n, jour: n };
  return { mois: Math.floor(p.jour / n) + 1, jour: (p.jour % n) + 1 };
}
