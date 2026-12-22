/**
 * Les réseaux de la ville : par où passent l'électricité, l'eau et les données, de leur source jusqu'à chaque maison.
 * Que des tracés, sans Three.js : on peut vérifier dans un test qu'aucune maison n'est oubliée.
 *
 * En vrai, tout cela est enterré sous les rues. Dans le jeu, on ne le montre que quand le joueur choisit de le suivre,
 * comme si le sol était transparent.
 */
import { CENTRALE, chaussee, CHATEAU_EAU, FERME, LAC, MAISONS, ROUTES } from './plan.js';

export const RESEAUX = ['elec', 'eau', 'fibre'] as const;
export type Reseau = (typeof RESEAUX)[number];
type Point = readonly [x: number, y: number, z: number];
/** Une conduite : ses points, et la distance déjà parcourue depuis la source à son premier point. */
export interface Conduite { points: Point[]; depart: number }
/** `rues` : les conduites sous les rues ; `branchements` : une par bâtiment, qui finit sur son mur. */
export interface Trace { rues: Conduite[]; branchements: Conduite[] }

type Plat = readonly [x: number, z: number];
const longueur = (p: readonly Plat[]) => p.reduce((s, b, i) => (i ? s + Math.hypot(b[0] - p[i - 1]![0], b[1] - p[i - 1]![1]) : 0), 0);
const [RUE, SUD] = [ROUTES[0]!.points, ROUTES[1]!.points], CHEMIN = ROUTES.find((r) => r.chemin)!.points;
const OUEST = RUE[0]!, COIN = RUE[1]!, COIN2 = RUE[2]!, EST = RUE[3]!, CARREFOUR = SUD[0]!;
/** Par où la fibre arrive au datacenter, et la conduite d'eau du château d'eau à la rue. */
export const ENTREE_FIBRE = { x: -12.1, z: 19.4 };
const DESCENTE_EAU = -42.5;

/** Pose un tracé sur la chaussée : assez de points pour suivre le pont et les collines, sans points inutiles à plat. */
function poser(points: readonly Plat[], haut = 0.14): Point[] {
  const r: Point[] = [];
  points.forEach(([x, z], i) => {
    if (i) {
      const [a, b] = points[i - 1]!, n = Math.max(1, Math.round(Math.hypot(x - a, z - b) / 1.4));
      for (let k = 1; k < n; k++) { const px = a + ((x - a) * k) / n, pz = b + ((z - b) * k) / n, y = chaussee(px, pz); if (y > 0.001) r.push([px, y + haut, pz]); }
    }
    r.push([x, chaussee(x, z) + haut, z]);
  });
  return r;
}

/** Où brancher : le point de la rue en face de la façade. */
function enFace(x: number, z: number, rot: number): Plat {
  if (Math.abs(rot) === 90) return [CARREFOUR[0], z];
  return [x, x < COIN[0] ? COIN[1] : COIN2[1]];
}

/** Du point où un réseau rejoint la rue principale, vers l'ouest, vers l'est, au sud et à la ferme. */
function distribuer(arrivee: readonly Plat[], bouts: { ouest: number; est: number; sud: number }): Trace {
  const [jx, jz] = arrivee.at(-1)!, base = longueur(arrivee);
  /** La distance le long de la rue principale, comptée depuis son bout ouest. */
  const abscisse = ([x, z]: Plat) => (x < COIN[0] ? x - OUEST[0] : COIN[0] - OUEST[0] + (z < COIN[1] ? COIN[1] - z : 0) + (x - COIN[0]));
  const depuis = (p: Plat) => base + Math.abs(abscisse(p) - abscisse([jx, jz]));
  const coins = [COIN, COIN2].filter(([x]) => jx < x), versOuest = [COIN2, COIN].filter(([x]) => jx > x);
  const rues: { points: Plat[]; depart: number }[] = [
    { points: [...arrivee], depart: 0 },
    { points: [[jx, jz], ...versOuest, [bouts.ouest, OUEST[1]]], depart: base },
    { points: [[jx, jz], ...coins, [bouts.est, EST[1]]], depart: base },
    { points: [CARREFOUR, [CARREFOUR[0], bouts.sud]], depart: depuis(CARREFOUR) },
    { points: [...CHEMIN.slice(0, -1), [FERME.x + 3.2, CHEMIN.at(-1)![1]]], depart: depuis(COIN) },
  ];
  const branchements = MAISONS.map(([x, z, rot, modele]): Conduite => {
    const rue = enFace(x, z, rot), d = Math.hypot(x - rue[0], z - rue[1]), mur = modele === 'ecole' ? 2.4 : 1.9, k = (d - mur) / d;
    const [fx, fz] = [rue[0] + (x - rue[0]) * k, rue[1] + (z - rue[1]) * k];
    return { points: [...poser([rue, [fx, fz]]), [fx, chaussee(fx, fz) + 1.5, fz]], depart: Math.abs(rot) === 90 ? depuis(CARREFOUR) + z - CARREFOUR[1] : depuis(rue) };
  });
  const bout = rues.at(-1)!, [fx, fz] = bout.points.at(-1)!;
  branchements.push({ points: [[fx, 0.14, fz], [fx, 1.5, fz]], depart: bout.depart + longueur(bout.points) });
  return { rues: rues.map((r) => ({ points: poser(r.points), depart: r.depart })), branchements };
}

/** Le dernier bâtiment dans chaque direction : l'eau s'arrête là. L'électricité et la fibre continuent vers les autres villes. */
const DERNIER = { ouest: Math.min(...MAISONS.map((m) => m[0])), est: Math.max(...MAISONS.map((m) => m[0])), sud: Math.max(...MAISONS.map((m) => m[1])) };
const LOIN = { ouest: OUEST[0], est: EST[0], sud: DERNIER.sud };

export const tracerLesReseaux = (): Record<Reseau, Trace> => ({
  // De la centrale, par sa route. (Le datacenter, lui, est relié par la ligne à haute tension.)
  elec: distribuer([[CENTRALE.x + 7, -22.5], [24.3, -22.5], [24.3, COIN2[1]]], LOIN),
  // Du lac au château d'eau, qui donne la pression, puis sous la rue.
  eau: distribuer([[LAC.x - LAC.rx * 0.82, LAC.z + 2], [CHATEAU_EAU.x, CHATEAU_EAU.z], [DESCENTE_EAU, CHATEAU_EAU.z + 1.5], [DESCENTE_EAU, COIN[1]]], DERNIER),
  // Du datacenter à la rue, puis dans les deux sens.
  fibre: distribuer([[ENTREE_FIBRE.x, ENTREE_FIBRE.z], [ENTREE_FIBRE.x, COIN[1]]], LOIN),
});
