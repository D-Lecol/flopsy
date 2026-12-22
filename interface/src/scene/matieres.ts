/**
 * Les matières et la lumière de la scène : de petits shaders écrits pour ce jeu.
 *
 * Le soleil ne bouge pas et la caméra ne tourne pas : presque toute la lumière peut être calculée d'avance.
 * - Ce qui ne bouge pas (sol, maisons, campus, salle) porte sa couleur déjà éclairée sur ses sommets. La carte
 *   graphique n'a plus qu'à la recopier : une lecture d'image pour les ombres du sol, et c'est tout.
 * - Les plantes, les animaux et les personnages sont éclairés par sommet (pas par pixel).
 * - Aucune passe de plus sur l'image : les lueurs (voyants, lampes) sont de petits dégradés posés sur la scène.
 */
import * as THREE from 'three';
import { DC, MONDE } from './plan.js';

// — La lumière ———————————————————————————————————————————————————————————————————————————————————————————————————————
export const SOLEIL = new THREE.Vector3(-26, 50, 30).normalize();
const couleur = (hex: number, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const CIEL = couleur(0xf2f4f2, 0.668), REFLET = couleur(0xd6cfae, 0.668), FEU = couleur(0xfff0d8, 0.735);
/** Les couleurs éclairées dépassent un peu 1 (plein soleil) : on les range divisées par ce nombre. */
export const ECHELLE_LUMIERE = 1.5;
/** La part de la lumière qui vient du ciel, sur un sol plat (le reste vient du soleil et disparaît à l'ombre). */
const part = (c: 'r' | 'g' | 'b') => CIEL[c] / (CIEL[c] + FEU[c] * SOLEIL.y);
const PART_CIEL = new THREE.Vector3(part('r'), part('g'), part('b'));

/** La lumière reçue par une face tournée vers `n` (pour ce qui ne bouge pas : calculée une fois, au chargement). */
export function lumiereSur(nx: number, ny: number, nz: number, sortie: THREE.Color) {
  const h = 0.5 + 0.5 * ny, s = Math.max(0, nx * SOLEIL.x + ny * SOLEIL.y + nz * SOLEIL.z);
  return sortie.setRGB(REFLET.r + (CIEL.r - REFLET.r) * h + FEU.r * s, REFLET.g + (CIEL.g - REFLET.g) * h + FEU.g * s, REFLET.b + (CIEL.b - REFLET.b) * h + FEU.b * s);
}

const vec3 = (c: { r: number; g: number; b: number } | THREE.Vector3) => { const [a, b, d] = 'r' in c ? [c.r, c.g, c.b] : [c.x, c.y, c.z]; return `vec3(${a.toFixed(4)}, ${b.toFixed(4)}, ${d.toFixed(4)})`; };
const reel = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(n));

const GLSL_LUMIERE = /* glsl */ `
  vec3 lumiere(vec3 n) { return mix(${vec3(REFLET)}, ${vec3(CIEL)}, 0.5 + 0.5 * n.y) + ${vec3(FEU)} * max(dot(n, ${vec3(SOLEIL)}), 0.0); }`;

// — Ce que toutes les matières partagent —————————————————————————————————————————————————————————————————————————————
/** Le fond de la carte : une brume claire dehors, la nuit quand on est entré dans le datacenter. */
export const FOND = { dehors: new THREE.Color(0xc7d6a4), plan: new THREE.Color(0xe6e2d3), dedans: new THREE.Color(0x161c25) };
export const commun = {
  uTemps: { value: 0 },
  /** 0 : dehors ; 1 : dans le datacenter (l'extérieur s'éteint). */
  uVoile: { value: 0 },
  /** Quand on entre, la salle passe devant ce qui la cachait (tours, bureaux) : on l'avance de quelques mètres vers l'œil. */
  uDevant: { value: 0 },
  /** 1 : le joueur suit un réseau de la ville ; la carte pâlit comme un plan sur papier, le réseau garde ses couleurs. */
  uPlan: { value: 0 },
  /** Ce qui garde ses couleurs malgré tout, avec le datacenter : la source du réseau suivi (x, z, rayon). */
  uFoyer: { value: new THREE.Vector3() },
  uBrume: { value: FOND.dehors.clone() }, uNuit: { value: FOND.dedans.clone() },
  /** L'image des ombres du sol (ombres.ts) : rouge, l'ombre du soleil ; vert, l'ombre douce au pied des choses. */
  uOmbres: { value: null as THREE.Texture | null },
  /** Par combien multiplier chaque canal : l'image se remplit petit à petit au chargement. */
  uPart: { value: new THREE.Vector2(0, 0) },
};

/** Où lire l'image des ombres pour un point du sol : elle est rangée dans le sens de l'écran, sans place perdue. */
export const GLSL_SOL = /* glsl */ `
  vec2 placeSol(vec2 xz) {
    vec2 e = vec2(xz.x - xz.y, xz.x + xz.y) * 0.70710678;
    return vec2(e.x / ${reel(2 * MONDE.u)} + 0.5, (e.y - (${reel(MONDE.v0)})) / ${reel(MONDE.v1 - MONDE.v0)});
  }`;
