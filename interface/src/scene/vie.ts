/**
 * Ce qui bouge sur la carte : les animaux de la ferme, les techniciens, les voitures, les oiseaux, les ventilateurs, la
 * fumée et la vapeur. Chaque espèce est un seul dessin ; les gestes se font dans la carte graphique (matiereVivante).
 */
import * as THREE from 'three';
import { matiereMobile, matierePales, matierePanache, matiereTache, matiereVivante } from './matieres.js';
import type { Modele } from './modeles.js';
import type { Modeles } from './monde.js';
import { CENTRALE, chaussee, DC, ENCLOS, hasard, hauteur, ROUTES, SALLE } from './plan.js';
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
    this.im = new THREE.InstancedMesh(g, matiereVivante({ hanches: modele.points.hanches?.[0], cou: modele.points.cou?.[0], epaule: modele.points.epaule?.[0] }), nombre);
    this.im.frustumCulled = false;
  }
}

interface Bete { troupe: Troupe; rang: number; taille: number; tache: number; x: number; z: number; cap: number; capVoulu: number; vers: [number, number] | null; attente: number; pas: number; ampleur: number; tete: number; enclos: (typeof ENCLOS)[number] }
/** Un technicien : une ronde (des points de passage), ou un poste fixe. `dedans` : dans la salle des serveurs. */
interface Technicien { troupe: Troupe; rang: number; tache: number; ronde: [number, number][]; y: number; dedans: boolean; etape: number; x: number; z: number; cap: number; pause: number; regard: number; pas: number; travaille: boolean }

export class Vie {
  readonly pales = matierePales();
  readonly panaches = matierePanache();
  private readonly taches: THREE.InstancedMesh;
  private readonly betes: Bete[] = [];
  private readonly gens: Technicien[] = [];
  private readonly voitures: { im: THREE.InstancedMesh; rang: number; tache: number; d: number; sens: 1 | -1; vitesse: number; longueur: number }[] = [];
  private readonly rue: THREE.Vector3[];
  private readonly pasRue = 0.5;
  private readonly oiseaux: Troupe;
  private vol: { x: number; z: number; dx: number; dz: number; y: number; debut: number } | null = null;
  private prochainVol = 6;
  private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly penche = new THREE.Quaternion(); private readonly p = new THREE.Vector3(); private readonly e = new THREE.Vector3();

  constructor(scene: THREE.Object3D, m: Modeles) {
    const nbTaches = 40;
    const rond = new THREE.PlaneGeometry(2, 2); rond.rotateX(-Math.PI / 2);
    this.taches = new THREE.InstancedMesh(rond, matiereTache(), nbTaches);
    this.taches.frustumCulled = false; this.taches.renderOrder = 2;
    let tache = 0;

    for (const [nom, n, k, taille] of [['mouton', 8, 0, 1], ['vache', 4, 1, 1], ['cheval', 2, 1, 0.95]] as const) {
      const troupe = new Troupe(m.animaux.get(nom)!, n), enclos = ENCLOS[k];
      for (let i = 0; i < n; i++) {
        const x = enclos.x + (alea() - 0.5) * 2 * (enclos.l - 1.3), z = enclos.z + (alea() - 0.5) * 2 * (enclos.p - 1), cap = alea() * 6.28;
        this.betes.push({ troupe, rang: i, taille: taille * (0.92 + alea() * 0.12), tache: tache++, x, z, cap, capVoulu: cap, vers: null, attente: 1 + alea() * 14, pas: alea() * 6, ampleur: 0, tete: 0, enclos });
      }
      scene.add(troupe.im);
    }

    const s = (x: number, z: number): [number, number] => [SALLE.x + x, SALLE.z + z];
    const rondes: [string, Omit<Technicien, 'troupe' | 'rang' | 'tache' | 'x' | 'z' | 'cap' | 'etape' | 'pause' | 'pas' | 'regard'>][] = [
      ['technicien-1', { ronde: [s(-4.2, 4.9), s(-1.5, 4), s(1.2, 4), s(3.4, 4.6)], y: SALLE.y, dedans: true, travaille: false }],
      ['technicien-2', { ronde: [s(-4.3, 0.35), s(-1, 0.2), s(2.6, 0.2), s(-1, 0.2)], y: SALLE.y, dedans: true, travaille: false }],
      ['technicien-3', { ronde: [s(6.1, 5.25)], y: SALLE.y, dedans: true, travaille: true }],
      ['technicien-1', { ronde: [[DC.x + 4.2, DC.z + 3.8], [DC.x - 11.5, DC.z + 3.8]], y: 0.2, dedans: false, travaille: false }],
      ['technicien-2', { ronde: [[DC.x + 4.2, DC.z + 8.6], [DC.x + 4.2, DC.z - 7.6]], y: 0.2, dedans: false, travaille: false }],
    ];
    const parModele = new Map<string, number>();
    for (const [nom] of rondes) parModele.set(nom, (parModele.get(nom) ?? 0) + 1);
    const troupes = new Map([...parModele].map(([nom, n]) => [nom, new Troupe(m.animaux.get(nom)!, n)]));
    const rangs = new Map<string, number>();
    for (const t of troupes.values()) scene.add(t.im);
    for (const [nom, r] of rondes) {
      const rang = rangs.get(nom) ?? 0; rangs.set(nom, rang + 1);
      this.gens.push({ ...r, troupe: troupes.get(nom)!, rang, tache: tache++, x: r.ronde[0]![0], z: r.ronde[0]![1], cap: r.travaille ? Math.PI : 0, etape: 0, pause: alea() * 4, regard: Math.PI, pas: 0 });
    }

    // Les voitures : elles traversent la carte par la rue principale, chacune à droite de la chaussée.
    this.rue = tracer(ROUTES[0]!.points).getSpacedPoints(Math.round(tracer(ROUTES[0]!.points).getLength() / this.pasRue));
    const longueur = (this.rue.length - 1) * this.pasRue;
    const roule: [string, 1 | -1, number][] = [['voiture-1', 1, 0.33], ['voiture-2', 1, 0.72], ['voiture-3', -1, 0.42], ['voiture-1', -1, 0.8], ['camion', -1, 0.12], ['voiture-2', -1, 0.62], ['voiture-3', 1, 0.52]];
    const mobile = matiereMobile(), mailles = new Map<string, THREE.InstancedMesh>();
    for (const [nom, sens, depart] of roule) {
      if (!mailles.has(nom)) { const im = new THREE.InstancedMesh(m.ville.get(nom)!.corps, mobile, roule.filter((r) => r[0] === nom).length); im.count = 0; im.frustumCulled = false; mailles.set(nom, im); scene.add(im); }
      const im = mailles.get(nom)!;
      this.voitures.push({ im, rang: im.count++, tache: tache++, d: depart * longueur, sens, vitesse: sens > 0 ? 4.6 : 4.1, longueur });
    }

    this.oiseaux = new Troupe(m.animaux.get('oiseau')!, 7);
    this.oiseaux.im.visible = false;
    scene.add(this.oiseaux.im);
    this.taches.count = tache;
    scene.add(this.taches);

    this.poserLesPales(scene, m);
    this.poserLesPanaches(scene, m);
  }

