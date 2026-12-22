/**
 * Le moteur du jeu, règle par règle : les 4 fins de partie et leur ordre, la satisfaction qui réagit en
 * quelques jours, un datacenter plein, la demande qui grandit, la facture du mois, le fantôme « sobre ».
 * Et deux briques du calcul utilisées partout : l'eau d'une requête et les équivalences.
 */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { DetailCalcul } from '../src/calcul/types.js';
import { eauConsommeeL, eauProductionElectriciteL, eauSurPlaceL } from '../src/calcul/eau.js';
import { convertir, equivalence, siToutLeMondeLeFaisait, valeurDeLaGrandeur, type Equivalence } from '../src/calcul/equivalences.js';
import {
  avancer, decider, demandeDuJour, finDeMois, journeePassee, LITRES_PAR_PISCINE, nouveauMois, nouvellePartie, simulerJournee,
  totalCout, type Pack, type Palier, type Partie,
} from '../src/jeu/index.js';

const packStandard = JSON.parse(readFileSync(new URL('../interface/public/pack.json', import.meta.url), 'utf-8')) as Pack;
const ZONE = packStandard.pays[0]!.zone;

/** Le pack standard, avec quelques réglages changés. Par défaut : rien ne peut finir la partie avant l'heure. */
const avec = (reglages: Partial<Pack['reglages']> = {}): Pack => {
  const p = structuredClone(packStandard);
  p.reglages = { ...p.reglages, budgetEuro: 1e15, reserveEauPiscines: 1e9, satisfactionMinimale: 0, ...reglages };
  return p;
};
const toutA = (pack: Pack, palier: Palier, p: Partie) =>
  decider(pack, p, { routage: Object.fromEntries(pack.usages.map((u) => [u.id, palier])) });
const sobre = (pack: Pack, p: Partie) =>
  decider(pack, p, { routage: Object.fromEntries(pack.usages.map((u) => [u.id, u.palierMinimum])) });
const jours = (pack: Pack, p: Partie, n: number) => { for (let i = 0; i < n; i++) p = avancer(pack, p); return p; };

