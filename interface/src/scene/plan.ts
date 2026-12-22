/**
 * Le plan de la carte : où est chaque chose, la forme du terrain, où poussent les plantes.
 * Que des nombres et des calculs : ni Three.js, ni page web, donc facile à relire et à tester.
 *
 * Repère : x et z au sol, y vers le haut, 1 unité = 1 mètre environ. À l'écran, la gauche est vers -x, le haut vers -z,
 * le bas vers +z, la droite vers +x. On se sert aussi du repère de l'écran, tourné de 45° : u vers la droite, v vers le
 * bas (`versEcran`).
 */

/** Le campus du datacenter, au centre : demi-largeur (x) et demi-profondeur (z). */
export const DC = { x: 7, z: 1.4, l: 14, p: 10 };
/** La salle des serveurs, dans le campus : le centre de son faux plancher, et sa taille (voir blender/salle.py). */
export const SALLE = { x: DC.x - 5, y: 1.14, z: DC.z - 3, l: 16.2, p: 12, h: 4 };
export const LAC = { x: -26.9, z: 4, rx: 10, rz: 7 };
export const CENTRALE = { x: 7.1, z: -26.9, l: 8.8, p: 7.3 };
/** La déchetterie du matériel usagé (serveurs et puces en fin de vie). */
export const RECYCLAGE = { x: 32.5, z: 1.4, l: 5.3, p: 4.3 };
/** La station de pompage, sur la rive du lac. */
export const POMPAGE = { x: -14.6, z: 3 };
export const FERME = { x: -13, z: 37, l: 4.6, p: 4 };
/** Les enclos de la ferme : centre, demi-largeur, demi-profondeur. */
export const ENCLOS = [{ x: -1, z: 28.8, l: 4.5, p: 2.8 }, { x: -1, z: 36.8, l: 4.5, p: 2.8 }] as const;

/** Les champs : [x, z, culture]. Un champ mesure 11 × 6,4 m (blender/nature.py). */
export type Culture = 'ble' | 'labour' | 'vert' | 'colza' | 'foin';
export const CHAMP = { l: 5.5, p: 3.2 };
export const CHAMPS: readonly [number, number, Culture][] = [
  [11.5, 19.6, 'ble'], [24.5, 19.6, 'vert'], [37.5, 19.6, 'colza'],
  [11.5, 27.6, 'labour'], [24.5, 27.6, 'foin'], [37.5, 27.6, 'ble'],
  [11.5, 35.6, 'colza'], [24.5, 35.6, 'ble'], [37.5, 35.6, 'vert'],
  [11.5, 43.6, 'vert'], [24.5, 43.6, 'labour'],
];

/**
 * Les routes : des lignes brisées aux angles arrondis. Les chemins sont en terre.
 * Une route ne s'arrête jamais sous les yeux du joueur : elle mène quelque part, ou elle va se perdre dans la brume,
 * plus loin que ce que la caméra peut montrer (vérifié dans tests/carte.test.ts).
 */
export interface Route { points: [number, number][]; largeur: number; chemin?: boolean }
export const ROUTES: readonly Route[] = [
  // La rue principale : elle passe la rivière, traverse la ville, longe le campus et sort de la carte à droite.
  { points: [[-130, 21], [-10.5, 21], [-10.5, 14], [152, 14]], largeur: 2.6 },
  { points: [[-24, 21], [-24, 128]], largeur: 2.4 },
  // L'entrée du campus, celle de la déchetterie et la route de la centrale.
  { points: [[11.25, 14], [11.25, 11.3]], largeur: 1.9 },
  { points: [[32.5, 14], [32.5, 5.5]], largeur: 2.2 },
  { points: [[24.3, 14], [24.3, -22.5], [16.2, -22.5]], largeur: 2.2 },
  { points: [[-10.5, 21], [-10.5, 25], [-7, 25], [-7, 39.6], [-9, 39.6]], largeur: 1.5, chemin: true },
];

/** Le pont de la rue principale, sur la rivière : son milieu, sa demi-longueur, et de combien il se bombe (blender/ville.py). */
export const PONT = { x: -68, z: 21, l: 8.5, bombe: 1.2 };

/** La ligne à haute tension : les pylônes, entre la centrale et le portique du campus. */
export const PYLONES: readonly [number, number][] = [[11.2, -16.6], [14.6, -11.9]];

