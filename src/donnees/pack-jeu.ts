/**
 * Construit le pack de données du jeu (voir src/jeu/pack.ts) à partir des données propres
 * et des réglages de game design (data/jeu.json). Aucune valeur d'impact n'est écrite ici :
 * elles viennent toutes des tables sourcées, avec leur provenance.
 */
import { versConstantes, versEquivalence, versMix, versModele } from '../db/conversions.js';
import type { Pack, Palier, Refroidissement, UsageDuJeu } from '../jeu/pack.js';
import { provenanceDesEquivalences, provenanceDuCalcul, type ValeurSourcee } from '../services/provenance.js';
import type { DonneesPropres } from './lignes.js';

export interface ReglagesJson {
  duree: { secondesReellesParJour: number; joursParMois: number; moisParPartie: number };
  demande: { requetesParJourAuDepart: number; croissanceParJour: number };
  usages: { id: string; part: number; palierMinimum: Palier; attenteMaxS: number }[];
  modeles: { palier: Palier; fournisseur: string; nom: string; libelle: string }[];
  pays: { zone: string; nom: string }[];
  refroidissements: { id: string; nom: string; fournisseur: string; description: string }[];
  batchs: number[];
  emplacementsDeRacks: number;
  serveursParRack: number;
  reserveEauPiscines: number;
  satisfactionMinimale: number;
}

/** Les prix de vente par token d'OpenRouter, lus dans la réponse brute de l'API. */
export type PrixOpenRouter = Record<string, number>;

export function lirePrixOpenRouter(json: string): PrixOpenRouter {
  const { data } = JSON.parse(json) as { data: { id: string; pricing?: { completion?: string } }[] };
  return Object.fromEntries(data.flatMap((m) => (m.pricing?.completion ? [[m.id, Number(m.pricing.completion)]] : [])));
}

const exiger = <T>(v: T | undefined, quoi: string): T => {
  if (v === undefined) throw new Error(`pack du jeu : ${quoi} introuvable dans les données`);
  return v;
};

export function construirePack(d: DonneesPropres, r: ReglagesJson, prix: PrixOpenRouter): Pack {
  const references: Record<string, ValeurSourcee> = {};
  const constantes = versConstantes(d.constantes);
  const fournisseur = (id: string) => exiger(d.fournisseurs.find((f) => f.id === id), `fournisseur ${id}`);
  const mixDe = (zone: string) => exiger(d.mix_electriques.find((m) => m.zone === zone), `mix ${zone}`);
  const provenance = (ligneModele: (typeof d.modeles)[number], zone: string) =>
    provenanceDuCalcul({
      sources: d.sources, modele: ligneModele, fournisseur: fournisseur(ligneModele.fournisseur), mix: mixDe(zone),
      constantes: d.constantes, tokens: 0, scenario: null,
    });

  // Constantes : une seule fois, avec le premier modèle (elles ne dépendent pas du modèle).
  const premier = exiger(d.modeles.find((m) => m.fournisseur === r.modeles[0]!.fournisseur && m.nom === r.modeles[0]!.nom), 'premier modèle');
  const deBase = provenance(premier, r.pays[0]!.zone);
  for (const c of d.constantes) references[c.cle] = deBase[c.cle]!;

  const modeles = r.modeles.map((choix) => {
    const ligne = exiger(d.modeles.find((m) => m.fournisseur === choix.fournisseur && m.nom === choix.nom), `modèle ${choix.fournisseur}/${choix.nom}`);
    const p = provenance(ligne, r.pays[0]!.zone);
    for (const champ of ['paramsActifsMd', 'paramsTotalMd', 'tokensParSeconde', 'delaiPremierTokenS']) {
      references[`modele.${choix.palier}.${champ}`] = p[champ]!;
    }
    const prixParToken = exiger(prix[`${choix.fournisseur}/${choix.nom}`], `prix OpenRouter de ${choix.nom}`);
    references[`modele.${choix.palier}.prix`] = {
      libelle: `Prix de vente de ${choix.libelle}`, valeur: { bas: prixParToken * 1e6, haut: prixParToken * 1e6 }, unite: '$ par million de tokens',
      sources: p.tokensParSeconde!.sources, precision: 'Prix d’un million de tokens générés, catalogue OpenRouter.',
      liens: [{ texte: `openrouter.ai/${choix.fournisseur}/${choix.nom}`, url: `https://openrouter.ai/${choix.fournisseur}/${choix.nom}` }],
    };
    return { palier: choix.palier, libelle: choix.libelle, modele: versModele(ligne), prixParTokenDollar: prixParToken };
  });

  const pays = r.pays.map(({ zone, nom }) => {
    const p = provenance(premier, zone);
    for (const critere of ['gwp', 'adpe', 'pe', 'eau']) references[`pays.${zone}.mix.${critere}`] = p[`mix.${critere}`]!;
    return { zone, nom, mix: versMix(mixDe(zone)) };
  });

  const refroidissements: Refroidissement[] = r.refroidissements.map((choix) => {
    const f = fournisseur(choix.fournisseur);
    // La provenance du PUE/WUE vient du fournisseur dont on reprend la moyenne publiée.
    const p = provenanceDuCalcul({ sources: d.sources, modele: premier, fournisseur: f, mix: mixDe(r.pays[0]!.zone), constantes: d.constantes, tokens: 0, scenario: null });
    references[`refroidissement.${choix.id}.pue`] = { ...p.pue!, valeur: { bas: f.pue_haut, haut: f.pue_haut } };
    references[`refroidissement.${choix.id}.wue`] = { ...p.wue!, valeur: { bas: f.wue_haut, haut: f.wue_haut } };
    return { id: choix.id, nom: choix.nom, description: choix.description, pue: f.pue_haut, wueLParKwh: f.wue_haut };
  });

  const usages: UsageDuJeu[] = r.usages.map((u) => {
    const s = exiger(d.scenarios.find((x) => x.id === u.id), `usage ${u.id}`);
    references[`usage.${u.id}`] = {
      libelle: s.libelle, valeur: { bas: s.tokens, haut: s.tokens }, unite: 'tokens générés',
      sources: deBase.tokens!.sources.length ? deBase.tokens!.sources : [],
      precision: `Usage type du calculateur EcoLogits. Sa part de la demande (${Math.round(u.part * 100)} %) et le modèle minimum (${u.palierMinimum}) sont des choix de jeu.`,
      liens: [{ texte: 'calculator.ecologits.ai', url: 'https://calculator.ecologits.ai' }],
    };
    return { id: u.id, libelle: s.libelle, tokens: s.tokens, part: u.part, palierMinimum: u.palierMinimum, attenteMaxS: u.attenteMaxS };
  });

  for (const [cle, v] of Object.entries(provenanceDesEquivalences(d.equivalences, d.sources))) references[`eq.${cle}`] = v;
  const valeur = (cle: string) => exiger(d.constantes.find((c) => c.cle === cle), `constante ${cle}`).valeur;

  return {
    genereLe: new Date().toISOString(),
    constantes,
    modeles,
    pays,
    refroidissements,
    usages,
    equivalences: d.equivalences.map(versEquivalence),
    echelle: { personnes: valeur('echelle.personnes'), jours: valeur('echelle.jours') },
    reglages: {
      ...r.duree,
      ...r.demande,
      batchs: r.batchs,
      emplacementsDeRacks: r.emplacementsDeRacks,
      serveursParRack: r.serveursParRack,
      reserveEauPiscines: r.reserveEauPiscines,
      satisfactionMinimale: r.satisfactionMinimale,
    },
    references,
  };
}
