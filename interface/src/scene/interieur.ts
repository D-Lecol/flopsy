/**
 * La salle des serveurs : la même, qu'on la regarde de loin sur le campus ou qu'on y soit entré.
 * Le décor vient de Blender (blender/salle.py), éclairé d'avance. Ici, ce qui vit : les puces et leurs voyants, l'air
 * froid et l'air chaud, les tuyaux et les câbles qui descendent dans chaque baie.
 */
import * as THREE from 'three';
import { Tuyauterie } from './flux.js';
import { matiereAir, matiereDedans, matiereLueur, matierePuces, matiereVerre } from './matieres.js';
import type { Modele } from './modeles.js';
import { hasard, SALLE } from './plan.js';

export const COULEUR_PALIER = { petit: 0x2fd3c6, moyen: 0xa086ff, grand: 0xff9a3a } as const;
export type NomPalier = keyof typeof COULEUR_PALIER;
export const NOMS_PALIERS = ['petit', 'moyen', 'grand'] as const;
/** Ce que la scène doit savoir des puces : combien en tout, dans combien de baies, et combien pour chaque IA. */
export interface EtatPuces { total: number; baies: number; parPalier: Record<NomPalier, number> }

/** Une boîte ou un voyant : un rectangle tourné vers l'avant (+z). */
class Rectangles {
  readonly position: number[] = []; readonly uv: number[] = []; readonly index: number[] = [];
  readonly extra: Record<string, { n: number; valeurs: number[] }> = {};
  poser(coins: number[][], extra: Record<string, number[]>) {
    const d = this.position.length / 3;
    for (const [i, c] of coins.entries()) { this.position.push(...(c as [number, number, number])); this.uv.push(i === 1 || i === 2 ? 1 : 0, i > 1 ? 1 : 0); }
    for (const [nom, v] of Object.entries(extra)) { const e = (this.extra[nom] ??= { n: v.length, valeurs: [] }); for (let i = 0; i < 4; i++) e.valeurs.push(...v); }
    this.index.push(d, d + 1, d + 2, d, d + 2, d + 3);
  }
  face(x: number, y: number, z: number, l: number, h: number, extra: Record<string, number[]>) {
    this.poser([[x - l / 2, y - h / 2, z], [x + l / 2, y - h / 2, z], [x + l / 2, y + h / 2, z], [x - l / 2, y + h / 2, z]], extra);
  }
  geometrie() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    for (const [nom, e] of Object.entries(this.extra)) g.setAttribute(nom, new THREE.Float32BufferAttribute(e.valeurs, e.n));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}

const rvb = (hex: number, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; };

export class Salle {
  readonly groupe = new THREE.Group();
  readonly puces = matierePuces();
  readonly lueurs = matiereLueur();
  readonly air = matiereAir();
  /** Les géométries qui font de l'ombre dehors (les murs). */
  readonly murs: THREE.BufferGeometry;
  private readonly baies: [THREE.InstancedMesh, THREE.InstancedMesh];
  private maillePuces = new THREE.Mesh(new THREE.BufferGeometry(), this.puces);
  private mailleLueurs = new THREE.Mesh(new THREE.BufferGeometry(), this.lueurs);
  private mailleAir: THREE.Mesh<THREE.InstancedBufferGeometry> | null = null;
  private mailleDescentes: THREE.Mesh;
  /** Où sont les baies (repère de la salle) : rangée de devant d'abord. */
  readonly emplacements: number[][];
  nombre = -1;
  private etat = '';
  private signature: EtatPuces = { total: 0, baies: 0, parPalier: { petit: 0, moyen: 0, grand: 0 } };

