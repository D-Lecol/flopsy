/**
 * La scène 3D de Flopsy : le datacenter, sa carte, et l'intérieur de la salle des serveurs.
 *
 * Ce fichier met tout ensemble : il charge les modèles, dessine chaque image, dit ce qui se trouve sous un clic et fait
 * entrer ou sortir du datacenter. Le reste est à côté :
 *   plan.ts       où est chaque chose, le relief, les plantes      matieres.ts  la lumière et les shaders
 *   modeles.ts    charger les modèles, fondre ce qui est fixe       ombres.ts    les ombres du sol, peintes une fois
 *   terrain.ts    le sol, les routes, l'eau                         monde.ts     poser les bâtiments, tirer les câbles
 *   nature.ts     les plantes                                       vie.ts       animaux, voitures, fumée, ventilateurs
 *   interieur.ts  la salle des serveurs                             camera.ts    glisser, zoomer, voler
 *
 * Un seul monde : la salle qu'on voit de loin est celle où l'on entre. Entrer, c'est s'approcher pendant que le dehors
 * s'éteint. Aucune règle du jeu ici : `etat` donne les nombres à montrer (main.ts).
 */
import * as THREE from 'three';
import { borderLaCarte, Camera, type Marges, type PointDeVue } from './camera.js';
import { NOMS_PALIERS, Salle, type EtatPuces, type NomPalier } from './interieur.js';
import { commun, FLUX, FOND, matiereAnneau, matiereEau, matiereFixe, matiereFlux } from './matieres.js';
import { charger, type Famille } from './modeles.js';
import { construireLeDehors, construireLesReseaux, type Modeles } from './monde.js';
import { Nature } from './nature.js';
import { PeintreDesOmbres } from './ombres.js';
import { CENTRALE, cuvette, DC, FERME, hauteur, LAC, lit, planterLaCarte, POMPAGE, PYLONES, RECYCLAGE, SALLE } from './plan.js';
import { geometrieEau } from './terrain.js';
import { Vie } from './vie.js';
import type { Cible } from '../ui/calculs.js';

export type Vue = 'dehors' | 'dedans';
/** Ce qu'on peut suivre dans la salle ; le reste s'efface. */
export type Suivi = 'elec' | 'eau' | 'air' | 'fibre';
export interface EtatScene {
  /** Le travail du datacenter, de 0 à 1 (vitesse des câbles, des ventilateurs, des voyants). */
  charge: number;
  /** Ce qui reste dans la réserve d'eau, de 0 à 1. */
  eau: number;
  co2ParKwh: number;
  /** Plus de demandes que de puces : les voyants virent au rouge. */
  sature: boolean;
  puces: EtatPuces;
  /** La part de l'eau et celle des ventilateurs dans le refroidissement choisi, de 0 à 1. */
  froid: { eau: number; air: number };
}
/** Une étiquette accrochée au décor. `priorite` : la plus grande reste quand deux étiquettes se gênent. */
export interface Ancre { cle: string; texte: string; info?: string; action?: string; position: THREE.Vector3; priorite: number; palier?: NomPalier }

export type Qualite = 'haute' | 'basse';
/**
 * La qualité de l'image, choisie au démarrage : « haute » sur un ordinateur correct, « basse » sur un téléphone, une
 * tablette ou un petit PC (terrain moins fin, moins d'herbe, ombres plus petites, 30 images par seconde au repos).
 * `?qualite=basse` ou `?qualite=haute` dans l'adresse force l'une ou l'autre. Dans les deux cas, la résolution baisse
 * toute seule si l'appareil n'arrive pas à suivre (voir `ajusterResolution`).
 */
export function qualiteAuto(): Qualite {
  const forcee = new URLSearchParams(location.search).get('qualite');
  if (forcee === 'haute' || forcee === 'basse') return forcee;
  const memoire = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  return matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 4) < 6 || memoire < 6 ? 'basse' : 'haute';
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Une boîte à toucher, autour d'un objet : son centre au sol, ses demi-tailles, sa hauteur. */
interface Touchable { info: string; boite: THREE.Box3 }
const boite = (info: string, x: number, z: number, l: number, p: number, h: number, y = 0): Touchable => ({ info, boite: new THREE.Box3(v3(x - l, y, z - p), v3(x + l, y + h, z + p)) });
/** La même chose dans la salle, avec les coordonnées de blender/salle.py. */
const dansLaSalle = (info: string, x: number, z: number, l: number, p: number, h: number, y = 0) => boite(info, SALLE.x + x, SALLE.z + z, l, p, h, SALLE.y + y);

