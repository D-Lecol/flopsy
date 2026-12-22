/**
 * Charger les modèles 3D et fondre ensemble tout ce qui ne bouge pas.
 * Les fichiers (public/modeles/*.glb) viennent de Blender (`bun run jeu:blender`, puis `bun run jeu:modeles`).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ECHELLE_LUMIERE, lumiereSur } from './matieres.js';

/** Les genres de faces, rangés dans `teinte.a` (voir matiereFixe). */
export const GENRE = { ordinaire: 0, sol: 0.5, lumiere: 1 } as const;
export type Famille = 'nature' | 'ville' | 'animaux' | 'energie' | 'campus' | 'salle';

export interface Modele {
  nom: string;
  /** Position, normale, teinte (couleur et genre), code du morceau (animaux) et ordre des sommets. */
  corps: THREE.BufferGeometry;
  /** Les vitres (la cloison de la salle), dessinées à part : elles sont transparentes. */
  verre?: THREE.BufferGeometry;
  /** Les endroits utiles, nommés dans Blender : où sort la fumée, où est chaque puce, par où passe un câble… */
  points: Record<string, number[][]>;
  chemins: Record<string, number[][][]>;
}

const lecteur = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

export async function charger(famille: Famille): Promise<Map<string, Modele>> {
  const { scene } = await lecteur.loadAsync(`./modeles/${famille}.glb`);
  scene.updateMatrixWorld(true);
  const r = new Map<string, Modele>();
  for (const noeud of scene.children) {
    const brut = JSON.parse((noeud.userData.points as string | undefined) ?? '{}') as Record<string, unknown[]>;
    const points: Modele['points'] = {}, chemins: Modele['chemins'] = {};
    for (const [nom, liste] of Object.entries(brut)) {
      if (Array.isArray((liste[0] as unknown[])[0])) chemins[nom] = liste as number[][][]; else points[nom] = liste as number[][];
    }
    const pieces: THREE.Mesh[] = [];
    noeud.traverse((o) => { if ((o as THREE.Mesh).isMesh) pieces.push(o as THREE.Mesh); });
    const est = (nom: string) => (p: THREE.Mesh) => (p.material as THREE.Material).name === nom;
    const verre = pieces.filter(est('verre'));
    r.set(noeud.name, { nom: noeud.name, corps: assembler(pieces.filter((p) => !est('verre')(p))), verre: verre.length ? assembler(verre) : undefined, points, chemins });
  }
  return r;
}

/** Réunit les morceaux d'un modèle (matière mate, lumières) en une géométrie, avec des nombres simples à relire. */
function assembler(pieces: THREE.Mesh[]): THREE.BufferGeometry {
  let sommets = 0, coins = 0;
  for (const p of pieces) { sommets += p.geometry.attributes.position!.count; coins += p.geometry.index!.count; }
  const position = new Float32Array(sommets * 3), normale = new Float32Array(sommets * 3), teinte = new Float32Array(sommets * 4), code = new Float32Array(sommets), index = new Uint32Array(coins);
  let s = 0, c = 0, avecCode = false;
  const v = new THREE.Vector3(), rotation = new THREE.Matrix3();
  for (const p of pieces) {
    const g = p.geometry, pos = g.attributes.position!, nor = g.attributes.normal, cou = g.attributes.color!, uv = g.attributes.uv;
    const genre = (p.material as THREE.Material).name === 'lueur' ? GENRE.lumiere : GENRE.ordinaire;
    rotation.getNormalMatrix(p.matrixWorld);
    for (let i = 0; i < g.index!.count; i++) index[c++] = g.index!.getX(i) + s;
    for (let i = 0; i < pos.count; i++, s++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(p.matrixWorld).toArray(position, s * 3);
      if (nor) v.fromBufferAttribute(nor, i).applyMatrix3(rotation).normalize().toArray(normale, s * 3); else normale[s * 3 + 1] = 1;
      teinte[s * 4] = cou.getX(i); teinte[s * 4 + 1] = cou.getY(i); teinte[s * 4 + 2] = cou.getZ(i); teinte[s * 4 + 3] = genre;
      if (uv) { code[s] = uv.getX(i); avecCode = true; }
    }
  }
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.BufferAttribute(position, 3));
  r.setAttribute('normal', new THREE.BufferAttribute(normale, 3));
  r.setAttribute('teinte', new THREE.BufferAttribute(teinte, 4));
  if (avecCode) r.setAttribute('code', new THREE.BufferAttribute(code, 1));
  r.setIndex(new THREE.BufferAttribute(index, 1));
  return r;
}

