/**
 * La scène 3D du datacenter (Three.js). Elle ne connaît pas les règles du jeu : elle reçoit une « vue »
 * de l'état (racks, charge, eau restante, énergie, CO₂, métaux) et l'anime.
 * Chaque élément du décor porte une clé (`userData.info`) : un clic dessus ouvre l'infobulle correspondante.
 */
import * as THREE from 'three';
import type { Palier } from '../../../src/jeu/pack.js';

export interface VueScene {
  racks: Record<Palier, number>;
  /** Charge de chaque modèle, de 0 à 1 (fait clignoter ses racks). */
  charge: Record<Palier, number>;
  emplacements: number;
  /** Part de la réserve d'eau qui reste, de 0 à 1. */
  eauRestante: number;
  /** Eau consommée par jour, rapportée à la plus grande valeur vue (0 à 1) : la vapeur de la tour. */
  intensiteEau: number;
  /** Éoliennes qu'il faudrait pour produire l'électricité d'une année à ce rythme. */
  eoliennes: number;
  /** Intensité carbone du pays (kgCO2eq/kWh) : l'épaisseur de la fumée. */
  gwpParKwh: number;
  /** Part des questions servies, de 0 à 1 : le débit des câbles de données. */
  activite: number;
  /** Électricité consommée par jour, rapportée à la plus grande valeur vue (0 à 1) : le débit de la ligne électrique. */
  intensiteEnergie: number;
  /** Métaux consommés, en équivalents iPhone : la taille du tas de GPU usagés. */
  metauxIphone: number;
  refroidissement: string;
  restrictionsEau: boolean;
}

const COULEURS: Record<Palier, number> = { petit: 0x5ad1e0, moyen: 0xb494ff, grand: 0xff9f43 };
const PALIERS: Palier[] = ['petit', 'moyen', 'grand'];

const mat = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, flatShading: true, ...extra });

const boite = (l: number, h: number, p: number, m: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(l, h, p), m);

/** Des particules qui montent et se dissipent (vapeur, fumée). */
class Panache {
  readonly points: THREE.Points;
  private readonly vitesses: Float32Array;
  private readonly ages: Float32Array;
  constructor(private readonly origine: THREE.Vector3, couleur: number, private readonly n = 160, taille = 0.9) {
    const pos = new Float32Array(n * 3);
    this.vitesses = new Float32Array(n);
    this.ages = new Float32Array(n).map(() => Math.random());
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    // Caméra orthographique : la taille des points est en pixels.
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ color: couleur, size: taille, sizeAttenuation: false, transparent: true, opacity: 0.5, depthWrite: false }));
  }
  /** `intensite` de 0 à 1 : la part des particules visibles. */
  animer(dt: number, intensite: number, vent = 0.6) {
    const pos = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const actives = Math.round(this.n * Math.min(1, intensite));
    for (let i = 0; i < this.n; i++) {
      this.ages[i]! += dt * (0.25 + this.vitesses[i]!);
      if (this.ages[i]! > 1) {
        this.ages[i] = 0;
        this.vitesses[i] = Math.random() * 0.3;
      }
      const a = this.ages[i]!;
      const visible = i < actives;
      pos.setXYZ(
        i,
        this.origine.x + a * vent * 4 + Math.sin(i * 12.9) * a * 1.2,
        visible ? this.origine.y + a * 6 : -50,
        this.origine.z + Math.cos(i * 7.3) * a * 1.2,
      );
    }
    pos.needsUpdate = true;
    (this.points.material as THREE.PointsMaterial).opacity = 0.15 + 0.45 * Math.min(1, intensite);
  }
}