describe('fins de partie', () => {
  it('réserve d’eau vide → « eau », dès le premier jour si elle est minuscule', () => {
    const pack = avec({ reserveEauPiscines: 1e-9 });
    const p = avancer(pack, nouvellePartie(pack, ZONE));
    expect(p.fin).toBe('eau');
    expect(p.total.eauL).toBeGreaterThanOrEqual(pack.reglages.reserveEauPiscines * LITRES_PAR_PISCINE);
  });

  it('budget dépassé → « budget »', () => {
    const pack = avec({ budgetEuro: 0.01 });
    expect(avancer(pack, nouvellePartie(pack, ZONE)).fin).toBe('budget');
  });

  it('le budget compte l’électricité ET l’usure des GPU', () => {
    const pack = avec();
    const j = simulerJournee(pack, nouvellePartie(pack, ZONE));
    expect(j.couts.materielEuro).toBeGreaterThan(0);
    // Assez pour l'électricité du premier jour, pas pour l'électricité + l'usure : la partie s'arrête.
    const juste = avec({ budgetEuro: j.couts.electriciteEuro + j.couts.materielEuro / 2 });
    expect(avancer(juste, nouvellePartie(juste, ZONE)).fin).toBe('budget');
    const assez = avec({ budgetEuro: (j.couts.electriciteEuro + j.couts.materielEuro) * 1.01 });
    expect(avancer(assez, nouvellePartie(assez, ZONE)).fin).toBeNull();
  });

  it('budget dépassé le jour où les clients partent : le budget est annoncé d’abord', () => {
    const pack = avec({ budgetEuro: 0.01, satisfactionMinimale: 1 });
    const p = avancer(pack, { ...toutA(pack, 'petit', nouvellePartie(pack, ZONE)), joursInsatisfaits: 6 });
    expect(p.fin).toBe('budget');
  });

  it('clients partis le dernier jour de la partie : « clients », pas « terminee »', () => {
    const pack = avec({ satisfactionMinimale: 1, joursParMois: 7, moisParPartie: 1 });
    expect(jours(pack, toutA(pack, 'petit', nouvellePartie(pack, ZONE)), 7)).toMatchObject({ jour: 7, fin: 'clients' });
  });

  it('satisfaction pile au minimum : le jour ne compte pas comme décevant', () => {
    const essai = avec();
    const depart = toutA(essai, 'petit', nouvellePartie(essai, ZONE));
    const s = avancer(essai, depart).satisfaction;
    expect(s).toBeLessThan(1);
    const pack = avec({ satisfactionMinimale: s });
    expect(avancer(pack, { ...depart, joursInsatisfaits: 3 }).joursInsatisfaits).toBe(0);
    const unPeuPlus = avec({ satisfactionMinimale: s + 1e-9 });
    expect(avancer(unPeuPlus, { ...depart, joursInsatisfaits: 3 }).joursInsatisfaits).toBe(4);
  });

  it('eau et budget épuisés le même jour : l’eau est annoncée d’abord', () => {
    const pack = avec({ budgetEuro: 0.01, reserveEauPiscines: 1e-9 });
    expect(avancer(pack, nouvellePartie(pack, ZONE)).fin).toBe('eau');
  });

  it('clients déçus 7 jours de suite → « clients », pas avant', () => {
    const pack = avec({ satisfactionMinimale: 1 });
    // Tout à la petite IA : les rapports et le code sont mal servis, la satisfaction passe sous 100 %.
    let p = toutA(pack, 'petit', nouvellePartie(pack, ZONE));
    p = jours(pack, p, 6);
    expect(p.joursInsatisfaits).toBe(6);
    expect(p.fin).toBeNull();
    p = avancer(pack, p);
    expect(p.fin).toBe('clients');
    expect(p.jour).toBe(7);
  });

  it('un jour satisfaisant remet le compteur des jours déçus à zéro', () => {
    const pack = avec({ satisfactionMinimale: 0.5 });
    const p = avancer(pack, { ...sobre(pack, nouvellePartie(pack, ZONE)), joursInsatisfaits: 5 });
    expect(p.joursInsatisfaits).toBe(0);
  });

  it('la durée prévue atteinte → « terminee », au dernier jour exactement', () => {
    const pack = avec({ joursParMois: 3, moisParPartie: 2 });
    const p = jours(pack, nouvellePartie(pack, ZONE), 5);
    expect(p.fin).toBeNull();
    expect(avancer(pack, p)).toMatchObject({ fin: 'terminee', jour: 6 });
  });

  it('une partie finie ne bouge plus', () => {
    const pack = avec({ budgetEuro: 0.01 });
    const finie = avancer(pack, nouvellePartie(pack, ZONE));
    expect(avancer(pack, finie)).toBe(finie);
  });

  it('avancer ne modifie pas la partie d’avant (on peut revenir en arrière)', () => {
    const pack = avec();
    const avant = nouvellePartie(pack, ZONE);
    const copie = structuredClone(avant);
    avancer(pack, avant);
    expect(avant).toEqual(copie);
  });
});

describe('satisfaction des clients', () => {
  it('réagit en quelques jours : 70 % de la veille + 30 % de la qualité du jour', () => {
    const pack = avec();
    const depart = { ...toutA(pack, 'petit', nouvellePartie(pack, ZONE)), satisfaction: 0.5 };
    const p = avancer(pack, depart);
    expect(p.satisfaction).toBeCloseTo(0.5 * 0.7 + p.derniereJournee!.qualite * 0.3, 12);
  });

  it('bien servis par l’IA suffisante : qualité 100 %, satisfaction qui reste à 100 %', () => {
    const pack = avec();
    const p = jours(pack, sobre(pack, nouvellePartie(pack, ZONE)), 3);
    expect(p.derniereJournee!.qualite).toBeCloseTo(1, 9);
    expect(p.satisfaction).toBeCloseTo(1, 9);
  });

  it('trop petite IA : la qualité baisse d’autant que la part des questions difficiles', () => {
    // Beaucoup de racks : aucune question refusée faute de place, seule la taille de l'IA compte.
    const pack = avec({ emplacementsDeRacks: 50 });
    const j = simulerJournee(pack, toutA(pack, 'petit', nouvellePartie(pack, ZONE)));
    const faciles = pack.usages.filter((u) => u.palierMinimum === 'petit').reduce((s, u) => s + u.part, 0);
    expect(j.qualite).toBeCloseTo(faciles, 6);
  });
});