/** La brume, sur les bords de la carte : le monde s'y perd, sans bord net. */
const GLSL_BRUME = /* glsl */ `
  float brume(vec2 xz) {
    vec2 e = vec2(xz.x - xz.y, xz.x + xz.y) * 0.70710678;
    return max(max(0.42 * smoothstep(-34.0, -74.0, e.y) + 0.58 * smoothstep(-72.0, ${reel(MONDE.v0 + 4)}, e.y), smoothstep(${reel(MONDE.v1 - 24)}, ${reel(MONDE.v1 - 2)}, e.y)), smoothstep(${reel(MONDE.u - 20)}, ${reel(MONDE.u - 2)}, abs(e.x)));
  }`;
/** De combien un point de la carte pâlit quand on suit un réseau : pas du tout au datacenter ni à la source du réseau. */
const GLSL_PLAN = /* glsl */ `
  uniform float uPlan; uniform vec3 uFoyer; varying float vPlan;
  float plan(vec2 xz) { if (uPlan <= 0.0) return 0.0; return uPlan * smoothstep(0.0, 7.0, distance(xz, uFoyer.xy) - uFoyer.z) * smoothstep(0.0, 7.0, distance(xz, vec2(${DC.x.toFixed(2)}, ${DC.z.toFixed(2)})) - 17.0); }`;
/** Comme un plan sur papier : presque plus de couleur, un peu plus clair. */
const GLSL_PALE = /* glsl */ `
  vec3 pale(vec3 c, float k) { if (k <= 0.0) return c; return mix(c, mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(1.03, 1.0, 0.92), vec3(0.98, 0.945, 0.83), 0.56), k * 0.95); }`;
const TETE_FRAGMENT = /* glsl */ `
  ${GLSL_PALE} varying float vPlan; uniform float uVoile; uniform vec3 uBrume, uNuit; uniform sampler2D uOmbres; uniform vec2 uPart;`;
/** Les ombres peintes (ombres.ts), sur les faces du genre « sol » seulement : l'herbe, les dalles, le toit plat. */
const GLSL_OMBRE_DU_SOL = /* glsl */ `
  vec3 ombreDuSol(vec3 c, float genre, vec2 ou) {
    if (genre < 0.25 || genre > 0.75) return c;
    vec2 o = min(texture2D(uOmbres, ou).rg * uPart, 1.0);
    return c * (${vec3(PART_CIEL)} * (1.0 - 0.55 * o.g) + (1.0 - ${vec3(PART_CIEL)}) * (1.0 - 0.8 * o.r));
  }`;
const FIN_FRAGMENT = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

function matiere(o: { uniforms?: Record<string, THREE.IUniform>; vertex: string; fragment: string } & Partial<THREE.ShaderMaterialParameters>) {
  const { uniforms = {}, vertex, fragment, ...reste } = o;
  return new THREE.ShaderMaterial({ uniforms: { ...commun, ...uniforms }, vertexShader: `uniform float uDevant;\n${vertex}`, fragmentShader: fragment, ...reste });
}

// — Ce qui ne bouge pas ——————————————————————————————————————————————————————————————————————————————————————————————
/**
 * Le dehors : couleur déjà éclairée sur les sommets. `teinte.a` dit ce qu'est la face : 0 une face ordinaire,
 * 0,5 un sol (il reçoit les ombres peintes), 1 une lumière (elle reste allumée quand le dehors s'éteint).
 */
export const matiereFixe = () => matiere({
  vertex: /* glsl */ `
    attribute vec4 teinte; varying vec3 vCouleur; varying vec2 vSol; varying float vGenre, vBrume;
    ${GLSL_SOL}${GLSL_BRUME}${GLSL_PLAN}
    void main() {
      vec4 m = modelMatrix * vec4(position, 1.0);
      vGenre = teinte.a; vCouleur = teinte.rgb * (teinte.a > 0.75 ? 1.0 : ${reel(ECHELLE_LUMIERE)}); vSol = placeSol(m.xz); vBrume = brume(m.xz); vPlan = plan(m.xz);
      gl_Position = projectionMatrix * viewMatrix * m;
    }`,
  fragment: /* glsl */ `
    ${TETE_FRAGMENT} varying vec3 vCouleur; varying vec2 vSol; varying float vGenre, vBrume;
    ${GLSL_OMBRE_DU_SOL}
    void main() {
      vec3 c = ombreDuSol(vCouleur, vGenre, vSol);
      c = pale(mix(c, uBrume, vBrume), vPlan);
      c = mix(c, vGenre > 0.75 ? c * 0.8 : uNuit + c * 0.045, uVoile);
      gl_FragColor = vec4(c, 1.0);${FIN_FRAGMENT}
    }`,
});

/**
 * Le bâtiment du datacenter, fermé quand on est dehors (blender/batiment.py). Quand on entre, il s'ouvre comme une
 * boîte : les murs descendent, le toit monte et se dissout. `GLSL_OUVRIR` sert aussi aux ventilateurs posés dessus.
 */
export const TOIT = { bas: 0.32, haut: 5.4 };
const GLSL_OUVRIR = /* glsl */ `
  float leToit(float v) { return smoothstep(0.0, 0.62, v); }
  float ouvrir(float y, float v) { return y > ${(TOIT.haut - 0.01).toFixed(2)} ? y + 7.0 * leToit(v) : mix(y, ${reel(TOIT.bas)} + (y - ${reel(TOIT.bas)}) * 0.02, smoothstep(0.08, 0.72, v)); }`;
