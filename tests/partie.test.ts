import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { appliquerConfiguration, construirePack, type ConfigurationPartie, type ReglagesJson } from '../src/donnees/pack-jeu.js';
import type { DonneesPropres } from '../src/donnees/lignes.js';
import { verifierPack } from '../src/jeu/pack.js';
import { avancer, decider, nouvellePartie } from '../src/jeu/simulation.js';

const lire = <T>(chemin: string) => JSON.parse(readFileSync(new URL(chemin, import.meta.url), 'utf-8')) as T;
const defaut = lire<ReglagesJson>('../data/jeu.json');
const table = <K extends keyof DonneesPropres>(t: K) => lire<DonneesPropres[K]>(`../data/propre/${t}.json`);
const donnees = {
  sources: table('sources'), constantes: table('constantes'), fournisseurs: table('fournisseurs'), modeles: table('modeles'),
  mix_electriques: table('mix_electriques'), prix_electricite: table('prix_electricite'), scenarios: table('scenarios'), equivalences: table('equivalences'),
};

const config: ConfigurationPartie = {
  pays: ['FRA', 'DEU'],
  modeles: {
    petit: { fournisseur: 'google', nom: 'gemma-4-26b-a4b-it' },
    moyen: { fournisseur: 'openai', nom: 'gpt-oss-120b', libelle: 'GPT OSS' },
    grand: { fournisseur: 'deepseek', nom: 'deepseek-v3.2' },
  },
  reglages: { moisParPartie: 2, budgetEuro: 40000 },
};

describe('partie préparée par un professeur', () => {
  it('applique les choix aux réglages par défaut', () => {
    const r = appliquerConfiguration(defaut, config, (z) => (z === 'DEU' ? 'Allemagne' : z));
    expect(r.pays).toEqual([{ zone: 'FRA', nom: 'France' }, { zone: 'DEU', nom: 'Allemagne' }]);
    expect(r.modeles.map((m) => m.libelle)).toEqual(['gemma-4-26b-a4b-it', 'GPT OSS', 'deepseek-v3.2']);
    expect(r.duree.moisParPartie).toBe(2);
    expect(r.budgetEuro).toBe(40000);
    expect(r.reserveEauPiscines).toBe(defaut.reserveEauPiscines);
  });

  it('refuse une configuration incohérente, avec un message clair', () => {
    expect(() => appliquerConfiguration(defaut, { ...config, pays: [] }, (z) => z)).toThrow(/de 1 à 6 pays/);
    expect(() => appliquerConfiguration(defaut, { ...config, reglages: { moisParPartie: 40 } }, (z) => z)).toThrow(/durée/);
    const usages = defaut.usages.map((u) => ({ ...u, part: 0.1 }));
    expect(() => appliquerConfiguration(defaut, { ...config, usages }, (z) => z)).toThrow(/100 %/);
  });

  it('le pack construit est valide et se joue jusqu’au bout', () => {
    const pack = verifierPack(JSON.parse(JSON.stringify(construirePack(donnees, appliquerConfiguration(defaut, config, (z) => z)))));
    expect(pack.pays.map((p) => p.zone)).toEqual(['FRA', 'DEU']);
    let p = decider(pack, nouvellePartie(pack, 'DEU'), { routage: Object.fromEntries(pack.usages.map((u) => [u.id, u.palierMinimum])) });
    while (!p.fin) p = avancer(pack, p);
    expect(p.jour).toBeLessThanOrEqual(2 * pack.reglages.joursParMois);
  });

  it('refuse un fichier qui n’est pas une partie Flopsy', () => {
    expect(() => verifierPack({ bonjour: 1 })).toThrow(/pas une partie Flopsy/);
    expect(() => verifierPack(null)).toThrow(/pas une partie Flopsy/);
  });
});
