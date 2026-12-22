/** La carte et la visite du datacenter : ce qui se vérifie sans navigateur ni carte graphique. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cuvette, DC, ecartBati, ecartRoute, hauteur, lit, planterLaCarte, versEcran, versSol } from '../interface/src/scene/plan.js';
import { ficheVisite, panneau } from '../interface/src/ui/visite.js';
import { nouvellePartie, simulerJournee } from '../src/jeu/index.js';
import { verifierPack } from '../src/jeu/pack.js';

const lire = (chemin: string) => readFileSync(new URL(`../${chemin}`, import.meta.url), 'utf8');

describe('la carte', () => {
  const plantes = planterLaCarte(1), toutes = [...plantes].flatMap(([modele, places]) => places.map((p) => ({ modele, ...p })));

  it('est la même à chaque partie', () => {
    expect([...planterLaCarte(1)]).toEqual([...plantes]);
  });
  it('est assez garnie sur ordinateur, et plus légère sur téléphone', () => {
    expect(toutes.length).toBeGreaterThan(4000);
    expect([...planterLaCarte(0.55).values()].flat().length).toBeLessThan(toutes.length);
  });
  it('ne plante rien sur une route ni dans un bâtiment', () => {
    expect(toutes.filter((p) => ecartRoute(p.x, p.z) < 0 || ecartBati(p.x, p.z) < 0)).toEqual([]);
  });
  it('ne plante aucun arbre dans l’eau', () => {
    expect(toutes.filter((p) => /feuillu|sapin/.test(p.modele) && Math.min(lit(p.x, p.z), cuvette(p.x, p.z)) < -0.3)).toEqual([]);
  });
  it('est plate sous le campus', () => {
    for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) expect(hauteur(DC.x + a * DC.l, DC.z + b * DC.p)).toBeCloseTo(0, 5);
  });
  it('passe du sol à l’écran et retour sans se tromper', () => {
    const [x, z] = versSol(...versEcran(12.5, -30));
    expect(x).toBeCloseTo(12.5); expect(z).toBeCloseTo(-30);
  });
});

describe('la visite du datacenter', () => {
  const pack = verifierPack(JSON.parse(lire('interface/public/pack.json')));
  const partie = nouvellePartie(pack, pack.pays[0]!.zone), jour = simulerJournee(pack, partie);
  const cles = [...new Set([...lire('interface/src/scene/paysage.ts').matchAll(/'(visite\.[a-z]+)'/g)].map((m) => m[1]!)), 'visite.puces.petit', 'visite.puces.moyen', 'visite.puces.grand', 'visite.puces.libres'];

  it('a une fiche pour chaque machine qu’on peut toucher', () => {
    expect(cles.length).toBeGreaterThan(12);
    expect(cles.filter((c) => !ficheVisite(pack, partie, jour, c))).toEqual([]);
    expect(ficheVisite(pack, partie, jour, 'visite.inconnue')).toBeUndefined();
  });
  it('ne montre que des valeurs qui ont une source (ou qui sont des choix de jeu)', () => {
    const refs = cles.flatMap((c) => [...ficheVisite(pack, partie, jour, c)!.matchAll(/data-ref="([^"]+)"/g)].map((m) => m[1]!));
    expect(refs.length).toBeGreaterThan(0);
    expect(refs.filter((r) => !r.startsWith('jeu.') && !pack.references[r])).toEqual([]);
  });
  it('explique chaque flux, avec un lien vers son calcul', () => {
    for (const f of ['elec', 'eau', 'air', 'fibre'] as const) expect(panneau(partie, f)).toMatch(/aria-pressed="true".*data-info="/s);
    expect(panneau(partie, null)).not.toContain('aria-pressed="true"');
  });
});

describe('les modèles 3D', () => {
  it('ont les points dont la scène a besoin', () => {
    const points = (famille: string) => {
      const b = readFileSync(new URL(`../interface/public/modeles/${famille}.glb`, import.meta.url));
      const { nodes } = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { nodes: { name: string; extras?: { points?: string } }[] };
      return new Map(nodes.map((n) => [n.name, JSON.parse(n.extras?.points ?? '{}') as Record<string, unknown[]>]));
    };
    const salle = points('salle'), campus = points('campus').get('campus')!;
    expect(salle.get('salle')!.emplacements).toHaveLength(12);
    expect(salle.get('baie-gpu')!.puces).toHaveLength(32); // 4 serveurs de 8 puces
    expect(Object.keys(salle.get('salle')!)).toEqual(expect.arrayContaining(['elec', 'fibre', 'eauFroide', 'eauChaude', 'clims', 'lampes', 'ventilosMur']));
    expect(campus.ventilosBord).toHaveLength(campus.ventilos!.length);
  });
});