export const matiereCoque = () => matiere({
  vertex: /* glsl */ `
    attribute vec4 teinte; uniform float uVoile; varying vec4 vCouleur; varying vec2 vSol; varying float vDissous;
    ${GLSL_SOL}${GLSL_OUVRIR}
    void main() {
      vCouleur = vec4(teinte.rgb * (teinte.a > 0.75 ? 1.0 : ${reel(ECHELLE_LUMIERE)}), teinte.a);
      vec4 m = modelMatrix * vec4(position, 1.0);
      vSol = placeSol(m.xz);
      vDissous = m.y > ${(TOIT.haut - 0.01).toFixed(2)} ? leToit(uVoile) * 1.05 : 0.0;
      m.y = ouvrir(m.y, uVoile);
      gl_Position = projectionMatrix * viewMatrix * m;
    }`,
  // Un point sur deux, puis un sur trois… : le toit s'efface sans devenir transparent (rien à trier, rien à mélanger).
  fragment: /* glsl */ `
    uniform float uVoile; uniform vec3 uNuit; uniform sampler2D uOmbres; uniform vec2 uPart; varying vec4 vCouleur; varying vec2 vSol; varying float vDissous;
    ${GLSL_OMBRE_DU_SOL}
    void main() {
      if (fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))) < vDissous) discard;
      vec3 c = ombreDuSol(vCouleur.rgb, vCouleur.a, vSol);
      gl_FragColor = vec4(mix(c, uNuit + c * 0.2, uVoile), 1.0);${FIN_FRAGMENT}
    }`,
});

/** Le dedans du datacenter : éclairé dans Blender par les lampes de la salle, un peu plus fort pendant qu'on entre. */
export const matiereDedans = () => matiere({
  vertex: /* glsl */ `
    attribute vec4 teinte; varying vec4 vCouleur;
    void main() {
      vCouleur = teinte;
      #ifdef USE_INSTANCING
        vec4 m = modelMatrix * instanceMatrix * vec4(position, 1.0);
      #else
        vec4 m = modelMatrix * vec4(position, 1.0);
      #endif
      gl_Position = projectionMatrix * viewMatrix * m; gl_Position.z -= uDevant;
    }`,
  fragment: /* glsl */ `
    uniform float uVoile; varying vec4 vCouleur;
    void main() {
      vec3 c = vCouleur.rgb * (vCouleur.a > 0.75 ? 1.0 : mix(1.5, 1.12, uVoile));
      gl_FragColor = vec4(c, 1.0);${FIN_FRAGMENT}
    }`,
});

export const matiereVerre = () => matiere({
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertex: /* glsl */ `varying vec2 vP; void main() { vP = position.zy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z -= uDevant; }`,
  // Deux reflets en biais, comme sur une vraie vitre.
  fragment: /* glsl */ `
    varying vec2 vP;
    void main() {
      float s = vP.x * 0.55 + vP.y, r = smoothstep(0.0, 0.03, fract(s * 0.31)) * (1.0 - smoothstep(0.16, 0.19, fract(s * 0.31)));
      gl_FragColor = vec4(vec3(0.72, 0.9, 0.97), 0.07 + 0.09 * r);
      #include <colorspace_fragment>
    }`,
});

// — Les plantes ——————————————————————————————————————————————————————————————————————————————————————————————————————
/** Le vent fait balancer le haut des plantes ; une plante à l'ombre de ses voisines est plus sombre. */
export const matierePlante = (vent: number, ombre: number) => matiere({
  vertex: /* glsl */ `
    attribute vec4 teinte; uniform float uTemps; uniform sampler2D uOmbres; uniform vec2 uPart; varying vec3 vCouleur; varying float vBrume;
    ${GLSL_LUMIERE}${GLSL_SOL}${GLSL_BRUME}${GLSL_PLAN}
    void main() {
      vec4 pied = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      vec4 m = modelMatrix * instanceMatrix * vec4(position, 1.0);
      float h = max(m.y - pied.y, 0.0);
      float rafale = sin(uTemps * 1.4 + pied.x * 0.3 + pied.z * 0.2) * 0.6 + sin(uTemps * 2.7 + pied.x * 0.8) * 0.25;
      m.xz += vec2(1.0, 0.5) * rafale * ${vent.toFixed(4)} * h * h;
      vec2 o = min(texture2D(uOmbres, placeSol(pied.xz)).rg * uPart, 1.0);
      float bas = 1.0 - smoothstep(0.0, 3.2, h);
      vCouleur = teinte.rgb * instanceColor * lumiere(normalize(mat3(instanceMatrix) * normal)) * (1.0 - ${ombre.toFixed(3)} * o.r * (0.35 + 0.65 * bas));
      vBrume = brume(pied.xz); vPlan = plan(pied.xz);
      gl_Position = projectionMatrix * viewMatrix * m;
    }`,
  fragment: /* glsl */ `
    ${TETE_FRAGMENT} varying vec3 vCouleur; varying float vBrume;
    void main() {
      vec3 c = pale(mix(vCouleur, uBrume, vBrume * 0.92), vPlan);
      gl_FragColor = vec4(mix(c, uNuit + c * 0.045, uVoile), 1.0);${FIN_FRAGMENT}
    }`,
});