/** Un flux animé le long d'un tuyau ou d'un câble : des particules qui avancent, plus ou moins nombreuses. */
class Flux {
  readonly groupe = new THREE.Group();
  private readonly courbe: THREE.CatmullRomCurve3;
  private readonly points: THREE.Points;
  private readonly phases: Float32Array;
  constructor(chemin: [number, number, number][], couleurParticule: number, couleurTube: number, rayon: number, private readonly n = 40, taille = 0.45) {
    this.courbe = new THREE.CatmullRomCurve3(chemin.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'catmullrom', 0.1);
    this.groupe.add(new THREE.Mesh(new THREE.TubeGeometry(this.courbe, 64, rayon, 8, false), mat(couleurTube)));
    this.phases = Float32Array.from({ length: n }, (_, i) => i / n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ color: couleurParticule, size: taille, sizeAttenuation: false, transparent: true, opacity: 0.95, depthWrite: false }));
    this.groupe.add(this.points);
  }
  /** `intensite` de 0 à 1 : la part des particules visibles et leur vitesse. */
  animer(dt: number, intensite: number) {
    const pos = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const actives = Math.round(this.n * Math.min(1, Math.max(0, intensite)));
    const v = new THREE.Vector3();
    for (let i = 0; i < this.n; i++) {
      this.phases[i] = (this.phases[i]! + dt * (0.08 + 0.25 * intensite)) % 1;
      if (i % Math.max(1, Math.floor(this.n / Math.max(1, actives))) !== 0 || actives === 0) { pos.setXYZ(i, 0, -50, 0); continue; }
      this.courbe.getPointAt(this.phases[i]!, v);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
  }
}

/** Les étiquettes du décor : un nom posé au-dessus de chaque élément, cliquable. */
const ETIQUETTES: { cle: string; texte: string; x: number; y: number; z: number }[] = [
  { cle: 'scene.racks', texte: 'Serveurs : les IA', x: 1.5, y: 4.2, z: -2 },
  { cle: 'scene.fibre', texte: 'Câble internet', x: -19, y: 0.8, z: -1.5 },
  { cle: 'scene.reservoir', texte: 'Réserve d’eau', x: -12, y: 2.6, z: -7 },
  { cle: 'scene.tour', texte: 'Tour de refroidissement', x: 12.5, y: 6.6, z: -5 },
  { cle: 'scene.centrale', texte: 'Centrale électrique', x: 14.5, y: 4.2, z: 12.5 },
  { cle: 'scene.ville', texte: 'Ville voisine', x: -12, y: 4.2, z: 4.5 },
  { cle: 'scene.dechets', texte: 'Matériel usagé', x: -3.5, y: 2, z: 5 },
  { cle: 'scene.eoliennes', texte: 'Éoliennes équivalentes', x: -10, y: 7.5, z: -13 },
];

export class Plateau {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.OrthographicCamera;
  private readonly horloge = new THREE.Clock();
  private readonly rayon = new THREE.Raycaster();
  private vue: VueScene | null = null;

  private readonly racks: { groupe: THREE.Group; led: THREE.MeshStandardMaterial; palier: Palier | null }[] = [];
  private readonly eau: THREE.Mesh;
  private readonly rotors: THREE.Group[] = [];
  private readonly eoliennes: THREE.Group[] = [];
  private readonly vapeur: Panache;
  private readonly fumee: Panache;
  private readonly dechets: THREE.InstancedMesh;
  private readonly fenetres: THREE.MeshStandardMaterial;
  private readonly flux: Record<'electricite' | 'eau' | 'questions' | 'reponses', Flux>;
  private readonly etiquettes: { el: HTMLElement; position: THREE.Vector3; cle: string }[] = [];
  private readonly cliquables: THREE.Object3D[] = [];
  private readonly halos: THREE.Group[] = [];
  private finHalo = 0;