  constructor(private readonly modeles: Map<string, Modele>, flux: THREE.ShaderMaterial) {
    const dedans = matiereDedans(), salle = modeles.get('salle')!, gpu = modeles.get('baie-gpu')!, stock = modeles.get('baie-stockage')!;
    this.groupe.position.set(SALLE.x, SALLE.y, SALLE.z);
    this.murs = salle.corps;
    this.groupe.add(new THREE.Mesh(salle.corps, dedans));
    this.emplacements = salle.points.emplacements!;
    this.baies = [new THREE.InstancedMesh(gpu.corps, dedans, 12), new THREE.InstancedMesh(stock.corps, dedans, 12)];
    this.mailleDescentes = new THREE.Mesh(new THREE.BufferGeometry(), flux);
    const vitre = new THREE.Mesh(salle.verre!, matiereVerre());
    vitre.renderOrder = 4;
    this.mailleLueurs.renderOrder = 5;
    for (const o of [...this.baies, this.maillePuces, this.mailleLueurs, this.mailleDescentes]) { o.frustumCulled = false; this.groupe.add(o); }
    this.groupe.add(vitre);
  }

  /** Met la salle à jour : le nombre de baies (une partie de professeur peut en avoir 1 à 12), puis la couleur des puces. */
  maj(e: EtatPuces) {
    const cle = JSON.stringify(e);
    if (cle === this.etat) return;
    this.etat = cle; this.signature = e;
    const n = Math.max(1, Math.min(12, Math.round(e.baies)));
    if (n !== this.nombre) { this.nombre = n; this.installer(n); }
    this.colorer();
  }

  /** La couleur de chaque puce, dans le même ordre que la grille du tableau de bord : petite, moyenne, grande IA. */
  private colorer() {
    const { total, parPalier } = this.signature, places = this.nombre * 32;
    const quel = (i: number): NomPalier | null => {
      const k = Math.floor((i * total) / places);
      return k < parPalier.petit ? 'petit' : k < parPalier.petit + parPalier.moyen ? 'moyen' : k < parPalier.petit + parPalier.moyen + parPalier.grand ? 'grand' : null;
    };
    const a = this.maillePuces.geometry.attributes.aCouleur as THREE.BufferAttribute, noir = [0, 0, 0];
    for (let i = 0; i < places; i++) { const p = quel(i), c = p ? rvb(COULEUR_PALIER[p]) : noir; for (let k = 0; k < 4; k++) a.setXYZ(i * 4 + k, c[0]!, c[1]!, c[2]!); }
    a.needsUpdate = true;
    // La lueur de chaque serveur (8 puces) sur ce qui l'entoure.
    const l = this.mailleLueurs.geometry.attributes.aCouleur as THREE.BufferAttribute;
    for (let s = 0; s < this.nombre * 4; s++) {
      const c = [0, 0, 0];
      for (let k = 0; k < 8; k++) { const p = quel(s * 8 + k); if (p) rvb(COULEUR_PALIER[p], 1 / 8).forEach((v, j) => { c[j]! += v; }); }
      for (let k = 0; k < 4; k++) { l.setXYZ(s * 8 + k, c[0]! * 0.3, c[1]! * 0.3, c[2]! * 0.3); l.setXYZ(s * 8 + 4 + k, c[0]! * 0.13, c[1]! * 0.13, c[2]! * 0.13); }
    }
    l.needsUpdate = true;
  }

  /** Le milieu des puces d'une IA (pour y accrocher son étiquette), ou null si elle n'en occupe aucune. */
  milieu(palier: NomPalier): THREE.Vector3 | null {
    const { total, parPalier } = this.signature, places = this.nombre * 32;
    if (!parPalier[palier] || !total) return null;
    const avant = palier === 'petit' ? 0 : palier === 'moyen' ? parPalier.petit : parPalier.petit + parPalier.moyen;
    const baie = (((avant + parPalier[palier] / 2) / total) * places) / 32, e = this.emplacements[Math.min(this.nombre - 1, Math.floor(baie))]!;
    return new THREE.Vector3(SALLE.x + e[0]!, SALLE.y + 2.75, SALLE.z + e[2]! + 0.5);
  }

  private installer(n: number) {
    const { modeles, emplacements } = this, gpu = modeles.get('baie-gpu')!, stock = modeles.get('baie-stockage')!, salle = modeles.get('salle')!;
    // Les baies de calcul d'abord ; la rangée du fond, si elle est libre, sert au stockage des données.
    const calcul = emplacements.slice(0, n), stockage = n <= 6 ? emplacements.slice(6) : [];
    for (const [k, liste] of [calcul, stockage].entries()) {
      const im = this.baies[k]!;
      im.count = liste.length; im.visible = liste.length > 0;
      liste.forEach((e, i) => im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(e[0]!, e[1]!, e[2]!)));
      im.instanceMatrix.needsUpdate = true;
    }
    const alea = hasard(23);