// — Les animaux et les personnages ————————————————————————————————————————————————————————————————————————————————————
/**
 * Un corps dont les morceaux bougent dans la carte graphique, sans squelette. Chaque sommet porte le code de son
 * morceau (blender/animaux.py) ; `aGeste` donne, pour chaque bête : le pas (angle), l'ampleur du pas, la tête (ou les
 * bras d'une personne), dedans. Le reste vit tout seul avec l'heure : souffle, queue, oreilles, regard.
 */
export const matiereVivante = (points: { hanches?: number[]; cou?: number[]; epaule?: number[]; queue?: number[] }) => {
  const p = (v?: number[]) => `vec3(${(v ?? [0, 0, 0]).map((n) => n.toFixed(3)).join(', ')})`;
  return matiere({
    vertex: /* glsl */ `
      attribute vec4 teinte; attribute float code; attribute vec4 aGeste; uniform float uVoile, uTemps; varying vec3 vCouleur; varying float vDedans;
      ${GLSL_LUMIERE}${GLSL_PLAN}
      const vec3 HANCHES = ${p(points.hanches)}, COU = ${p(points.cou)}, EPAULE = ${p(points.epaule && [0, points.epaule[1]!, points.epaule[2]!])}, QUEUE = ${p(points.queue)};
      const bool PERSONNE = ${points.epaule ? 'true' : 'false'};
      vec3 tourneX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
      vec3 tourneY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }
      vec3 tourneZ(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }
      void main() {
        vec3 p = position, n = normal;
        float k = floor(code + 0.5), t = uTemps, moi = float(gl_InstanceID) * 2.4, pas = sin(aGeste.x) * aGeste.y;
        if (k == 1.0 || k == 2.0) { float a = (k == 2.0 ? -pas : pas) * smoothstep(0.0, 0.25, HANCHES.y - p.y + 0.2); p = tourneX(p - HANCHES, a) + HANCHES; n = tourneX(n, a); }
        else if (k == 4.0 || k == 5.0) { float a = pas * (k == 4.0 ? -1.0 : 1.0); p = tourneZ(p, a); n = tourneZ(n, a); }
        else {
          if (k == 8.0) p.y += (abs(p.x) - 0.08) * 1.6 * pow(max(sin(t * 0.8 + moi * 3.0), 0.0), 18.0) * sin(t * 26.0);
          if (k == 3.0 || k == 8.0) {
            // Une personne regarde autour d'elle ; une bête baisse et relève la tête.
            float a = PERSONNE ? (0.6 * sin(t * 0.37 + moi) + 0.25 * sin(t * 0.9 + moi * 1.7)) * (1.0 - 1.3 * min(aGeste.y, 0.6)) : aGeste.z;
            p = (PERSONNE ? tourneY(p - COU, a) : tourneX(p - COU, a)) + COU; n = PERSONNE ? tourneY(n, a) : tourneX(n, a);
          } else if (k == 6.0) {
            // Les bras balancent à l'inverse des jambes. Levés (outil, clavier, tablette), ils ne font que de petits gestes.
            float cote = p.x > 0.0 ? 1.0 : -1.0, leves = step(aGeste.z, -0.3);
            float a = pas * cote * mix(0.85, 0.1, leves) + aGeste.z + mix(0.04 * sin(t * 1.3 + moi), 0.09 * sin(t * 6.0 + moi + cote), leves);
            p = tourneX(p - EPAULE, a) + EPAULE; n = tourneX(n, a);
          } else if (k == 7.0) {
            float a = 0.16 * sin(t * 2.1 + moi) + 0.5 * smoothstep(0.5, 0.9, sin(t * 0.33 + moi * 1.3)) * sin(t * 5.0 + moi);
            p = tourneZ(p - QUEUE, a) + QUEUE; n = tourneZ(n, a);
          } else { float souffle = 1.0 + 0.016 * sin(t * 1.9 + moi); p.x *= souffle; p.y = HANCHES.y + (p.y - HANCHES.y) * souffle; }
          p = tourneZ(p - HANCHES, pas * 0.07) + HANCHES;
        }
        // Quand les jambes s'écartent, le corps descend : les pieds restent au sol.
        p.y -= HANCHES.y * (1.0 - cos(pas));
        n = normalize(mat3(instanceMatrix) * n);
        vDedans = aGeste.w; vPlan = plan((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz);
        // Dans la salle, la lumière tombe des lampes : plus douce, sans soleil.
        vCouleur = teinte.rgb * mix(lumiere(n), vec3(0.62, 0.65, 0.7) * (0.62 + 0.38 * n.y + 0.2 * n.z) * mix(1.45, 1.1, uVoile), aGeste.w);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0); gl_Position.z -= uDevant * aGeste.w;
      }`,
    fragment: /* glsl */ `
      ${TETE_FRAGMENT} varying vec3 vCouleur; varying float vDedans;
      void main() {
        gl_FragColor = vec4(mix(pale(vCouleur, vPlan), uNuit + vCouleur * 0.045, uVoile * (1.0 - vDedans)), 1.0);${FIN_FRAGMENT}
      }`,
  });
};

/** Une ombre ronde sous ce qui bouge (les ombres du sol, elles, sont peintes une fois pour toutes). */
export const matiereTache = () => matiere({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  vertex: /* glsl */ `varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); gl_Position.z -= uDevant; }`,
  fragment: /* glsl */ `varying vec2 vUv; void main() { gl_FragColor = vec4(0.07, 0.1, 0.07, 0.36 * (1.0 - smoothstep(0.35, 1.0, length(vUv)))); }`,
});