describe('datacenter plein', () => {
  let j: ReturnType<typeof simulerJournee>;
  beforeAll(() => {
    const pleine = avec({ emplacementsDeRacks: 1, requetesParJourAuDepart: 10_000_000 });
    j = simulerJournee(pleine, nouvellePartie(pleine, ZONE));
  });

  it('occupation au-dessus de 100 % : des questions restent sans réponse', () => {
    expect(j.occupation).toBeGreaterThan(1);
    expect(j.servies).toBeLessThan(j.demande);
    expect(j.refusees).toBeGreaterThan(0);
  });

  it('rien ne se perd : servies + refusées = demande', () => {
    expect(j.servies + j.refusees).toBeCloseTo(j.demande, 6);
  });

  it('une question sans réponse ne compte pas comme bien servie', () => {
    expect(j.qualite).toBeLessThanOrEqual(j.servies / j.demande + 1e-12);
  });

  it('avec assez de place, toutes les questions ont une réponse', () => {
    const pack = avec();
    const ok = simulerJournee(pack, nouvellePartie(pack, ZONE));
    expect(ok.occupation).toBeLessThanOrEqual(1);
    expect(ok.servies).toBeCloseTo(ok.demande, 6);
  });
});

describe('demande, factures et fantôme « sobre »', () => {
  it('la demande grandit chaque jour du pourcentage prévu', () => {
    const pack = avec({ requetesParJourAuDepart: 1000, croissanceParJour: 0.1 });
    expect([0, 1, 2].map((j) => demandeDuJour(pack, j))).toEqual([1000, 1100, 1210]);
  });

  it('le détail du mois (par type de question et par jour) retombe sur le total', () => {
    const pack = avec(), p = jours(pack, nouvellePartie(pack, ZONE), 4);
    const { mois } = p, usages = Object.values(mois.parUsage), somme = (v: number[]) => v.reduce((a, b) => a + b, 0);
    expect(mois.jours.map((j) => j.jour)).toEqual([0, 1, 2, 3]);
    for (const [detail, total] of [[usages.map((u) => u.questions), mois.servies], [mois.jours.map((j) => j.servies), mois.servies], [usages.map((u) => u.impacts.eauL), mois.impacts.eauL], [mois.jours.map((j) => j.impacts.eauL), mois.impacts.eauL],
      [usages.map((u) => totalCout(u.couts)), totalCout(mois.couts)], [mois.jours.map((j) => totalCout(j.couts)), totalCout(mois.couts)], [usages.map((u) => somme(Object.values(u.parPalier))), mois.servies]] as const) expect(somme([...detail]) / total).toBeCloseTo(1, 9);
    expect(nouveauMois(p).mois).toMatchObject({ parUsage: {}, jours: [], servies: 0 });
  });

  it('un jour passé se refait à l’identique, avec les réglages de ce jour-là', () => {
    const pack = avec(), avant = jours(pack, nouvellePartie(pack, ZONE), 2);
    const apres = nouveauMois(jours(pack, decider(pack, sobre(pack, avant), { refroidissement: 'sec' }), 2));
    const vus = [0, 1, 2, 3].map((j) => journeePassee(pack, apres, j)!);
    expect(vus[1]).toEqual(avant.derniereJournee);
    expect(vus[3]).toEqual(apres.derniereJournee);
    expect(vus.reduce((s, j) => s + j.impacts.eauL, 0) / apres.total.eauL).toBeCloseTo(1, 9);
    expect(journeePassee(pack, apres, 4)).toBeNull(); // pas encore joué
  });

  it('la facture du mois repart de zéro, le total de la partie continue', () => {
    const pack = avec({ joursParMois: 2 });
    let p = jours(pack, nouvellePartie(pack, ZONE), 2);
    expect(finDeMois(pack, p)).toBe(true);
    const totalAvant = p.total.eauL;
    p = nouveauMois(p);
    expect(p.mois.impacts.eauL).toBe(0);
    expect(p.total.eauL).toBe(totalAvant);
    expect(finDeMois(pack, avancer(pack, p))).toBe(false);
  });

  it('le mois cumule les journées', () => {
    const pack = avec();
    const p = jours(pack, nouvellePartie(pack, ZONE), 3);
    expect(p.mois.impacts.energieKwh).toBeCloseTo(p.total.energieKwh, 9);
  });

  it('le fantôme « sobre » ne consomme jamais plus, et autant quand on joue sobre', () => {
    const pack = avec();
    const gros = jours(pack, nouvellePartie(pack, ZONE), 3);
    expect(gros.totalSobre.energieKwh).toBeLessThan(gros.total.energieKwh);
    const juste = jours(pack, sobre(pack, nouvellePartie(pack, ZONE)), 3);
    expect(juste.totalSobre.energieKwh).toBeCloseTo(juste.total.energieKwh, 9);
  });
});

