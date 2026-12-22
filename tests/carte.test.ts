/** La carte et la visite du datacenter : ce qui se vérifie sans navigateur ni carte graphique. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cuvette, DC, ecartBati, ecartRoute, FERME, hauteur, lit, MAISONS, planterLaCarte, ROUTES, versEcran, versSol } from '../interface/src/scene/plan.js';
import { RESEAUX, tracerLesReseaux } from '../interface/src/scene/reseaux.js';
import { ficheVisite, nomDuLieu, panneau } from '../interface/src/ui/visite.js';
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
  it('ne montre jamais le bout d’une route : il est dans la brume, sur une autre route ou devant un bâtiment', () => {
    const bouts = ROUTES.flatMap((r) => [r.points[0]!, r.points.at(-1)!].map((p) => ({ r, p })));
    const coupees = bouts.filter(({ r, p: [x, z] }) => {
      const [u, v] = versEcran(x, z), brume = Math.abs(u) >= 98 || v >= 110 || v <= -104;
      const surUneAutre = ROUTES.some((a) => a !== r && a.points.some(([bx, bz], i) => { if (!i) return false; const [ax, az] = a.points[i - 1]!; return x >= Math.min(ax, bx) - 0.1 && x <= Math.max(ax, bx) + 0.1 && z >= Math.min(az, bz) - 0.1 && z <= Math.max(az, bz) + 0.1; }));
      return !brume && !surUneAutre && ecartBati(x, z) > 1;
    });
    expect(coupees.map(({ p }) => p)).toEqual([]);
  });
  it('n’a aucune maison dans l’eau', () => {
    expect(MAISONS.filter(([x, z]) => Math.min(lit(x, z), cuvette(x, z)) < -0.05)).toEqual([]);
  });
  it('relie chaque maison, et la ferme, à l’électricité, à l’eau et aux données', () => {
    const reseaux = tracerLesReseaux();
    for (const r of RESEAUX) {
      const { rues, branchements } = reseaux[r];
      const segments = rues.flatMap((c) => c.points.slice(1).map((b, i) => [c.points[i]!, b] as const));
      const aLaRue = (x: number, z: number) => Math.min(...segments.map(([a, b]) => { const dx = b[0] - a[0], dz = b[2] - a[2], k = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - k * dx, z - a[2] - k * dz); }));
      expect(branchements).toHaveLength(MAISONS.length + 1);
      for (const [x, z] of [...MAISONS, [FERME.x, FERME.z] as const]) expect(branchements.filter((b) => { const [bx, , bz] = b.points.at(-1)!; return Math.hypot(bx - x, bz - z) < 5; }).length, `${r} : ${x}, ${z}`).toBeGreaterThan(0);
      expect(branchements.filter((b) => aLaRue(b.points[0]![0], b.points[0]![2]) > 0.05 || !(b.depart > 0))).toEqual([]);
    }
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
    const puces = jour.gpuParPalier;
    for (const suivi of ['elec', 'eau', 'air', 'fibre'] as const) expect(panneau(partie, { suivi, vue: 'dedans', puces, deplie: false })).toMatch(/aria-pressed="true".*data-info="/s);
    for (const suivi of ['elec', 'eau', 'fibre'] as const) expect(panneau(partie, { suivi, vue: 'dehors', puces, deplie: false })).toMatch(/aria-pressed="true".*data-info="/s);
    for (const vue of ['dedans', 'dehors'] as const) expect(panneau(partie, { suivi: null, vue, puces, deplie: false })).not.toContain('aria-pressed="true"');
  });
  it('donne au clavier, et par son nom, tout ce que la souris peut toucher', () => {
    const source = lire('interface/src/scene/paysage.ts'), touchables = [...new Set([...source.matchAll(/'((?:visite|scene)\.[a-z.]+)'/g)].map((m) => m[1]!))];
    const boutons = (['dehors', 'dedans'] as const).map((vue) => panneau(partie, { suivi: null, vue, puces: jour.gpuParPalier, deplie: false })).join('');
    expect(touchables.length).toBeGreaterThan(17);
    expect(touchables.filter((c) => !nomDuLieu(c))).toEqual([]);
    expect(touchables.filter((c) => !boutons.includes(`data-info="${c}"`))).toEqual([]);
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

  // Une étape d'allègement les avait effacés sans rien dire : tout le monde glissait sans bouger les jambes.
  it('gardent le code de leurs morceaux qui bougent : pattes, bras, roues', () => {
    const avecCode = (famille: string) => {
      const b = readFileSync(new URL(`../interface/public/modeles/${famille}.glb`, import.meta.url));
      const { nodes, meshes } = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { nodes: { name: string; mesh?: number }[]; meshes: { primitives: { attributes: Record<string, number> }[] }[] };
      return new Set(nodes.filter((n) => n.mesh !== undefined && meshes[n.mesh]!.primitives.some((p) => 'TEXCOORD_0' in p.attributes)).map((n) => n.name));
    };
    expect([...avecCode('animaux')]).toEqual(expect.arrayContaining(['mouton', 'vache', 'cheval', 'oiseau', 'poule-1', 'technicien-1', 'passant-1', 'fermier']));
    expect([...avecCode('ville')]).toEqual(expect.arrayContaining(['voiture-1', 'voiture-2', 'voiture-3', 'camion', 'tracteur']));
  });
});
