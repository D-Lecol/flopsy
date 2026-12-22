/**
 * Poser les bâtiments sur la carte (ville, campus, centrale, ferme, champs) et les relier par des câbles et des tuyaux.
 * Tout ce qui ne bouge pas est fondu en quelques gros morceaux, un par quartier (voir Fusion).
 */
import * as THREE from 'three';
import { Tuyauterie } from './flux.js';
import { TOIT } from './matieres.js';
import { Fusion, matrice, type Famille, type Modele } from './modeles.js';
import { CENTRALE, CHAMP, CHAMPS, CHATEAU_EAU, DC, ENCLOS, FERME, hasard, hauteur, MAISONS, POMPAGE, PONT, PYLONES, RECYCLAGE, SALLE } from './plan.js';
import { ENTREE_FIBRE, tracerLesReseaux, type Reseau, type Trace } from './reseaux.js';
import { poserRoutes, poserTerrain } from './terrain.js';

export type Modeles = Record<Famille, Map<string, Modele>>;
const sol = (x: number, z: number) => Math.max(0, hauteur(x, z));

/** Les morceaux fondus de la carte, du plus grand au plus petit. */
export function construireLeDehors(m: Modeles, qualite: 'haute' | 'basse'): THREE.BufferGeometry[] {
  const { nature, ville, energie, campus } = m, alea = hasard(77);
  const terrain = new Fusion();
  poserTerrain(terrain, qualite === 'haute' ? 1.25 : 1.7);
  poserRoutes(terrain);

  const quartier = new Fusion();
  const poser = (f: Fusion, modele: Modele, x: number, z: number, rot = 0, autre: { taille?: number; tailleX?: number; y?: number } = {}) => f.poser(modele, { x, z, rot, y: sol(x, z), ...autre }, sol(x, z));
  for (const [x, z, rot, nom] of MAISONS) poser(quartier, ville.get(nom)!, x, z, rot);
  poser(quartier, ville.get('chateau-eau')!, CHATEAU_EAU.x, CHATEAU_EAU.z);
  // Des lampadaires le long des rues, tournés vers la chaussée (les passants marchent entre les deux) ; quelques voitures garées.
  quartier.poser(ville.get('pont')!, { x: PONT.x, z: PONT.z }, 0);
  for (let x = -56; x < -12; x += 9) poser(quartier, ville.get('lampadaire')!, x, 21 - 2.15, -90);
  for (let z = 27.5; z < 72; z += 9.5) poser(quartier, ville.get('lampadaire')!, -24 - 2.1, z, 0);
  for (let x = -4; x < 70; x += 12) poser(quartier, ville.get('lampadaire')!, x, 14 + 1.75, 90);
  for (const [x, z, rot, k] of [[-32.4, 18.3, 0, 1], [-52.5, 18.5, 0, 2], [-47.4, 23.6, 0, 3], [-26.7, 34.5, 90, 2], [-21.4, 44.4, 90, 1]] as const) poser(quartier, ville.get(`voiture-${k}`)!, x, z, rot);
  // Des haies entre les jardins.
  for (const [x, z, rot] of MAISONS) if (alea() < 0.62) {
    const a = (rot * Math.PI) / 180, dx = 2.5, dz = -1.6, px = x + dx * Math.cos(a) + dz * Math.sin(a), pz = z - dx * Math.sin(a) + dz * Math.cos(a);
    poser(quartier, ville.get('haie')!, px, pz, rot + 90);
  }

  const technique = new Fusion();
  technique.poser(campus.get('campus')!, { x: DC.x, z: DC.z }, 0);
  poser(technique, energie.get('centrale')!, CENTRALE.x, CENTRALE.z, 0, { y: 0 });
  poser(technique, energie.get('dechetterie')!, RECYCLAGE.x, RECYCLAGE.z, 0, { y: 0 });
  poser(technique, energie.get('pompage')!, POMPAGE.x, POMPAGE.z, 0, { y: 0.02 });
  for (const [x, z] of PYLONES) poser(technique, energie.get('pylone')!, x, z, ANGLE_LIGNE);

  const campagne = new Fusion();
  poser(campagne, ville.get('ferme')!, FERME.x, FERME.z);
  for (const e of ENCLOS) {
    const cote = (x: number, z: number, longueur: number, rot: number) => {
      const n = Math.round(longueur / 2);
      for (let i = 0; i < n; i++) {
        const d = -longueur / 2 + (i + 0.5) * (longueur / n), a = (rot * Math.PI) / 180, px = x + d * Math.cos(a), pz = z - d * Math.sin(a);
        poser(campagne, ville.get('cloture')!, px, pz, rot, { tailleX: longueur / n / 2 });
      }
    };
    cote(e.x, e.z - e.p, e.l * 2, 0); cote(e.x, e.z + e.p, e.l * 2, 0); cote(e.x - e.l, e.z, e.p * 2, 90); cote(e.x + e.l, e.z, e.p * 2, 90);
  }
  for (const [x, z, culture] of CHAMPS) {
    poser(campagne, nature.get(`champ-${culture}`)!, x, z, 0, { y: 0.03 });
    if (culture === 'foin') for (let i = 0; i < 9; i++) poser(campagne, nature.get('botte')!, x - CHAMP.l + 1.4 + (i % 5) * 2 + alea() * 0.5, z + (i < 5 ? -1.4 : 1.3) + alea() * 0.6, alea() * 180, { taille: 0.9 });
    // Des haies basses autour des champs, avec des trous pour le tracteur.
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) if (alea() < 0.55) poser(campagne, ville.get('haie')!, x - 4.4 + i * 2.2, z + s * (CHAMP.p + 0.62), 0, { taille: 0.95 });
  }
  return [terrain, technique, quartier, campagne].map((f) => f.finir());
}