    // Les puces, puis les voyants (stockage, réseau, électricité).
    const p = new Rectangles();
    for (const e of calcul) for (const q of gpu.points.puces!) p.face(e[0]! + q[0]!, e[1]! + q[1]! - 0.03, e[2]! + q[2]! + 0.004, 0.172, 0.182, { aCouleur: [0, 0, 0], aPuce: [alea(), 1] });
    const voyant = (x: number, y: number, z: number, l: number, h: number, couleur: number) => p.face(x, y, z, l, h, { aCouleur: rvb(couleur), aPuce: [alea(), 0] });
    for (const e of stockage) for (const q of stock.points.voyants!) voyant(e[0]! + q[0]!, e[1]! + q[1]!, e[2]! + q[2]! + 0.012, 0.045, 0.02, alea() < 0.15 ? 0xffb347 : 0x5fe3a1);
    for (const q of salle.points.voyants!) voyant(q[0]!, q[1]!, q[2]! + 0.01, 0.05, 0.05, 0x6fe58f);
    this.maillePuces.geometry.dispose();
    this.maillePuces.geometry = p.geometrie();

    // Les lueurs : devant chaque serveur, au sol devant la baie, puis les rayons des lampes.
    const l = new Rectangles();
    for (const e of calcul) for (let s = 0; s < 4; s++) {
      const y = 0.42 + s * 0.567, z = e[2]! + 0.62;
      l.face(e[0]!, y, z, 1.7, 1.0, { aCouleur: [0, 0, 0], aForme: [0] });
      l.poser([[e[0]! - 0.95, 0.015, e[2]! + 1.9], [e[0]! + 0.95, 0.015, e[2]! + 1.9], [e[0]! + 0.95, 0.015, e[2]! + 0.1], [e[0]! - 0.95, 0.015, e[2]! + 0.1]], { aCouleur: [0, 0, 0], aForme: [0] });
    }
    salle.points.lampes!.forEach((q, i) => {
      const [longueur, rot] = salle.points.lampesTaille![i]! as [number, number], [x, y, z] = q as [number, number, number];
      const blanc = rvb(0xfff0d0, 0.075), d = longueur / 2, bas = y - 2.6, ecart = 0.75;
      // Deux pans inclinés sous chaque réglette : un rayon de lumière, sans rien calculer.
      for (const s of [-1, 1]) l.poser(rot ? [[x + s * ecart, bas, z + d], [x + s * ecart, bas, z - d], [x, y, z - d], [x, y, z + d]] : [[x - d, bas, z + s * ecart], [x + d, bas, z + s * ecart], [x + d, y, z], [x - d, y, z]], { aCouleur: blanc, aForme: [1] });
      l.poser(rot ? [[x - 0.5, y, z + d + 0.4], [x + 0.5, y, z + d + 0.4], [x + 0.5, y, z - d - 0.4], [x - 0.5, y, z - d - 0.4]] : [[x - d - 0.4, y, z + 0.5], [x + d + 0.4, y, z + 0.5], [x + d + 0.4, y, z - 0.5], [x - d - 0.4, y, z - 0.5]], { aCouleur: rvb(0xffe9c0, 0.16), aForme: [0] });
    });
    this.mailleLueurs.geometry.dispose();
    this.mailleLueurs.geometry = l.geometrie();
    this.lueurs.side = THREE.DoubleSide;