/**
 * Les véhicules, éclairés comme le reste du dehors. `aRoule` : le chemin parcouru (les roues tournent avec) et de
 * combien la caisse penche dans le virage. Le code d'une roue dit où est son essieu (blender/ville.py, `roue`).
 */
export const matiereMobile = () => matiere({
  vertex: /* glsl */ `
    attribute vec4 teinte; attribute float code; attribute vec2 aRoule; uniform float uTemps; varying vec4 vCouleur; varying float vBrume;
    ${GLSL_LUMIERE}${GLSL_BRUME}${GLSL_PLAN}
    void main() {
      vec3 p = position, n = normal;
      if (code > 1.0) {
        // Moitié moins vite qu'en vrai : à 30 images par seconde, une roue plus rapide aurait l'air de tourner à l'envers.
        float r = floor(code / 10.0) / 100.0, a = aRoule.x * 0.5 / r, c = cos(a), s = sin(a);
        vec2 essieu = vec2(mod(code, 10.0) - 5.0, r), q = p.xy - essieu;
        p.xy = essieu + vec2(q.x * c + q.y * s, q.y * c - q.x * s); n.xy = vec2(n.x * c + n.y * s, n.y * c - n.x * s);
      } else {
        // La caisse tremble un peu sur ses roues et penche dans les virages.
        float moi = float(gl_InstanceID) * 1.7;
        p.y += 0.012 * sin(uTemps * 13.0 + moi) + 0.01 * sin(aRoule.x * 2.3 + moi) + p.z * aRoule.y + p.x * 0.012 * sin(aRoule.x * 1.7 + moi);
        p.z -= (p.y - 0.2) * aRoule.y;
      }
      vec4 m = modelMatrix * instanceMatrix * vec4(p, 1.0);
      vCouleur = vec4(teinte.a > 0.75 ? teinte.rgb : teinte.rgb * lumiere(normalize(mat3(instanceMatrix) * n)), teinte.a);
      vBrume = brume(m.xz); vPlan = plan(m.xz);
      gl_Position = projectionMatrix * viewMatrix * m;
    }`,
  fragment: /* glsl */ `
    ${TETE_FRAGMENT} varying vec4 vCouleur; varying float vBrume;
    void main() {
      vec3 c = pale(mix(vCouleur.rgb, uBrume, vBrume), vPlan);
      gl_FragColor = vec4(mix(c, vCouleur.a > 0.75 ? c : uNuit + c * 0.045, uVoile), 1.0);${FIN_FRAGMENT}
    }`,
});

/** Les pales des ventilateurs : elles tournent dans la carte graphique (`aAxe` : l'axe, et à quel groupe elles sont). */
export const matierePales = () => matiere({
  side: THREE.DoubleSide,
  uniforms: { uAngles: { value: new THREE.Vector3() } },
  vertex: /* glsl */ `
    attribute vec4 teinte; attribute float aGroupe; uniform vec3 uAngles; uniform float uVoile; varying vec3 vCouleur;
    ${GLSL_OUVRIR}
    // Groupes : 0 les tours, 1 les toits, 2 les climatiseurs de la salle, 3 le toit de la salle (il s'en va avec lui).
    void main() {
      bool salle = aGroupe > 1.5 && aGroupe < 2.5, coque = aGroupe > 2.5;
      float a = aGroupe < 0.5 ? uAngles.x : salle ? uAngles.z : uAngles.y, c = cos(a), s = sin(a);
      vec3 p = vec3(position.x * c + position.z * s, position.y, position.z * c - position.x * s);
      if (coque) p *= 1.0 - leToit(uVoile);
      vCouleur = teinte.rgb * (salle ? 0.75 : mix(1.1, 0.1, uVoile));
      vec4 m = modelMatrix * instanceMatrix * vec4(p, 1.0);
      if (coque) m.y = ouvrir(m.y, uVoile);
      gl_Position = projectionMatrix * viewMatrix * m; gl_Position.z -= salle ? uDevant : 0.0;
    }`,
  fragment: /* glsl */ `varying vec3 vCouleur; void main() { gl_FragColor = vec4(vCouleur, 1.0);${FIN_FRAGMENT} }`,
});

