/**
 * La caméra : une vue isométrique (sans perspective, jamais tournée), qu'on fait glisser et zoomer, et qui sait voler
 * d'un endroit à un autre (entrer dans le datacenter, en sortir).
 *
 * Souris : glisser, molette (le point sous la souris ne bouge pas). Doigt : glisser à un doigt, pincer à deux
 * (`touch-action: none` dans le CSS, sinon le navigateur fait défiler la page et coupe le geste). Un geste qui a bougé
 * n'est pas un clic : le clic qui suit est annulé.
 */
import * as THREE from 'three';
import type { Cadre } from './nature.js';
import { MONDE, versEcran } from './plan.js';

/** Les directions du sol qui vont vers la droite et vers le bas de l'écran. */
const DROITE = new THREE.Vector3(1, 0, -1).normalize(), BAS = new THREE.Vector3(1, 0, 1).normalize();
/** La caméra est loin (300 m) : sans perspective, l'image est la même, et rien ne passe derrière elle. */
const RECUL = new THREE.Vector3(180, 157.5, 180);
/** Vu d'en haut en biais, le sol est écrasé : 1 m de profondeur ne fait que 0,53 m à l'écran. */
export const ECRASEMENT = RECUL.y / RECUL.length();

/** Un point de vue : ce qu'on regarde, et combien de pixels d'écran pour 1 mètre. */
export interface PointDeVue { cible: THREE.Vector3; echelle: number }
/** Ce que l'interface cache sur chaque bord (le ticket à droite, le tiroir en bas sur téléphone), en pixels. */
export interface Marges { gauche: number; droite: number; haut: number; bas: number }
export interface Limites { min: number; max: number; borner: (cible: THREE.Vector3, echelle: number) => void }