  private poserLesPales(scene: THREE.Object3D, m: Modeles) {
    const campus = m.campus.get('campus')!, salle = m.salle.get('salle')!, dehors = campus.points.ventilos!, dedans = salle.points.ventilosMur!;
    const g = m.campus.get('pales')!.corps.clone(), n = dehors.length + dedans.length, groupe = new Float32Array(n);
    const im = new THREE.InstancedMesh(g, this.pales, n), droit = new THREE.Quaternion(), mur = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    dehors.forEach((p, i) => { const r = campus.points.ventilosBord![i]![0]! - p[0]!; groupe[i] = r > 0.6 ? 0 : 1; im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(DC.x + p[0]!, p[1]!, DC.z + p[2]!), droit, new THREE.Vector3(r, r, r))); });
    dedans.forEach((p, i) => { groupe[dehors.length + i] = 2; im.setMatrixAt(dehors.length + i, new THREE.Matrix4().compose(new THREE.Vector3(SALLE.x + p[0]!, SALLE.y + p[1]!, SALLE.z + p[2]!), mur, new THREE.Vector3(0.33, 0.33, 0.33))); });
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

  /** `dedans` : on est dans la salle, le dehors est éteint ; ses habitants se reposent. */
  animer(dt: number, t: number, dedans: boolean) {
    if (!dedans) { this.animerBetes(dt, t); this.animerVoitures(dt); }
    this.animerGens(dt, t, dedans);
    this.animerOiseaux(t, dedans);
    this.taches.instanceMatrix.needsUpdate = true;
  }

  /** Les animaux broutent, tournent la tête, et marchent de temps en temps vers un autre coin de l'enclos. */
  private animerBetes(dt: number, t: number) {
    for (const b of this.betes) {
      const e = b.enclos;
      if (b.vers) {
        const dx = b.vers[0] - b.x, dz = b.vers[1] - b.z, d = Math.hypot(dx, dz);
        b.capVoulu = Math.atan2(dx, dz);
        const droit = Math.max(0, Math.cos(b.capVoulu - b.cap)), v = 0.7 * droit * droit;
        b.x += Math.sin(b.cap) * v * dt; b.z += Math.cos(b.cap) * v * dt; b.pas += v * dt * 5.2;
        b.x = Math.max(e.x - e.l + 1, Math.min(e.x + e.l - 1, b.x)); b.z = Math.max(e.z - e.p + 0.8, Math.min(e.z + e.p - 0.8, b.z));
        if (d < 0.35 || (b.attente -= dt) < -14) { b.vers = null; b.attente = 5 + alea() * 14; }
      } else if ((b.attente -= dt) < 0) { b.vers = [e.x + (alea() - 0.5) * 2 * (e.l - 1.4), e.z + (alea() - 0.5) * 2 * (e.p - 1.1)]; b.attente = 0; }
      b.cap += Math.atan2(Math.sin(b.capVoulu - b.cap), Math.cos(b.capVoulu - b.cap)) * Math.min(1, dt * 2.2);
      b.ampleur += ((b.vers ? 0.42 : 0) - b.ampleur) * Math.min(1, dt * 5);
      // Tête baissée pour brouter, relevée en marchant.
      const broute = b.vers ? 0 : 0.55 + 0.12 * Math.sin(t * 1.7 + b.rang * 2) - 0.5 * Math.max(0, Math.sin(t * 0.23 + b.rang * 1.9));
      b.tete += (broute - b.tete) * Math.min(1, dt * 2);
      const y = Math.max(0, hauteur(b.x, b.z));
      this.placer(b.troupe.im, b.rang, b.x, y, b.z, b.cap, b.taille);
      b.troupe.gestes.setXYZW(b.rang, b.pas, b.ampleur, b.tete, 0);
      const l = b.troupe.im.geometry.boundingBox ?? (b.troupe.im.geometry.computeBoundingBox(), b.troupe.im.geometry.boundingBox!);
      this.tache(b.tache, b.x, y, b.z, b.cap, l.max.x * 2.1, l.max.z * 1.05);
      b.troupe.im.instanceMatrix.needsUpdate = true; b.troupe.gestes.needsUpdate = true;
    }
  }

  private animerGens(dt: number, t: number, dedans: boolean) {
    for (const g of this.gens) {
      if (dedans && !g.dedans) continue;
      let ampleur = 0;
      if (g.ronde.length > 1) {
        const [vx, vz] = g.ronde[g.etape]!, dx = vx - g.x, dz = vz - g.z, d = Math.hypot(dx, dz);
        if (g.pause > 0) { g.pause -= dt; if (g.dedans) g.cap += Math.atan2(Math.sin(g.regard - g.cap), Math.cos(g.regard - g.cap)) * Math.min(1, dt * 4); }
        else if (d < 0.08) { g.etape = (g.etape + 1) % g.ronde.length; g.pause = 2.5 + alea() * 5; } else {
          const cap = Math.atan2(dx, dz), v = 0.95;
          g.cap += Math.atan2(Math.sin(cap - g.cap), Math.cos(cap - g.cap)) * Math.min(1, dt * 7);
          g.x += (dx / d) * Math.min(d, v * dt); g.z += (dz / d) * Math.min(d, v * dt); g.pas += v * dt * 5.4; ampleur = 0.55;
        }
      }
      this.placer(g.troupe.im, g.rang, g.x, g.y, g.z, g.cap, 1.18);
      const bras = g.travaille ? -0.95 + 0.18 * Math.sin(t * 5) : g.pause > 0 && g.dedans ? -0.5 : 0;
      g.troupe.gestes.setXYZW(g.rang, g.pas, ampleur, g.travaille ? bras : ampleur ? 0 : bras * 0.6, g.dedans ? 1 : 0);
      this.tache(g.tache, g.x, g.y, g.z, 0, 0.42, 0.42);
      g.troupe.im.instanceMatrix.needsUpdate = true; g.troupe.gestes.needsUpdate = true;
    }
  }

  private animerVoitures(dt: number) {
    for (const v of this.voitures) {
      v.d = (v.d + v.sens * v.vitesse * dt + v.longueur) % v.longueur;
      const k = v.d / this.pasRue, i = Math.min(this.rue.length - 2, Math.floor(k)), a = this.rue[i]!, b = this.rue[i + 1]!, f = k - i;
      // Le cap se lit un peu plus loin devant : la voiture tourne en douceur dans les virages.
      const loin = this.rue[Math.max(0, Math.min(this.rue.length - 1, i + v.sens * 2))]!, pres = this.rue[Math.max(0, Math.min(this.rue.length - 1, i - v.sens * 2))]!;
      const dx = loin.x - pres.x, dz = loin.z - pres.z, n = Math.hypot(dx, dz) || 1, cx = (-dz / n) * 0.62, cz = (dx / n) * 0.62;
      const x = a.x + (b.x - a.x) * f + cx, z = a.z + (b.z - a.z) * f + cz, y = chaussee(x, z) + 0.08, cap = Math.atan2(dx, dz) - Math.PI / 2;
      // Sur le pont et dans les collines, la voiture penche avec la route.
      const pente = Math.atan2(chaussee(loin.x + cx, loin.z + cz) - chaussee(pres.x + cx, pres.z + cz), n);
      v.im.setMatrixAt(v.rang, this.m.compose(this.p.set(x, y, z), this.q.setFromAxisAngle(HAUT, cap).multiply(this.penche.setFromAxisAngle(COTE, pente)), this.e.setScalar(1)));
      this.tache(v.tache, x, y, z, cap, 1.35, 0.72);
      v.im.instanceMatrix.needsUpdate = true;
    }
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
