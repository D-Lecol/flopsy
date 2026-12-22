/**
 * Les ombres du sol, peintes une fois pour toutes dans une image vue de dessus.
 *
 * Le soleil ne bouge pas : inutile de recalculer les ombres à chaque image. Au chargement, on regarde la carte depuis le
 * soleil (plusieurs fois, d'endroits un peu différents : les bords deviennent doux), puis depuis plein de points du ciel
 * (ce qui donne l'ombre légère au pied des arbres et des murs). Chaque coup d'œil ajoute sa part à l'image. Un ou deux
 * par image dessinée : le jeu reste fluide pendant ce temps. Ensuite, une ombre ne coûte plus qu'une lecture d'image.
 */
import * as THREE from 'three';
import { commun, GLSL_SOL, SOLEIL } from './matieres.js';
import { hasard, MONDE, versSol } from './plan.js';

/** Un objet qui fait de l'ombre : une géométrie fondue (`fixe`, dont les sols ne comptent pas) ou des copies. */
export type Poseur = { geometrie: THREE.BufferGeometry; fixe: true } | { geometrie: THREE.BufferGeometry; matrices: THREE.InstancedBufferAttribute; nombre: number; fixe?: false };

const REGLAGES = {
  haute: { largeur: 4096, hauteur: 3072, carte: 2048, soleil: 16, ciel: 24, parImage: 2 },
  basse: { largeur: 2048, hauteur: 1536, carte: 1536, soleil: 10, ciel: 14, parImage: 1 },
} as const;
const HORS_CHAMP = 'gl_Position = vec4(2.0, 2.0, 2.0, 1.0);';

