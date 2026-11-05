/**
 * Le mode professeur côté API (/jeu/options, /jeu/pack, /jeu/simulation), sans PostgreSQL :
 * la lecture de la base est remplacée par les fichiers de data/propre/, ceux-là mêmes que `bun run donnees` y charge.
 */
import { readFileSync } from 'node:fs';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { DonneesPropres } from '../src/donnees/lignes.js';
import { verifierPack } from '../src/jeu/pack.js';

const table = <K extends keyof DonneesPropres>(t: K) =>
  JSON.parse(readFileSync(new URL(`../data/propre/${t}.json`, import.meta.url), 'utf-8')) as DonneesPropres[K];
const donnees = {
  sources: table('sources'), constantes: table('constantes'), fournisseurs: table('fournisseurs'), modeles: table('modeles'),
  mix_electriques: table('mix_electriques'), prix_electricite: table('prix_electricite'), scenarios: table('scenarios'), equivalences: table('equivalences'),
};

vi.mock('../src/db/depots.js', async (original) => ({
  ...(await original<typeof import('../src/db/depots.js')>()),
  lireDonneesDuPack: async () => donnees,
  nomsDesPays: async () => new Map<string, string>(),
}));

const { creerApp } = await import('../src/api/app.js');
const defaut = JSON.parse(readFileSync(new URL('../data/jeu.json', import.meta.url), 'utf-8')) as { modeles: { palier: string; fournisseur: string; nom: string }[] };
const modeles = Object.fromEntries(defaut.modeles.map((m) => [m.palier, { fournisseur: m.fournisseur, nom: m.nom }]));
const partie = { pays: ['FRA', 'SWE'], modeles };

const app = creerApp({} as pg.Pool);
beforeAll(() => app.ready());
afterAll(() => app.close());
const poster = (url: string, corps: unknown) => app.inject({ method: 'POST', url, payload: corps as object });

describe('/jeu/options : ce que le professeur peut choisir', () => {
  it('seulement des pays aux données complètes, avec un prix de l’électricité', async () => {
    const r = await app.inject({ method: 'GET', url: '/jeu/options' });
    expect(r.statusCode).toBe(200);
    const { pays } = r.json() as { pays: { zone: string; prixEuroParKwh: number }[] };
    const incomplets = new Set(donnees.mix_electriques.filter((m) => m.valeurs_mondiales.length > 0).map((m) => m.zone));
    expect(pays.length).toBeGreaterThan(5);
    expect(pays.filter((p) => incomplets.has(p.zone))).toEqual([]);
    expect(pays.every((p) => p.prixEuroParKwh > 0)).toBe(true);
  });

  it('seulement des modèles avec un prix publié, du plus petit au plus grand', async () => {
    const { modeles: liste } = (await app.inject({ method: 'GET', url: '/jeu/options' })).json() as { modeles: { actifsMd: number; prixDollarParMillion: number }[] };
    expect(liste.every((m) => m.prixDollarParMillion > 0)).toBe(true);
    expect(liste.map((m) => m.actifsMd)).toEqual([...liste.map((m) => m.actifsMd)].sort((a, b) => a - b));
  });
});

describe('/jeu/pack : le fichier de partie', () => {
  it('un fichier jouable, aux pays choisis, avec un nom de fichier sans caractère spécial', async () => {
    const r = await poster('/jeu/pack', { ...partie, nom: 'Ma classe ! 3e B' });
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-disposition']).toBe('attachment; filename="flopsy-ma-classe-3e-b.json"');
    const pack = verifierPack(r.json());
    expect(pack.pays.map((p) => p.zone)).toEqual(['FRA', 'SWE']);
    expect(pack.nom).toBe('Ma classe ! 3e B');
  });

  it('sans nom : « flopsy-partie.json »', async () => {
    expect((await poster('/jeu/pack', partie)).headers['content-disposition']).toContain('flopsy-partie.json');
  });

  it('modèle inconnu → 400 avec un message clair', async () => {
    const r = await poster('/jeu/pack', { ...partie, modeles: { ...modeles, grand: { fournisseur: 'personne', nom: 'inexistant' } } });
    expect(r.statusCode).toBe(400);
    expect(r.json().erreur).toMatch(/inexistant/);
  });

  it('pays aux données incomplètes → 400', async () => {
    const incomplet = donnees.mix_electriques.find((m) => m.valeurs_mondiales.length > 0 && donnees.prix_electricite.some((p) => p.zone === m.zone));
    expect(incomplet, 'plus aucun pays incomplet avec un prix dans data/propre : choisir un autre exemple').toBeDefined();
    const r = await poster('/jeu/pack', { ...partie, pays: [incomplet!.zone] });
    expect(r.statusCode).toBe(400);
    expect(r.json().erreur).toMatch(/données incomplètes/);
  });

  it('réglage hors bornes → 400 en français', async () => {
    const r = await poster('/jeu/pack', { ...partie, reglages: { moisParPartie: 50 } });
    expect(r.statusCode).toBe(400);
    expect(r.json().erreur).toMatch(/durée \(mois\)/);
  });
});

describe('/jeu/simulation : essayer la partie', () => {
  it('3 stratégies jouées jusqu’au bout dans chaque pays', async () => {
    const r = await poster('/jeu/simulation', partie);
    expect(r.statusCode).toBe(200);
    const essais = r.json() as { zone: string; strategies: { nom: string; fin: string; jours: number; coutEuro: number }[] }[];
    expect(essais.map((e) => e.zone)).toEqual(['FRA', 'SWE']);
    for (const e of essais) {
      expect(e.strategies.map((s) => s.nom)).toEqual(['Tout à la grande IA', 'La plus petite IA qui suffit', 'Tout à la petite IA']);
      expect(e.strategies.every((s) => ['eau', 'budget', 'clients', 'terminee'].includes(s.fin) && s.jours > 0)).toBe(true);
      // Jouer sobre coûte moins par jour que tout envoyer à la grande IA.
      const [grande, juste] = e.strategies;
      expect(juste!.coutEuro / juste!.jours).toBeLessThan(grande!.coutEuro / grande!.jours);
    }
  });
});