export class Camera {
  readonly objet = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1000);
  readonly cible = new THREE.Vector3();
  echelle = 18;
  largeur = 1; hauteur = 1;
  marges: Marges = { gauche: 0, droite: 0, haut: 0, bas: 0 };
  limites: Limites = { min: 1, max: 100, borner: () => {} };
  /** Le type du dernier pointeur (« mouse », « touch », « pen ») : Safari envoie parfois le clic sans pointerType. */
  dernierPointeur = '';
  dernierGeste = 0;
  /** La vue est celle du départ : le joueur ne l'a pas encore bougée. */
  auDepart = true;
  /** Appelé quand on zoome au-delà des limites : +1 on voudrait encore s'approcher, -1 encore s'éloigner. */
  auBout: (sens: 1 | -1, x: number, y: number) => void = () => {};
  survol: (x: number, y: number) => void = () => {};
  private readonly elan = new THREE.Vector2();
  private vol: { de: PointDeVue; vers: PointDeVue; debut: number; duree: number; fini: () => void } | null = null;
  private readonly calme = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(private readonly canvas: HTMLCanvasElement) { this.brancher(); }

  get enVol() { return this.vol !== null; }
  /** Le milieu de la partie visible de la carte (là où l'interface ne cache rien), en pixels. */
  get centre() { const m = this.marges; return { x: m.gauche + (this.largeur - m.gauche - m.droite) / 2, y: m.haut + (this.hauteur - m.haut - m.bas) / 2 }; }
  /** La taille de cette partie visible. */
  get libre() { const m = this.marges; return { l: Math.max(120, this.largeur - m.gauche - m.droite), h: Math.max(120, this.hauteur - m.haut - m.bas) }; }

  /** Change la place libre sans que l'image bouge : c'est le point regardé qui se décale. */
  changerMarges(m: Marges) {
    const a = this.centre;
    this.marges = m;
    const b = this.centre;
    this.cible.addScaledVector(DROITE, (b.x - a.x) / this.echelle).addScaledVector(BAS, (b.y - a.y) / this.echelle / ECRASEMENT);
  }

  /** Applique la cible et l'échelle à la caméra de Three.js. La cible se voit au milieu de la partie visible. */
  appliquer() {
    const c = this.centre, o = this.objet, e = this.echelle;
    o.left = -c.x / e; o.right = (this.largeur - c.x) / e; o.top = c.y / e; o.bottom = -(this.hauteur - c.y) / e;
    o.position.copy(this.cible).add(RECUL);
    o.lookAt(this.cible);
    o.updateProjectionMatrix();
    o.updateMatrixWorld();
  }

  /** Le sol que l'on voit, dans le repère de l'écran. */
  cadre(): Cadre {
    const [u, v] = versEcran(this.cible.x - this.cible.y * 0.85, this.cible.z - this.cible.y * 0.85), c = this.centre, e = this.echelle;
    return { u0: u - c.x / e, u1: u + (this.largeur - c.x) / e, v0: v - c.y / e / ECRASEMENT, v1: v + (this.hauteur - c.y) / e / ECRASEMENT };
  }

  aller(vers: PointDeVue, duree: number, fini: () => void = () => {}) {
    this.elan.set(0, 0);
    if (this.calme.matches || duree <= 0) { this.vol = null; this.cible.copy(vers.cible); this.echelle = vers.echelle; fini(); return; }
    this.vol = { de: { cible: this.cible.clone(), echelle: this.echelle }, vers, debut: performance.now(), duree, fini };
  }

  /** À chaque image : fait avancer le vol ou l'élan. Renvoie vrai si la vue a changé ; `avance` du vol entre 0 et 1. */
  animer(maintenant: number, dt: number): { bouge: boolean; avance: number | null } {
    if (this.vol) {
      const { de, vers, debut, duree, fini } = this.vol, t = Math.min(1, (maintenant - debut) / duree), k = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      this.echelle = Math.exp(Math.log(de.echelle) + (Math.log(vers.echelle) - Math.log(de.echelle)) * k);
      // La cible suit le zoom : on fonce vers la salle sans la quitter des yeux.
      const f = Math.abs(vers.echelle - de.echelle) < 0.01 ? k : (1 / de.echelle - 1 / this.echelle) / (1 / de.echelle - 1 / vers.echelle);
      this.cible.lerpVectors(de.cible, vers.cible, f);
      if (t >= 1) { this.vol = null; fini(); }
      return { bouge: true, avance: k };
    }
    if (this.elan.lengthSq() < 4 || this.doigts.size) return { bouge: false, avance: null };
    this.glisser(this.elan.x * dt, this.elan.y * dt);
    this.elan.multiplyScalar(Math.exp(-dt * 5.5));
    return { bouge: true, avance: null };
  }

  /** Fait glisser la carte de (dx, dy) pixels. */
  glisser(dx: number, dy: number) {
    if (this.vol) return;
    this.auDepart = false;
    this.cible.addScaledVector(DROITE, -dx / this.echelle).addScaledVector(BAS, -dy / this.echelle / ECRASEMENT);
    this.limites.borner(this.cible, this.echelle);
  }

  /** Zoome en gardant fixe le point de l'écran (x, y) : ce qu'on vise reste sous la souris ou entre les doigts. */
  zoomer(facteur: number, x = this.centre.x, y = this.centre.y) {
    if (this.vol) return;
    this.auDepart = false;
    const voulue = this.echelle * facteur, e = Math.min(this.limites.max, Math.max(this.limites.min, voulue)), c = this.centre;
    const k = 1 / this.echelle - 1 / e;
    this.cible.addScaledVector(DROITE, (x - c.x) * k).addScaledVector(BAS, ((y - c.y) * k) / ECRASEMENT);
    this.echelle = e;
    this.limites.borner(this.cible, e);
    if (voulue > this.limites.max * 1.02) this.auBout(1, x, y); else if (voulue < this.limites.min * 0.98) this.auBout(-1, x, y);
  }

  private readonly doigts = new Map<number, { x: number; y: number }>();
  private brancher() {
    const c = this.canvas, doigts = this.doigts, place = (e: { clientX: number; clientY: number }) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    // Molette : un cran (deltaY ≈ 100) ≈ ±12 % ; les petits pas du pavé tactile zooment en douceur.
    // On écoute tout le cadre de la carte : la molette marche aussi au-dessus d'une étiquette.
    let derniereMolette = 0, retenue = false;
    (c.parentElement ?? c).addEventListener('wheel', (e) => {
      e.preventDefault();
      const t = performance.now(), suite = t - derniereMolette < 400;
      derniereMolette = t; this.dernierGeste = t;
      // On vient d'entrer ou de sortir en tournant la molette : la fin de ce geste ne compte plus.
      if (this.vol) retenue = true; else if (!suite) retenue = false;
      if (retenue) return;
      const p = place(e);
      if (e.deltaY) this.zoomer(Math.exp(-Math.max(-100, Math.min(100, e.deltaY)) * (e.ctrlKey ? 0.006 : 0.0012)), p.x, p.y);
    }, { passive: false });
    let parcouru = 0, ecart = 0, annulerClic = false, dernier = 0;
    const paire = () => { const [a, b] = [...doigts.values()]; return { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 }; };
    c.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this.dernierGeste = performance.now(); this.dernierPointeur = e.pointerType; this.elan.set(0, 0);
      if (doigts.size >= 2) return; // au-delà de deux doigts, on ignore
      doigts.set(e.pointerId, place(e));
      // Garder le geste même si le doigt sort de la carte (sans effet si le navigateur refuse).
      try { c.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
      if (doigts.size === 1) { parcouru = 0; annulerClic = false; dernier = performance.now(); }
      if (doigts.size === 2) { ecart = paire().d; annulerClic = true; }
    });
    const lacher = (e: PointerEvent) => {
      if (!doigts.delete(e.pointerId)) return;
      // Un doigt (ou le bouton) relevé après un vrai déplacement : le clic qui suit n'ouvre rien.
      if (parcouru > (e.pointerType === 'mouse' ? 4 : 10)) annulerClic = true;
      // Doigt immobile avant de se lever : pas d'élan.
      if (performance.now() - dernier > 70 || parcouru < 12 || annulerClic && doigts.size || this.calme.matches) this.elan.set(0, 0);
      if (doigts.size === 0) c.style.cursor = 'grab';
    };
    // Un relâchement perdu (hors de la fenêtre…) laisserait un « doigt fantôme » : la capture perdue le retire.
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) c.addEventListener(type, lacher);
    c.addEventListener('pointermove', (e) => {
      this.dernierGeste = performance.now();
      const avant = doigts.get(e.pointerId), p = place(e);
      if (!avant) { if (e.pointerType === 'mouse') this.survol(e.clientX, e.clientY); return; }
      const dx = p.x - avant.x, dy = p.y - avant.y, ancien = doigts.size === 2 ? paire() : null;
      doigts.set(e.pointerId, p);
      if (ancien) {
        const n = paire();
        this.glisser(n.x - ancien.x, n.y - ancien.y);
        if (ecart > 0) this.zoomer(n.d / ecart, n.x, n.y);
        ecart = n.d;
        return;
      }
      parcouru += Math.abs(dx) + Math.abs(dy);
      const t = performance.now(), dt = Math.max(8, t - dernier) / 1000; dernier = t;
      this.elan.lerp(new THREE.Vector2(dx / dt, dy / dt), 0.35).clampLength(0, 2600);
      this.glisser(dx, dy);
      c.style.cursor = 'grabbing';
    });
    c.addEventListener('click', (e) => { if (annulerClic || this.vol) { e.stopImmediatePropagation(); annulerClic = false; } }, true);
  }
}

/** Garde la vue dans la carte : ses bords se perdent dans la brume, on n'y montre jamais le vide. */
export function borderLaCarte(camera: Camera) {
  return (cible: THREE.Vector3, echelle: number) => {
    const c = camera.centre, { largeur, hauteur } = camera;
    let [u, v] = versEcran(cible.x, cible.z);
    const entre = (x: number, a: number, b: number) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, x)));
    u = entre(u, Math.max(-62, -MONDE.u + 12 + c.x / echelle), Math.min(62, MONDE.u - 12 - (largeur - c.x) / echelle));
    v = entre(v, Math.max(-42, MONDE.v0 + 14 + c.y / echelle / ECRASEMENT), Math.min(58, MONDE.v1 - 12 - (hauteur - c.y) / echelle / ECRASEMENT));
    cible.set((u + v) * Math.SQRT1_2, 0, (v - u) * Math.SQRT1_2);
  };
}
