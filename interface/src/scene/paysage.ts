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
 *   reseaux.ts    par où passent l'électricité, l'eau et les données, jusqu'à chaque maison
 *
 * Un seul monde : la salle est à sa vraie place, sous le toit du bâtiment. De dehors, il est fermé. Entrer, c'est
 * s'approcher pendant qu'il s'ouvre et que le dehors s'éteint. Aucune règle du jeu ici : `etat` donne les nombres à montrer (main.ts).
 */
import * as THREE from 'three';
import { borderLaCarte, Camera, type Marges, type PointDeVue } from './camera.js';
import { Salle, type EtatPuces, type NomPalier } from './interieur.js';
import { commun, FLUX, FOND, matiereAnneau, matiereCoque, matiereEau, matiereFixe, matiereFlux, matiereReseau } from './matieres.js';
import { charger, type Famille } from './modeles.js';
import { construireLeBatiment, construireLeDehors, construireLesReseaux, construireLesReseauxDeLaVille, type Modeles } from './monde.js';
import { Nature } from './nature.js';
import { PeintreDesOmbres } from './ombres.js';
import { CENTRALE, cuvette, DC, FERME, hauteur, LAC, lit, planterLaCarte, POMPAGE, PYLONES, RECYCLAGE, SALLE, versSol } from './plan.js';
import { ENTREE_FIBRE } from './reseaux.js';
import { geometrieEau } from './terrain.js';
import { Vie } from './vie.js';
import type { Cible } from '../ui/calculs.js';

export type Vue = 'dehors' | 'dedans';
/** Ce qu'on peut suivre, dans la salle ou (sauf l'air) dans la ville ; le reste s'efface. */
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
  boite('visite.batiment', SALLE.x, SALLE.z, 8.5, 6.5, 5.6, 0.3),
  boite('scene.centrale', CENTRALE.x, CENTRALE.z, CENTRALE.l, CENTRALE.p, 7),
  boite('scene.centrale', DC.x + 9.2, DC.z - 6.7, 4.4, 2.8, 4.5),
  ...PYLONES.map(([x, z]) => boite('scene.centrale', x, z, 1.3, 1.3, 6.5)),
  boite('scene.tour', DC.x + 9.3, DC.z - 0.9, 3.7, 1.6, 4.8),
  boite('scene.tour', DC.x + 9, DC.z + 6.1, 4.1, 2.8, 4.8),
  boite('scene.dechets', RECYCLAGE.x, RECYCLAGE.z, RECYCLAGE.l, RECYCLAGE.p, 2.4),
  boite('scene.tour', POMPAGE.x, POMPAGE.z, 1.8, 1.5, 1.7),
  boite('scene.fibre', ENTREE_FIBRE.x, 8, 0.4, 11, 0.4),
  boite('scene.tour', -9.4, 1.2, 0.4, 2.8, 0.5),
  boite('scene.clients', -37.5, 21, 25.5, 7, 3.4), boite('scene.clients', -24, 49, 7, 21, 3.4), boite('scene.clients', 58.5, 14, 10.5, 7, 3.4),
  boite('scene.clients', FERME.x, FERME.z, FERME.l, FERME.p, 4),
];

