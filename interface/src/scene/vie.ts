/**
 * Ce qui bouge sur la carte : les animaux de la ferme, les gens, les voitures, le tracteur, les oiseaux, les
 * ventilateurs, la fumée et la vapeur. Ici, on décide seulement où va chacun ; chaque espèce est un seul dessin, et ses
 * gestes (pas, bras, tête, queue, roues) se font dans la carte graphique (matiereVivante, matiereMobile).
 */
import * as THREE from 'three';
import { matiereMobile, matierePales, matierePanache, matiereTache, matiereVivante } from './matieres.js';
import type { Modele } from './modeles.js';
import type { Modeles } from './monde.js';
import { CENTRALE, CHAMPS, chaussee, DC, ENCLOS, hasard, hauteur, RECYCLAGE, ROUTES, SALLE } from './plan.js';
import { tracer } from './terrain.js';

const alea = hasard(99);
const HAUT = new THREE.Vector3(0, 1, 0), COTE = new THREE.Vector3(0, 0, 1);
/** Des copies d'un modèle vivant, avec un geste par copie (voir matiereVivante). */
class Troupe {
  readonly im: THREE.InstancedMesh;
  readonly gestes: THREE.InstancedBufferAttribute;
  constructor(modele: Modele, readonly nombre: number) {
    const g = modele.corps.clone();
    this.gestes = new THREE.InstancedBufferAttribute(new Float32Array(nombre * 4), 4);
    g.setAttribute('aGeste', this.gestes);
    this.im = new THREE.InstancedMesh(g, matiereVivante({ hanches: modele.points.hanches?.[0], cou: modele.points.cou?.[0], epaule: modele.points.epaule?.[0], queue: modele.points.queue?.[0] }), nombre);
    this.im.frustumCulled = false;
  }
}

/** Une bête, dans son pré (centre et demi-tailles où elle peut aller). `vitesse` : sa marche, en mètres par seconde. */
interface Bete { troupe: Troupe; rang: number; taille: number; rayon: number; tache: number; x: number; z: number; cap: number; capVoulu: number; vers: [number, number] | null; attente: number; pas: number; ampleur: number; tete: number; allure: number; vitesse: number; picore: boolean; trotte: boolean; pre: Pre }
interface Pre { x: number; z: number; l: number; p: number }
/**
 * Une personne : une promenade (des points de passage, aller et retour), ou un poste fixe. `dedans` : dans la salle des
 * serveurs. `geste`, ce que font ses bras : devant un écran, avec une tablette, en jetant du grain aux poules.
 */
interface Personne { troupe: Troupe; rang: number; tache: number; ronde: [number, number][]; y: number; dedans: boolean; vitesse: number; taille: number; geste?: 'travail' | 'tablette' | 'grain'; etape: number; sens: 1 | -1; x: number; z: number; cap: number; pause: number; pas: number; ampleur: number }
interface Vehicule { im: THREE.InstancedMesh; roule: THREE.InstancedBufferAttribute; rang: number; tache: number; d: number; sens: 1 | -1; vitesse: number }
/** Le tracteur tourne dans le champ labouré : deux longs côtés, deux demi-tours. */
const LABOUR = (() => { const [x, z] = CHAMPS.find((c) => c[2] === 'labour')!; return { x, z, droit: 5.4, rayon: 1.7 }; })();

export class Vie {
  readonly pales = matierePales();
  readonly panaches = matierePanache();
  private readonly taches: THREE.InstancedMesh;
  private readonly betes: Bete[] = [];
  private readonly gens: Personne[] = [];
  private readonly voitures: Vehicule[] = [];
  private readonly tracteur: Vehicule;
  private readonly seulementDehors: THREE.Object3D[];
  private readonly rue: THREE.Vector3[];
  /** À chaque pas de la rue : de combien elle tourne, et donc à quelle vitesse on y roule. */
  private readonly virage: Float32Array; private readonly allure: Float32Array;
  private readonly pasRue = 0.5;
  private readonly oiseaux: Troupe;
  private vol: { x: number; z: number; dx: number; dz: number; y: number; debut: number } | null = null;
  private prochainVol = 6;
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly penche = new THREE.Quaternion(); private readonly p = new THREE.Vector3(); private readonly e = new THREE.Vector3();