export interface Pose { x?: number; y?: number; z?: number; rot?: number; taille?: number; tailleX?: number }
const HAUT = new THREE.Vector3(0, 1, 0);
export function matrice({ x = 0, y = 0, z = 0, rot = 0, taille = 1, tailleX = 1 }: Pose) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(HAUT, (rot * Math.PI) / 180), new THREE.Vector3(taille * tailleX, taille, taille));
}

/**
 * Fond ensemble des objets qui ne bougent pas : tout un quartier devient un seul dessin pour la carte graphique. Au
 * passage, chaque sommet reçoit sa lumière : le ciel et le soleil ne changent jamais, inutile de les recalculer ensuite.
 */
export class Fusion {
  private readonly position: number[] = [];
  private readonly teinte: number[] = [];
  private readonly index: number[] = [];

  /** `sol` : la hauteur du terrain à cet endroit ; les faces plates juste au-dessus reçoivent les ombres peintes. */
  poser(m: Modele, pose: Pose, sol = pose.y ?? 0) {
    const mat = matrice(pose), tourne = new THREE.Matrix3().getNormalMatrix(mat), g = m.corps;
    const pos = g.attributes.position!, nor = g.attributes.normal!, cou = g.attributes.teinte!, debut = this.position.length / 3;
    const p = new THREE.Vector3(), n = new THREE.Vector3(), l = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(mat);
      n.fromBufferAttribute(nor, i).applyMatrix3(tourne).normalize();
      this.position.push(p.x, p.y, p.z);
      const genre = cou.getW(i);
      if (genre > 0.75) { this.teinte.push(cou.getX(i), cou.getY(i), cou.getZ(i), GENRE.lumiere); continue; }
      lumiereSur(n.x, n.y, n.z, l);
      this.teinte.push((cou.getX(i) * l.r) / ECHELLE_LUMIERE, (cou.getY(i) * l.g) / ECHELLE_LUMIERE, (cou.getZ(i) * l.b) / ECHELLE_LUMIERE, n.y > 0.9 && p.y - sol < 0.6 ? GENRE.sol : GENRE.ordinaire);
    }
    for (let i = 0; i < g.index!.count; i++) this.index.push(g.index!.getX(i) + debut);
  }

  /** Ajoute des triangles faits à la main (routes, terrain) : positions, et une couleur par sommet, pas encore éclairée. */
  triangles(positions: number[], couleurs: number[], index: number[], normales?: number[], genre: number = GENRE.sol) {
    const debut = this.position.length / 3, l = new THREE.Color();
    for (let i = 0; i < positions.length / 3; i++) {
      this.position.push(positions[i * 3]!, positions[i * 3 + 1]!, positions[i * 3 + 2]!);
      lumiereSur(normales?.[i * 3] ?? 0, normales?.[i * 3 + 1] ?? 1, normales?.[i * 3 + 2] ?? 0, l);
      this.teinte.push((couleurs[i * 3]! * l.r) / ECHELLE_LUMIERE, (couleurs[i * 3 + 1]! * l.g) / ECHELLE_LUMIERE, (couleurs[i * 3 + 2]! * l.b) / ECHELLE_LUMIERE, genre);
    }
    for (const i of index) this.index.push(i + debut);
  }

  /** La géométrie fondue : 20 octets par sommet (position, et couleur sur 16 bits). */
  finir(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute('teinte', new THREE.BufferAttribute(Uint16Array.from(this.teinte, (v) => Math.round(Math.min(1, Math.max(0, v)) * 65535)), 4, true));
    g.setIndex(this.position.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.index), 1) : new THREE.BufferAttribute(new Uint16Array(this.index), 1));
    g.computeBoundingSphere();
    return g;
  }
}