/** Les maisons : [x, z, rotation en degrés (la façade regarde la rue), modèle]. */
export const MAISONS: readonly [number, number, number, string][] = (() => {
  const r: [number, number, number, string][] = [];
  const modele = (i: number) => `maison-${((i * 5) % 7) + 1}`;
  let i = 0;
  for (const x of [-50, -45, -40, -35, -14.5]) r.push([x, 16.4, 0, modele(i++)]);
  for (const x of [-60, -55, -50, -45, -14.6]) r.push([x, 25.6, 180, modele(i++)]);
  for (const z of [32, 37, 42, 47, 52, 57, 62, 67]) { r.push([-28.6, z, 90, modele(i++)]); r.push([-19.4, z, -90, modele(i++)]); }
  // Un hameau à la sortie de la carte, après les champs.
  for (const x of [51, 56, 61, 66]) r.push([x, 9.4, 0, modele(i++)]);
  for (const x of [53.5, 58.5, 63.5]) r.push([x, 18.6, 180, modele(i++)]);
  r.push([-29.6, 16.4, 0, 'immeuble'], [-29.4, 25.8, 180, 'immeuble'], [-37.2, 26.4, 180, 'ecole'], [-19.2, 26, 180, 'clocher'], [-19.6, 16.4, 0, 'maison-3']);
  return r;
})();
export const CHATEAU_EAU = { x: -42, z: 8 };

// — Le relief ————————————————————————————————————————————————————————————————————————————————————————————————————————
/** La zone dessinée, dans le repère de l'écran (demi-largeur u, v du haut au bas). Au-delà, la brume. */
export const MONDE = { u: 100, v0: -108, v1: 112 };
/** La rivière coule au fond, au pied des collines, de gauche à droite de l'écran ; son eau ne bouge pas. */
export const NIVEAU_RIVIERE = -0.4;