const DEHORS: Touchable[] = [
  boite('entrer', SALLE.x, SALLE.z, 8.4, 6.4, 5, 0.3),
  boite('scene.centrale', CENTRALE.x, CENTRALE.z, CENTRALE.l, CENTRALE.p, 7),
  boite('scene.centrale', DC.x + 9.2, DC.z - 6.7, 4.4, 2.8, 4.5),
  ...PYLONES.map(([x, z]) => boite('scene.centrale', x, z, 1.3, 1.3, 6.5)),
  boite('scene.tour', DC.x + 9.3, DC.z - 0.9, 3.7, 1.6, 4.8),
  boite('scene.tour', DC.x + 9, DC.z + 6.1, 4.1, 2.8, 4.8),
  boite('scene.dechets', RECYCLAGE.x, RECYCLAGE.z, RECYCLAGE.l, RECYCLAGE.p, 2.4),
  boite('scene.tour', POMPAGE.x, POMPAGE.z, 1.8, 1.5, 1.7),
  boite('scene.fibre', -12.6, 8, 0.4, 11, 0.4),
  boite('scene.tour', -9.4, 1.2, 0.4, 2.8, 0.5),
  boite('scene.clients', -29, 21, 24, 7, 3.4), boite('scene.clients', -65, 21, 14, 7, 3.4), boite('scene.clients', -24, 45, 7, 16, 3.4),
  boite('scene.clients', FERME.x, FERME.z, FERME.l, FERME.p, 4),
];

const REPERES: Record<Cible, [THREE.Vector3, number]> = {
  'racks-petit': [v3(SALLE.x, SALLE.y, SALLE.z), 9], 'racks-moyen': [v3(SALLE.x, SALLE.y, SALLE.z), 9], 'racks-grand': [v3(SALLE.x, SALLE.y, SALLE.z), 9],
  tour: [v3(DC.x + 9, 0.3, DC.z - 0.9), 4.2], centrale: [v3(CENTRALE.x, 0.1, CENTRALE.z), 11], reservoir: [v3(LAC.x, 0, LAC.z), 10.5], dechets: [v3(RECYCLAGE.x, 0.1, RECYCLAGE.z), 6.6], fibre: [v3(-12.6, 0.1, 8), 5], ville: [v3(-28, 0.1, 21), 14],
};
/** Dans la salle, la même valeur se montre ailleurs : le refroidissement aux climatiseurs, l'électricité aux onduleurs… */
const REPERES_DEDANS: Partial<Record<Cible, [THREE.Vector3, number]>> = {
  tour: [v3(SALLE.x - 0.75, SALLE.y, SALLE.z - 5.2), 4.4], centrale: [v3(SALLE.x + 6.3, SALLE.y, SALLE.z - 5.2), 2.6], reservoir: [v3(SALLE.x - 6.9, SALLE.y, SALLE.z + 1.2), 2.2],
  dechets: [v3(SALLE.x + 6.8, SALLE.y, SALLE.z + 5), 1.9], fibre: [v3(SALLE.x - 7.3, SALLE.y, SALLE.z - 2.9), 1.9], ville: [v3(SALLE.x - 7.3, SALLE.y, SALLE.z - 2.9), 1.9],
};