// — L'eau ————————————————————————————————————————————————————————————————————————————————————————————————————————————
/** Le lac et la rivière : `aFond` est la hauteur du fond sous chaque sommet, `aLac` vaut 1 sur le lac (il se vide). */
export const matiereEau = () => matiere({
  transparent: true, depthWrite: false,
  uniforms: { uNiveauLac: { value: -0.2 } },
  vertex: /* glsl */ `
    attribute float aFond, aLac; uniform float uNiveauLac; varying float vProfondeur, vLac, vBrume; varying vec2 vP;
    ${GLSL_BRUME}${GLSL_PLAN}
    void main() {
      vec4 m = modelMatrix * vec4(position, 1.0);
      m.y = aLac > 0.5 ? uNiveauLac : m.y;
      vProfondeur = m.y - aFond; vLac = aLac; vP = m.xz; vBrume = brume(m.xz); vPlan = plan(m.xz);
      gl_Position = projectionMatrix * viewMatrix * m;
    }`,
  fragment: /* glsl */ `
    ${TETE_FRAGMENT} uniform float uTemps; varying float vProfondeur, vLac, vBrume; varying vec2 vP;
    void main() {
      if (vProfondeur < 0.0) discard;
      vec2 p = vP + (vLac > 0.5 ? vec2(0.0) : vec2(uTemps, -uTemps) * 0.7);
      float vague = sin(p.x * 0.9 + uTemps * 0.7 + sin(p.y * 0.7)) * 0.5 + sin(p.y * 1.3 - uTemps * 0.6 + sin(p.x * 0.5)) * 0.5;
      vec3 c = mix(vec3(0.36, 0.68, 0.68), vec3(0.09, 0.36, 0.5), smoothstep(0.0, 1.5, vProfondeur));
      c += smoothstep(0.7, 0.86, vague) * 0.07;
      float ourlet = 0.035 * sin(vP.x * 2.2 + vP.y * 1.6 + uTemps * 1.6);
      c = mix(c, vec3(0.88, 0.94, 0.9), (1.0 - smoothstep(0.05, 0.13 + ourlet, vProfondeur)) * 0.8 + smoothstep(0.25, 0.28, vProfondeur + ourlet) * (1.0 - smoothstep(0.31, 0.34, vProfondeur + ourlet)) * 0.3);
      c = mix(pale(mix(c, uBrume, vBrume), vPlan), uNuit + c * 0.045, uVoile);
      gl_FragColor = vec4(c, 0.93);
      #include <colorspace_fragment>
    }`,
});

// — Les flux : électricité, données, eau froide, eau chaude ——————————————————————————————————————————————————————————
export const FLUX = ['elec', 'fibre', 'eauFroide', 'eauChaude'] as const;
export type Flux = (typeof FLUX)[number];
export const COULEUR_FLUX: Record<Flux, number> = { elec: 0xf59a2c, fibre: 0x9d7bf2, eauFroide: 0x35a4e0, eauChaude: 0xe8653a };

/**
 * Tous les câbles et tous les tuyaux en un seul dessin : `aFlux` donne la distance le long du tube, le genre, et la part
 * de lumière. `uPhase` avance avec le temps et le débit ; `uMis` dit quels flux on met en avant (0 : effacé, 1 : vif).
 */
export const matiereFlux = () => matiere({
  uniforms: {
    uPhase: { value: new THREE.Vector4() }, uMis: { value: new THREE.Vector4(1, 1, 1, 1) }, uForce: { value: new THREE.Vector4(1, 1, 1, 1) },
    uCouleurs: { value: FLUX.map((f) => new THREE.Color(COULEUR_FLUX[f])) },
  },
  vertex: /* glsl */ `
    attribute vec3 aFlux; varying vec3 vFlux; varying float vDedans; varying vec2 vTour;
    void main() { vFlux = aFlux; vTour = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z -= uDevant; }`,
  fragment: /* glsl */ `
    uniform vec4 uPhase, uMis, uForce; uniform vec3 uCouleurs[4]; uniform float uVoile; varying vec3 vFlux; varying vec2 vTour;
    ${GLSL_PALE}
    void main() {
      int g = int(vFlux.y + 0.5);
      vec3 c = uCouleurs[g]; float s = vFlux.x - uPhase[g], mis = uMis[g], onde;
      if (g == 0) { float f = fract(s / 2.4); onde = smoothstep(0.62, 0.95, f) * (1.0 - smoothstep(0.95, 1.0, f)); }
      else if (g == 1) { float f = fract(s / 1.1), q = fract(s / 3.3 + 0.2); onde = step(0.72, f) * step(0.25, q); }
      else { onde = 0.55 * smoothstep(0.55, 1.0, sin(s * 2.6 + sin(vTour.y * 6.2832) * 0.9)); }
      vec3 tube = c * vFlux.z * mix(0.85, 0.62, uVoile);
      vec3 vif = mix(c * 1.25, vec3(1.0, 0.98, 0.92), g < 2 ? 0.55 : 0.4);
      c = mix(tube, vif, onde * uForce[g] * mix(0.8, 1.0, uVoile));
      gl_FragColor = vec4(mix(mix(pale(tube, 1.0), vec3(0.045, 0.055, 0.07) + tube * 0.1, uVoile), c, mis), 1.0);
      #include <colorspace_fragment>
    }`,
});

/**
 * Les réseaux de la ville (reseaux.ts), enterrés sous les rues : invisibles tant qu'on n'en suit pas un. Celui qu'on
 * suit se dessine depuis sa source (`uFront` : jusqu'où il est arrivé, en mètres). Deux passages : net là où rien ne le
 * cache, plus léger derrière les maisons (`cache`), comme si le sol et les murs étaient transparents.
 */
