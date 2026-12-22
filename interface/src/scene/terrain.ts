/** Le sol, les routes et l'eau : tout est fabriqué ici, à partir du plan (plan.ts). */
import * as THREE from 'three';
import { cuvette, ecartBati, ecartEnclos, fbm, hauteur, LAC, lisse, lit, MONDE, NIVEAU_RIVIERE, riviereV, ROUTES, versSol, type Route } from './plan.js';
import type { Fusion } from './modeles.js';

const c = (hex: number) => new THREE.Color(hex);
const HERBES = [c(0xa9c678), c(0xbcd185), c(0x94b768), c(0xcfd695)] as const;
const SABLE = c(0xecdcae), VASE = c(0x9d9673), TERRE = c(0xd6c79c), PRE = c(0xc3d38c), COLLINE = c(0x8fae6c);

/** Le terrain : une grille dans le sens de l'écran, une couleur douce par sommet (pas de texture à télécharger). */
export function poserTerrain(f: Fusion, pas: number) {
  const nu = Math.ceil((2 * MONDE.u) / pas), nv = Math.ceil((MONDE.v1 - MONDE.v0) / pas), n = (nu + 1) * (nv + 1);
  const p: number[] = new Array(n * 3), t: number[] = new Array(n * 3), normales: number[] = new Array(n * 3), index: number[] = [];
  const teinte = new THREE.Color();
  for (let j = 0, i = 0; j <= nv; j++) for (let k = 0; k <= nu; k++, i++) {
    const [x, z] = versSol(-MONDE.u + (k * 2 * MONDE.u) / nu, MONDE.v0 + (j * (MONDE.v1 - MONDE.v0)) / nv), y = hauteur(x, z);
    p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
    const grand = fbm(x * 0.045, z * 0.045), moyen = fbm(x * 0.14 + 5, z * 0.14 - 3);
    teinte.copy(HERBES[0]).lerp(HERBES[1], lisse(0.3, 0.6, grand)).lerp(HERBES[2], lisse(0.46, 0.7, moyen) * 0.65).lerp(HERBES[3], lisse(0.56, 0.75, fbm(x * 0.08 - 9, z * 0.08)) * 0.55);
    teinte.lerp(COLLINE, lisse(2, 9, y) * 0.6);
    if (ecartEnclos(x, z) < 0) teinte.lerp(PRE, 0.6);
    const bati = ecartBati(x, z);
    if (bati < 1.2) teinte.lerp(TERRE, 0.5 * (1 - lisse(-0.4, 1.2, bati)));
    const fond = Math.min(lit(x, z), cuvette(x, z));
    if (fond < -0.03) teinte.lerp(SABLE, lisse(-0.03, -0.4, fond)).lerp(VASE, lisse(-0.8, -2, fond));
    t[i * 3] = teinte.r; t[i * 3 + 1] = teinte.g; t[i * 3 + 2] = teinte.b;
    if (j && k) { const a = i - nu - 2, b = a + 1, d = i - 1; index.push(a, d, b, b, d, i); }
  }
  // Les pentes : la différence de hauteur entre voisins, exagérée pour que le relief se lise.
  const v = new THREE.Vector3(), e = new THREE.Vector3(), g = new THREE.Vector3();
  for (let j = 0, i = 0; j <= nv; j++) for (let k = 0; k <= nu; k++, i++) {
    const l = k ? i - 1 : i, r = k < nu ? i + 1 : i, h = j ? i - nu - 1 : i, b = j < nv ? i + nu + 1 : i;
    e.set(p[r * 3]! - p[l * 3]!, (p[r * 3 + 1]! - p[l * 3 + 1]!) * 1.5, p[r * 3 + 2]! - p[l * 3 + 2]!);
    g.set(p[b * 3]! - p[h * 3]!, (p[b * 3 + 1]! - p[h * 3 + 1]!) * 1.5, p[b * 3 + 2]! - p[h * 3 + 2]!);
    v.crossVectors(g, e).normalize();
    normales[i * 3] = v.x; normales[i * 3 + 1] = v.y; normales[i * 3 + 2] = v.z;
  }
  f.triangles(p, t, index, normales);
}