const DEDANS: Touchable[] = [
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

/** La source de chaque réseau (x, z, rayon) : elle garde ses couleurs quand la carte pâlit. */
const FOYERS: Record<Exclude<Suivi, 'air'>, THREE.Vector3> = { elec: v3(CENTRALE.x, CENTRALE.z, 10), eau: v3(LAC.x, LAC.z, 9.5), fibre: v3(DC.x, DC.z, 17) };

const REPERES: Record<Cible, [THREE.Vector3, number]> = {
  'racks-petit': [v3(SALLE.x, SALLE.y, SALLE.z), 9], 'racks-moyen': [v3(SALLE.x, SALLE.y, SALLE.z), 9], 'racks-grand': [v3(SALLE.x, SALLE.y, SALLE.z), 9],
  tour: [v3(DC.x + 9, 0.3, DC.z - 0.9), 4.2], centrale: [v3(CENTRALE.x, 0.1, CENTRALE.z), 11], reservoir: [v3(LAC.x, 0, LAC.z), 10.5], dechets: [v3(RECYCLAGE.x, 0.1, RECYCLAGE.z), 6.6], fibre: [v3(ENTREE_FIBRE.x, 0.1, 8), 5], ville: [v3(-28, 0.1, 21), 14],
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
  /** Le bâtiment fermé, et tout ce qu'il cache : la salle n'est dessinée que lorsqu'on y entre (voir `voiler`). */
  private readonly coque = new THREE.Mesh(new THREE.BufferGeometry(), matiereCoque());
  private readonly dansLaSalle = new THREE.Group();
  private nature: Nature | null = null;
  private vie: Vie | null = null;
  private peintre: PeintreDesOmbres | null = null;
  private readonly horloge = new THREE.Clock();
  private readonly angles = { tours: 0, toits: 0, clims: 0, air: 0 };

  vue: Vue = 'dehors';
  /** Appelé quand on entre dans le datacenter ou qu'on en sort (dès le départ du vol). */
  surVue: (v: Vue) => void = () => {};
  private suivi: Suivi | null = null;
  /** Les réseaux enterrés de la ville, et ce qui les anime : lequel on suit, jusqu'où il s'est dessiné (en mètres). */
  private readonly reseaux = new THREE.Group();
  private readonly reseau = { uSuivi: { value: 0 }, uFront: { value: 0 }, uPhase: this.flux.uniforms.uPhase!, uCouleurs: this.flux.uniforms.uCouleurs! };
  /** Appelé quand la souris passe d'un objet à un autre (sa clé, ou `null`). */
  surSurvol: (cle: string | null) => void = () => {};
  private survole: string | null = null;
  private retour: PointDeVue | null = null;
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
    this.reseaux.visible = false;
    this.scene.add(this.dehors, this.reseaux, this.anneau);
    this.camera = new Camera(canvas);
    // Reculer à fond fait sortir de la salle. S'approcher à fond ne fait pas entrer : on n'entre que si on le demande.
    this.camera.auBout = () => { if (this.vue === 'dedans') this.sortir(); };
    this.camera.survol = (x, y) => this.survolerPlusTard(x, y);
    // La souris passe sur un menu : plus rien n'est survolé.
    canvas.addEventListener('pointerleave', () => { if (this.survole) this.surSurvol(this.survole = null); });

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
    const tuyaux = construireLesReseaux(m), batiment = construireLeBatiment(m);
    this.dansLaSalle.add(this.salle.groupe, new THREE.Mesh(tuyaux.dedans, this.flux));
    this.coque.geometry = batiment;
    this.scene.add(this.dansLaSalle, this.coque, new THREE.Mesh(tuyaux.dehors, this.flux));
    const ville = construireLesReseauxDeLaVille();
    for (const cache of [true, false]) { const r = new THREE.Mesh(ville, matiereReseau(cache, this.reseau)); r.renderOrder = cache ? 5 : 6; r.frustumCulled = false; this.reseaux.add(r); }
    this.vie = new Vie(this.scene, m);
    this.nature = new Nature(this.dehors, m.nature, planterLaCarte(haute ? 1 : 0.55));
    this.scene.updateMatrixWorld(true);
    await souffler();

    this.peintre = new PeintreDesOmbres(this.renderer, this.qualite, [...morceaux, batiment], [...morceaux.map((geometrie) => ({ geometrie, fixe: true as const })), { geometrie: batiment, fixe: true }, ...this.nature.poseurs]);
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
      // Quand on suit un réseau, on peut reculer davantage (téléphone tenu droit) : la carte est pâle comme son fond, le
      // bord du monde ne se voit pas.
      const e = this.vueDehors().echelle, loin = this.suivi ? { zoom: 0.5, haut: 140 } : { zoom: 0.72, haut: 104 };
      c.limites = { min: Math.max(e * loin.zoom, c.largeur / 172, c.hauteur / loin.haut), max: Math.max(46, e * 2.4), borner: borderLaCarte(c) };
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
    this.changerDeVue('dehors', () => this.retour ?? this.vueDehors());
  }

  private changerDeVue(vue: Vue, vers: () => PointDeVue) {
    this.vue = vue;
    this.suivre(null);
    this.anneauDepuis = -10;
    // L'interface change (le panneau de la visite apparaît) : la place libre aussi, on la mesure avant de partir.
    this.camera.auDepart = false;
    this.surVue(vue);
    const depart = commun.uVoile.value, arrivee = vue === 'dedans' ? 1 : 0;
    this.voile = { depart, arrivee };
    this.camera.auDepart = vue === 'dedans';
    this.camera.aller(vers(), 1250, () => { this.voile = null; this.voiler(arrivee); this.poserLesLimites(); });
  }
  private voile: { depart: number; arrivee: number } | null = null;
  private voiler(v: number) {
    commun.uVoile.value = v;
    commun.uDevant.value = 0.045 * THREE.MathUtils.smoothstep(v, 0.45, 0.95);
    this.dansLaSalle.visible = v > 0;
    this.coque.visible = v < 0.8;
    this.peindreLeFond();
  }

  /** Le fond derrière la carte : la brume, plus pâle quand on suit un réseau, puis la nuit quand on entre. */
  private peindreLeFond() { (this.scene.background as THREE.Color).copy(FOND.dehors).lerp(FOND.plan, commun.uPlan.value).lerp(FOND.dedans, commun.uVoile.value); }

  /**
   * Met en avant un des flux (électricité, eau, air, données) et efface le reste. `null` : tout. Dans la salle, ce sont
   * les câbles et les tuyaux qu'on voit ; dehors, le réseau enterré se dessine de sa source jusqu'aux maisons.
   */
  suivre(s: Suivi | null) {
    const avant = this.suivi;
    this.suivi = s;
    if (this.vue === 'dedans' || s === 'air') return;
    this.montrerLaVille(!!avant, !!s);
    if (!s) return;
    this.reseau.uSuivi.value = FLUX.indexOf(s === 'eau' ? 'eauFroide' : s);
    this.reseau.uFront.value = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1e4 : 0;
    commun.uFoyer.value.copy(FOYERS[s]);
  }

  /** On suit un réseau : la caméra recule pour montrer la ville avec le datacenter ; à la fin, elle revient où elle était. */
  private avantLeSuivi: { vue: PointDeVue; auDepart: boolean; plan: PointDeVue } | null = null;
  private montrerLaVille(avant: boolean, apres: boolean) {
    const c = this.camera;
    if (avant === apres) return;
    this.poserLesLimites();
    if (!apres) {
      const a = this.avantLeSuivi;
      this.avantLeSuivi = null;
      // Le joueur a bougé la carte entre-temps : on la laisse là où il l'a mise.
      if (!a || c.enVol || c.cible.distanceTo(a.plan.cible) > 0.5 || Math.abs(c.echelle - a.plan.echelle) > 0.1) {
        if (!c.enVol && c.echelle < c.limites.min) { const cible = c.cible.clone(); c.limites.borner(cible, c.limites.min); c.aller({ cible, echelle: c.limites.min }, 400); }
        return;
      }
      c.aller(a.auDepart ? this.vueDehors() : a.vue, 700);
      c.auDepart = a.auDepart;
      return;
    }
    const echelle = Math.max(c.limites.min, c.libre.l / 92), demi = c.libre.l / 2 / echelle, [x, z] = versSol(Math.max(-64 + demi, -25, 13 - demi) + (this.suivi === 'elec' ? 7 : 0), 11);
    const plan = { cible: v3(x, 0, z), echelle };
    if (c.echelle <= echelle * 1.15 && c.cible.distanceTo(plan.cible) < 25) return; // on voit déjà la ville
    this.avantLeSuivi = { vue: { cible: c.cible.clone(), echelle: c.echelle }, auDepart: c.auDepart, plan };
    c.auDepart = false;
    c.aller(plan, 900);
  }

  /** Les bords que l'interface cache : la carte se centre sur ce qui reste visible. */
  cadrer(m: Marges) {
    const a = this.camera.marges;
    if (a.gauche === m.gauche && a.droite === m.droite && a.haut === m.haut && a.bas === m.bas) return;
    this.camera.changerMarges(m);
    this.poserLesLimites();
    // Tant que le joueur n'a pas bougé la carte, elle suit la place libre (le tiroir du téléphone qu'on tire…).
    if (!this.camera.enVol && this.camera.auDepart) this.recentrer(false);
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
      DEDANS.forEach(essayer);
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
      const cle = this.elementSous(s.x, s.y);
      this.canvas.style.cursor = cle ? 'pointer' : 'grab';
      if (cle !== this.survole) this.surSurvol(this.survole = cle);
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
    const dtReel = this.horloge.getDelta(), dt = Math.min(0.1, dtReel), t = this.horloge.elapsedTime;

    const { avance } = this.camera.animer(maintenant, dt);
    if (this.voile && avance !== null) this.voiler(this.voile.depart + (this.voile.arrivee - this.voile.depart) * Math.min(1, avance * (this.voile.arrivee ? 1.25 : 1.6)));
    this.montrerLEtat(dt, t);
    this.vie?.animer(dt, t, commun.uVoile.value);
    const age = t - this.anneauDepuis, u = this.anneau.material.uniforms;
    this.anneau.visible = age < 4;
    u.uOpacite!.value = Math.min(1, age * 5) * Math.min(1, (4 - age) * 1.2); u.uOnde!.value = (age * 0.8) % 1;

    // Les ombres du sol se peignent pendant les premières images, après le chargement.
    // La salle est dessinée une première fois pendant ce temps, derrière ses murs : le jour où on entre, tout est prêt.
    if (this.peintre && !this.peintre.fini) { this.peintre.avancer(); if (this.peintre.fini) this.voiler(commun.uVoile.value); }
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
    const plan = commun.uPlan, voulu = this.suivi && this.vue === 'dehors' ? 1 : 0;
    if (plan.value !== voulu) { plan.value += (voulu - plan.value) * Math.min(1, dt * 5); if (Math.abs(voulu - plan.value) < 0.004) plan.value = voulu; this.peindreLeFond(); }
    this.reseaux.visible = plan.value > 0;
    // Il avance d'abord vite, puis de plus en plus : on voit d'où il part, sans attendre pour les maisons du bout.
    if (voulu) this.reseau.uFront.value += dt * (55 + this.reseau.uFront.value * 0.9);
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