export const matiereReseau = (cache: boolean, partage: Record<string, THREE.IUniform>) => matiere({
  transparent: true, depthWrite: false, depthFunc: cache ? THREE.GreaterDepth : THREE.LessEqualDepth,
  uniforms: partage,
  vertex: /* glsl */ `
    attribute vec3 aFlux; uniform float uSuivi; varying vec3 vFlux; varying float vBrume;
    ${GLSL_BRUME}
    void main() {
      vFlux = aFlux; vBrume = brume(position.xz);
      gl_Position = abs(aFlux.y - uSuivi) > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(position, 1.0);
    }`,
  fragment: /* glsl */ `
    uniform vec4 uPhase; uniform vec3 uCouleurs[4]; uniform float uFront, uPlan; varying vec3 vFlux; varying float vBrume;
    void main() {
      int g = int(vFlux.y + 0.5); float s = vFlux.x, t = s - uPhase[g] * 1.6, onde;
      if (s > uFront) discard;
      if (g == 0) { float f = fract(t / 5.0); onde = smoothstep(0.55, 0.95, f) * (1.0 - smoothstep(0.95, 1.0, f)); }
      // Les données vont dans les deux sens : les questions vers le datacenter, les réponses vers les maisons.
      else if (g == 1) { float a = fract(t / 4.6), b = fract((s + uPhase[g] * 1.6) / 4.6 + 0.4); onde = max(step(0.78, a), step(0.86, b)); }
      else onde = 0.75 * smoothstep(0.3, 1.0, sin(t * 1.5));
      vec3 c = uCouleurs[g];
      c = mix(c * vFlux.z * 0.78, mix(c * 1.2, vec3(1.0, 0.98, 0.93), 0.62), max(onde, smoothstep(9.0, 0.0, uFront - s)));
      gl_FragColor = vec4(c, uPlan * (1.0 - vBrume) * ${cache ? '0.42' : '1.0'});
      #include <colorspace_fragment>
    }`,
});

// — Les puces, les voyants, les lueurs ————————————————————————————————————————————————————————————————————————————————
/**
 * Les puces (GPU) et les petits voyants. `aCouleur` : la couleur de l'IA qui occupe la puce (noir : libre) ;
 * `aPuce.x` : un nombre au hasard, `aPuce.y` : 1 pour une puce, 0 pour un voyant.
 */
export const matierePuces = () => matiere({
  uniforms: { uActivite: { value: 0.5 }, uMisPuces: { value: 1 }, uAlerte: { value: 0 } },
  vertex: /* glsl */ `
    attribute vec3 aCouleur; attribute vec2 aPuce; varying vec3 vCouleur; varying vec2 vUv, vPuce;
    void main() { vUv = uv; vCouleur = aCouleur; vPuce = aPuce; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z -= uDevant; }`,
  fragment: /* glsl */ `
    uniform float uTemps, uActivite, uMisPuces, uAlerte, uVoile; varying vec3 vCouleur; varying vec2 vUv, vPuce;
    float h(float n) { return fract(sin(n * 91.17) * 4371.3); }
    void main() {
      vec2 p = vUv * 2.0 - 1.0; float allume = max(vCouleur.r, max(vCouleur.g, vCouleur.b));
      vec3 c;
      if (vPuce.y > 0.5) {
        vec2 q = abs(p) - vec2(0.78, 0.74); float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.12;
        float bord = 1.0 - smoothstep(0.0, 0.07, abs(d + 0.05)), dans = 1.0 - smoothstep(-0.02, 0.03, d);
        // Trois barres de calcul par puce, qui montent et descendent avec l'activité.
        float col = floor(vUv.x * 4.0), temps = uTemps * (1.6 + 3.0 * uActivite) + vPuce.x * 40.0;
        float niveau = 0.18 + 0.74 * mix(h(floor(temps) + col * 7.0 + vPuce.x * 100.0), h(floor(temps) + 1.0 + col * 7.0 + vPuce.x * 100.0), smoothstep(0.2, 0.9, fract(temps)));
        float barre = step(0.18, fract(vUv.x * 4.0)) * step(fract(vUv.x * 4.0), 0.86) * step((vUv.y - 0.16) / 0.68, niveau) * step(0.16, vUv.y) * step(vUv.y, 0.84);
        vec3 eteint = vec3(0.035, 0.045, 0.06) + bord * vec3(0.05, 0.065, 0.085);
        c = mix(eteint, vCouleur * (0.2 + 0.9 * bord + 1.0 * barre) + barre * 0.12, step(0.01, allume)) * dans + (1.0 - dans) * vec3(0.03, 0.036, 0.048);
        c = mix(c, vec3(1.0, 0.18, 0.12) * (0.35 + bord), uAlerte * (0.5 + 0.5 * sin(uTemps * 5.0)) * step(0.01, allume) * 0.7);
      } else {
        float clin = step(0.32, h(floor(uTemps * (2.0 + 5.0 * uActivite) + vPuce.x * 50.0) + vPuce.x * 17.0));
        c = vCouleur * (0.25 + 1.0 * clin);
      }
      gl_FragColor = vec4(mix(c * 0.16, c, max(uMisPuces, 1.0 - uVoile)), 1.0);
      #include <colorspace_fragment>
    }`,
});

/** Un halo : un dégradé doux qui s'ajoute à l'image. Il remplace l'effet « bloom », qui redessinait tout l'écran. */
export const matiereLueur = () => matiere({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uForceLueur: { value: 1 } },
  vertex: /* glsl */ `
    attribute vec3 aCouleur; attribute float aForme; varying vec3 vCouleur; varying vec2 vUv; varying float vForme;
    void main() { vUv = uv; vCouleur = aCouleur; vForme = aForme; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z -= uDevant; }`,
  fragment: /* glsl */ `
    uniform float uForceLueur; varying vec3 vCouleur; varying vec2 vUv; varying float vForme;
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      // 0 : une tache ronde ; 1 : un rayon qui tombe d'une lampe (vif en haut, éteint en bas).
      float k = vForme < 0.5 ? pow(max(0.0, 1.0 - dot(p, p)), 2.0) : pow(vUv.y, 1.6) * smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
      gl_FragColor = vec4(vCouleur * k * uForceLueur, 1.0);
    }`,
});

