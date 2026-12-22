/**
 * Les arbres, les buissons, les herbes, les fleurs : des milliers de copies d'une trentaine de modèles.
 * Un seul dessin par modèle. On ne garde dans la carte graphique que les plantes à l'écran (la liste est refaite quand
 * la carte a glissé de quelques mètres), et des modèles plus simples quand elles sont petites à l'écran.
 */
import * as THREE from 'three';
import { matierePlante } from './matieres.js';
import type { Modele } from './modeles.js';
import type { Poseur } from './ombres.js';
import { hauteur, versEcran, type Plantations } from './plan.js';

/** Ce que la caméra voit du sol, dans le repère de l'écran (voir plan.ts). */
export interface Cadre { u0: number; u1: number; v0: number; v1: number }
/** Pixels par mètre au-dessous desquels les plantes simples suffisent (un arbre fait 4 m), avec un peu d'hystérésis. */
const SIMPLE = 15;
const MARGE = 7;

interface Lot { im: THREE.InstancedMesh; matrices: Float32Array; teintes: Float32Array; u: Float32Array; v: Float32Array; proche: THREE.BufferGeometry; simple: THREE.BufferGeometry }

export class Nature {
  private readonly lots: Lot[] = [];
  private dernier: Cadre | null = null;
  private simple = false;
  /** Pour peindre les ombres : tout ce qui en fait (arbres, buissons, rochers), sur toute la carte. */
  readonly poseurs: Poseur[] = [];

  constructor(scene: THREE.Object3D, modeles: Map<string, Modele>, plantations: Plantations) {
    const arbres = matierePlante(0.006, 0.42), herbes = matierePlante(0.09, 0.5), pierres = matierePlante(0, 0.42);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), haut = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    for (const [nom, places] of plantations) {
      const proche = modeles.get(nom)!.corps, simple = modeles.get(`${nom}-leger`)?.corps ?? proche, n = places.length;
      // Les plus proches de la caméra d'abord : ce qu'elles cachent n'est pas dessiné pour rien.
      places.sort((a, b) => b.x + b.z - a.x - a.z);
      const matrices = new Float32Array(n * 16), teintes = new Float32Array(n * 3), u = new Float32Array(n), v = new Float32Array(n);
      places.forEach((p, i) => {
        m.compose(new THREE.Vector3(p.x, hauteur(p.x, p.z) - 0.04, p.z), q.setFromAxisAngle(haut, p.rotation), new THREE.Vector3(p.taille, p.taille * (0.92 + 0.16 * p.clarte), p.taille)).toArray(matrices, i * 16);
        c.setRGB(0.9 + 0.2 * p.clarte, 0.93 + 0.13 * p.clarte, 0.88 + 0.16 * (1 - p.clarte)).toArray(teintes, i * 3);
        [u[i], v[i]] = versEcran(p.x, p.z);
      });
      const matiere = /feuillu|sapin|buisson/.test(nom) ? arbres : /rocher|galets/.test(nom) ? pierres : herbes;
      const im = new THREE.InstancedMesh(proche, matiere, n);
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.instanceColor.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false;
      scene.add(im);
      this.lots.push({ im, matrices, teintes, u, v, proche, simple });
      if (matiere !== herbes) this.poseurs.push({ geometrie: simple, matrices: new THREE.InstancedBufferAttribute(matrices, 16), nombre: n });
    }
  }

  /** Garde les plantes visibles dans ce cadre. Ne fait rien tant que la carte n'a presque pas bougé. */
  montrer(cadre: Cadre, pixelsParMetre: number) {
    const simple = pixelsParMetre < SIMPLE + (this.simple ? 1 : -1);
    if (simple !== this.simple) { this.simple = simple; for (const l of this.lots) l.im.geometry = simple ? l.simple : l.proche; }
    const d = this.dernier, e = MARGE * 0.6;
    if (d && Math.abs(d.u0 - cadre.u0) < e && Math.abs(d.u1 - cadre.u1) < e && Math.abs(d.v0 - cadre.v0) < e && Math.abs(d.v1 - cadre.v1) < e) return;
    this.dernier = { ...cadre };
    // En bas de l'écran, la cime d'un arbre se voit encore alors que son pied est sorti : marge plus grande.
    const u0 = cadre.u0 - MARGE, u1 = cadre.u1 + MARGE, v0 = cadre.v0 - MARGE, v1 = cadre.v1 + MARGE + 9;
    for (const l of this.lots) {
      const mat = l.im.instanceMatrix.array as Float32Array, tei = l.im.instanceColor!.array as Float32Array;
      let k = 0;
      for (let i = 0; i < l.u.length; i++) {
        if (l.u[i]! < u0 || l.u[i]! > u1 || l.v[i]! < v0 || l.v[i]! > v1) continue;
        mat.set(l.matrices.subarray(i * 16, i * 16 + 16), k * 16); tei.set(l.teintes.subarray(i * 3, i * 3 + 3), k * 3); k++;
      }
      l.im.count = k; l.im.visible = k > 0;
      if (!k) continue;
      l.im.instanceMatrix.clearUpdateRanges(); l.im.instanceMatrix.addUpdateRange(0, k * 16); l.im.instanceMatrix.needsUpdate = true;
      l.im.instanceColor!.clearUpdateRanges(); l.im.instanceColor!.addUpdateRange(0, k * 3); l.im.instanceColor!.needsUpdate = true;
    }
  }
}