    // Ce qui descend dans chaque baie : l'électricité et les données par les passe-câbles, l'eau froide et l'eau chaude.
    const t = new Tuyauterie(), haut = 2.52;
    for (const e of [...calcul, ...stockage]) {
      const [x, , z] = e as [number, number, number], depart = alea() * 3;
      t.tube('elec', [[x + 0.3, 3.07, z - 0.05], [x + 0.3, 3.07, z + 0.33], [x + 0.3, haut, z + 0.33]], 0.035, { depart });
      t.tube('fibre', [[x - 0.32, 3.07, z + 0.1], [x - 0.32, 3.07, z + 0.33], [x - 0.32, haut, z + 0.33]], 0.03, { depart });
    }
    for (const e of calcul) {
      const [x, , z] = e as [number, number, number], depart = alea() * 3;
      t.tube('eauFroide', [[x - 0.2, 3.18, z - 0.5], [x - 0.2, 3.18, z - 0.3], [x - 0.2, haut, z - 0.3]], 0.05, { coude: 0.14, depart });
      t.tube('eauChaude', [[x + 0.12, haut, z - 0.3], [x + 0.12, 3.32, z - 0.3], [x + 0.12, 3.32, z - 0.74], [x + 0.12, 3.18, z - 0.74]], 0.05, { coude: 0.14, depart });
    }
    this.mailleDescentes.geometry.dispose();
    this.mailleDescentes.geometry = t.finir();

    this.souffler(calcul, stockage);
  }

  /** L'air : froid, il sort des dalles percées et entre devant les baies ; chaud, il ressort et remonte aux climatiseurs. */
  private souffler(calcul: number[][], stockage: number[][]) {
    if (this.mailleAir) { this.mailleAir.geometry.dispose(); this.mailleAir.removeFromParent(); }
    const alea = hasard(41), a: number[] = [], b: number[] = [], c: number[] = [], d: number[] = [], teinte: number[] = [], suite: number[] = [];
    const trait = (A: number[], B: number[], C: number[], D: number[], couleur: number, k: number, vitesse: number) => { a.push(...A); b.push(...B); c.push(...C); d.push(...D); teinte.push(...rvb(couleur, k)); suite.push(alea(), vitesse); };
    const clims = this.modeles.get('salle')!.points.clims!;
    for (const [liste, n] of [[calcul, 13], [stockage, 4]] as const) for (const e of liste) for (let i = 0; i < n; i++) {
      const [x, , z] = e as [number, number, number], y = 0.35 + alea() * 1.9, dx = (alea() - 0.5) * 0.9, sol = z + 0.95 + alea() * 0.9;
      trait([x + dx, 0.02, sol], [x + dx, 0.02 + y * 0.75, sol], [x + dx, y, sol - 0.2], [x + dx, y, z + 0.6], 0x52b9ff, 0.62, 0.34 + alea() * 0.12);
      if (i % 2) continue;
      const clim = clims[Math.floor(alea() * clims.length)]!, h = 1.2 + alea() * 1.2;
      trait([x + dx, h, z - 0.62], [x + dx, 3.2, z - 1.1], [x + (clim[0]! - x) * 0.4, 4.3, z - 1.4], [clim[0]! + (alea() - 0.5) * 1.4, 3.05, clim[2]! + 0.42], 0xff7a35, 0.75, 0.16 + alea() * 0.05);
    }
    for (const q of clims) for (let i = 0; i < 9; i++) {
      const x = q[0]! + (alea() - 0.5) * 1.6;
      trait([x, 0.42, q[2]! + 0.5], [x, 0.4, q[2]! + 0.95], [x, 0.25, q[2]! + 1.2], [x, 0.0, q[2]! + 1.35 + alea() * 0.3], 0x52b9ff, 0.6, 0.5);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-4, -1, 0, 0, -1, 0, 0, 1, 0, -4, 1, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [nom, v, n] of [['aA', a, 3], ['aB', b, 3], ['aC', c, 3], ['aD', d, 3], ['aTeinte', teinte, 3], ['aSuite', suite, 2]] as const) g.setAttribute(nom, new THREE.InstancedBufferAttribute(new Float32Array(v), n));
    g.instanceCount = suite.length / 2;
    this.mailleAir = new THREE.Mesh(g, this.air);
    this.mailleAir.frustumCulled = false; this.mailleAir.renderOrder = 6;
    this.air.side = THREE.DoubleSide;
    this.groupe.add(this.mailleAir);
  }

  /** De dehors, ni l'air ni les rayons des lampes ne se voient : inutile de les dessiner. */
  montrerAir(visible: boolean) { if (this.mailleAir) this.mailleAir.visible = visible; }
}