export class Paysage {
  readonly qualite: Qualite = qualiteAuto();
  readonly camera: Camera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  /** Le terrain, les bâtiments, les plantes, l'eau. */
  private readonly dehors = new THREE.Group();
  private readonly eau = matiereEau();
  private readonly flux = matiereFlux();
  private readonly anneau = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), matiereAnneau());
  private anneauDepuis = -10;
  private salle: Salle | null = null;
  private nature: Nature | null = null;
  private vie: Vie | null = null;
  private peintre: PeintreDesOmbres | null = null;
  private readonly horloge = new THREE.Clock();
  private readonly angles = { tours: 0, toits: 0, clims: 0, air: 0 };

  vue: Vue = 'dehors';
  /** Appelé quand on entre dans le datacenter ou qu'on en sort (dès le départ du vol). */
  surVue: (v: Vue) => void = () => {};
  private suivi: Suivi | null = null;
  private retour: PointDeVue | null = null;
  private dedansFixes: Ancre[] = [];
  /** Une fenêtre couvre la carte : quelques images par seconde suffisent derrière. */
  economie = false;
  etat: EtatScene = { charge: 0.3, eau: 1, co2ParKwh: 41, sature: false, puces: { total: 160, baies: 5, parPalier: { petit: 0, moyen: 0, grand: 32 } }, froid: { eau: 1, air: 0.4 } };

  constructor(private readonly canvas: HTMLCanvasElement) {
    // Anticrénelage (bords lisses) partout : sans lui, un téléphone dessiné à 1 ou 1,5 pixel par point montre des
    // escaliers. Les puces de téléphone le font presque gratuitement.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
    // Au plus 2 pixels par point (au-delà, l'œil ne voit plus la différence), au moins 1 sur un écran fin de téléphone.
    this.resolutionMax = Math.min(window.devicePixelRatio, 2);
    this.resolutionMin = window.devicePixelRatio >= 2 ? 1 : 0.75;
    this.resolution = this.resolutionMax;
    this.renderer.setPixelRatio(this.resolution);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.scene.background = FOND.dehors.clone();
    // Rien ne bouge tout seul dans l'arbre des objets : inutile de recalculer leurs places à chaque image.
    this.scene.matrixWorldAutoUpdate = false;

    this.anneau.rotation.x = -Math.PI / 2; this.anneau.renderOrder = 9; this.anneau.visible = false;
    this.scene.add(this.dehors, this.anneau);
    this.camera = new Camera(canvas);
    this.camera.auBout = (sens, x, y) => { if (sens > 0 && this.vue === 'dehors' && this.elementJusteSous(x, y) === 'entrer') this.entrer(); else if (sens < 0 && this.vue === 'dedans') this.sortir(); };
    this.camera.survol = (x, y) => this.survolerPlusTard(x, y);

    // Un modèle introuvable (réseau coupé au mauvais moment) ne doit pas arrêter le jeu : le tableau de bord marche sans.
    this.construire().catch((e: unknown) => console.error('Le décor n’a pas pu être chargé :', e));
    // En développement seulement : de quoi mesurer la scène depuis la console ou un script (renderer.info…).
    if (import.meta.env.DEV) Object.assign(window, { __flopsy: { renderer: this.renderer, scene: this.scene, qualite: this.qualite, paysage: this } });

    // Redessiner tout de suite après un changement de taille (barre d'adresse du téléphone qui se replie…) : agrandir le
    // canvas l'efface, et le navigateur montrerait une image vide jusqu'à la suivante.
    new ResizeObserver(() => { this.redimensionner(); this.dessiner(); }).observe(canvas);
    this.redimensionner();
    this.recentrer(false);
    this.renderer.setAnimationLoop(() => this.animer());
  }

  private async construire() {
    const debut = performance.now(), haute = this.qualite === 'haute';
    const familles: Famille[] = ['nature', 'ville', 'animaux', 'energie', 'campus', 'salle'];
    const m = Object.fromEntries(await Promise.all(familles.map(async (f) => [f, await charger(f)] as const))) as Modeles;
    /** Laisse passer une image entre deux gros calculs : le jeu répond pendant le chargement. */
    const souffler = () => new Promise((r) => setTimeout(r, 0));

    const morceaux = construireLeDehors(m, this.qualite), fixe = matiereFixe();
    for (const g of morceaux) this.dehors.add(new THREE.Mesh(g, fixe));
    const eau = new THREE.Mesh(geometrieEau(), this.eau);
    eau.renderOrder = 1; eau.frustumCulled = false;
    this.dehors.add(eau);
    await souffler();

    this.salle = new Salle(m.salle, this.flux);
    this.salle.maj(this.etat.puces);
    this.scene.add(this.salle.groupe, new THREE.Mesh(construireLesReseaux(m), this.flux));
    this.vie = new Vie(this.scene, m);
    this.nature = new Nature(this.dehors, m.nature, planterLaCarte(haute ? 1 : 0.55));
    this.preparerLesEtiquettes(m);
    this.scene.updateMatrixWorld(true);
    await souffler();

    const murs = this.salle.murs.clone();
    murs.translate(SALLE.x, SALLE.y, SALLE.z);
    this.peintre = new PeintreDesOmbres(this.renderer, this.qualite, morceaux, [...morceaux.map((geometrie) => ({ geometrie, fixe: true as const })), { geometrie: murs, fixe: true }, ...this.nature.poseurs]);
    // La résolution ne s'ajuste qu'une fois tout chargé : les premières images sont lentes partout.
    this.mesureImages.depuis = this.horloge.elapsedTime + 2.5;
    if (import.meta.env.DEV) { while (!this.peintre.fini) await new Promise((r) => setTimeout(r, 30)); Object.assign(window, { __decorMs: performance.now() - debut }); }
  }

  // — Ce qu'on regarde ————————————————————————————————————————————————————————————————————————————————————————————————
  /** La vue de départ : le campus au milieu ; assez large pour voir la ville et la centrale si l'écran le permet. */
  private vueDehors(): PointDeVue {
    const { l, h } = this.camera.libre;
    return { cible: v3(5.6, 0, 0.6), echelle: Math.min(34, Math.max(l / 62, h / 56, 8.6), Math.max(8.6, h / 26)) }; // h / 26 : le campus tient en hauteur, même sur un téléphone couché
  }
  private vueDedans(): PointDeVue {
    const { l, h } = this.camera.libre;
    return { cible: v3(SALLE.x, SALLE.y + 1.1, SALLE.z), echelle: Math.min(l / 21.2, h / 15.6) };
  }

  /** Revient à la vue de départ (de la carte ou de la salle). */
  recentrer(anime = true) {
    this.poserLesLimites();
    this.camera.aller(this.vue === 'dehors' ? this.vueDehors() : this.vueDedans(), anime ? 500 : 0);
    this.camera.auDepart = true;
  }

  /** Zoome sur le milieu de la carte (boutons, clavier). */
  approcher(facteur: number) {
    const c = this.camera, { cible, echelle } = c;
    if (c.enVol) return;
    c.zoomer(facteur);
    if (c.enVol || c.echelle === echelle) return; // on vient d'entrer ou de sortir, ou on est déjà au bout
    const vers = { cible: c.cible.clone(), echelle: c.echelle };
    c.cible.copy(cible); c.echelle = echelle;
    c.aller(vers, 220);
  }
  /** Fait glisser la carte (clavier), en pixels. */
  pousser(dx: number, dy: number) { this.camera.dernierGeste = performance.now(); this.camera.glisser(dx, dy); }

  private poserLesLimites() {
    const c = this.camera;
    if (this.vue === 'dehors') {
      const e = this.vueDehors().echelle;
      c.limites = { min: Math.max(e * 0.72, c.largeur / 172, c.hauteur / 104), max: Math.max(46, e * 2.4), borner: borderLaCarte(c) };
    } else {
      const { cible, echelle } = this.vueDedans();
      c.limites = { min: echelle * 0.86, max: Math.max(150, echelle * 4.5), borner: (p) => p.set(Math.max(SALLE.x - 7, Math.min(SALLE.x + 7, p.x)), cible.y, Math.max(SALLE.z - 6, Math.min(SALLE.z + 6, p.z))) };
    }
  }

  entrer() {
    if (this.vue === 'dedans' || !this.salle) return;
    this.retour = { cible: this.camera.cible.clone(), echelle: Math.min(this.camera.echelle, this.vueDehors().echelle * 1.3) };
    this.changerDeVue('dedans', () => this.vueDedans());
  }

  sortir() {
    if (this.vue === 'dehors') return;
    this.suivre(null);
    this.changerDeVue('dehors', () => this.retour ?? this.vueDehors());
  }

  private changerDeVue(vue: Vue, vers: () => PointDeVue) {
    this.vue = vue;
    this.anneauDepuis = -10;
    this.dehors.visible = true;
    this.salle?.montrerAir(true);
    // L'interface change (le panneau de la visite apparaît) : la place libre aussi, on la mesure avant de partir.
    this.camera.auDepart = false;
    this.surVue(vue);
    const depart = commun.uVoile.value, arrivee = vue === 'dedans' ? 1 : 0;
    this.voile = { depart, arrivee };
    this.camera.auDepart = vue === 'dedans';
    this.camera.aller(vers(), 1250, () => { this.voile = null; this.voiler(arrivee); this.poserLesLimites(); this.salle?.montrerAir(vue === 'dedans'); });
  }
  private voile: { depart: number; arrivee: number } | null = null;
  private voiler(v: number) {
    commun.uVoile.value = v;
    commun.uDevant.value = 0.045 * THREE.MathUtils.smoothstep(v, 0.45, 0.95);
    (this.scene.background as THREE.Color).copy(FOND.dehors).lerp(FOND.dedans, v);
  }

  /** Dans la salle : met en avant un des flux (électricité, eau, air, données) et efface le reste. `null` : tout. */
  suivre(s: Suivi | null) { this.suivi = s; }

  /** Les bords que l'interface cache : la carte se centre sur ce qui reste visible. */
  cadrer(m: Marges) {
    const a = this.camera.marges;
    if (a.gauche === m.gauche && a.droite === m.droite && a.haut === m.haut && a.bas === m.bas) return;
    this.camera.changerMarges(m);
    this.poserLesLimites();
    // Tant que le joueur n'a pas bougé la carte, elle suit la place libre (le tiroir du téléphone qu'on tire…).
    if (!this.camera.enVol && this.camera.auDepart) this.recentrer(false);
  }

  // — Les étiquettes ——————————————————————————————————————————————————————————————————————————————————————————————————
  private readonly dehorsFixes: Ancre[] = [
    { cle: 'entrer', texte: 'Entrer dans le datacenter', action: 'entrer', position: v3(SALLE.x - 2, SALLE.y + 4.6, SALLE.z - 6), priorite: 10 },
    { cle: 'centrale', texte: 'Centrale électrique', info: 'scene.centrale', position: v3(CENTRALE.x, 7.2, CENTRALE.z), priorite: 8 },
    { cle: 'tour', texte: 'Tours de refroidissement', info: 'scene.tour', position: v3(DC.x + 8.8, 5.6, DC.z - 0.9), priorite: 7 },
    { cle: 'reservoir', texte: 'Réserve d’eau de la ville', info: 'scene.reservoir', position: v3(LAC.x, 0.6, LAC.z), priorite: 9 },
    { cle: 'dechets', texte: 'Matériel usagé', info: 'scene.dechets', position: v3(RECYCLAGE.x, 3, RECYCLAGE.z), priorite: 6 },
    { cle: 'ville', texte: 'Ville voisine', info: 'scene.clients', position: v3(-33, 5, 19), priorite: 5 },
  ];

  private preparerLesEtiquettes(m: Modeles) {
    const p = (x: number, y: number, z: number) => v3(SALLE.x + x, SALLE.y + y, SALLE.z + z), clims = m.salle.get('salle')!.points.clims!;
    this.dedansFixes = [
      { cle: 'd-clims', texte: 'Climatiseurs', info: 'visite.clims', position: p((clims[1]![0]! + clims[2]![0]!) / 2, 3.3, -5.4), priorite: 7 },
      { cle: 'd-reseau', texte: 'Réseau', info: 'visite.reseau', position: p(-7.4, 2.75, -2.9), priorite: 6 },
      { cle: 'd-eau', texte: 'Échangeur d’eau', info: 'visite.eau', position: p(-7, 2.0, 0.9), priorite: 6 },
      { cle: 'd-onduleurs', texte: 'Onduleurs', info: 'visite.onduleurs', position: p(6.4, 2.4, -5.3), priorite: 6 },
      { cle: 'd-batteries', texte: 'Batteries', info: 'visite.batteries', position: p(6.5, 2.1, -2.5), priorite: 4 },
      { cle: 'd-stockage', texte: 'Stockage', info: 'visite.stockage', position: p(1.4, 2.7, -1.4), priorite: 5 },
      { cle: 'd-controle', texte: 'Poste de contrôle', info: 'visite.controle', position: p(-6.3, 1.5, 4.85), priorite: 3 },
      { cle: 'd-usage', texte: 'Puces usées', info: 'visite.usage', position: p(6.9, 1.3, 5.45), priorite: 4 },
      { cle: 'd-plancher', texte: 'Faux plancher', info: 'visite.plancher', position: p(0.4, -0.25, 6), priorite: 2 },
    ];
    this.dedansTouchables = [
      dansLaSalle('visite.clims', -0.75, -5.4, 4.6, 0.55, 3.1),
      dansLaSalle('visite.reseau', -7.4, -2.9, 0.6, 1.2, 2.5),
      dansLaSalle('visite.eau', -6.9, 1.7, 0.8, 1.9, 1.8),
      dansLaSalle('visite.onduleurs', 6.35, -5.35, 1.8, 0.5, 2.2),
      dansLaSalle('visite.batteries', 6.4, -2.5, 1.7, 0.5, 2),
      dansLaSalle('visite.onduleurs', 6.4, 0.9, 1.3, 0.35, 2),
      dansLaSalle('visite.controle', -6.2, 4.95, 1.2, 0.7, 1.5),
      dansLaSalle('visite.usage', 6.4, 4.9, 1.4, 1, 1.2),
      dansLaSalle('visite.feu', -7.35, -5.6, 0.6, 0.3, 1.8),
      dansLaSalle('visite.cables', -0.6, 2.2, 4.8, 0.3, 0.25, 2.95), dansLaSalle('visite.cables', -0.6, -1.6, 4.8, 0.3, 0.25, 2.95),
      dansLaSalle('visite.plancher', 0, 0, 8.1, 6, 0.8, -0.8),
    ];
  }
  private dedansTouchables: Touchable[] = [];

  /** Les étiquettes de la vue en cours. Dans la salle, chaque IA qui travaille a la sienne, au-dessus de ses puces. */
  get ancres(): Ancre[] {
    if (!this.salle) return []; // le décor charge encore
    if (this.vue === 'dehors') return this.dehorsFixes;
    const e = this.etat.puces, r: Ancre[] = [];
    for (const palier of NOMS_PALIERS) {
      const position = this.salle?.milieu(palier);
      if (position) r.push({ cle: `d-${palier}`, texte: `${{ petit: 'Petite', moyen: 'Moyenne', grand: 'Grande' }[palier]} IA : ${e.parPalier[palier]} puces`, info: `visite.puces.${palier}`, position, priorite: 9, palier });
    }
    // Plus de six baies de calcul : il n'y a plus de baies de stockage. Sur un petit écran, les étiquettes secondaires
    // attendent qu'on zoome : sinon, elles cacheraient la salle.
    const loin = this.camera.echelle < 21;
    return [...r, ...this.dedansFixes.filter((a) => (a.cle !== 'd-stockage' || e.baies <= 6) && (!loin || a.priorite > 4))];
  }

  projeter(p: THREE.Vector3) {
    const v = p.clone().project(this.camera.objet), { largeur, hauteur: h } = this.camera;
    return { x: (v.x * 0.5 + 0.5) * largeur, y: (-v.y * 0.5 + 0.5) * h };
  }

  // — Ce qu'on touche —————————————————————————————————————————————————————————————————————————————————————————————————
  get dernierPointeur() { return this.camera.dernierPointeur; }

  /**
   * L'élément du décor sous ce point de l'écran. Avec `marge` (en pixels, pour le doigt), on cherche aussi sur deux
   * cercles autour du point : le plus proche du centre gagne.
   */
  elementSous(x: number, y: number, marge = 0): string | null {
    const ici = this.elementJusteSous(x, y);
    if (ici || !marge) return ici;
    for (const rayon of [marge / 2, marge]) for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, trouve = this.elementJusteSous(x + Math.cos(a) * rayon, y + Math.sin(a) * rayon);
      if (trouve) return trouve;
    }
    return null;
  }

  private readonly rayon = new THREE.Raycaster();
  /** On teste une vingtaine de boîtes, pas les triangles : c'est immédiat, même sur un vieux téléphone. */
  private elementJusteSous(x: number, y: number): string | null {
    const r = this.canvas.getBoundingClientRect(), p = new THREE.Vector3();
    this.rayon.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.camera.objet);
    const rayon = this.rayon.ray;
    let mieux: string | null = null, distance = Infinity;
    const essayer = (t: Touchable) => { if (rayon.intersectBox(t.boite, p)) { const d = p.distanceToSquared(rayon.origin); if (d < distance) { distance = d; mieux = t.info; } } };
    if (this.vue === 'dedans') {
      this.dedansTouchables.forEach(essayer);
      const { total, baies, parPalier } = this.etat.puces;
      this.salle?.emplacements.forEach((e, i) => {
        if (i >= baies && !(baies <= 6 && i >= 6)) return;
        // Une baie de calcul : la fiche de l'IA qui en occupe le plus de puces.
        const milieu = ((i + 0.5) * total) / baies, palier = milieu < parPalier.petit ? 'petit' : milieu < parPalier.petit + parPalier.moyen ? 'moyen' : milieu < parPalier.petit + parPalier.moyen + parPalier.grand ? 'grand' : null;
        essayer(dansLaSalle(i >= baies ? 'visite.stockage' : palier ? `visite.puces.${palier}` : 'visite.puces.libres', e[0]!, e[2]!, 0.56, 0.58, 2.6));
      });
      return mieux;
    }
    DEHORS.forEach(essayer);
    if (mieux) return mieux;
    const surEau = rayon.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.niveauLac), p);
    return surEau && cuvette(p.x, p.z) < lit(p.x, p.z) && cuvette(p.x, p.z) < this.niveauLac ? 'scene.reservoir' : null;
  }

  surligner(c: Cible) {
    const [p, rayon] = (this.vue === 'dedans' && REPERES_DEDANS[c]) || REPERES[c];
    if (this.vue === 'dedans' && c.startsWith('racks')) {
      const m = this.salle?.milieu(c.slice(6) as NomPalier);
      if (m) { this.anneau.position.set(m.x, SALLE.y + 0.05, m.z - 0.4); this.anneau.scale.setScalar(1.6); }
    } else { this.anneau.position.set(p.x, Math.max(p.y, this.vue === 'dehors' ? hauteur(p.x, p.z) : p.y) + 0.12, p.z); this.anneau.scale.setScalar(rayon); }
    this.anneau.updateMatrixWorld(true);
    this.anneauDepuis = this.horloge.elapsedTime;
  }

  /** Le curseur « main » au survol : un seul essai par image, pas un par mouvement de souris. */
  private survolEnAttente: { x: number; y: number } | null = null;
  private survolerPlusTard(x: number, y: number) {
    if (!this.survolEnAttente) requestAnimationFrame(() => {
      const s = this.survolEnAttente!;
      this.survolEnAttente = null;
      this.canvas.style.cursor = this.elementSous(s.x, s.y) ? 'pointer' : 'grab';
    });
    this.survolEnAttente = { x, y };
  }

  // — Chaque image ————————————————————————————————————————————————————————————————————————————————————————————————————
  private niveauLac = -0.2;
  private derniereImage = 0;
  /**
   * Qualité basse, carte au repos : 30 images par seconde au lieu de 60. Tout reste fluide et le téléphone chauffe moins,
   * donc il ne se met pas à ralentir de lui-même. Pendant un geste et 1,5 seconde après, toutes les images sont dessinées.
   */
  private auRepos(maintenant: number) { return !this.camera.enVol && (this.economie || (this.qualite === 'basse' && maintenant - this.camera.dernierGeste > 1500)); }

  private animer() {
    const maintenant = performance.now(), repos = this.auRepos(maintenant);
    const cadence = this.economie ? 12 : 30;
    // Marge de 4 ms : l'écran rafraîchit toutes les 16,7 ms, on garde une image sur deux.
    if (repos && this.peintre?.fini !== false && maintenant - this.derniereImage < 1000 / cadence - 4) return;
    this.derniereImage = maintenant;
    const dtReel = this.horloge.getDelta(), dt = Math.min(0.1, dtReel), t = this.horloge.elapsedTime, dedans = commun.uVoile.value > 0.98;

    const { avance } = this.camera.animer(maintenant, dt);
    if (this.voile && avance !== null) this.voiler(this.voile.depart + (this.voile.arrivee - this.voile.depart) * Math.min(1, avance * (this.voile.arrivee ? 1.25 : 1.6)));
    this.montrerLEtat(dt, t);
    this.vie?.animer(dt, t, dedans);
    const age = t - this.anneauDepuis, u = this.anneau.material.uniforms;
    this.anneau.visible = age < 4;
    u.uOpacite!.value = Math.min(1, age * 5) * Math.min(1, (4 - age) * 1.2); u.uOnde!.value = (age * 0.8) % 1;

    // Les ombres du sol se peignent pendant les premières images, après le chargement.
    if (this.peintre && !this.peintre.fini) this.peintre.avancer();
    // La résolution change avant de dessiner, jamais après : sinon le canvas effacé s'afficherait (flash clair).
    this.ajusterResolution(dtReel, repos || !this.peintre?.fini);
    this.dessiner();
  }

  private montrerLEtat(dt: number, t: number) {
    const { charge, eau, co2ParKwh, sature, puces, froid } = this.etat, a = this.angles;
    commun.uTemps.value = t;
    this.niveauLac = -2.6 + 2.4 * eau;
    this.eau.uniforms.uNiveauLac!.value = this.niveauLac;
    // Chaque flux avance à sa vitesse ; on ajoute un pas à chaque image, pour qu'il ne saute pas quand le débit change.
    const phase = this.flux.uniforms.uPhase!.value as THREE.Vector4, force = this.flux.uniforms.uForce!.value as THREE.Vector4;
    phase.x += dt * (2.2 + 6 * charge); phase.y += dt * (2 + 5 * charge);
    phase.z += dt * (0.4 + 2.6 * charge * (0.35 + 0.65 * froid.eau)); phase.w += dt * (0.4 + 2.6 * charge * (0.35 + 0.65 * froid.eau));
    force.set(1, 1, 0.45 + 0.55 * froid.eau, 0.45 + 0.55 * froid.eau);
    a.tours += dt * (0.6 + 9 * charge * froid.eau); a.toits += dt * (1.5 + 13 * charge * (0.3 + 0.7 * froid.air)); a.clims += dt * (3 + 13 * charge * (0.5 + 0.5 * froid.air)); a.air += dt * (0.4 + 0.9 * charge) * (0.75 + 0.5 * froid.air);

    if (this.vie) {
      (this.vie.pales.uniforms.uAngles!.value as THREE.Vector3).set(a.tours, a.toits, a.clims);
      const p = this.vie.panaches.uniforms, k = Math.min(1, co2ParKwh / 600), o = this.camera.objet.matrixWorld;
      (p.uForces!.value as THREE.Vector2).set(0.1 + 0.6 * k, 0.12 + 0.6 * charge * (0.25 + 0.75 * froid.eau));
      (p.uSuie!.value as THREE.Color).setRGB(0.66 - 0.4 * k, 0.65 - 0.4 * k, 0.62 - 0.38 * k);
      (p.uDroite!.value as THREE.Vector3).setFromMatrixColumn(o, 0); (p.uHaut!.value as THREE.Vector3).setFromMatrixColumn(o, 1);
    }
    if (!this.salle) return;
    this.salle.maj(puces);
    const v = commun.uVoile.value, s = this.suivi, vers = (u: THREE.IUniform, but: number) => { u.value += (but - u.value) * Math.min(1, dt * 6); };
    const mis = this.flux.uniforms.uMis!.value as THREE.Vector4;
    FLUX.forEach((f, i) => { const but = !s || (s === 'eau' ? f.startsWith('eau') : s === f) ? 1 : 0; mis.setComponent(i, mis.getComponent(i) + (but - mis.getComponent(i)) * Math.min(1, dt * 6)); });
    this.salle.puces.uniforms.uActivite!.value = charge;
    vers(this.salle.puces.uniforms.uMisPuces!, s && s !== 'fibre' ? 0.45 : 1);
    vers(this.salle.puces.uniforms.uAlerte!, sature ? 1 : 0);
    this.salle.lueurs.uniforms.uForceLueur!.value = 0.3 + 0.7 * v;
    this.salle.air.uniforms.uPhaseAir!.value = a.air;
    vers(this.salle.air.uniforms.uMisAir!, s === 'air' ? 1.5 : s ? 0.06 : 0.6);
  }

  private dessiner() {
    this.camera.appliquer();
    if (this.dehors.visible) this.nature?.montrer(this.camera.cadre(), this.camera.echelle);
    this.renderer.render(this.scene, this.camera.objet);
  }

  private redimensionner() {
    const l = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!l || !h) return;
    const avant = this.camera.largeur > 1 ? this.camera.echelle / this.vueDehors().echelle : 1;
    this.renderer.setSize(l, h, false);
    this.camera.largeur = l; this.camera.hauteur = h;
    this.poserLesLimites();
    if (this.camera.enVol) return;
    // La fenêtre change de taille : on garde le même zoom par rapport à la vue de départ.
    if (this.vue === 'dedans' || this.camera.auDepart) this.recentrer(false); else { this.camera.echelle = Math.min(this.camera.limites.max, Math.max(this.camera.limites.min, this.vueDehors().echelle * avant)); this.camera.limites.borner(this.camera.cible, this.camera.echelle); }
  }

  // — La résolution s'adapte à l'appareil —————————————————————————————————————————————————————————————————————————————
  private resolution: number;
  private readonly resolutionMax: number;
  private readonly resolutionMin: number;
  private readonly mesureImages = { n: 0, duree: 0, bonnes: 0, depuis: Infinity,
    /** La dernière baisse : la résolution et la vitesse d'avant, pour vérifier qu'elle a servi. */
    baisse: null as { r: number; ips: number } | null,
    /** Une baisse n'a rien changé : ce ne sont pas les pixels qui freinent, on ne baisse plus. */
    inutile: false };

  /**
   * Toutes les 2 secondes, si l'appareil est sous 45 images par seconde, on dessine moins de pixels (d'autant moins
   * qu'il est lent, de -10 % à -30 %) ; s'il tient 55 images par seconde 2 fois de suite, on en redonne (+15 %).
   * Après une baisse, on vérifie qu'elle a servi (au moins +10 % d'images par seconde). Sinon, ce ne sont pas les pixels
   * qui freinent (Safari limité à 30 images par seconde en mode économie d'énergie, processeur occupé) : la résolution
   * d'avant revient et ne baisse plus. Une image très longue (onglet caché, chargement) ne compte pas.
   */
  private ajusterResolution(dt: number, repos: boolean) {
    const m = this.mesureImages;
    // Au repos, 30 images par seconde sont voulues (voir `auRepos`) : on ne mesure que pendant les gestes.
    if (repos) { m.n = 0; m.duree = 0; return; }
    if (dt > 0.25 || this.horloge.elapsedTime < m.depuis) return;
    m.n++; m.duree += dt;
    if (m.duree < 2) return;
    const ips = m.n / m.duree, baisse = m.baisse;
    m.n = 0; m.duree = 0; m.baisse = null;
    let r = this.resolution;
    if (baisse && ips < baisse.ips * 1.1) { m.inutile = true; this.changerResolution(baisse.r); return; }
    if (ips < 45 && !m.inutile) {
      m.baisse = { r, ips };
      r = Math.max(this.resolutionMin, r * Math.min(0.9, Math.max(0.7, ips / 50)));
      m.bonnes = 0;
    } else if (ips > 55 && ++m.bonnes >= 2) { r = Math.min(this.resolutionMax, r * 1.15); m.bonnes = 0; }
    if (Math.abs(r - this.resolution) < 0.01) { m.baisse = null; return; }
    this.changerResolution(r);
  }

  private changerResolution(r: number) {
    this.resolution = r;
    this.renderer.setPixelRatio(r);
    this.renderer.setSize(this.canvas.clientWidth, this.canvas.clientHeight, false);
  }
}
