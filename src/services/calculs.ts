/**
 * Les calculs proposés à l'utilisateur, utilisés à la fois par l'API et par la ligne de commande.
 * Ici on va chercher les données dans la base, puis on appelle le moteur (src/calcul/).
 */
import { equivalencesDuCalcul, type ResultatEquivalence } from '../calcul/equivalences.js';
import { appliquer } from '../calcul/fourchette.js';
import { calculerModele, calculerRequete } from '../calcul/requete.js';
import type { DetailCalcul, Fourchette, MixElectrique } from '../calcul/types.js';
import type { Base } from '../db/client.js';
import {
  lireConstantes,
  lireEchelle,
  lireLigneFournisseur,
  lireLigneMix,
  lireLigneModele,
  lireMix,
  lireScenario,
  listerConstantes,
  listerEquivalences,
  listerFournisseurs,
  listerLignesEquivalences,
  listerMix,
  listerModeles,
  listerSources,
} from '../db/depots.js';
import { versConstantes, versDatacenter, versMix, versModele } from '../db/conversions.js';
import { provenanceDesEquivalences, provenanceDuCalcul } from './provenance.js';

/** Erreur « introuvable » : l'API la transforme en réponse 404. */
export class Introuvable extends Error {}

/** Erreur de saisie : l'API la transforme en réponse 400. */
export class SaisieInvalide extends Error {}

/** Renvoie la valeur, ou lève Introuvable avec le message donné. */
export function exiger<T>(valeur: T | null | undefined, message: string): T {
  if (valeur == null) throw new Introuvable(message);
  return valeur;
}

/** Nombre de tokens : donné directement, ou pris dans un usage type (scénario). */
export async function resoudreTokens(db: Base, tokens?: number, scenario?: string): Promise<number> {
  if (tokens !== undefined) {
    if (!Number.isFinite(tokens) || tokens <= 0) throw new SaisieInvalide('tokens doit être un nombre positif');
    return tokens;
  }
  if (scenario) return exiger(await lireScenario(db, scenario), `usage inconnu : ${scenario}`).tokens;
  throw new SaisieInvalide('donner tokens ou scenario');
}

const lireMixExige = async (db: Base, zone: string): Promise<MixElectrique> =>
  exiger(await lireMix(db, zone), `pays inconnu : ${zone}`);

/** Ajoute les équivalences à chaque borne d'un calcul. */
async function avecEquivalences(db: Base, detail: Fourchette<DetailCalcul>) {
  const [liste, echelle] = await Promise.all([listerEquivalences(db), lireEchelle(db)]);
  return {
    detail,
    equivalences: appliquer(detail, (d) => equivalencesDuCalcul(d, liste, echelle)) as Fourchette<ResultatEquivalence[]>,
    echelle,
  };
}

export interface DemandeCalculModele {
  fournisseur: string;
  modele: string;
  tokens?: number;
  scenario?: string;
  /** Pays du datacenter (code ISO à 3 lettres). Par défaut, celui du fournisseur. */
  zone?: string;
}

/**
 * Impacts d'une requête à un modèle connu, en fourchette, avec la provenance de chaque valeur d'entrée
 * (source, précision, liens) pour l'affichage détaillé.
 */
export async function calculerPourModele(db: Base, d: DemandeCalculModele) {
  const ligneModele = exiger(await lireLigneModele(db, d.fournisseur, d.modele), `modèle inconnu : ${d.fournisseur}/${d.modele}`);
  const fournisseur = exiger(await lireLigneFournisseur(db, d.fournisseur), `fournisseur inconnu : ${d.fournisseur}`);
  const zone = d.zone ?? fournisseur.pays;
  const [lignesConstantes, ligneMix, tokens, scenario, sources, lignesEquivalences] = await Promise.all([
    listerConstantes(db),
    lireLigneMix(db, zone),
    resoudreTokens(db, d.tokens, d.scenario),
    d.tokens === undefined && d.scenario ? lireScenario(db, d.scenario) : null,
    listerSources(db),
    listerLignesEquivalences(db),
  ]);
  const mix = exiger(ligneMix, `pays inconnu : ${zone}`);
  const modele = versModele(ligneModele);
  const datacenter = versDatacenter(fournisseur);
  const provenance = provenanceDuCalcul({ sources, modele: ligneModele, fournisseur, mix, constantes: lignesConstantes, tokens, scenario });
  return {
    entrees: { modele, datacenter, zone: mix.zone, tokens },
    ...(await avecEquivalences(db, calculerModele(versConstantes(lignesConstantes), modele, datacenter, versMix(mix), tokens))),
    provenance,
    provenanceEquivalences: provenanceDesEquivalences(lignesEquivalences, sources),
  };
}

export interface DemandeCalculLibre {
  paramsActifsMd: number;
  paramsTotalMd?: number;
  tokens: number;
  pue: number;
  wueLParKwh: number;
  zone: string;
  tokensParSeconde?: number;
  delaiPremierTokenS?: number;
}

/** Impacts d'une requête avec ses propres hypothèses (modèle imaginaire, datacenter du jeu…). */
export async function calculerLibre(db: Base, d: DemandeCalculLibre) {
  const [constantes, mix] = await Promise.all([lireConstantes(db), lireMixExige(db, d.zone)]);
  const detail = calculerRequete(
    constantes,
    {
      paramsActifsMd: d.paramsActifsMd,
      paramsTotalMd: d.paramsTotalMd ?? d.paramsActifsMd,
      tokens: d.tokens,
      tokensParSeconde: d.tokensParSeconde ?? null,
      delaiPremierTokenS: d.delaiPremierTokenS ?? null,
    },
    { pue: d.pue, wueLParKwh: d.wueLParKwh },
    mix,
  );
  return { entrees: d, ...(await avecEquivalences(db, { bas: detail, haut: detail })) };
}

export interface DemandeClassement {
  tokens?: number;
  scenario?: string;
  zone?: string;
  fournisseur?: string;
  limite?: number;
}

/** Tous les modèles classés du plus sobre au plus gourmand (énergie haute) pour une même requête. */
export async function classerModeles(db: Base, d: DemandeClassement) {
  const [constantes, tokens, lignes, fournisseurs, mixes] = await Promise.all([
    lireConstantes(db),
    resoudreTokens(db, d.tokens, d.scenario),
    listerModeles(db, { fournisseur: d.fournisseur }),
    listerFournisseurs(db),
    listerMix(db),
  ]);
  // On charge tout une fois, puis on calcule en mémoire.
  const datacenters = new Map(fournisseurs.map((f) => [f.id, versDatacenter(f)]));
  const mixParZone = new Map(mixes.map((m) => [m.zone, versMix(m)]));
  const resultats = lignes.map((ligne) => {
    const datacenter = exiger(datacenters.get(ligne.fournisseur), `fournisseur inconnu : ${ligne.fournisseur}`);
    const zone = (d.zone ?? datacenter.pays).toUpperCase();
    const mix = exiger(mixParZone.get(zone), `pays inconnu : ${zone}`);
    const r = calculerModele(constantes, versModele(ligne), datacenter, mix, tokens);
    return {
      fournisseur: ligne.fournisseur,
      modele: ligne.nom,
      architecturePubliee: ligne.architecture_publiee,
      energieWh: appliquer(r, (x) => x.energieKwh * 1000),
      gco2: appliquer(r, (x) => x.total.gwp * 1000),
      eauMl: appliquer(r, (x) => x.eauL * 1000),
    };
  });
  resultats.sort((a, b) => a.energieWh.haut - b.energieWh.haut);
  return { tokens, modeles: resultats.slice(0, d.limite ?? resultats.length) };
}