  constructor(scene: THREE.Object3D, m: Modeles) {
    const nbTaches = 64;
    const rond = new THREE.PlaneGeometry(2, 2); rond.rotateX(-Math.PI / 2);
    this.taches = new THREE.InstancedMesh(rond, matiereTache(), nbTaches);
    this.taches.frustumCulled = false; this.taches.renderOrder = 2;
    let tache = 0;

    const [haut, bas] = ENCLOS, pre = (e: Pre, l: number, p: number): Pre => ({ x: e.x, z: e.z, l: e.l - l, p: e.p - p });
    // Les poules sont en liberté dans l'allée, entre les deux enclos.
    const allee: Pre = { x: haut.x, z: (haut.z + haut.p + bas.z - bas.p) / 2, l: 3.9, p: 0.62 };
    for (const [nom, n, e, taille, rayon, vitesse] of [['mouton', 8, pre(haut, 1, 0.8), 1, 0.62, 0.75], ['vache', 4, pre(bas, 1.2, 1), 1, 0.95, 0.6], ['cheval', 2, pre(bas, 1.2, 1), 0.95, 0.95, 0.9], ['poule-1', 3, allee, 1.35, 0.3, 0.8], ['poule-2', 3, allee, 1.35, 0.3, 0.8]] as const) {
      const troupe = new Troupe(m.animaux.get(nom)!, n), picore = nom.startsWith('poule');
      troupe.im.geometry.computeBoundingBox();
      for (let i = 0; i < n; i++) {
        const x = e.x + (alea() - 0.5) * 2 * e.l, z = e.z + (alea() - 0.5) * 2 * e.p, cap = alea() * 6.28;
        this.betes.push({ troupe, rang: i, taille: taille * (0.92 + alea() * 0.12), rayon, tache: tache++, x, z, cap, capVoulu: cap, vers: null, attente: alea() * 7, pas: alea() * 6, ampleur: 0, tete: 0, allure: vitesse, vitesse, picore, trotte: nom === 'cheval', pre: e });
      }
      scene.add(troupe.im);
    }

    const s = (x: number, z: number): [number, number] => [SALLE.x + x, SALLE.z + z], c = (x: number, z: number): [number, number] => [DC.x + x, DC.z + z];
    type Role = Partial<Personne> & { ronde: [number, number][] };
    const dansLaSalle = (r: Role): Role => ({ y: SALLE.y, dedans: true, ...r }), campus = (r: Role): Role => ({ y: 0.2, ...r });
    const roles: [string, Role][] = [
      ['technicien-1', dansLaSalle({ ronde: [s(-4.2, 4.9), s(-1.5, 4), s(1.2, 4), s(3.4, 4.6)] })],
      ['technicien-2', dansLaSalle({ ronde: [s(-4.3, 0.35), s(-1, 0.2), s(2.6, 0.2)], geste: 'tablette' })],
      ['technicien-3', dansLaSalle({ ronde: [s(6.1, 5.25)], geste: 'travail', cap: Math.PI })],
      ['technicien-1', campus({ ronde: [c(4.2, 4.45), c(-3, 4.45), c(-11.5, 4.45)] })],
      ['technicien-2', campus({ ronde: [c(4.5, 8.6), c(4.5, 0.6), c(4.5, -7.6)], geste: 'tablette' })],
      ['technicien-3', campus({ ronde: [[RECYCLAGE.x - 3.6, RECYCLAGE.z + 3.5], [RECYCLAGE.x + 3.4, RECYCLAGE.z + 3.5]] })],
      // En ville, sur les bords des deux rues ; et quelqu'un qui marche le long des champs.
      ['passant-1', { ronde: [[-57, 19.35], [-44, 19.35], [-28, 19.35]] }],
      ['passant-1', { ronde: [[-26, 19.35], [-12.6, 19.35]], vitesse: 0.95 }],
      ['passant-2', { ronde: [[-13, 22.65], [-21.8, 22.65], [-22.4, 23.4], [-22.4, 41], [-22.4, 60]], vitesse: 1.15 }],
      ['passant-2', { ronde: [[-25.6, 45], [-25.6, 66]] }],
      ['passant-3', { ronde: [[-37.2, 22.65], [-26.4, 22.65], [-25.6, 23.6], [-25.6, 42]], vitesse: 1.3, taille: 0.92 }],
      ['passant-3', { ronde: [[-57, 22.65], [-41, 22.65]], vitesse: 1.35, taille: 0.88 }],
      ['passant-2', { ronde: [[-4, 15.4], [18, 15.4], [43, 15.4]], vitesse: 1.25 }],
      ['fermier', { ronde: [[allee.x - 4.2, allee.z], [allee.x - 1.4, allee.z], [allee.x + 1.4, allee.z], [allee.x + 4.2, allee.z]], geste: 'grain', vitesse: 0.8 }],
    ];
    const troupes = new Map<string, Troupe>(), rangs = new Map<string, number>();
    for (const [nom, r] of roles) {
      if (!troupes.has(nom)) { const n = new Troupe(m.animaux.get(nom)!, roles.filter((x) => x[0] === nom).length); troupes.set(nom, n); scene.add(n.im); }
      const rang = rangs.get(nom) ?? 0, depart = Math.floor(alea() * r.ronde.length); rangs.set(nom, rang + 1);
      const [x, z] = r.ronde[depart]!;
      this.gens.push({ y: 0.04, dedans: false, vitesse: 1, taille: 1.18, cap: alea() * 6, ...r, troupe: troupes.get(nom)!, rang, tache: tache++, x, z, etape: depart, sens: 1, pause: alea() * 3, pas: 0, ampleur: 0 });
    }

    // Les voitures : elles traversent la carte par la rue principale, chacune à droite de la chaussée.
    this.rue = tracer(ROUTES[0]!.points).getSpacedPoints(Math.round(tracer(ROUTES[0]!.points).getLength() / this.pasRue));
    const fin = this.rue.length - 1, cap = (i: number) => { const a = this.rue[Math.max(0, i - 2)]!, b = this.rue[Math.min(fin, i + 2)]!; return Math.atan2(b.x - a.x, b.z - a.z); };
    this.virage = Float32Array.from(this.rue, (_, i) => { const d = cap(Math.min(fin, i + 3)) - cap(Math.max(0, i - 3)); return Math.atan2(Math.sin(d), Math.cos(d)); });
    // On freine avant le virage et on repart après : la vitesse d'un endroit tient compte de ce qu'il y a 5 m autour.
    this.allure = Float32Array.from(this.rue, (_, i) => { let v = 0; for (let k = -10; k <= 10; k++) v += Math.abs(this.virage[Math.max(0, Math.min(fin, i + k))]!) / 21; return 1 - Math.min(0.55, v * 0.8); });
    const longueur = fin * this.pasRue, mobile = matiereMobile(), mailles = new Map<string, [THREE.InstancedMesh, THREE.InstancedBufferAttribute]>();
    const vehicule = (nom: string, combien: number, sens: 1 | -1, d: number, vitesse: number): Vehicule => {
      if (!mailles.has(nom)) {
        const g = m.ville.get(nom)!.corps.clone(), roule = new THREE.InstancedBufferAttribute(new Float32Array(combien * 2), 2);
        g.setAttribute('aRoule', roule);
        const im = new THREE.InstancedMesh(g, mobile, combien); im.count = 0; im.frustumCulled = false; mailles.set(nom, [im, roule]); scene.add(im);
      }
      const [im, roule] = mailles.get(nom)!;
      return { im, roule, rang: im.count++, tache: tache++, d, sens, vitesse };
    };
    const file: [string, 1 | -1, number][] = [['voiture-1', 1, 0.33], ['voiture-2', 1, 0.72], ['voiture-3', -1, 0.42], ['voiture-1', -1, 0.8], ['camion', -1, 0.12], ['voiture-2', -1, 0.62], ['voiture-3', 1, 0.52]];
    for (const [nom, sens, depart] of file) this.voitures.push(vehicule(nom, file.filter((r) => r[0] === nom).length, sens, depart * longueur, sens > 0 ? 4.6 : 4.1));
    this.tracteur = vehicule('tracteur', 1, 1, 0, 1.1);

    this.oiseaux = new Troupe(m.animaux.get('oiseau')!, 7);
    this.oiseaux.im.visible = false;
    scene.add(this.oiseaux.im);
    this.taches.count = tache;
    scene.add(this.taches);

    this.seulementDehors = [...this.betes.map((b) => b.troupe.im), ...this.gens.filter((g) => !this.gens.some((o) => o.dedans && o.troupe === g.troupe)).map((g) => g.troupe.im), ...this.voitures.map((v) => v.im), this.tracteur.im];
    this.poserLesPales(scene, m);
    this.poserLesPanaches(scene, m);
  }