const R = Math.SQRT1_2;
export const versEcran = (x: number, z: number): [number, number] => [(x - z) * R, (x + z) * R];
export const versSol = (u: number, v: number): [number, number] => [(u + v) * R, (v - u) * R];
export const lisse = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function hash(x: number, y: number) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function bruit(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** Un relief doux au hasard, entre 0 et 0,9 environ. */
export const fbm = (x: number, y: number) => bruit(x, y) * 0.5 + bruit(x * 2.1, y * 2.1) * 0.25 + bruit(x * 4.3, y * 4.3) * 0.125;

export const riviereV = (u: number) => -33 + 2 * Math.sin(u * 0.06) + 1.2 * Math.sin(u * 0.15 + 1.3);
const ecartRiviere = (x: number, z: number) => { const [u, v] = versEcran(x, z); return Math.abs(v - riviereV(u)); };
/** La profondeur du lit de la rivière, puis de la cuvette du lac (0 : pas d'eau ici). */
export const lit = (x: number, z: number) => -1.5 + 1.5 * lisse(2, 4.8, ecartRiviere(x, z));
export const cuvette = (x: number, z: number) => { const a = (x - LAC.x) / LAC.rx, b = (z - LAC.z) / LAC.rz; return -3 * (1 - lisse(0.1, 1.2, a * a + b * b)); };
/** Près de l'eau : la rivière ou le lac, à `marge` près. */
export const eauProche = (x: number, z: number, marge: number) =>
  ecartRiviere(x, z) < 4.8 + marge || ((x - LAC.x) / (LAC.rx + marge)) ** 2 + ((z - LAC.z) / (LAC.rz + marge)) ** 2 < 1.1;

/** Zones bâties ou aménagées : [x, z, demi-largeur, demi-profondeur]. */
const BATI: readonly [number, number, number, number][] = [
  [DC.x, DC.z, DC.l + 0.4, DC.p + 0.4], [CENTRALE.x, CENTRALE.z, CENTRALE.l, CENTRALE.p], [RECYCLAGE.x, RECYCLAGE.z, RECYCLAGE.l, RECYCLAGE.p],
  [POMPAGE.x, POMPAGE.z, 1.8, 1.6], [FERME.x, FERME.z, FERME.l, FERME.p], [CHATEAU_EAU.x, CHATEAU_EAU.z, 2, 2],
  ...MAISONS.map(([x, z, , m]): [number, number, number, number] => (m === 'ecole' ? [x, z, 4, 3.2] : m === 'clocher' ? [x, z, 1.9, 2.9] : [x, z, 2.3, 2.3])),
  ...CHAMPS.map(([x, z]): [number, number, number, number] => [x, z, CHAMP.l + 0.2, CHAMP.p + 0.2]),
];
function ecartRectangles(x: number, z: number, rectangles: readonly (readonly [number, number, number, number])[]) {
  let d = Infinity;
  for (const [cx, cz, l, p] of rectangles) d = Math.min(d, Math.max(Math.abs(x - cx) - l, Math.abs(z - cz) - p));
  return d;
}
const RECTANGLES_ENCLOS = ENCLOS.map((e) => [e.x, e.z, e.l, e.p] as const);
function ecartSegment(px: number, pz: number, [ax, az]: readonly [number, number], [bx, bz]: readonly [number, number]) {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}
/** La distance (en mètres) au bâtiment, à la route, à l'enclos le plus proche ; négative dedans. */
export const ecartBati = (x: number, z: number) => ecartRectangles(x, z, BATI);
export const ecartEnclos = (x: number, z: number) => ecartRectangles(x, z, RECTANGLES_ENCLOS);
export const ecartRoute = (x: number, z: number) => {
  let d = Infinity;
  for (const r of ROUTES) for (let i = 1; i < r.points.length; i++) d = Math.min(d, ecartSegment(x, z, r.points[i - 1]!, r.points[i]!) - r.largeur / 2);
  return d;
};
/** Une place libre pour une plante : à `marge` mètres de tout ce qui est construit. */
export const libre = (x: number, z: number, marge: number) => ecartBati(x, z) > marge && ecartRoute(x, z) > marge * 0.7 && ecartEnclos(x, z) > marge * 0.5;

/** La hauteur du sol : des collines au fond, de petites bosses dans les prés, plat autour de ce qui est construit. */
export function hauteur(x: number, z: number): number {
  const [u, v] = versEcran(x, z);
  const collines = lisse(37, 66, -v) * (5 + 9 * fbm(x * 0.04, z * 0.04)) + lisse(66, 95, Math.abs(u)) * lisse(-20, -50, v) * 6 * fbm(x * 0.05 + 3, z * 0.05);
  const libre = lisse(0.8, 5, Math.min(ecartBati(x, z), ecartRoute(x, z), ecartEnclos(x, z)));
  const bosses = libre * (fbm(x * 0.09, z * 0.09) - 0.45) * 1.1;
  return Math.min(collines + bosses, lit(x, z), cuvette(x, z) + Math.max(0, bosses));
}

/** La hauteur de la chaussée : elle suit le sol, et se bombe sur le pont. */
export function chaussee(x: number, z: number): number {
  const s = Math.min(1, Math.abs(x - PONT.x) / PONT.l), pont = Math.abs(z - PONT.z) < 3 ? PONT.bombe * (1 - s * s) ** 2 : 0;
  return Math.max(0, hauteur(x, z)) + pont;
}

// — Les plantes ——————————————————————————————————————————————————————————————————————————————————————————————————————
/** Un tirage au sort qui donne toujours la même suite : la carte est la même à chaque partie. */
export const hasard = (graine: number) => () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
/** Une plante : place, taille (1 = taille du modèle), rotation, clarté (les voisines ne sont pas toutes pareilles). */
export interface Place { x: number; z: number; taille: number; rotation: number; clarte: number }
export type Plantations = Map<string, Place[]>;

/**
 * Où pousse chaque plante. On avance case par case (un seul essai par case) : pas deux arbres au même endroit, et le
 * calcul reste court sur un téléphone. `dense` : 1 sur ordinateur, moins d'herbe et de fleurs sur téléphone.
 */
export function planterLaCarte(dense: number): Plantations {
  const alea = hasard(2026), r: Plantations = new Map();
  const ajouter = (modele: string, x: number, z: number, taille: number) => {
    if (!r.has(modele)) r.set(modele, []);
    r.get(modele)!.push({ x, z, taille, rotation: alea() * Math.PI * 2, clarte: alea() });
  };
  const parCase = (pas: number, essai: (x: number, z: number, u: number, v: number) => void) => {
    for (let u = -MONDE.u; u < MONDE.u; u += pas) for (let v = MONDE.v0; v < MONDE.v1; v += pas) {
      const uu = u + alea() * pas, vv = v + alea() * pas, [x, z] = versSol(uu, vv);
      essai(x, z, uu, vv);
    }
  };
  const feuillu = () => `feuillu-${1 + Math.floor(alea() * 4)}`, sapin = () => `sapin-${1 + Math.floor(alea() * 3)}`;

  // Les bois : au fond sur les collines (des sapins), en lisière de la carte, et quelques bosquets dans les prés.
  parCase(3.1, (x, z, u, v) => {
    const bois = fbm(x * 0.05 + 11, z * 0.05), bord = Math.max(lisse(38, 62, -v), lisse(44, 66, Math.abs(u)) * 0.8, lisse(52, 74, v));
    const pres = Math.hypot(u - 6, v - 10) < 34;
    if (bois < (pres ? 0.66 : 0.6 - bord * 0.36) && alea() > 0.012) return;
    if (!libre(x, z, 2.1) || eauProche(x, z, 1.6)) return;
    if (v > -58 && alea() < 0.12) { ajouter(`buisson-${1 + Math.floor(alea() * 2)}`, x, z, 0.8 + alea() * 0.6); return; }
    const conifere = v < -36 ? alea() < 0.86 : fbm(x * 0.07 - 4, z * 0.07 + 8) > 0.55 ? alea() < 0.75 : alea() < 0.08;
    ajouter(conifere ? sapin() : feuillu(), x, z, (0.78 + alea() * 0.5) * (conifere ? 1.05 : 1));
  });
  // La ville : un arbre ou un buisson dans chaque jardin, derrière la maison.
  for (const [x, z, rot] of MAISONS) {
    const a = (rot * Math.PI) / 180;
    for (const cote of [-1, 1]) {
      const dx = cote * (1.3 + alea()), dz = -2.7 - alea() * 0.8;
      const px = x + dx * Math.cos(a) + dz * Math.sin(a), pz = z - dx * Math.sin(a) + dz * Math.cos(a);
      if (ecartBati(px, pz) < 0.35 || ecartRoute(px, pz) < 0.6 || eauProche(px, pz, 0.5)) continue;
      // Dans les jardins, un arbre sur deux est un pommier.
      if (alea() < 0.45) ajouter(['feuillu-5', 'feuillu-1', 'feuillu-5', 'feuillu-4'][Math.floor(alea() * 4)]!, px, pz, 0.6 + alea() * 0.25); else ajouter(`buisson-${1 + Math.floor(alea() * 2)}`, px, pz, 0.6 + alea() * 0.3);
    }
  }
  // Un rang d'arbres le long de la rue, entre le campus et les champs, et autour des champs.
  for (let x = -6.5; x < 44; x += 5.2) if (Math.abs(x - 11.25) > 1.8 && Math.abs(x - 24.3) > 2 && Math.abs(x - 32.5) > 2) ajouter('feuillu-2', x, 12.3 + (x > 21.6 ? -0.4 : 0.05), 0.55 + alea() * 0.1);
  const plantes: [number, number][] = [];
  for (const [cx, cz] of CHAMPS) for (const [a, b] of [[-1, -1], [1, 1]] as const) if (alea() < 0.75) {
    // Deux champs voisins ont un coin en commun : un seul arbre. Au bord de la rue, on laisse la place de marcher.
    const x = cx + a * (CHAMP.l + 0.95), z = cz + b * (CHAMP.p + (ecartRoute(cx, cz + b * CHAMP.p) < 1.5 ? 0.3 : 0.75));
    const modele = alea() < 0.5 ? feuillu() : 'buisson-1', taille = 0.6 + alea() * 0.3;
    if (plantes.some(([px, pz]) => Math.hypot(px - x, pz - z) < 2.5)) continue;
    plantes.push([x, z]); ajouter(modele, x, z, taille);
  }
  // Les herbes hautes et les fleurs, par taches ; les roseaux et les galets au bord de l'eau ; quelques rochers.
  parCase(1.7, (x, z, u, v) => {
    if (v < -70 || Math.abs(u) > 86 || v > 96 || alea() > dense) return;
    const tache = fbm(x * 0.13, z * 0.13), fleurs = fbm(x * 0.09 + 40, z * 0.09 - 7);
    const eau = eauProche(x, z, 0.3), bord = !eau && eauProche(x, z, 1.7);
    if (eau) return;
    if (!libre(x, z, 0.45)) return;
    if (bord) { if (alea() < 0.3) ajouter('roseaux', x, z, 0.75 + alea() * 0.45); else if (alea() < 0.2) ajouter('galets', x, z, 0.7 + alea() * 0.7); return; }
    if (fleurs > 0.56 && alea() < 0.62) { ajouter(`fleurs-${1 + Math.floor(fbm(x * 0.06, z * 0.06 + 3) * 5) % 3}`, x, z, 0.75 + alea() * 0.4); return; }
    if (alea() < 0.12 + tache * 0.42) ajouter(alea() < 0.8 ? 'touffe-1' : 'touffe-2', x, z, 0.55 + alea() * 0.4);
  });
  parCase(7, (x, z, u, v) => {
    const colline = hauteur(x, z) > 2.5, rive = eauProche(x, z, 2.4) && !eauProche(x, z, 0.2);
    if (alea() > (rive ? 0.4 : colline ? 0.25 : 0.035) || !libre(x, z, 1.4) || Math.abs(u) > 90 || v > 100) return;
    ajouter(`rocher-${1 + Math.floor(alea() * 3)}`, x, z, 0.55 + alea() * 0.7);
  });
  return r;
}
