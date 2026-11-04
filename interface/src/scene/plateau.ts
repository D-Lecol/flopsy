/**
 * La scène 3D du datacenter (Three.js). Elle ne connaît pas les règles du jeu : elle reçoit une « vue »
 * de l'état (racks, charge, eau restante, énergie, CO₂, métaux) et l'anime.
 *
 * La carte est fixe, en vue isométrique, et remplit toute la fenêtre : un terrain sans bord. Les éléments sont
 * placés en coordonnées d'écran (`u` vers la droite, `w` vers le bas), converties en 3D par `monde()`, mais restent
 * alignés sur la grille 3D : c'est ce qui donne l'effet isométrique (bâtiments en losange).
 * Chaque élément porte une clé (`userData.info`, ou l'étiquette qui le nomme) : un clic ouvre son calcul.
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

const COULEURS: Record<Palier, number> = { petit: 0x0b98a8, moyen: 0x6c4fd6, grand: 0xff8a00 };
const PALIERS: Palier[] = ['petit', 'moyen', 'grand'];
const QUART = Math.PI / 4;

/** Coordonnées d'écran (u vers la droite, w vers le bas) → coordonnées 3D, pour la caméra isométrique fixe. */
const monde = (u: number, w: number, y = 0) => new THREE.Vector3((u + w) / Math.SQRT2, y, (w - u) / Math.SQRT2);

/** Où est chaque élément, en coordonnées d'écran, et la taille de son halo de mise en évidence. */
const PLACES = {
  datacenter: { u: 0, w: 0 },
  tour: { u: 16, w: -6, r: 3 },
  reservoir: { u: -17, w: -9, r: 5 },
  ville: { u: -19, w: 9, r: 6 },
  centrale: { u: 18, w: 11, r: 4 },
  dechets: { u: 6, w: 10, r: 3 },
  fibre: { u: 9, w: -11.5, r: 2.5 },
  eoliennes: { w: -21 },
  riviere: { w: 23 },
} as const;

/** Les étiquettes du décor : un nom au-dessus de chaque élément, cliquable. */
const ETIQUETTES: { cle: string; texte: string; u: number; w: number; y: number }[] = [
  { cle: 'scene.racks', texte: 'Serveurs : les IA', u: 0, w: -1, y: 5.4 },
  { cle: 'scene.fibre', texte: 'Câble internet', u: 9, w: -11.5, y: 1.2 },
  { cle: 'scene.reservoir', texte: 'Réserve d’eau', u: -17, w: -9, y: 2.8 },
  { cle: 'scene.tour', texte: 'Tour de refroidissement', u: 16, w: -6, y: 7.4 },
  { cle: 'scene.centrale', texte: 'Centrale électrique', u: 18, w: 11, y: 9 },
  { cle: 'scene.ville', texte: 'Ville voisine', u: -19, w: 9, y: 4.6 },
  { cle: 'scene.dechets', texte: 'Matériel usagé', u: 6, w: 10, y: 2.4 },
  { cle: 'scene.eoliennes', texte: 'Éoliennes équivalentes', u: -6, w: -21, y: 8.6 },
];

const mat = (color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, flatShading: true, ...extra });

const boite = (l: number, h: number, p: number, m: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(l, h, p), m);

/** Un groupe posé à une place de l'écran, aligné sur la grille 3D (vue isométrique). */
function groupeEn(u: number, w: number, alignerSurEcran = false): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(monde(u, w));
  if (alignerSurEcran) g.rotation.y = QUART;
  return g;
}