export class PeintreDesOmbres {
  private readonly r: (typeof REGLAGES)['haute' | 'basse'];
  private readonly image: THREE.WebGLRenderTarget;
  private readonly carte: THREE.WebGLRenderTarget;
  private readonly poseurs = new THREE.Scene();
  private readonly sols = new THREE.Scene();
  private readonly oeil = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600);
  private readonly rien = new THREE.Camera();
  private readonly directions: THREE.Vector3[] = [];
  private readonly recoit: THREE.ShaderMaterial;
  private fait = 0;
  fini = false;

  constructor(private readonly renderer: THREE.WebGLRenderer, qualite: 'haute' | 'basse', sols: THREE.BufferGeometry[], poseurs: Poseur[]) {
    const r = this.r = REGLAGES[qualite];
    this.image = new THREE.WebGLRenderTarget(r.largeur, r.hauteur, { format: THREE.RGFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.carte = new THREE.WebGLRenderTarget(r.carte, r.carte, { depthTexture: new THREE.DepthTexture(r.carte, r.carte, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });

    const fragmentVide = 'void main() { gl_FragColor = vec4(1.0); }', commune = { side: THREE.DoubleSide, colorWrite: false };
    const fixe = new THREE.ShaderMaterial({ ...commune, fragmentShader: fragmentVide, vertexShader: `attribute vec4 teinte;
      void main() { if (teinte.a > 0.25 && teinte.a < 0.75) { ${HORS_CHAMP} } else gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }` });
    const copies = new THREE.ShaderMaterial({ ...commune, fragmentShader: fragmentVide, vertexShader: 'void main() { gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }' });
    for (const p of poseurs) {
      let m: THREE.Mesh;
      if (p.fixe) m = new THREE.Mesh(p.geometrie, fixe);
      else { const im = new THREE.InstancedMesh(p.geometrie, copies, 0); im.instanceMatrix = p.matrices; im.count = p.nombre; m = im; }
      m.frustumCulled = false;
      this.poseurs.add(m);
    }

    this.recoit = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uCarte: { value: this.carte.depthTexture }, uOeil: { value: new THREE.Matrix4() }, uAjout: { value: new THREE.Vector2() }, uBiais: { value: 0.0006 } },
      vertexShader: `attribute vec4 teinte; varying vec3 vPlace; uniform mat4 uOeil; ${GLSL_SOL}
        void main() {
          if (teinte.a < 0.25 || teinte.a > 0.75) { ${HORS_CHAMP} return; }
          vec4 o = uOeil * vec4(position, 1.0); vPlace = o.xyz * 0.5 + 0.5;
          // Vu de dessus : le plus haut des sols (une dalle posée sur l'herbe, un pont sur la rivière) cache celui d'en dessous.
          gl_Position = vec4(placeSol(position.xz) * 2.0 - 1.0, 0.5 - position.y * 0.02, 1.0);
        }`,
      fragmentShader: `uniform sampler2D uCarte; uniform vec2 uAjout; uniform float uBiais; varying vec3 vPlace;
        void main() { gl_FragColor = vec4(uAjout * step(texture2D(uCarte, vPlace.xy).r, vPlace.z - uBiais), 0.0, 0.0); }`,
    });
    for (const g of sols) { const m = new THREE.Mesh(g, this.recoit); m.frustumCulled = false; this.sols.add(m); }

    // D'où l'on regarde : le soleil, un peu décalé à chaque fois ; puis le ciel, réparti en spirale.
    const alea = hasard(11);
    for (let i = 0; i < r.soleil; i++) {
      const a = i * 2.39996, d = 0.022 * Math.sqrt((i + 0.5) / r.soleil);
      this.directions.push(new THREE.Vector3(SOLEIL.x + Math.cos(a) * d, SOLEIL.y, SOLEIL.z + Math.sin(a) * d).normalize());
    }
    for (let i = 0; i < r.ciel; i++) {
      const a = i * 2.39996 + alea(), y = 0.32 + 0.66 * ((i + 0.5) / r.ciel), h = Math.sqrt(1 - y * y);
      this.directions.push(new THREE.Vector3(Math.cos(a) * h, y, Math.sin(a) * h));
    }
    renderer.setRenderTarget(this.image);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    // D'abord, seulement la hauteur des sols : ensuite, chaque coup d'œil n'ajoute son ombre qu'au plus haut.
    const fond = renderer.autoClear;
    renderer.autoClear = false;
    this.recoit.colorWrite = false; this.recoit.depthWrite = true;
    renderer.render(this.sols, this.rien);
    this.recoit.colorWrite = true; this.recoit.depthWrite = false;
    renderer.autoClear = fond;
    renderer.setRenderTarget(null);
    commun.uOmbres.value = this.image.texture;
  }

  /** Avance d'un ou deux coups d'œil. À appeler une fois par image, jusqu'à ce que `fini` soit vrai. */
  avancer() {
    for (let k = 0; k < this.r.parImage && !this.fini; k++) this.regarder();
  }

  private regarder() {
    const { renderer, oeil, r } = this, i = this.fait, soleil = i < r.soleil, d = this.directions[i]!;
    // Le cadre : la zone dessinée de la carte, vue depuis cette direction.
    const [cx, cz] = versSol(0, (MONDE.v0 + MONDE.v1) / 2);
    oeil.position.set(cx, 0, cz).addScaledVector(d, 260);
    oeil.up.set(1, 0, 0);
    oeil.lookAt(cx, 0, cz);
    oeil.updateMatrixWorld();
    let gauche = Infinity, droite = -Infinity, bas = Infinity, haut = -Infinity;
    // Seuls le campus et ses alentours ont besoin d'ombres fines : on laisse de côté les coins perdus dans la brume.
    for (const [u, v] of [[-90, -76], [90, -76], [-90, 100], [90, 100]] as const) {
      const [x, z] = versSol(u, v), q = new THREE.Vector3(x, 0, z).applyMatrix4(oeil.matrixWorldInverse);
      gauche = Math.min(gauche, q.x); droite = Math.max(droite, q.x); bas = Math.min(bas, q.y); haut = Math.max(haut, q.y);
    }
    Object.assign(oeil, { left: gauche, right: droite, top: haut, bottom: bas });
    oeil.updateProjectionMatrix();

    const ancienne = { fond: renderer.autoClear, couleur: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha() };
    renderer.setRenderTarget(this.carte);
    renderer.clear();
    renderer.render(this.poseurs, oeil);

    const u = this.recoit.uniforms;
    (u.uOeil!.value as THREE.Matrix4).multiplyMatrices(oeil.projectionMatrix, oeil.matrixWorldInverse);
    // Chaque coup d'œil ajoute la même part, arrondie à un nombre entier de crans (l'image a 255 crans par canal).
    const crans = Math.floor(255 / (soleil ? r.soleil : r.ciel));
    (u.uAjout!.value as THREE.Vector2).set(soleil ? crans / 255 : 0, soleil ? 0 : crans / 255);
    renderer.autoClear = false;
    renderer.setRenderTarget(this.image);
    renderer.render(this.sols, this.rien);
    renderer.setRenderTarget(null);
    renderer.autoClear = ancienne.fond;
    renderer.setClearColor(ancienne.couleur, ancienne.alpha);

    this.fait++;
    const s = Math.min(this.fait, r.soleil), c = this.fait - s;
    commun.uPart.value.set(255 / (Math.floor(255 / r.soleil) * Math.max(1, s)), c ? 255 / (Math.floor(255 / r.ciel) * c) : 0);
    if (this.fait >= this.directions.length) this.terminer();
  }

  private terminer() {
    this.fini = true;
    this.carte.depthTexture?.dispose();
    this.carte.dispose();
    this.recoit.dispose();
    for (const m of this.poseurs.children) ((m as THREE.Mesh).material as THREE.Material).dispose();
  }
}