/** Le tracé d'une route : des points tous les 0,8 m environ, avec des virages arrondis. */
export function tracer(points: readonly (readonly [number, number])[], rayon = 2.6): THREE.CurvePath<THREE.Vector3> {
  const chemin = new THREE.CurvePath<THREE.Vector3>(), v = points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  let depart = v[0]!;
  for (let i = 1; i < v.length; i++) {
    const coin = v[i]!, suivant = v[i + 1];
    if (!suivant) { chemin.add(new THREE.LineCurve3(depart, coin)); break; }
    const r = Math.min(rayon, coin.distanceTo(depart) / 2, coin.distanceTo(suivant) / 2);
    const avant = coin.clone().add(depart.clone().sub(coin).setLength(r)), apres = coin.clone().add(suivant.clone().sub(coin).setLength(r));
    chemin.add(new THREE.LineCurve3(depart, avant));
    chemin.add(new THREE.QuadraticBezierCurve3(avant, coin, apres));
    depart = apres;
  }
  return chemin;
}

const BITUME = c(0xa09c93), BORDURE = c(0xd9d2c1), LIGNE = c(0xf6f1e2), CHEMIN = c(0xd9c197), ORNIERE = c(0xc6ab80);

/** Les routes : un ruban posé sur le sol, une bordure claire de chaque côté, des tirets au milieu. */
export function poserRoutes(f: Fusion) {
  const ruban = (r: Route, de: number, a: number, y: number, teinte: THREE.Color, tirets = false) => {
    const chemin = tracer(r.points), longueur = chemin.getLength(), n = Math.max(2, Math.round(longueur / 0.8));
    const p: number[] = [], t: number[] = [], index: number[] = [];
    const pts = chemin.getSpacedPoints(n);
    pts.forEach((q, i) => {
      const s = new THREE.Vector3().subVectors(pts[Math.min(n, i + 1)]!, pts[Math.max(0, i - 1)]!).normalize();
      for (const cote of [de, a]) {
        const x = q.x - s.z * cote, z = q.z + s.x * cote;
        p.push(x, Math.max(0, hauteur(x, z)) + y, z); t.push(teinte.r, teinte.g, teinte.b);
      }
      if (i && (!tirets || i % 4 < 2)) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    });
    f.triangles(p, t, index);
  };
  // Les bordures de toutes les routes d'abord, puis les chaussées : aux carrefours, rien ne dépasse.
  ROUTES.forEach((r, i) => { if (!r.chemin) ruban(r, -r.largeur / 2 - 0.16, r.largeur / 2 + 0.16, 0.05 + i * 0.001, BORDURE); });
  ROUTES.forEach((r, i) => {
    const l = r.largeur / 2;
    if (r.chemin) { ruban(r, -l, l, 0.045, CHEMIN); for (const s of [-0.38, 0.38]) ruban(r, s - 0.12, s + 0.12, 0.055, ORNIERE); return; }
    ruban(r, -l, l, 0.07 + i * 0.001, BITUME);
    if (r.largeur > 2.3) ruban(r, -0.045, 0.045, 0.09, LIGNE, true);
  });
}

/** L'eau : le lac et la rivière, avec la hauteur du fond sous chaque point (l'écume suit la rive). */
export function geometrieEau(): THREE.BufferGeometry {
  const p: number[] = [], fond: number[] = [], lac: number[] = [], index: number[] = [];
  const grille = (nx: number, ny: number, place: (a: number, b: number) => [number, number], estLac: boolean) => {
    const debut = p.length / 3;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const [x, z] = place(i / nx, j / ny);
      p.push(x, estLac ? 0 : NIVEAU_RIVIERE, z);
      // Un creux du pré, à côté du lac, n'est pas le lac : sa rive ne suit que la cuvette.
      fond.push(estLac ? Math.max(hauteur(x, z), cuvette(x, z)) : lit(x, z)); lac.push(estLac ? 1 : 0);
      if (i && j) { const k = debut + j * (nx + 1) + i; index.push(k - nx - 2, k - 1, k - nx - 1, k - nx - 1, k - 1, k); }
    }
  };
  const r = 1.12;
  grille(56, 40, (a, b) => [LAC.x + (a * 2 - 1) * LAC.rx * r, LAC.z + (b * 2 - 1) * LAC.rz * r], true);
  grille(160, 18, (a, b) => { const u = (a * 2 - 1) * MONDE.u; return versSol(u, riviereV(u) + (b * 2 - 1) * 5); }, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('aFond', new THREE.Float32BufferAttribute(fond, 1));
  g.setAttribute('aLac', new THREE.Float32BufferAttribute(lac, 1));
  g.setIndex(index);
  return g;
}