  constructor(private readonly conteneur: HTMLElement, private readonly emplacements: number) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0xdde8f3);
    conteneur.appendChild(this.renderer.domElement);

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
    this.camera.position.set(34, 30, 34);
    this.camera.lookAt(0, 0, 0);

    this.scene.fog = new THREE.Fog(0xdde8f3, 80, 140);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x7f8f6c, 1.6));
    const soleil = new THREE.DirectionalLight(0xfff1dc, 2.1);
    soleil.position.set(-18, 32, 14);
    this.scene.add(soleil);

    this.construireTerrain();
    this.construireDatacenter();
    this.eau = this.construireReservoir();
    this.construireVille();
    this.fenetres = (this.scene.getObjectByName('ville') as THREE.Group).userData.fenetres as THREE.MeshStandardMaterial;
    this.vapeur = this.construireTour();
    this.fumee = this.construireCentrale();
    this.construireEoliennes();
    this.dechets = this.construireDechets();
    this.flux = this.construireFlux();
    this.construireHalos();
    this.construireEtiquettes();

    new ResizeObserver(() => this.redimensionner()).observe(conteneur);
    this.redimensionner();
    this.renderer.setAnimationLoop(() => this.animer());
  }

  /** Appelé au clic sur la scène : la clé de l'élément touché (ou null). */
  elementSous(x: number, y: number): string | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.rayon.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.camera);
    for (const hit of this.rayon.intersectObjects(this.cliquables, true)) {
      let o: THREE.Object3D | null = hit.object;
      while (o && !o.userData.info) o = o.parent;
      if (o) return o.userData.info as string;
    }
    return null;
  }

  /**
   * Met en évidence un élément du décor pendant quelques secondes : un halo au sol et un faisceau.
   * Cibles : racks-petit|moyen|grand, tour, centrale, reservoir, eoliennes, dechets, fibre, ville.
   */
  surligner(cible: string): void {
    const ici = (x: number, z: number, r: number) => ({ x, z, r });
    const racks = (p: string) => this.racks.filter((r) => r.groupe.visible && r.palier === p).map((r) => ici(r.groupe.position.x, r.groupe.position.z, 1.3));
    const places: Record<string, { x: number; z: number; r: number }[]> = {
      tour: [ici(12.5, -5, 2.8)],
      centrale: [ici(13, 12.5, 3.6)],
      reservoir: [ici(-12, -7, 4.6)],
      dechets: [ici(-3.5, 5, 3)],
      fibre: [ici(-14, -1.5, 2.2), ici(-9, -1.5, 2.2)],
      ville: [ici(-12, 3.5, 5)],
      eoliennes: this.eoliennes.filter((e) => e.visible).map((e) => ici(e.position.x, e.position.z, 1.1)),
    };
    const liste = cible.startsWith('racks-') ? racks(cible.slice(6)) : places[cible] ?? [];
    this.halos.forEach((h, i) => {
      const p = liste[i];
      h.visible = !!p;
      if (p) { h.position.set(p.x, 0.15, p.z); h.scale.setScalar(p.r); }
    });
    this.finHalo = this.horloge.elapsedTime + 3.5;
  }

  afficher(vue: VueScene): void {
    this.vue = vue;
    // Racks : on remplit les emplacements dans l'ordre petit, moyen, grand.
    // Tous les racks sont installés : ceux qui servent prennent la couleur de leur IA, les autres restent éteints.
    const ordre = PALIERS.flatMap((p) => Array.from({ length: vue.racks[p] }, () => p));
    this.racks.forEach((r, i) => {
      const palier = ordre[i] ?? null;
      r.palier = palier;
      r.led.emissive.setHex(palier ? COULEURS[palier] : 0x3a4250);
      r.led.emissiveIntensity = palier ? 1 : 0.15;
    });
    this.eau.scale.y = Math.max(0.02, vue.eauRestante);
    this.eau.position.y = 0.1 + (1.5 * Math.max(0.02, vue.eauRestante)) / 2;
    (this.eau.material as THREE.MeshStandardMaterial).color.setHex(vue.eauRestante < 0.25 ? 0x8a6b3a : 0x2f8fd6);
    const n = Math.min(this.eoliennes.length, Math.max(0, Math.ceil(vue.eoliennes)));
    this.eoliennes.forEach((e, i) => { e.visible = i < n; });
    const tas = Math.min(this.dechets.count, Math.round(Math.log10(1 + vue.metauxIphone) * 40));
    this.dechets.count = Math.max(0, tas);
    this.fenetres.emissive.setHex(vue.restrictionsEau ? 0x7a1f18 : 0xffc66b);
  }

  private redimensionner() {
    const { clientWidth: l, clientHeight: h } = this.conteneur;
    if (l === 0 || h === 0) return;
    this.renderer.setSize(l, h, false);
    const taille = l < 700 ? 30 : 22;
    const ratio = l / h;
    Object.assign(this.camera, { left: -taille * ratio, right: taille * ratio, top: taille, bottom: -taille });
    this.camera.updateProjectionMatrix();
  }

  private cliquable(o: THREE.Object3D, info: string) {
    o.userData.info = info;
    this.cliquables.push(o);
    this.scene.add(o);
    return o;
  }

  // — Construction du décor ——————————————————————————————————————————————

  private construireTerrain() {
    const ile = boite(40, 1.2, 30, mat(0x9cc58a));
    ile.position.y = -0.6;
    this.scene.add(ile);
    const socle = boite(41, 3, 31, mat(0x9b7653));
    socle.position.y = -2.6;
    this.scene.add(socle);
    const riviere = boite(40.2, 0.4, 3.2, mat(0x4a9bdc, { roughness: 0.3, metalness: 0.1 }));
    riviere.position.set(0, -0.05, 8.5);
    this.scene.add(riviere);
    // La fibre qui apporte les requêtes, depuis le bord de l'île.
    const fibre = boite(12, 0.15, 0.15, mat(0x55657c));
    fibre.position.set(-14, 0.1, -1.5);
    this.scene.add(fibre);
  }

  private construireDatacenter() {
    const groupe = new THREE.Group();
    const dalle = boite(15, 0.4, 10, mat(0xc3ccd8));
    dalle.position.set(1.5, 0.2, -2);
    groupe.add(dalle);
    this.cliquable(groupe, 'scene.datacenter');

    const corps = mat(0x2f3a4b, { metalness: 0.3, roughness: 0.55 });
    for (let i = 0; i < this.emplacements; i++) {
      // Une rangée de racks au milieu du bâtiment (deux rangées au-delà de 6).
      const parRang = Math.min(6, this.emplacements), col = i % parRang, rang = Math.floor(i / parRang);
      const g = new THREE.Group();
      g.position.set(1.5 + (col - (parRang - 1) / 2) * 2.6, 0.4, -3.2 + rang * 3.4);
      const fond = boite(1.9, 3.6, 1.4, corps);
      fond.position.y = 1.8;
      g.add(fond);
      const led = mat(0x000000, { emissive: 0x5ad1e0, emissiveIntensity: 1 });
      for (let k = 0; k < 4; k++) {
        const bande = boite(1.5, 0.14, 0.05, led);
        bande.position.set(0, 0.7 + k * 0.8, 0.72);
        g.add(bande);
      }
      this.cliquable(g, 'scene.racks');
      this.racks.push({ groupe: g, led, palier: null });
      // L'emplacement vide reste visible au sol.
      const marque = boite(2.1, 0.05, 1.6, mat(0x98a5b6));
      marque.position.set(g.position.x, 0.43, g.position.z);
      this.scene.add(marque);
    }
  }

  private construireReservoir(): THREE.Mesh {
    const g = new THREE.Group();
    g.position.set(-12, 0, -7);
    const bord = mat(0xa7b3c0);
    for (const [x, z, l, p] of [[0, -2.6, 7.4, 0.4], [0, 2.6, 7.4, 0.4], [-3.5, 0, 0.4, 5.2], [3.5, 0, 0.4, 5.2]] as const) {
      const m = boite(l, 1.8, p, bord);
      m.position.set(x, 0.9, z);
      g.add(m);
    }
    const eau = boite(6.6, 1.5, 4.8, mat(0x2f8fd6, { roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.9 }));
    eau.position.y = 0.85;
    g.add(eau);
    this.cliquable(g, 'scene.reservoir');
    return eau;
  }

  private construireVille() {
    const g = new THREE.Group();
    g.name = 'ville';
    g.position.set(-12, 0, 2.5);
    const fenetres = mat(0x000000, { emissive: 0xffc66b, emissiveIntensity: 0.9 });
    g.userData.fenetres = fenetres;
    const maisons = [[-3, 0, 1.2], [0, -0.5, 1.6], [3, 0.4, 1.1], [-1.6, 2.6, 1.3], [1.8, 2.8, 1.5]] as const;
    for (const [x, z, h] of maisons) {
      const maison = boite(2, h * 1.6, 2, mat(0xc9b79c));
      maison.position.set(x, h * 0.8, z);
      g.add(maison);
      const toit = new THREE.Mesh(new THREE.ConeGeometry(1.6, 1, 4), mat(0x8c4a3c));
      toit.position.set(x, h * 1.6 + 0.5, z);
      toit.rotation.y = Math.PI / 4;
      g.add(toit);
      const fenetre = boite(0.5, 0.4, 0.05, fenetres);
      fenetre.position.set(x, h * 0.9, z + 1.01);
      g.add(fenetre);
    }
    this.cliquable(g, 'scene.ville');
  }

  private construireTour(): Panache {
    const profil = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return new THREE.Vector2(1.9 - Math.sin(t * Math.PI) * 0.7, t * 5.5);
    });
    const tour = new THREE.Mesh(new THREE.LatheGeometry(profil, 18), mat(0xd3d9e1, { side: THREE.DoubleSide }));
    tour.position.set(12.5, 0, -5);
    const g = new THREE.Group();
    g.add(tour);
    this.cliquable(g, 'scene.tour');
    const p = new Panache(new THREE.Vector3(12.5, 5.6, -5), 0xa9bccf, 180, 11);
    this.scene.add(p.points);
    return p;
  }

  private construireCentrale(): Panache {
    const g = new THREE.Group();
    g.position.set(12, 0, 12.5);
    const batiment = boite(5, 2.4, 3, mat(0x7d6f63));
    batiment.position.y = 1.2;
    g.add(batiment);
    const cheminee = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 7, 10), mat(0x9a8c80));
    cheminee.position.set(1.4, 3.5, 0);
    g.add(cheminee);
    this.cliquable(g, 'scene.centrale');
    const p = new Panache(new THREE.Vector3(13.4, 7.1, 12.5), 0x4f4b47, 160, 12);
    this.scene.add(p.points);
    return p;
  }

  private construireEoliennes() {
    const blanc = mat(0xf7f9fb);
    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      g.position.set(-17 + i * 2.6, 0, -13 + (i % 2) * 1.2);
      const mat_ = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 6, 6), blanc);
      mat_.position.y = 3;
      g.add(mat_);
      const rotor = new THREE.Group();
      rotor.position.set(0, 6, 0.2);
      for (let k = 0; k < 3; k++) {
        const pale = boite(0.18, 2.4, 0.05, blanc);
        pale.position.y = 1.2;
        const bras = new THREE.Group();
        bras.rotation.z = (k * Math.PI * 2) / 3;
        bras.add(pale);
        rotor.add(bras);
      }
      g.add(rotor);
      g.visible = false;
      this.rotors.push(rotor);
      this.eoliennes.push(g);
      this.cliquable(g, 'scene.eoliennes');
    }
  }

  private construireDechets(): THREE.InstancedMesh {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.12, 0.8), mat(0xe39b62, { metalness: 0.6, roughness: 0.4 }), 220);
    const o = new THREE.Object3D();
    for (let i = 0; i < m.count; i++) {
      // Un tas conique : plus on en ajoute, plus il monte.
      const a = i * 2.39996, r = 2.4 * Math.sqrt(1 - i / m.count) * (0.4 + 0.6 * Math.random());
      o.position.set(-3.5 + Math.cos(a) * r, 0.06 + i * 0.012, 5 + Math.sin(a) * r);
      o.rotation.set(Math.random() * 0.4, Math.random() * Math.PI, Math.random() * 0.4);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.count = 0;
    this.cliquable(m, 'scene.dechets');
    return m;
  }

  private construireHalos() {
    const couleur = 0xff3d7f;
    for (let i = 0; i < 16; i++) {
      const g = new THREE.Group();
      const anneau = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40), new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
      anneau.rotation.x = -Math.PI / 2;
      g.add(anneau);
      const faisceau = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 14, 24, 1, true), new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
      faisceau.position.y = 7;
      g.add(faisceau);
      g.visible = false;
      this.halos.push(g);
      this.scene.add(g);
    }
  }

  private animerHalos(t: number) {
    const actif = t < this.finHalo;
    const pulse = 0.55 + 0.45 * Math.sin(t * 7);
    for (const h of this.halos) {
      if (!actif) { h.visible = false; continue; }
      if (!h.visible) continue;
      const [anneau, faisceau] = h.children as THREE.Mesh[];
      (anneau!.material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.5 * pulse;
      (faisceau!.material as THREE.MeshBasicMaterial).opacity = 0.08 + 0.14 * pulse;
    }
  }

  /** Les flux : électricité (centrale → serveurs), eau (réserve → serveurs → tour), données (entrée, sortie). */
  private construireFlux() {
    // Deux pylônes pour la ligne électrique.
    for (const [x, z] of [[12, 8.5], [10, 4]] as const) {
      const pylone = boite(0.25, 3.4, 0.25, mat(0x6b7480));
      pylone.position.set(x, 1.7, z);
      this.scene.add(pylone);
    }
    const flux = {
      electricite: new Flux([[12.5, 2.4, 11.2], [12, 3.4, 8.5], [10, 3.4, 4], [8.2, 1.6, 1.2]], 0xffc21a, 0x3c4450, 0.06, 36, 9),
      eau: new Flux([[-8.5, 0.35, -7], [-4, 0.35, -7.8], [1.5, 0.35, -7.8], [6, 0.35, -7.8], [10.7, 0.45, -6.1]], 0x1e88e5, 0xc7d3df, 0.22, 48, 9),
      questions: new Flux([[-20, 0.45, -2], [-9, 0.45, -2], [-5, 0.7, -2.4]], 0x3d7bff, 0x55657c, 0.07, 40, 8),
      reponses: new Flux([[-5, 0.7, -0.9], [-9, 0.45, -1], [-20, 0.45, -1]], 0x1fbf63, 0x55657c, 0.07, 40, 8),
    };
    for (const f of Object.values(flux)) this.scene.add(f.groupe);
    return flux;
  }

  private construireEtiquettes() {
    for (const e of ETIQUETTES) {
      const el = document.createElement('button');
      el.className = 'etiquette-3d';
      el.dataset.info = e.cle;
      el.textContent = e.texte;
      this.conteneur.appendChild(el);
      this.etiquettes.push({ el, position: new THREE.Vector3(e.x, e.y, e.z), cle: e.cle });
    }
  }

  private placerEtiquettes() {
    const l = this.conteneur.clientWidth, h = this.conteneur.clientHeight;
    const v = new THREE.Vector3();
    for (const e of this.etiquettes) {
      v.copy(e.position).project(this.camera);
      e.el.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * l}px, ${((1 - v.y) / 2) * h}px)`;
      if (e.cle === 'scene.eoliennes') e.el.hidden = !this.eoliennes.some((x) => x.visible);
    }
  }

  // — Animation ———————————————————————————————————————————————————————

  private animer() {
    const dt = Math.min(0.05, this.horloge.getDelta());
    const t = this.horloge.elapsedTime;
    const v = this.vue;
    if (v) {
      for (const rotor of this.rotors) rotor.rotation.z += dt * 2.2;
      this.racks.forEach((r, i) => {
        if (!r.palier) return;
        const charge = Math.max(0.3, v.charge[r.palier]);
        r.led.emissiveIntensity = 0.25 + charge * (0.6 + 0.4 * Math.sin(t * 9 + i * 1.7));
      });
      this.vapeur.animer(dt, v.refroidissement === 'sec' ? v.intensiteEau * 0.15 : v.intensiteEau, 0.5);
      this.fumee.animer(dt, Math.min(1, v.gwpParKwh * 1.8) * (0.2 + 0.8 * v.activite), 0.8);
      this.flux.electricite.animer(dt, 0.15 + 0.85 * v.intensiteEnergie);
      this.flux.eau.animer(dt, v.refroidissement === 'sec' ? 0.12 : 0.15 + 0.85 * v.intensiteEau);
      this.flux.questions.animer(dt, 0.2 + 0.8 * Math.min(1, v.activite + 0.2));
      this.flux.reponses.animer(dt, 0.2 + 0.8 * v.activite);
    }
    this.placerEtiquettes();
    this.animerHalos(t);
    this.renderer.render(this.scene, this.camera);
  }
}