describe('eau d’une requête (méthode de Li et al., reprise par EcoLogits)', () => {
  it('sur place (WUE du site) + pour produire l’électricité (PUE × WUE du mix)', () => {
    expect(eauSurPlaceL(2, 0.5)).toBe(1);
    expect(eauProductionElectriciteL(2, 1.2, 3)).toBeCloseTo(7.2, 12);
    expect(eauConsommeeL(2, 0.5, 1.2, 3)).toBeCloseTo(8.2, 12);
  });

  it('sans électricité, pas d’eau ; refroidissement à air (WUE 0) : seulement l’eau des centrales', () => {
    expect(eauConsommeeL(0, 0.5, 1.2, 3)).toBe(0);
    expect(eauConsommeeL(1, 0, 1.5, 2)).toBe(3);
  });
});

describe('équivalences', () => {
  const detail = { energieKwh: 2, eauL: 0.5, total: { gwp: 0.3, adpe: 1e-6 } } as unknown as DetailCalcul;
  const eq = (e: Partial<Equivalence>): Equivalence =>
    ({ cle: 'X', libelle: 'x', valeur: 10, grandeur: 'energie', operation: 'diviser', uniteResultat: 'u', aGrandeEchelle: false, ...e });

  it('chaque grandeur lit le bon chiffre du calcul', () => {
    expect(['energie', 'eau', 'gwp', 'adpe'].map((g) => valeurDeLaGrandeur(detail, g as Equivalence['grandeur']))).toEqual([2, 0.5, 0.3, 1e-6]);
  });

  it('diviser (« 1 pinte = 0,5 L ») ou multiplier (« 1 kWh = 6 km ») selon l’équivalence', () => {
    expect(convertir(2, eq({ operation: 'diviser', valeur: 0.5 }))).toBe(4);
    expect(convertir(2, eq({ operation: 'multiplier', valeur: 6 }))).toBe(12);
  });

  it('à grande échelle : multipliée par les personnes et les jours, sinon telle quelle', () => {
    const echelle = { personnes: 1000, jours: 365 };
    expect(siToutLeMondeLeFaisait(2, echelle)).toBe(730_000);
    expect(equivalence(detail, eq({ aGrandeEchelle: true }), echelle).valeur).toBeCloseTo(73_000, 6);
    expect(equivalence(detail, eq({ aGrandeEchelle: false }), echelle).valeur).toBe(0.2);
  });
});