/** La ligne à haute tension va de la centrale au campus : ses pylônes sont tournés dans ce sens. */
const DEPART = [CENTRALE.x + 3.1, 5, CENTRALE.z + 6.1] as const, PORTIQUE = [DC.x + 9.2, 4.78, DC.z - 8.7] as const;
const ANGLE_LIGNE = (Math.atan2(PORTIQUE[0] - DEPART[0], PORTIQUE[2] - DEPART[2]) * 180) / Math.PI;

/** Le bâtiment fermé, autour de la salle : à part, il s'ouvre quand on entre. */
export function construireLeBatiment(m: Modeles): THREE.BufferGeometry {
  const f = new Fusion();
  // Le toit plat compte comme un sol : il reçoit les ombres de ce qui est posé dessus.
  f.poser(m.campus.get('batiment')!, { x: SALLE.x, z: SALLE.z }, TOIT.haut);
  return f.finir();
}

/**
 * Les câbles et les tuyaux fixes : ceux de la carte, et ceux de la salle, qu'on ne dessine que lorsqu'on y est (les
 * descentes dans les baies sont à part).
 */
export function construireLesReseaux(m: Modeles): { dehors: THREE.BufferGeometry; dedans: THREE.BufferGeometry } {
  const t = new Tuyauterie(), salleSeule = new Tuyauterie(), pylone = m.energie.get('pylone')!, salle = m.salle.get('salle')!;
  const accroches = PYLONES.map(([x, z]) => pylone.points.accroche!.map((p) => new THREE.Vector3(...(p as [number, number, number])).applyMatrix4(matrice({ x, z, y: sol(x, z), rot: ANGLE_LIGNE })).toArray()));
  // Trois fils : deux en bas, un en haut.
  for (const [k, dx] of [[0, -1.8], [1, 1.8], [3, 0]] as const) t.cable('elec', [[DEPART[0] + dx * 0.35, DEPART[1], DEPART[2]], ...accroches.map((a) => a[k]!), [PORTIQUE[0] + dx, PORTIQUE[1], PORTIQUE[2]]], 0.045, 0.55);
  // La fibre sort de sous la rue, longe le campus et entre dans la salle par le mur de gauche.
  const y = SALLE.y, mur = SALLE.x - SALLE.l / 2;
  const { x: fx, z: fz } = ENTREE_FIBRE;
  t.tube('fibre', [[fx, -0.15, fz], [fx, 0.16, fz - 0.5], [fx, 0.16, SALLE.z - 1], [mur - 0.7, 0.16, SALLE.z - 1], [mur - 0.7, y + 1.9, SALLE.z - 1], [mur + 0.05, y + 1.9, SALLE.z - 1]], 0.07, { coude: 0.5 });
  // L'eau du lac : de la station de pompage à l'échangeur de la salle.
  t.tube('eauFroide', [[POMPAGE.x + 0.6, 0.52, POMPAGE.z + 0.95], [POMPAGE.x + 2.2, 0.52, POMPAGE.z + 0.95], [POMPAGE.x + 2.2, 0.22, POMPAGE.z + 0.95], [-9.4, 0.22, POMPAGE.z + 0.95], [-9.4, 0.22, SALLE.z + 0.1], [mur - 0.7, 0.32, SALLE.z + 0.1], [mur - 0.7, y + 0.95, SALLE.z + 0.1], [mur + 0.05, y + 0.95, SALLE.z + 0.1]], 0.15, { coude: 0.45, cotes: 9 });
  // Dans la salle : les tracés dessinés dans Blender.
  const rayon = { elec: 0.05, fibre: 0.042, eauFroide: 0.085, eauChaude: 0.085 };
  for (const genre of ['elec', 'fibre', 'eauFroide', 'eauChaude'] as const) for (const c of salle.chemins[genre] ?? []) {
    // Ce qui arrive du campus traverse le mur : on le voit aussi de dehors.
    (c.some(([a]) => a! > SALLE.l / 2 + 0.5) ? t : salleSeule).tube(genre, c.map(([a, b, d]) => [a! + SALLE.x, b! + SALLE.y, d! + SALLE.z]), rayon[genre], { coude: 0.22 });
  }
  return { dehors: t.finir(), dedans: salleSeule.finir() };
}

/** Les réseaux enterrés de la ville, jusqu'à chaque maison : montrés seulement quand on en suit un. */
export function construireLesReseauxDeLaVille(): THREE.BufferGeometry {
  const t = new Tuyauterie(), genre = { elec: 'elec', eau: 'eauFroide', fibre: 'fibre' } as const;
  for (const [nom, { rues, branchements }] of Object.entries(tracerLesReseaux()) as [Reseau, Trace][]) {
    for (const c of rues) t.tube(genre[nom], c.points, 0.17, { coude: 1, cotes: 6, depart: c.depart });
    for (const c of branchements) {
      const longueur = c.points.reduce((s, p, i) => (i ? s + Math.hypot(...p.map((v, k) => v - c.points[i - 1]![k]!)) : 0), 0);
      t.tube(genre[nom], c.points, 0.1, { coude: 0.3, cotes: 5, depart: c.depart });
      t.boule(genre[nom], c.points.at(-1)!, 0.34, c.depart + longueur);
    }
  }
  return t.finir();
}
