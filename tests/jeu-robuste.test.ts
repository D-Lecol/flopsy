/**
 * Le jeu ne doit ni planter ni mentir : fichier de partie mal formé, configuration du professeur incohérente,
 * pays aux données incomplètes, facture qui contredit ses propres chiffres.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { facture } from '../interface/src/ui/fenetres.js';
import type { DonneesPropres } from '../src/donnees/lignes.js';
import { appliquerConfiguration, construirePack, type ConfigurationPartie, type ReglagesJson } from '../src/donnees/pack-jeu.js';
import { verifierPack, type Pack } from '../src/jeu/pack.js';
import { nouvellePartie } from '../src/jeu/simulation.js';

const lire = <T>(chemin: string) => JSON.parse(readFileSync(new URL(chemin, import.meta.url), 'utf-8')) as T;
const packValide = () => lire<Pack>('../interface/public/pack.json');
const defaut = lire<ReglagesJson>('../data/jeu.json');
const table = <K extends keyof DonneesPropres>(t: K) => lire<DonneesPropres[K]>(`../data/propre/${t}.json`);

describe('fichier de partie (bouton « Avancé ») : vérifié en entier avant de jouer', () => {
  it('le pack standard passe', () => {
    expect(() => verifierPack(packValide())).not.toThrow();
  });

  const casses: [string, (p: Pack) => void, RegExp][] = [
    ['code pays piégé (attribut HTML)', (p) => { p.pays[0]!.zone = 'x" onfocus="alert(1)'; }, /pays/],
    ['id de refroidissement piégé', (p) => { p.refroidissements[0]!.id = '"><img src=x>'; }, /refroidissement/],
    ['id d’usage piégé', (p) => { p.usages[0]!.id = 'a b"'; }, /usage/],
    ['PUE sous 1', (p) => { p.refroidissements[0]!.pue = 0; }, /PUE/],
    ['mois de 0 jour', (p) => { p.reglages.joursParMois = 0; }, /joursParMois/],
    ['tailles de paquet absentes', (p) => { delete (p.reglages as Partial<Pack['reglages']>).batchs; }, /batchs/],
    ['racks à 0', (p) => { p.reglages.emplacementsDeRacks = 0; }, /emplacementsDeRacks/],
    ['parts des usages ≠ 100 %', (p) => { p.usages[0]!.part = 0; }, /100 %/],
    ['modèle minimum inconnu', (p) => { (p.usages[0] as { palierMinimum: string }).palierMinimum = 'énorme'; }, /palierMinimum/],
    ['prix de vente négatif', (p) => { p.modeles[0]!.prixParTokenDollar = -1; }, /prix/],
    ['vitesse nulle', (p) => { p.modeles[0]!.modele.tokensParSeconde = 0; }, /tokensParSeconde/],
    ['mix non numérique', (p) => { p.pays[0]!.mix.eauLParKwh = Number.NaN; }, /mix/],
    ['équivalence à 0', (p) => { p.equivalences[0]!.valeur = 0; }, /équivalence/],
    ['équivalence affichée par le jeu absente', (p) => { p.equivalences = p.equivalences.filter((e) => e.cle !== 'IPHONE'); }, /IPHONE/],
    ['grandeur d’équivalence inconnue', (p) => { (p.equivalences[0] as { grandeur: string }).grandeur = 'bonheur'; }, /grandeur/],
    ['source du taux dollar / euro absente', (p) => { delete p.references['prix.dollarsParEuro']; }, /prix\.dollarsParEuro/],
    ['source d’un pays absente', (p) => { delete p.references[`pays.${p.pays[0]!.zone}.mix.gwp`]; }, /mix\.gwp/],
    ['source d’un refroidissement absente', (p) => { delete p.references[`refroidissement.${p.refroidissements[0]!.id}.pue`]; }, /refroidissement/],
  ];
  it.each(casses)('refuse : %s', (_, casser, message) => {
    const p = packValide();
    casser(p);
    expect(() => verifierPack(p)).toThrow(message);
  });
});

describe('configuration du professeur : refusée clairement plutôt qu’une erreur 500', () => {
  const base: ConfigurationPartie = {
    pays: ['FRA'],
    modeles: {
      petit: { fournisseur: 'google', nom: 'gemma-4-26b-a4b-it' },
      moyen: { fournisseur: 'openai', nom: 'gpt-oss-120b' },
      grand: { fournisseur: 'deepseek', nom: 'deepseek-v3.2' },
    },
  };
  const appliquer = (c: unknown) => appliquerConfiguration(defaut, c as ConfigurationPartie, (z) => z);
  const usage = (u: Record<string, unknown>) => defaut.usages.map((x, i) => (i === 0 ? { ...x, ...u } : x));

  it('la configuration de base passe', () => {
    expect(() => appliquer(base)).not.toThrow();
  });

  it.each([
    ['aucun refroidissement', { ...base, refroidissements: [] }, /refroidissement/],
    ['refroidissement inconnu', { ...base, refroidissements: ['glacon'] }, /refroidissement/],
    ['part en texte', { ...base, usages: usage({ part: '0.5' }) }, /part/],
    ['part négative', { ...base, usages: usage({ part: -0.2 }) }, /part/],
    ['modèle minimum inconnu', { ...base, usages: usage({ palierMinimum: 'nimporte' }) }, /modèle minimum/],
    ['identifiant d’usage piégé', { ...base, usages: usage({ id: 'x" onclick="' }) }, /usage/],
    ['code pays piégé', { ...base, pays: ['FR"A'] }, /pays/],
    ['pays en double', { ...base, pays: ['FRA', 'FRA'] }, /pays/],
    ['nom de partie qui n’est pas un texte', { ...base, nom: 123 }, /nom/],
  ])('refuse : %s', (_, c, message) => {
    expect(() => appliquer(c)).toThrow(message);
  });
});

describe('pays aux données incomplètes', () => {
  const donnees = {
    sources: table('sources'), constantes: table('constantes'), fournisseurs: table('fournisseurs'), modeles: table('modeles'),
    mix_electriques: table('mix_electriques'), prix_electricite: table('prix_electricite'), scenarios: table('scenarios'), equivalences: table('equivalences'),
  };

  it('un pays qui emprunte des valeurs mondiales (ici la Serbie) ne peut pas être choisi', () => {
    const incomplet = donnees.mix_electriques.find((m) => m.valeurs_mondiales.length > 0 && donnees.prix_electricite.some((p) => p.zone === m.zone));
    expect(incomplet).toBeDefined();
    const reglages = { ...defaut, pays: [{ zone: incomplet!.zone, nom: incomplet!.zone }] };
    expect(() => construirePack(donnees, reglages)).toThrow(/données incomplètes/);
  });
});

describe('facture : la phrase suit les chiffres', () => {
  const avec = (recettesDollar: number, electriciteEuro: number) => {
    const pack = packValide();
    const p = nouvellePartie(pack, pack.pays[0]!.zone);
    return facture(pack, { ...p, jour: pack.reglages.joursParMois, mois: { ...p.mois, recettesDollar, couts: { electriciteEuro, materielEuro: 0 } } });
  };

  it('clients qui paient moins que le coût', () => {
    expect(avec(10, 1000)).toContain('moins que ce que coûte le datacenter');
  });

  it('clients qui paient plus que le coût : le jeu ne dit plus « moins »', () => {
    const html = avec(1_000_000, 10);
    expect(html).not.toContain('moins que ce que coûte');
    expect(html).toContain('plus que ce que coûte le datacenter');
  });
});