  private poserLesPales(scene: THREE.Object3D, m: Modeles) {
    const campus = m.campus.get('campus')!, batiment = m.campus.get('batiment')!, salle = m.salle.get('salle')!, dehors = campus.points.ventilos!, dedans = salle.points.ventilosMur!, dessus = batiment.points.ventilos!;
    const g = m.campus.get('pales')!.corps.clone(), n = dehors.length + dedans.length + dessus.length, groupe = new Float32Array(n);
    const im = new THREE.InstancedMesh(g, this.pales, n), droit = new THREE.Quaternion(), mur = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    dehors.forEach((p, i) => { const r = campus.points.ventilosBord![i]![0]! - p[0]!; groupe[i] = r > 0.6 ? 0 : 1; im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(DC.x + p[0]!, p[1]!, DC.z + p[2]!), droit, new THREE.Vector3(r, r, r))); });
    dedans.forEach((p, i) => { groupe[dehors.length + i] = 2; im.setMatrixAt(dehors.length + i, new THREE.Matrix4().compose(new THREE.Vector3(SALLE.x + p[0]!, SALLE.y + p[1]!, SALLE.z + p[2]!), mur, new THREE.Vector3(0.33, 0.33, 0.33))); });
    dessus.forEach((p, k) => { const i = dehors.length + dedans.length + k, r = batiment.points.ventilosBord![k]![0]! - p[0]!; groupe[i] = 3; im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(SALLE.x + p[0]!, p[1]!, SALLE.z + p[2]!), droit, new THREE.Vector3(r, r, r))); });
    g.setAttribute('aGroupe', new THREE.InstancedBufferAttribute(groupe, 1));
    im.frustumCulled = false;
    scene.add(im);
  }

  private poserLesPanaches(scene: THREE.Object3D, m: Modeles) {
    const origine: number[] = [], bouffee: number[] = [], genre: number[] = [];
    const panache = (p: number[], x: number, z: number, n: number, vitesse: number, haut: number, rayon: number, g: number) => {
      for (let i = 0; i < n; i++) { origine.push(p[0]! + x, p[1]!, p[2]! + z); bouffee.push((i + alea() * 0.5) / n, vitesse, haut, rayon); genre.push(g, 0); }
    };
    const centrale = m.energie.get('centrale')!.points, campus = m.campus.get('campus')!.points;
    for (const p of centrale.fumee!) panache(p, CENTRALE.x, CENTRALE.z, 14, 0.07, 9, 0.8, 0);
    for (const p of centrale.vapeur!) panache(p, CENTRALE.x, CENTRALE.z, 14, 0.06, 7, 1.7, 1);
    for (const p of campus.vapeur!) panache(p, DC.x, DC.z, 12, 0.09, 5.5, 0.85, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aOrigine', new THREE.InstancedBufferAttribute(new Float32Array(origine), 3));
    g.setAttribute('aBouffee', new THREE.InstancedBufferAttribute(new Float32Array(bouffee), 4));
    g.setAttribute('aGenre', new THREE.InstancedBufferAttribute(new Float32Array(genre), 2));
    g.instanceCount = genre.length / 2;
    const mesh = new THREE.Mesh(g, this.panaches);
    mesh.frustumCulled = false; mesh.renderOrder = 8;
    scene.add(mesh);
  }

  private placer(im: THREE.InstancedMesh, i: number, x: number, y: number, z: number, cap: number, taille = 1) {
    im.setMatrixAt(i, this.m.compose(this.p.set(x, y, z), this.q.setFromAxisAngle(HAUT, cap), this.e.setScalar(taille)));
  }
  private tache(i: number, x: number, y: number, z: number, cap: number, l: number, p: number) {
    this.taches.setMatrixAt(i, this.m.compose(this.p.set(x, y + 0.05, z), this.q.setFromAxisAngle(HAUT, cap), this.e.set(l, 1, p)));
  }

  /** `voile` : 0 dehors (le bâtiment est fermé), 1 dans la salle (le dehors est éteint). On n'anime que ce qui se voit. */
  animer(dt: number, t: number, voile: number) {
    const dedans = voile > 0.98;
    // Une fois dans la salle, le dehors est dans le noir : inutile de dessiner les bêtes, les passants et les voitures.
    if (this.seulementDehors[0]!.visible === dedans) for (const o of this.seulementDehors) o.visible = !dedans;
    if (!dedans) { this.animerBetes(dt, t); this.animerVoitures(dt); this.animerTracteur(dt); }
    this.animerGens(dt, t, dedans, voile > 0);
    this.animerOiseaux(t, dedans);
    this.taches.instanceMatrix.needsUpdate = true;
  }

  /** Les animaux broutent, relèvent la tête, et marchent souvent vers un autre coin de leur pré ; un cheval trotte parfois. */
  private animerBetes(dt: number, t: number) {
    for (const b of this.betes) {
      const e = b.pre;
      if (b.vers) {
        const dx = b.vers[0] - b.x, dz = b.vers[1] - b.z, d = Math.hypot(dx, dz);
        b.capVoulu = Math.atan2(dx, dz);
        const droit = Math.max(0, Math.cos(b.capVoulu - b.cap)), v = b.allure * droit * droit;
        b.x += Math.sin(b.cap) * v * dt; b.z += Math.cos(b.cap) * v * dt; b.pas += v * dt * (b.picore ? 13 : b.allure > 1.5 ? 3.4 : 5.2);
        if (d < 0.35 || (b.attente -= dt) < -14) { b.vers = null; b.attente = b.picore ? 1 + alea() * 3 : 2.5 + alea() * 7; }
      } else if ((b.attente -= dt) < 0) { b.vers = [e.x + (alea() - 0.5) * 2 * e.l, e.z + (alea() - 0.5) * 2 * e.p]; b.attente = 0; b.allure = b.trotte && alea() < 0.45 ? 2.3 : b.vitesse; }
      // Chacun garde ses distances : on se pousse doucement au lieu de se traverser.
      for (const o of this.betes) {
        const dx = b.x - o.x, dz = b.z - o.z, d = Math.hypot(dx, dz), assez = b.rayon + o.rayon;
        if (o !== b && d < assez && d > 0.001) { const k = ((assez - d) / d) * Math.min(1, dt * 1.6); b.x += dx * k; b.z += dz * k; }
      }
      b.x = Math.max(e.x - e.l, Math.min(e.x + e.l, b.x)); b.z = Math.max(e.z - e.p, Math.min(e.z + e.p, b.z));
      b.cap += Math.atan2(Math.sin(b.capVoulu - b.cap), Math.cos(b.capVoulu - b.cap)) * Math.min(1, dt * 2.6);
      b.ampleur += ((b.vers ? (b.allure > 1.5 ? 0.6 : 0.42) : 0) - b.ampleur) * Math.min(1, dt * 5);
      // Tête baissée pour brouter, relevée en marchant ; une poule picore à petits coups.
      const broute = b.vers ? 0 : b.picore ? 1.15 * Math.max(0, Math.sin(t * 7 + b.rang * 2)) * (Math.sin(t * 0.9 + b.rang * 2.6) > -0.2 ? 1 : 0) : 0.55 + 0.12 * Math.sin(t * 1.7 + b.rang * 2) - 0.5 * Math.max(0, Math.sin(t * 0.23 + b.rang * 1.9));
      b.tete += (broute - b.tete) * Math.min(1, dt * (b.picore ? 22 : 2));
      const y = Math.max(0, hauteur(b.x, b.z)), taille = b.troupe.im.geometry.boundingBox!.max;
      this.placer(b.troupe.im, b.rang, b.x, y, b.z, b.cap, b.taille);
      b.troupe.gestes.setXYZW(b.rang, b.pas, b.ampleur, b.tete, 0);
      this.tache(b.tache, b.x, y, b.z, b.cap, taille.x * 2.1 * b.taille, taille.z * 1.05 * b.taille);
      b.troupe.im.instanceMatrix.needsUpdate = true; b.troupe.gestes.needsUpdate = true;
    }
  }

  private animerGens(dt: number, t: number, dedans: boolean, ouvert: boolean) {
    for (const g of this.gens) {
      if (g.dedans ? !ouvert : dedans) continue;
      let marche = false;
      if (g.pause > 0) {
        g.pause -= dt;
        // Dans la salle, les techniciens s'arrêtent face aux serveurs.
        if (g.dedans && g.ronde.length > 1) g.cap += Math.atan2(Math.sin(Math.PI - g.cap), Math.cos(Math.PI - g.cap)) * Math.min(1, dt * 4);
      } else if (g.ronde.length > 1) {
        const [vx, vz] = g.ronde[g.etape]!, dx = vx - g.x, dz = vz - g.z, d = Math.hypot(dx, dz);
        if (d < 0.08) {
          if (!g.ronde[g.etape + g.sens]) g.sens = g.sens > 0 ? -1 : 1;
          g.etape += g.sens;
          // Au travail, on s'arrête à chaque étape ; en ville, on marche, avec parfois une pause.
          g.pause = g.dedans || g.geste ? 2 + alea() * 4 : alea() < 0.4 ? 1 + alea() * 3 : 0;
        } else {
          const cap = Math.atan2(dx, dz), pas = Math.min(d, g.vitesse * dt);
          g.cap += Math.atan2(Math.sin(cap - g.cap), Math.cos(cap - g.cap)) * Math.min(1, dt * 7);
          g.x += (dx / d) * pas; g.z += (dz / d) * pas; g.pas += (g.vitesse * dt * 5.9) / g.taille; marche = true;
        }
      }
      g.ampleur += ((marche ? 0.55 : 0) - g.ampleur) * Math.min(1, dt * 9);
      const bras = g.geste === 'travail' ? -1.05 : g.geste === 'tablette' ? -0.85 : g.geste === 'grain' && !marche ? -0.75 - 0.45 * Math.sin(t * 2.6) : 0;
      this.placer(g.troupe.im, g.rang, g.x, g.y, g.z, g.cap, g.taille);
      g.troupe.gestes.setXYZW(g.rang, g.pas, g.ampleur, bras, g.dedans ? 1 : 0);
      this.tache(g.tache, g.x, g.y, g.z, 0, 0.36 * g.taille, 0.36 * g.taille);
      g.troupe.im.instanceMatrix.needsUpdate = true; g.troupe.gestes.needsUpdate = true;
    }
  }

  private animerVoitures(dt: number) {
    const longueur = (this.rue.length - 1) * this.pasRue;
    for (const v of this.voitures) {
      const ici = Math.min(this.rue.length - 2, Math.floor(v.d / this.pasRue));
      v.d = (v.d + v.sens * v.vitesse * this.allure[ici]! * dt + longueur) % longueur;
      const k = v.d / this.pasRue, i = Math.min(this.rue.length - 2, Math.floor(k)), a = this.rue[i]!, b = this.rue[i + 1]!, f = k - i;
      // Le cap se lit un peu plus loin devant : la voiture tourne en douceur dans les virages.
      const loin = this.rue[Math.max(0, Math.min(this.rue.length - 1, i + v.sens * 2))]!, pres = this.rue[Math.max(0, Math.min(this.rue.length - 1, i - v.sens * 2))]!;
      const dx = loin.x - pres.x, dz = loin.z - pres.z, n = Math.hypot(dx, dz) || 1, cx = (-dz / n) * 0.62, cz = (dx / n) * 0.62;
      const x = a.x + (b.x - a.x) * f + cx, z = a.z + (b.z - a.z) * f + cz, y = chaussee(x, z) + 0.08, cap = Math.atan2(dx, dz) - Math.PI / 2;
      // Sur le pont et dans les collines, la voiture penche avec la route.
      const pente = Math.atan2(chaussee(loin.x + cx, loin.z + cz) - chaussee(pres.x + cx, pres.z + cz), n);
      v.im.setMatrixAt(v.rang, this.m.compose(this.p.set(x, y, z), this.q.setFromAxisAngle(HAUT, cap).multiply(this.penche.setFromAxisAngle(COTE, pente)), this.e.setScalar(1)));
      // La caisse penche vers l'extérieur du virage.
      v.roule.setXY(v.rang, v.d * v.sens, -v.sens * (this.virage[i]! * (1 - f) + this.virage[i + 1]! * f) * 0.09);
      this.tache(v.tache, x, y, z, cap, 1.35, 0.72);
      v.im.instanceMatrix.needsUpdate = true; v.roule.needsUpdate = true;
    }
  }

  private animerTracteur(dt: number) {
    const { droit, rayon } = LABOUR, v = this.tracteur, tour = Math.PI * rayon, total = 2 * (droit + tour);
    v.d += v.vitesse * dt;
    // Le chemin : un côté, un demi-tour, l'autre côté, l'autre demi-tour (le champ a la même forme dans les deux sens).
    let d = v.d % total;
    const retour = d >= droit + tour ? -1 : 1;
    if (retour < 0) d -= droit + tour;
    const a = Math.max(0, d - droit) / rayon;
    const x = LABOUR.x + retour * (Math.min(d, droit) - droit / 2 + rayon * Math.sin(a)), z = LABOUR.z + retour * rayon * Math.cos(a), cap = (retour < 0 ? Math.PI : 0) + a;
    this.placer(v.im, 0, x, 0.13, z, cap);
    v.roule.setXY(0, v.d, 0);
    this.tache(v.tache, x, 0.2, z, cap, 1.7, 0.95);
    v.im.instanceMatrix.needsUpdate = true; v.roule.needsUpdate = true;
  }

  /** Un vol d'oiseaux de temps en temps (pas tout le temps : la scène doit rester calme). */
  private animerOiseaux(t: number, dedans: boolean) {
    const { im, gestes, nombre } = this.oiseaux;
    if (!this.vol && t > this.prochainVol && !dedans) {
      const a = 0.3 + alea() * 0.8 + (alea() < 0.5 ? Math.PI : 0);
      this.vol = { dx: Math.cos(a), dz: -Math.sin(a), x: -Math.cos(a) * 75 + (alea() - 0.5) * 30, z: Math.sin(a) * 75 + (alea() - 0.5) * 30, y: 13 + alea() * 5, debut: t };
    }
    if (!this.vol) { im.visible = false; return; }
    const { dx, dz, x, z, y, debut } = this.vol, age = t - debut, cap = Math.atan2(dx, dz);
    im.visible = !dedans;
    for (let i = 0; i < nombre; i++) {
      const rang = Math.ceil(i / 2), cote = i % 2 ? -1 : 1, ax = dx * (age * 7.5 - rang * 1.6) + dz * cote * rang * 1.2, az = dz * (age * 7.5 - rang * 1.6) - dx * cote * rang * 1.2;
      this.placer(im, i, x + ax, y + Math.sin(age * 0.8 + i) * 0.5, z + az, cap, 0.8);
      gestes.setXYZW(i, t * 9 + i * 1.7, 0.55 + 0.25 * Math.sin(age * 0.9 + i), 0, 0);
    }
    im.instanceMatrix.needsUpdate = true; gestes.needsUpdate = true;
    if (age > 21) { this.vol = null; this.prochainVol = t + 22 + alea() * 30; }
  }
}