/**
 * L'air : de petits traits qui suivent une courbe (de `aA` à `aD`), bleus quand il est froid, orange quand il est chaud.
 */
export const matiereAir = () => matiere({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uPhaseAir: { value: 0 }, uMisAir: { value: 1 } },
  vertex: /* glsl */ `
    attribute vec3 aA, aB, aC, aD, aTeinte; attribute vec2 aSuite; uniform float uPhaseAir; varying vec3 vCouleur; varying vec2 vUv; varying float vT;
    vec3 courbe(float t) { float u = 1.0 - t; return u * u * u * aA + 3.0 * u * u * t * aB + 3.0 * u * t * t * aC + t * t * t * aD; }
    void main() {
      float t = fract(aSuite.x + uPhaseAir * aSuite.y), l = 0.09 * position.x;
      vec3 p = courbe(clamp(t + l, 0.0, 1.0)), d = normalize(courbe(clamp(t + 0.02, 0.0, 1.0)) - courbe(clamp(t - 0.02, 0.0, 1.0)) + 1e-5);
      vec3 vue = vec3(0.6664, 0.5831, 0.6664), cote = normalize(cross(d, vue) + 1e-5);
      p += cote * position.y * 0.055;
      vT = t; vUv = uv; vCouleur = aTeinte;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); gl_Position.z -= uDevant;
    }`,
  fragment: /* glsl */ `
    uniform float uMisAir, uVoile; varying vec3 vCouleur; varying vec2 vUv; varying float vT;
    void main() {
      float k = pow(vUv.x, 1.8) * (1.0 - smoothstep(0.9, 1.0, vUv.x)) * smoothstep(1.0, 0.3, abs(vUv.y * 2.0 - 1.0)) * smoothstep(0.0, 0.12, vT) * smoothstep(1.0, 0.82, vT);
      gl_FragColor = vec4(vCouleur * k * uMisAir * uVoile, 1.0);
    }`,
});

// — Les fumées ———————————————————————————————————————————————————————————————————————————————————————————————————————
/** Vapeur et fumée : des bouffées rondes face à la caméra. `aGenre` : 0 la fumée de la centrale, 1 la vapeur. */
export const matierePanache = () => matiere({
  transparent: true, depthWrite: false,
  uniforms: { uForces: { value: new THREE.Vector2(0.4, 0.5) }, uSuie: { value: new THREE.Color(0.6, 0.6, 0.58) }, uDroite: { value: new THREE.Vector3(1, 0, 0) }, uHaut: { value: new THREE.Vector3(0, 1, 0) } },
  vertex: /* glsl */ `
    attribute vec3 aOrigine; attribute vec4 aBouffee; attribute vec2 aGenre; uniform float uTemps; uniform vec3 uDroite, uHaut; varying vec2 vUv; varying float vT, vGenre;
    void main() {
      float t = fract(aBouffee.x + uTemps * aBouffee.y); vT = t; vGenre = aGenre.x; vUv = position.xy;
      vec3 p = aOrigine; p.y += t * aBouffee.z; float vent = t * t * aBouffee.z * 0.34;
      p.x += vent + sin(aBouffee.x * 40.0) * t * 0.9; p.z += -vent * 0.45 + cos(aBouffee.x * 57.0) * t * 0.9;
      float r = aBouffee.w * (0.55 + 1.75 * sqrt(t));
      p += (uDroite * position.x + uHaut * position.y) * r;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`,
  fragment: /* glsl */ `
    uniform vec2 uForces; uniform vec3 uSuie; uniform float uVoile; varying vec2 vUv; varying float vT, vGenre;
    void main() {
      float r = length(vUv); if (r > 1.0) discard;
      float clair = 0.86 + 0.14 * dot(vUv, vec2(-0.4, 0.9));
      vec3 c = mix(uSuie, vec3(0.97, 0.98, 0.97), vGenre) * clair;
      float k = smoothstep(1.0, 0.35, r) * smoothstep(0.0, 0.08, vT) * (1.0 - vT) * (1.0 - vT * 0.3);
      gl_FragColor = vec4(c, k * mix(uForces.x, uForces.y, vGenre) * (1.0 - 0.75 * uVoile));
      #include <colorspace_fragment>
    }`,
});

/** L'anneau qui montre où est la chose dont on parle. */
export const matiereAnneau = () => matiere({
  transparent: true, depthWrite: false, depthTest: false,
  uniforms: { uOpacite: { value: 0 }, uOnde: { value: 0 } },
  vertex: /* glsl */ `varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragment: /* glsl */ `
    uniform float uOpacite, uOnde; varying vec2 vUv;
    void main() {
      float r = length(vUv), a = smoothstep(0.84, 0.87, r) * (1.0 - smoothstep(0.93, 0.96, r)) + 0.5 * smoothstep(0.04, 0.0, abs(r - uOnde * 0.86)) * (1.0 - uOnde) + 0.1 * (1.0 - step(0.9, r));
      gl_FragColor = vec4(1.0, 0.83, 0.38, a * uOpacite);
    }`,
});