/** Un générateur pseudo-aléatoire fixe : le décor est le même à chaque partie. */
function hasard(graine: number) {
  let s = graine;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/** Des particules qui montent et se dissipent (vapeur, fumée). */
class Panache {
  readonly points: THREE.Points;
  private readonly vitesses: Float32Array;
  private readonly ages: Float32Array;
  constructor(private readonly origine: THREE.Vector3, couleur: number, private readonly n = 160, taille = 11) {
    this.vitesses = new Float32Array(n);
    this.ages = new Float32Array(n).map(() => Math.random());
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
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
      pos.setXYZ(
        i,
        this.origine.x + a * vent * 4 + Math.sin(i * 12.9) * a * 1.2,
        i < actives ? this.origine.y + a * 6 : -50,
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
  constructor(chemin: THREE.Vector3[], couleurParticule: number, couleurTube: number, rayon: number, private readonly n = 40, taille = 8) {
    this.courbe = new THREE.CatmullRomCurve3(chemin, false, 'catmullrom', 0.1);
    this.groupe.add(new THREE.Mesh(new THREE.TubeGeometry(this.courbe, 96, rayon, 8, false), mat(couleurTube)));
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
    const pas = Math.max(1, Math.floor(this.n / Math.max(1, actives)));
    const v = new THREE.Vector3();
    for (let i = 0; i < this.n; i++) {
      this.phases[i] = (this.phases[i]! + dt * (0.06 + 0.2 * intensite)) % 1;
      if (actives === 0 || i % pas !== 0) { pos.setXYZ(i, 0, -50, 0); continue; }
      this.courbe.getPointAt(this.phases[i]!, v);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
  }
}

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
  private readonly observateur: ResizeObserver;

  constructor(private readonly conteneur: HTMLElement, private readonly emplacements: number) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0xa7c98f);
    conteneur.appendChild(this.renderer.domElement);

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 500);
    const cible = monde(0, -1);
    this.camera.position.copy(cible).add(new THREE.Vector3(48, 42, 48));
    this.camera.lookAt(cible);

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x7f8f6c, 1.6));
    const soleil = new THREE.DirectionalLight(0xfff1dc, 2.1);
    soleil.position.set(-18, 32, 14);
    this.scene.add(soleil);

    this.construireTerrain();
    this.construireDatacenter();
    this.eau = this.construireReservoir();
    this.fenetres = this.construireVille();
    this.vapeur = this.construireTour();
    this.fumee = this.construireCentrale();
    this.construireEoliennes();
    this.dechets = this.construireDechets();
    this.flux = this.construireFlux();
    this.construireArbres();
    this.construireHalos();
    this.construireEtiquettes();

    this.observateur = new ResizeObserver(() => this.redimensionner());
    this.observateur.observe(conteneur);
    this.redimensionner();
    this.renderer.setAnimationLoop(() => this.animer());
  }

  /** Arrête l'animation et retire la scène de la page (pour en créer une autre, par exemple avec plus de racks). */
  detruire(): void {
    this.observateur.disconnect();
    this.renderer.setAnimationLoop(null);
    this.renderer.dispose();
    this.renderer.domElement.remove();
    for (const e of this.etiquettes) e.el.remove();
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
    const ici = (p: { u: number; w: number; r: number }) => ({ position: monde(p.u, p.w), r: p.r });
    const liste = cible.startsWith('racks-')
      ? this.racks.filter((r) => r.palier === cible.slice(6)).map((r) => ({ position: r.groupe.getWorldPosition(new THREE.Vector3()), r: 1.5 }))
      : cible === 'eoliennes'
        ? this.eoliennes.filter((e) => e.visible).map((e) => ({ position: e.position.clone(), r: 1.2 }))
        : cible in PLACES && 'r' in PLACES[cible as keyof typeof PLACES]
          ? [ici(PLACES[cible as 'tour'])]
          : [];
    this.halos.forEach((h, i) => {
      const p = liste[i];
      h.visible = !!p;
      if (p) { h.position.set(p.position.x, 0.15, p.position.z); h.scale.setScalar(p.r); }
    });
    this.finHalo = this.horloge.elapsedTime + 3.5;
  }

  afficher(vue: VueScene): void {
    this.vue = vue;
    // Tous les racks sont installés : ceux qui servent prennent la couleur de leur IA, les autres restent éteints.
    const ordre = PALIERS.flatMap((p) => Array.from({ length: vue.racks[p] }, () => p));
    this.racks.forEach((r, i) => {
      const palier = ordre[i] ?? null;
      r.palier = palier;
      r.led.emissive.setHex(palier ? COULEURS[palier] : 0x3a4250);
      r.led.emissiveIntensity = palier ? 1 : 0.15;
    });
    const niveau = Math.max(0.02, vue.eauRestante);
    this.eau.scale.y = niveau;
    this.eau.position.y = 0.1 + (1.5 * niveau) / 2;
    (this.eau.material as THREE.MeshStandardMaterial).color.setHex(vue.eauRestante < 0.25 ? 0x8a6b3a : 0x2f8fd6);
    const n = Math.min(this.eoliennes.length, Math.max(0, Math.ceil(vue.eoliennes)));
    this.eoliennes.forEach((e, i) => { e.visible = i < n; });
    this.dechets.count = Math.min(220, Math.max(0, Math.round(Math.log10(1 + vue.metauxIphone) * 40)));
    this.fenetres.emissive.setHex(vue.restrictionsEau ? 0x7a1f18 : 0xffc66b);
  }

  /** La caméra cadre toute la carte, quelle que soit la forme de la fenêtre. */
  private redimensionner() {
    const { clientWidth: l, clientHeight: h } = this.conteneur;
    if (l === 0 || h === 0) return;
    this.renderer.setSize(l, h, false);
    const ratio = l / h;
    // Assez large pour tout montrer, de la ville (à gauche) à la centrale (à droite), des éoliennes à la rivière.
    // Sur un écran en hauteur (téléphone), on coupe un peu les bords plutôt que de tout rapetisser.
    const demiLargeur = ratio < 1 ? 23 : Math.max(31, 22 * ratio);
    Object.assign(this.camera, { left: -demiLargeur, right: demiLargeur, top: demiLargeur / ratio, bottom: -demiLargeur / ratio });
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
    // Un terrain bien plus grand que la fenêtre : pas de bord visible.
    const sol = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), mat(0xa7c98f));
    sol.rotation.x = -Math.PI / 2;
    this.scene.add(sol);
    // La rivière traverse toute la carte, en bas.
    const riviere = groupeEn(0, PLACES.riviere.w, true);
    riviere.add(boite(260, 0.3, 5, mat(0x4a9bdc, { roughness: 0.3, metalness: 0.1 })));
    const berge = boite(260, 0.12, 7, mat(0xcdb98f));
    berge.position.y = -0.05;
    riviere.add(berge);
    this.scene.add(riviere);
  }

  private construireDatacenter() {
    const g = groupeEn(PLACES.datacenter.u, PLACES.datacenter.w);
    const dalle = boite(19, 0.4, 9, mat(0xc3ccd8));
    dalle.position.y = 0.2;
    g.add(dalle);
    // Le toit est ouvert : on voit les racks.
    this.cliquable(g, 'scene.racks');

    const corps = mat(0x2f3a4b, { metalness: 0.3, roughness: 0.55 });
    const ecart = Math.min(3, 16 / Math.max(1, this.emplacements));
    for (let i = 0; i < this.emplacements; i++) {
      const rack = new THREE.Group();
      rack.position.set((i - (this.emplacements - 1) / 2) * ecart, 0.4, -0.5);
      const fond = boite(2, 3.8, 1.4, corps);
      fond.position.y = 1.9;
      rack.add(fond);
      const led = mat(0x000000, { emissive: 0x3a4250, emissiveIntensity: 0.15 });
      for (let k = 0; k < 4; k++) {
        const bande = boite(1.6, 0.16, 0.05, led);
        bande.position.set(0, 0.8 + k * 0.82, 0.72);
        rack.add(bande);
      }
      g.add(rack);
      this.racks.push({ groupe: rack, led, palier: null });
    }
  }

  private construireReservoir(): THREE.Mesh {
    const g = groupeEn(PLACES.reservoir.u, PLACES.reservoir.w);
    const bord = mat(0xa7b3c0);
    for (const [x, z, l, p] of [[0, -2.8, 8.4, 0.4], [0, 2.8, 8.4, 0.4], [-4, 0, 0.4, 5.6], [4, 0, 0.4, 5.6]] as const) {
      const m = boite(l, 1.8, p, bord);
      m.position.set(x, 0.9, z);
      g.add(m);
    }
    const eau = boite(7.6, 1.5, 5.2, mat(0x2f8fd6, { roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.9 }));
    eau.position.y = 0.85;
    g.add(eau);
    this.cliquable(g, 'scene.reservoir');
    return eau;
  }

  private construireVille(): THREE.MeshStandardMaterial {
    const g = groupeEn(PLACES.ville.u, PLACES.ville.w);
    const fenetres = mat(0x000000, { emissive: 0xffc66b, emissiveIntensity: 0.9 });
    const maisons = [[-5, -2, 1.3], [-1.5, -2.6, 1.7], [2.5, -1.8, 1.2], [5.5, -2.4, 1.5], [-3.5, 1.8, 1.4], [0.5, 2.2, 1.9], [4.2, 2, 1.3]] as const;
    for (const [x, z, h] of maisons) {
      const maison = boite(2.2, h * 1.6, 2.2, mat(0xe2d3b8));
      maison.position.set(x, h * 0.8, z);
      g.add(maison);
      const toit = new THREE.Mesh(new THREE.ConeGeometry(1.75, 1.1, 4), mat(0xb5523f));
      toit.position.set(x, h * 1.6 + 0.55, z);
      toit.rotation.y = QUART;
      g.add(toit);
      const fenetre = boite(0.55, 0.45, 0.05, fenetres);
      fenetre.position.set(x, h * 0.9, z + 1.11);
      g.add(fenetre);
    }
    // Une petite route qui traverse la ville.
    const route = boite(16, 0.05, 1.2, mat(0x8a8f98));
    route.position.y = 0.03;
    g.add(route);
    this.cliquable(g, 'scene.ville');
    return fenetres;
  }

  private construireTour(): Panache {
    const profil = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return new THREE.Vector2(2.1 - Math.sin(t * Math.PI) * 0.8, t * 6);
    });
    const g = groupeEn(PLACES.tour.u, PLACES.tour.w);
    g.add(new THREE.Mesh(new THREE.LatheGeometry(profil, 20), mat(0xd3d9e1, { side: THREE.DoubleSide })));
    this.cliquable(g, 'scene.tour');
    const p = new Panache(monde(PLACES.tour.u, PLACES.tour.w, 6.1), 0xa9bccf, 180, 12);
    this.scene.add(p.points);
    return p;
  }

  private construireCentrale(): Panache {
    const g = groupeEn(PLACES.centrale.u, PLACES.centrale.w);
    const batiment = boite(6, 2.6, 3.4, mat(0x8d7f73));
    batiment.position.y = 1.3;
    g.add(batiment);
    const cheminee = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 7.5, 10), mat(0x9a8c80));
    cheminee.position.set(1.8, 3.75, -0.4);
    g.add(cheminee);
    this.cliquable(g, 'scene.centrale');
    const haut = monde(PLACES.centrale.u + 1.8, PLACES.centrale.w - 0.4, 7.6);
    const p = new Panache(haut, 0x4f4b47, 160, 12);
    this.scene.add(p.points);
    return p;
  }

  private construireEoliennes() {
    const blanc = mat(0xf7f9fb);
    for (let i = 0; i < 14; i++) {
      const g = groupeEn(-26 + i * 4, PLACES.eoliennes.w + (i % 2) * 1.5, true);
      const mat_ = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 6.5, 6), blanc);
      mat_.position.y = 3.25;
      g.add(mat_);
      const rotor = new THREE.Group();
      rotor.position.set(0, 6.5, 0.25);
      for (let k = 0; k < 3; k++) {
        const pale = boite(0.2, 2.6, 0.05, blanc);
        pale.position.y = 1.3;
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

  /** Une benne de chantier, et le matériel usagé (cartes de GPU) qui s'y empile à mesure que la partie avance. */
  private construireDechets(): THREE.InstancedMesh {
    const benne = groupeEn(PLACES.dechets.u, PLACES.dechets.w);
    const metal = mat(0x3f6b4f, { metalness: 0.4, roughness: 0.6 });
    for (const [x, z, l, p] of [[0, -1.5, 4.4, 0.2], [0, 1.5, 4.4, 0.2], [-2.1, 0, 0.2, 3.2], [2.1, 0, 0.2, 3.2]] as const) {
      const paroi = boite(l, 1.2, p, metal);
      paroi.position.set(x, 0.6, z);
      benne.add(paroi);
    }
    const fond = boite(4.4, 0.15, 3.2, metal);
    fond.position.y = 0.08;
    benne.add(fond);
    this.cliquable(benne, 'scene.dechets');

    // Les cartes s'empilent en rangées serrées, couche après couche, d'abord dans la benne puis au-dessus.
    const n = 220;
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.14, 0.45), mat(0xe39b62, { metalness: 0.6, roughness: 0.4 }), n);
    const o = new THREE.Object3D();
    const centre = monde(PLACES.dechets.u, PLACES.dechets.w);
    const alea = hasard(7);
    for (let i = 0; i < n; i++) {
      const couche = Math.floor(i / 20), k = i % 20;
      const retrait = Math.min(couche, 4) * 0.18; // le tas se resserre en montant
      const x = -1.6 + retrait + (k % 5) * (0.8 - retrait * 0.3), z = -1.1 + retrait + Math.floor(k / 5) * (0.6 - retrait * 0.25);
      o.position.set(centre.x + x, 0.22 + couche * 0.15, centre.z + z);
      o.rotation.set(0, (alea() - 0.5) * 0.5, 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.count = 0;
    this.cliquable(m, 'scene.dechets');
    return m;
  }

  /** Les flux : électricité (centrale → serveurs), eau (réserve → serveurs → tour), données (entrée, sortie). */
  private construireFlux() {
    for (const [x, z] of [[15.5, -3], [12, -1.8]] as const) {
      const pylone = boite(0.3, 3.6, 0.3, mat(0x6b7480));
      pylone.position.set(x, 1.8, z);
      this.scene.add(pylone);
    }
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const flux = {
      // La ligne électrique : de la centrale au côté droit du datacenter, par deux pylônes.
      electricite: new Flux([v(19.5, 2.6, -4.6), v(15.5, 3.6, -3), v(12, 3.6, -1.8), v(9.7, 1.6, -1)], 0xffc21a, 0x3c4450, 0.07, 36, 9),
      // L'eau : de la réserve, le long de l'arrière du datacenter, jusqu'à la tour.
      eau: new Flux([v(-14.2, 0.35, 3.2), v(-11.5, 0.35, -5.6), v(0, 0.35, -5.8), v(7.1, 0.35, -6.5), v(7.1, 0.45, -12.6)], 0x1e88e5, 0xc7d3df, 0.25, 54, 9),
      // Les données : le câble internet arrive par l'arrière du datacenter (questions) et repart (réponses).
      questions: new Flux([v(-2.2, 0.45, -90), v(-2.2, 0.45, -7), v(-2.2, 0.7, -4.6)], 0x3d7bff, 0x55657c, 0.08, 56, 8),
      reponses: new Flux([v(-0.6, 0.7, -4.6), v(-0.6, 0.45, -7), v(-0.6, 0.45, -90)], 0x1fbf63, 0x55657c, 0.08, 56, 8),
    };
    for (const f of Object.values(flux)) this.scene.add(f.groupe);
    return flux;
  }

  /** Des arbres partout où il n'y a rien d'autre, pour que la carte remplisse la fenêtre. */
  private construireArbres() {
    const libres = (u: number, w: number) => {
      const p = monde(u, w);
      return !(Math.abs(p.x) < 12.5 && Math.abs(p.z) < 7.5) && // datacenter
      !(p.z > -8 && p.z < 4.5 && p.x > -16 && p.x < 9) && Math.abs(p.z + 5.8) > 2 && // tuyau d'eau
      !(p.z < -4 && Math.abs(p.x + 1.4) < 2.5) && // câble internet
      !(p.x > 9 && p.x < 21 && p.z > -6.5 && p.z < 0.5) && // ligne électrique
      Math.hypot(u - PLACES.tour.u, w - PLACES.tour.w) > 5 &&
      Math.hypot(u - PLACES.reservoir.u, w - PLACES.reservoir.w) > 7 &&
      Math.hypot(u - PLACES.ville.u, w - PLACES.ville.w) > 8.5 &&
      Math.hypot(u - PLACES.centrale.u, w - PLACES.centrale.w) > 6 &&
      Math.hypot(u - PLACES.dechets.u, w - PLACES.dechets.w) > 4 &&
      Math.abs(w - PLACES.riviere.w) > 5 && Math.abs(w - PLACES.eoliennes.w) > 3;
    };
    const alea = hasard(42);
    const places: [number, number][] = [];
    while (places.length < 90) {
      const u = -46 + alea() * 92, w = -30 + alea() * 64;
      if (libres(u, w)) places.push([u, w]);
    }
    const troncs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.2, 1, 5), mat(0x7a5a3c), places.length);
    const feuilles = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 2.4, 7), mat(0x4f8f4a), places.length);
    const o = new THREE.Object3D();
    places.forEach(([u, w], i) => {
      const t = 0.7 + alea() * 0.7, p = monde(u, w);
      o.position.set(p.x, 0.5 * t, p.z); o.scale.setScalar(t); o.rotation.set(0, 0, 0); o.updateMatrix(); troncs.setMatrixAt(i, o.matrix);
      o.position.set(p.x, 2 * t, p.z); o.updateMatrix(); feuilles.setMatrixAt(i, o.matrix);
    });
    this.scene.add(troncs, feuilles);
  }

  private construireEtiquettes() {
    for (const e of ETIQUETTES) {
      const el = document.createElement('button');
      el.className = 'etiquette-3d';
      el.dataset.info = e.cle;
      el.textContent = e.texte;
      this.conteneur.appendChild(el);
      this.etiquettes.push({ el, position: monde(e.u, e.w, e.y), cle: e.cle });
    }
  }

  private placerEtiquettes() {
    const l = this.conteneur.clientWidth, h = this.conteneur.clientHeight;
    const v = new THREE.Vector3();
    for (const e of this.etiquettes) {
      // L'étiquette des éoliennes suit la dernière éolienne apparue.
      const eolienne = e.cle === 'scene.eoliennes' ? this.eoliennes.filter((x) => x.visible).at(-1) : undefined;
      if (eolienne) e.position.set(eolienne.position.x, 8.6, eolienne.position.z);
      v.copy(e.position).project(this.camera);
      e.el.style.transform = `translate(-50%, -100%) translate(${((v.x + 1) / 2) * l}px, ${((1 - v.y) / 2) * h}px)`;
      if (e.cle === 'scene.eoliennes') e.el.hidden = !this.eoliennes.some((x) => x.visible);
    }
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
    const actif = t < this.finHalo;
    const pulse = 0.55 + 0.45 * Math.sin(t * 7);
    for (const h of this.halos) {
      if (!actif) { h.visible = false; continue; }
      if (!h.visible) continue;
      const [anneau, faisceau] = h.children as THREE.Mesh[];
      (anneau!.material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.5 * pulse;
      (faisceau!.material as THREE.MeshBasicMaterial).opacity = 0.08 + 0.14 * pulse;
    }
    this.placerEtiquettes();
    this.renderer.render(this.scene, this.camera);
  }
}
