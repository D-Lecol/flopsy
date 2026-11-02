/**
 * Les équivalences du calculateur EcoLogits (« autant que X km en voiture »), prises à la source :
 * - voiture thermique, avion Paris – New York, streaming : API Impact CO2 de l'ADEME ;
 * - consommation électrique de l'Irlande : Our World in Data ;
 * - les autres (course, piscine, goutte…) : data/hypotheses.json, avec leur référence.
 * Toutes passent par une quantité écrite avec son unité (« 0.17 kWh / km »), convertie dans l'unité de base.
 */
import type { Grandeur } from '../../calcul/equivalences.js';
import type { LigneEquivalence } from '../lignes.js';
import type { EquivalenceHypothese, Hypotheses } from './hypotheses.js';
import { derniere, lignesParZone } from './owid.js';

/** Unités connues : grandeur et facteur pour passer à l'unité de base (kWh, kgCO2eq, kgSbeq, L). */
const UNITES: Record<string, { grandeur: Grandeur; facteur: number }> = {
  kJ: { grandeur: 'energie', facteur: 1 / 3600 },
  Wh: { grandeur: 'energie', facteur: 1e-3 },
  kWh: { grandeur: 'energie', facteur: 1 },
  MWh: { grandeur: 'energie', facteur: 1e3 },
  GWh: { grandeur: 'energie', facteur: 1e6 },
  TWh: { grandeur: 'energie', facteur: 1e9 },
  gCO2eq: { grandeur: 'gwp', facteur: 1e-3 },
  kgCO2eq: { grandeur: 'gwp', facteur: 1 },
  tCO2eq: { grandeur: 'gwp', facteur: 1e3 },
  gSbeq: { grandeur: 'adpe', facteur: 1e-3 },
  kgSbeq: { grandeur: 'adpe', facteur: 1 },
  mL: { grandeur: 'eau', facteur: 1e-3 },
  L: { grandeur: 'eau', facteur: 1 },
};

/** « 0.17 kWh / km » → { valeur: 0.17, numerateur: 'kWh', denominateur: 'km' }. */
export function lireQuantite(texte: string) {
  const m = /^\s*([\d.eE+-]+)\s+(\S+)(?:\s*\/\s*(\S+))?\s*$/.exec(texte);
  if (!m) throw new Error(`quantité illisible : ${texte}`);
  return { valeur: Number(m[1]), numerateur: m[2]!, denominateur: m[3] ?? null };
}

export function versEquivalence(e: EquivalenceHypothese, sourceId: string): LigneEquivalence {
  const q = lireQuantite(e.quantite);
  const parImpact = q.denominateur ? UNITES[q.denominateur] : undefined; // ex. h / kgCO2eq
  const unite = parImpact ?? UNITES[q.numerateur];
  if (!unite) throw new Error(`unité inconnue pour ${e.cle} : ${e.quantite}`);
  return {
    cle: e.cle,
    libelle: e.libelle,
    valeur_origine: q.valeur,
    unite_origine: q.denominateur ? `${q.numerateur} / ${q.denominateur}` : q.numerateur,
    // « 15,6 h par kgCO2 » : on multiplie ; « 0,17 kWh par km » : on divise.
    valeur: parImpact ? q.valeur / unite.facteur : q.valeur * unite.facteur,
    grandeur: unite.grandeur,
    operation: parImpact ? 'multiplier' : 'diviser',
    unite_resultat: e.unite ?? (parImpact ? q.numerateur : (q.denominateur ?? 'unités')),
    commentaire: e.commentaire,
    reference_url: e.reference_url,
    a_grande_echelle: e.a_grande_echelle,
    source_id: sourceId,
  };
}

interface ImpactCo2 {
  transportParKm: { data: { id: number; name: string; value: number }[] };
  transportParisNewYork: { km: number; data: { id: number; name: string; value: number }[] };
  numerique: { data: { slug: string; name: string; ecv: number }[] };
}

const trouver = <T>(liste: T[], test: (x: T) => boolean, quoi: string): T => {
  const x = liste.find(test);
  if (!x) throw new Error(`Impact CO2 : ${quoi} introuvable`);
  return x;
};

export function equivalencesImpactCo2(json: string, h: Hypotheses): LigneEquivalence[] {
  const d = JSON.parse(json) as ImpactCo2;
  const voiture = trouver(d.transportParKm.data, (x) => x.name === 'Voiture thermique', 'voiture thermique');
  const avion = trouver(d.transportParisNewYork.data, (x) => /^avion/i.test(x.name), 'avion');
  const streaming = trouver(d.numerique.data, (x) => x.slug === 'streamingvideo', 'streaming vidéo');
  const passagers = h.parametres.passagersAvion.valeur;
  return [
    { cle: 'THERMIC_VEHICLE_GHG_EQ', libelle: 'Voiture thermique', quantite: `${voiture.value} kgCO2eq / km`,
      commentaire: voiture.name, reference_url: 'https://impactco2.fr/outils/transport/voiturethermique', a_grande_echelle: false },
    { cle: 'AIRPLANE_PARIS_NYC_GWP_EQ', libelle: `Avions Paris – New York aller-retour (${passagers} passagers)`, unite: 'vols',
      quantite: `${avion.value * 2 * passagers} kgCO2eq`,
      commentaire: `${avion.name}, ${d.transportParisNewYork.km} km × 2 (aller-retour) × ${passagers} passagers`,
      reference_url: 'https://impactco2.fr/outils/transport', a_grande_echelle: true },
    { cle: 'STREAMING_GWP_EQ', libelle: 'Streaming vidéo', quantite: `${1 / streaming.ecv} h / kgCO2eq`,
      commentaire: `${streaming.name} : ${streaming.ecv} kgCO2eq par heure`,
      reference_url: 'https://impactco2.fr/outils/numerique/streamingvideo', a_grande_echelle: false },
  ].map((e) => versEquivalence(e, 'impactco2'));
}

export function equivalencesOwid(csv: string): LigneEquivalence[] {
  const irlande = derniere(lignesParZone(csv).get('IRL'), ['electricity_demand']);
  if (!irlande) throw new Error('Our World in Data : pas de demande d’électricité pour l’Irlande');
  return [versEquivalence({
    cle: 'YEARLY_IRELAND_ELECTRICITY_CONSUMPTION', libelle: 'Consommation électrique annuelle de l’Irlande', unite: 'Irlandes',
    quantite: `${irlande.electricity_demand} TWh`, commentaire: `Demande d’électricité de l’Irlande en ${irlande.year}`,
    reference_url: 'https://ourworldindata.org/grapher/electricity-demand', a_grande_echelle: true,
  }, 'owid_energie')];
}

export const equivalencesHypotheses = (h: Hypotheses) => h.equivalences.map((e) => versEquivalence(e, 'hypotheses'));
