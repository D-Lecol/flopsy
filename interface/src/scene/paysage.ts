/**
 * Le paysage 3D, plein écran et décoré jusqu'aux bords.
 * Plan : au centre, un grand campus de datacenter vu en coupe (salle des serveurs en 3 zones, poste électrique,
 * bâtiment technique et groupes froids, groupes électrogènes, réservoirs, tour de refroidissement) ; la ville à gauche
 * avec son lac de retenue ; la ferme et ses champs en bas ; la déchetterie à droite ; la centrale et la rivière au fond.
 * Nature : Quaternius Stylized Nature MegaKit (CC0) en instances. Bâtiments : Kenney (CC0).
 * Animaux : Quaternius Farm Animals (CC0) dans leurs enclos, et des vols d'oiseaux de temps en temps.
 * Sol : une texture peinte, générée ici (aucun fichier externe). Caméra orthographique isométrique, comme le jeu.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { clone as clonerAvecSquelette } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { Cible } from '../ui/calculs.js';

const E = 2.6; // une case Kenney = 2,6 unités du monde
const MODELES = './modeles';

export interface EtatScene {
  charge: number;
  eau: number;
  co2ParKwh: number;
  parPalier: { petit: number; moyen: number; grand: number };
}
export interface Ancre { texte: string; info: string; position: THREE.Vector3 }
export type { Cible };

// — Plan de la carte ————————————————————————————————————————————————————————————————
// Repère : x et z au sol. À l'écran, la gauche est vers -x, le haut vers -z, le bas vers +z, la droite vers +x.
// Le centre de ce que la caméra montre au départ est (0, 0).
/** Le campus du datacenter (le sujet du jeu) : au centre, grand et détaillé. Demi-largeur (x) et demi-profondeur (z). */
const DC = { x: 7, z: 1.4, l: 14, p: 10 };
const LAC = { x: -26.9, z: 4, rx: 10, rz: 7 };
const CENTRALE = { x: 7.1, z: -26.9 };
/** La tour de refroidissement, dans le campus. */
const TOUR = { x: DC.x + 9.5, z: DC.z - 1 };
const FERME = { x: -9.5, z: 36.5 };
/** La déchetterie du matériel usagé (serveurs et puces en fin de vie). */
const RECYCLAGE = { x: 32.5, z: 1.4 };
/** Les enclos de la ferme : centre, demi-largeur, demi-profondeur. */
const ENCLOS = [{ x: -1, z: 29.5, l: 4.5, p: 2.8 }, { x: -1, z: 37.5, l: 4.5, p: 2.8 }];
/** Les champs, en bas de la carte : [x, z, demi-largeur, demi-profondeur, culture]. */
type Culture = 'ble' | 'labour' | 'vert' | 'colza' | 'foin';
const CHAMPS: [number, number, number, number, Culture][] = [
  [11.5, 19.2, 5.5, 3.2, 'ble'], [24.5, 19.2, 5.5, 3.2, 'vert'],
  [11.5, 27.2, 5.5, 3.2, 'labour'], [24.5, 27.2, 5.5, 3.2, 'foin'],
  [11.5, 35.2, 5.5, 3.2, 'colza'], [24.5, 35.2, 5.5, 3.2, 'ble'],
];
/** Les routes : des lignes brisées (x, z). La première est la rue principale de la ville ; la dernière, le chemin de la ferme. */
const ROUTES: [number, number][][] = [
  [[-60, 21], [-46, 21], [-34, 21], [-22, 21], [-9, 21]],
  [[-24, 12.5], [-24, 26], [-24, 46]],
  [[-9, 21], [-9, 27], [-9, 33.5]],
];
/** La ligne à haute tension, de la centrale au poste électrique du campus. */
const LIGNE_HT: [number, number][] = [[11, -18.6], [12.8, -15], [14.6, -11.6], [16, -9]];
/** La fibre internet, de la ville au datacenter (enterrée le long d'une haie). */
const FIBRE: [number, number][] = [[-12, 23.5], [-10.5, 16], [-8.6, 9], [-6.4, 3.6]];

// — Le relief : une seule définition, pour le terrain (JS) et pour l'eau (GLSL) ————————————————
// La rivière coule au fond du paysage, au pied des collines, de gauche à droite de l'écran.
const GLSL_RELIEF = /* glsl */ `
  float riviereV(float u) { return -33.0 + 2.0 * sin(u * 0.06) + 1.2 * sin(u * 0.15 + 1.3); }
  float lit(float x, float z) { float u = (x - z) * 0.70710678, v = (x + z) * 0.70710678; float d = abs(v - riviereV(u)); return mix(-1.5, 0.0, smoothstep(2.0, 4.8, d)); }
  float cuvette(float x, float z) { vec2 q = vec2((x - (${LAC.x.toFixed(1)})) / ${LAC.rx.toFixed(1)}, (z - (${LAC.z.toFixed(1)})) / ${LAC.rz.toFixed(1)}); return -3.0 * (1.0 - smoothstep(0.1, 1.2, dot(q, q))); }
  float fond(float x, float z) { return min(lit(x, z), cuvette(x, z)); }`;
const lisse = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const riviereV = (u: number) => -33 + 2 * Math.sin(u * 0.06) + 1.2 * Math.sin(u * 0.15 + 1.3);
const ecartRiviere = (x: number, z: number) => Math.abs((x + z) / Math.SQRT2 - riviereV((x - z) / Math.SQRT2));
const lit = (x: number, z: number) => -1.5 + 1.5 * lisse(2, 4.8, ecartRiviere(x, z));
const cuvette = (x: number, z: number) => { const qx = (x - LAC.x) / LAC.rx, qz = (z - LAC.z) / LAC.rz; return -3 * (1 - lisse(0.1, 1.2, qx * qx + qz * qz)); };
/** Près de l'eau : la rivière ou le lac, à `marge` près. */
const eauProche = (x: number, z: number, marge: number) => ecartRiviere(x, z) < 4.8 + marge || ((x - LAC.x) / (LAC.rx + marge)) ** 2 + ((z - LAC.z) / (LAC.rz + marge)) ** 2 < 1.1;


function hash(x: number, y: number) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function bruit(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x: number, y: number) => bruit(x, y) * 0.5 + bruit(x * 2.1, y * 2.1) * 0.25 + bruit(x * 4.3, y * 4.3) * 0.125;
/** Les maisons de la ville, le long des rues (x, z, rotation : la façade regarde la rue). */
const MAISONS: [number, number, number][] = [
  ...[-46, -41.5, -37, -32.5, -28.5, -19, -14.5].flatMap((x) => [[x, 16.6, 0], [x, 25.4, Math.PI]] as [number, number, number][]),
  ...[30.5, 35, 39.5, 44].flatMap((z) => [[-28.4, z, Math.PI / 2], [-19.6, z, -Math.PI / 2]] as [number, number, number][]),
];
/** Zones bâties ou aménagées (sol plat, ni arbres ni herbe haute) : [x, z, demi-largeur, demi-profondeur]. */
const BATI: [number, number, number, number][] = [
  [DC.x, DC.z, DC.l + 1, DC.p + 1], [CENTRALE.x, CENTRALE.z, 9, 8], [RECYCLAGE.x, RECYCLAGE.z, 5, 4],
  [FERME.x, FERME.z, 3.5, 3], ...MAISONS.map(([x, z]) => [x, z, 2.4, 2.4] as [number, number, number, number]),
  ...CHAMPS.map(([x, z, l, p]) => [x, z, l + 0.4, p + 0.4] as [number, number, number, number]),
];
const dansBati = (x: number, z: number, marge = 0) => BATI.some(([bx, bz, l, p]) => Math.abs(x - bx) < l + marge && Math.abs(z - bz) < p + marge);
const dansEnclos = (x: number, z: number, marge = 0) => ENCLOS.some((e) => Math.abs(x - e.x) < e.l + marge && Math.abs(z - e.z) < e.p + marge);
function distanceSegment(px: number, pz: number, [ax, az]: [number, number], [bx, bz]: [number, number]) {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}
const surRoute = (x: number, z: number, marge = 0) => ROUTES.some((r) => r.slice(1).some((b, i) => distanceSegment(x, z, r[i]!, b) < 1.2 + marge));

const versLeFond = (x: number, z: number) => -(x + z) / Math.SQRT2;
const surLeCote = (x: number, z: number) => (x - z) / Math.SQRT2;
/** Un point au hasard dans la zone que la caméra peut montrer (repère de l'écran : u vers la droite, v vers le bas). */
const pointVisible = (alea: () => number) => { const u = -100 + alea() * 210, v = -85 + alea() * 175; return [(u + v) / Math.SQRT2, (v - u) / Math.SQRT2] as const; };
function hauteur(x: number, z: number) {
  const f = versLeFond(x, z), c = Math.abs(surLeCote(x, z));
  const collines = lisse(37, 66, f) * (5 + 9 * fbm(x * 0.04, z * 0.04)) + lisse(70, 95, c) * 6 * fbm(x * 0.05 + 3, z * 0.05);
  const ondulation = dansBati(x, z, 3) || dansEnclos(x, z, 1) || surRoute(x, z, 1) ? 0 : (fbm(x * 0.09, z * 0.09) - 0.45) * 0.8;
  return Math.min(collines + ondulation, lit(x, z), cuvette(x, z) + Math.max(0, ondulation));
}

/** La texture du sol, peinte au pinceau (touches courtes, sans couture) : elle se multiplie aux couleurs du terrain. */
function textureSol() {
  const t = 512, c = document.createElement('canvas');
  c.width = c.height = t;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f1f1ea';
  g.fillRect(0, 0, t, t);
  let graine = 3;
  const r = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
  const partout = (dessin: (dx: number, dy: number) => void) => { for (const dx of [-t, 0, t]) for (const dy of [-t, 0, t]) dessin(dx, dy); };
  for (let i = 0; i < 70; i++) {
    const x = r() * t, y = r() * t, rayon = 30 + r() * 70, clair = r() < 0.5;
    partout((dx, dy) => {
      const d = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rayon);
      d.addColorStop(0, clair ? 'rgba(255,255,245,0.35)' : 'rgba(170,180,150,0.25)');
      d.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = d; g.fillRect(x + dx - rayon, y + dy - rayon, rayon * 2, rayon * 2);
    });
  }
  const tons = ['rgba(150,170,120,0.35)', 'rgba(255,255,235,0.45)', 'rgba(185,195,150,0.4)', 'rgba(120,140,100,0.25)'];
  g.lineCap = 'round';
  for (let i = 0; i < 4200; i++) {
    const x = r() * t, y = r() * t, a = -Math.PI / 2 + (r() - 0.5) * 1.1, l = 3 + r() * 7;
    g.strokeStyle = tons[Math.floor(r() * tons.length)]!;
    g.lineWidth = 1 + r() * 2.2;
    partout((dx, dy) => { g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l); g.stroke(); });
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}


/** Le faux plancher de la salle des serveurs : des dalles grises de 60 cm, joints sombres. */
function textureFauxPlancher(largeur: number, profondeur: number) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#b9c0c6'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#c8ced3'; g.fillRect(3, 3, 58, 58);
  g.strokeStyle = '#8b939b'; g.lineWidth = 3; g.strokeRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(largeur / 0.6, profondeur / 0.6);
  tex.anisotropy = 8;
  return tex;
}

/** Un champ vu d'en haut : des sillons (rangs de culture) dans le sens de la longueur. */
function textureChamp(culture: Culture, largeur: number, profondeur: number) {
  const tons: Record<Culture, [string, string, string]> = {
    ble: ['#d7b457', '#c59c3e', '#e6c873'], labour: ['#8d6a48', '#6f5137', '#9c7a56'], vert: ['#7ea24c', '#5f843a', '#94b75d'],
    colza: ['#d9d24a', '#a9b03c', '#e8e170'], foin: ['#d9c88c', '#c4b073', '#e5d7a3'],
  };
  const [fond, sillon, clair] = tons[culture];
  const c = document.createElement('canvas');
  c.width = 128; c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = fond; g.fillRect(0, 0, 128, 32);
  for (let y = 0; y < 32; y += 8) { g.fillStyle = sillon; g.fillRect(0, y, 128, 3); g.fillStyle = clair; g.fillRect(0, y + 4, 128, 1.5); }
  let graine = culture.length * 31;
  const r = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
  for (let i = 0; i < 260; i++) { g.fillStyle = r() < 0.5 ? clair : sillon; g.globalAlpha = 0.35; g.fillRect(r() * 128, r() * 32, 1 + r() * 3, 1); }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(largeur / 8, profondeur / 2.4);
  tex.anisotropy = 8;
  return tex;
}

// — Shaders des flux ————————————————————————————————————————————————————————————————
const VERTEX_TUBE = /* glsl */ `
  varying vec2 vUv; varying vec3 vNormale;
  void main() { vUv = uv; vNormale = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

function materiauFlux(couleur: number, { espacement = 3, largeur = 0.3, base = 0.22 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uTemps: { value: 0 }, uCharge: { value: 0.5 }, uLongueur: { value: 1 }, uCouleur: { value: new THREE.Color(couleur) },
      uEspacement: { value: espacement }, uLargeur: { value: largeur }, uBase: { value: base } },
    vertexShader: VERTEX_TUBE,
    fragmentShader: /* glsl */ `
      uniform float uTemps, uCharge, uLongueur, uEspacement, uLargeur, uBase; uniform vec3 uCouleur; varying vec2 vUv; varying vec3 vNormale;
      void main() {
        float phase = fract((vUv.x * uLongueur - uTemps * (3.0 + 12.0 * uCharge)) / uEspacement);
        float impulsion = smoothstep(0.0, 0.04, phase) * (1.0 - smoothstep(0.04, uLargeur, phase));
        float relief = 0.55 + 0.45 * max(dot(vNormale, normalize(vec3(-0.3, 1.0, 0.4))), 0.0);
        gl_FragColor = vec4(uCouleur * uBase * relief + uCouleur * impulsion * (0.9 + 3.0 * uCharge), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

function materiauEauQuiCoule() {
  return new THREE.ShaderMaterial({
    uniforms: { uTemps: { value: 0 }, uLongueur: { value: 1 }, uDebit: { value: 0.5 } },
    vertexShader: VERTEX_TUBE,
    fragmentShader: /* glsl */ `
      uniform float uTemps, uLongueur, uDebit; varying vec2 vUv; varying vec3 vNormale;
      void main() {
        float s = vUv.x * uLongueur;
        float stries = sin(s * 1.6 - uTemps * (3.0 + 8.0 * uDebit) + sin(vUv.y * 6.283) * 1.5);
        float bulles = smoothstep(0.93, 1.0, sin(s * 5.0 - uTemps * 10.0 * (0.3 + uDebit)) * sin(vUv.y * 18.0));
        gl_FragColor = vec4(mix(vec3(0.06, 0.38, 0.5), vec3(0.3, 0.7, 0.76), 0.5 + 0.5 * stries) + bulles * 0.5, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** L'eau du lac et de la rivière : turquoise doux, écume qui suit la rive (même relief que le terrain), reflets lents. */
function materiauEau() {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { uTemps: { value: 0 }, uNiveauLac: { value: -0.2 } },
    vertexShader: /* glsl */ `
      varying vec3 vMonde;
      void main() { vec4 m = modelMatrix * vec4(position, 1.0); vMonde = m.xyz; gl_Position = projectionMatrix * viewMatrix * m; }`,
    fragmentShader: /* glsl */ `
      uniform float uTemps, uNiveauLac; varying vec3 vMonde;
      ${GLSL_RELIEF}
      void main() {
        float x = vMonde.x, z = vMonde.z;
        bool dansLac = cuvette(x, z) < lit(x, z);
        float niveau = dansLac ? uNiveauLac : -0.4;
        float profondeur = niveau - fond(x, z);
        if (profondeur < 0.0) discard;
        vec2 p = vMonde.xz + (dansLac ? vec2(0.0) : vec2(uTemps * 0.8, -uTemps * 0.8));
        float v = sin(p.x * 1.1 + uTemps * 0.9 + sin(p.y * 0.8)) * 0.5 + sin(p.y * 1.5 - uTemps * 0.7 + sin(p.x * 0.6 + uTemps * 0.3)) * 0.5;
        vec3 clair = vec3(0.45, 0.76, 0.72), profond = vec3(0.12, 0.42, 0.52);
        vec3 c = mix(clair, profond, smoothstep(0.0, 1.5, profondeur));
        c += smoothstep(0.78, 0.98, v * 0.5 + 0.5) * 0.08;
        float vague = 0.05 * sin(x * 2.6 + z * 1.8 + uTemps * 2.0);
        float ecume = 1.0 - smoothstep(0.04, 0.15 + vague, profondeur);
        float ecume2 = smoothstep(0.24, 0.29, profondeur + vague) * (1.0 - smoothstep(0.29, 0.34, profondeur + vague)) * 0.4;
        c = mix(c, vec3(0.9, 0.94, 0.9), max(ecume, ecume2) * 0.85);
        gl_FragColor = vec4(c, 0.95);
        #include <colorspace_fragment>
      }`,
  });
}

function panache(n: number, { couleur = 0xffffff, hauteur = 10, taille = 2.2, vitesse = 0.12, vent = 3, opacite = 0.6 } = {}) {
  const g = new THREE.BufferGeometry();
  const phase = new Float32Array(n), decalage = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { phase[i] = i / n; decalage[i * 2] = Math.random() - 0.5; decalage[i * 2 + 1] = Math.random() - 0.5; }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  g.setAttribute('aDecalage', new THREE.BufferAttribute(decalage, 2));
  return new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTemps: { value: 0 }, uHauteur: { value: hauteur }, uTaille: { value: taille }, uVitesse: { value: vitesse }, uVent: { value: vent },
      uPixelsParUnite: { value: 10 }, uCouleur: { value: new THREE.Color(couleur) }, uOpacite: { value: opacite } },
    vertexShader: /* glsl */ `
      attribute float aPhase; attribute vec2 aDecalage; uniform float uTemps, uHauteur, uTaille, uVitesse, uVent, uPixelsParUnite; varying float vT;
      void main() {
        float t = fract(aPhase + uTemps * uVitesse); vT = t;
        vec3 p = position; p.y += t * uHauteur; p.xz += aDecalage * (0.5 + t * 3.0) + vec2(t * t * uVent, -t * t * uVent * 0.4);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uTaille * (0.5 + t * 1.8) * uPixelsParUnite;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCouleur; uniform float uOpacite; varying float vT;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(uCouleur, smoothstep(0.5, 0.1, r) * smoothstep(0.0, 0.12, vT) * (1.0 - vT) * uOpacite);
        #include <colorspace_fragment>
      }`,
  }));
}

/** Le vent dans un matériau standard : le haut du modèle se balance (herbe, feuillages). */
function auVent(m: THREE.Material, temps: { value: number }, force: number, parInstance: boolean) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uTemps = temps;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTemps;').replace('#include <begin_vertex>', /* glsl */ `
      #include <begin_vertex>
      {
        vec3 base = ${parInstance ? '(modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz' : '(modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz'};
        float h = max(position.y, 0.0);
        float rafale = sin(uTemps * 1.5 + base.x * 0.3 + base.z * 0.2) * 0.6 + sin(uTemps * 2.8 + base.x * 0.8) * 0.25;
        transformed.x += rafale * ${force.toFixed(4)} * h * h;
        transformed.z += rafale * ${(force * 0.5).toFixed(4)} * h * h;
      }`);
  };
  m.customProgramCacheKey = () => `vent-${force}-${parInstance}`;
}

/**
 * La qualité de l'image, choisie au démarrage :
 * - « haute » : ordinateur correct (souris, au moins 6 cœurs) : lueur (bloom), ombres fines, arbres en 3D ;
 * - « basse » : téléphone, tablette, petit PC : pas de lueur, ombres du sol peintes une fois, arbres-images au zoom
 *   normal, matériaux mats, 30 images par seconde au repos.
 * `?qualite=basse` ou `?qualite=haute` dans l'adresse force l'une ou l'autre (pour tester, ou pour une salle de classe).
 * Dans les deux cas, la résolution baisse toute seule si l'appareil n'arrive pas à suivre (voir `ajusterResolution`).
 */
export type Qualite = 'haute' | 'basse';
export function qualiteAuto(): Qualite {
  const forcee = new URLSearchParams(location.search).get('qualite');
  if (forcee === 'haute' || forcee === 'basse') return forcee;
  const tactile = matchMedia('(pointer: coarse)').matches;
  const coeurs = navigator.hardwareConcurrency || 4;
  const memoire = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  return tactile || coeurs < 6 || memoire < 6 ? 'basse' : 'haute';
}

/**
 * Côté d'un carré de forêt ou de prairie : ce qui est hors de l'écran n'est pas dessiné. Sur téléphone, presque toute
 * la carte est à l'écran : des carrés deux fois plus grands, c'est quatre fois moins d'appels de dessin (chacun coûte
 * cher au processeur dans Safari) pour presque rien de plus à dessiner.
 */
const CARRE = { haute: 24, basse: 48 } as const;

/**
 * Niveaux de détail des plantes, selon les pixels d'écran par mètre de carte (un arbre fait environ 4 m). La vue est
 * orthographique : tous les arbres ont la même taille à l'écran, c'est donc le zoom qui décide, pour toute la carte.
 * - « image » (moins de 9, qualité basse) : chaque arbre est une image de 2 triangles (voir `photographierArbre`).
 *   Téléphone au zoom normal : environ 5.
 * - « leger » (de 9 à 16) : version légère (bun run jeu:modeles), environ 3 fois moins de triangles pour les arbres,
 *   2 fois moins pour l'herbe et les fleurs (chaque brin garde sa forme). Téléphone zoomé : jusqu'à 13.
 * - « proche » (16 et plus) : la version complète. Ordinateur : environ 18.
 * Un pixel de marge autour de chaque limite, pour ne pas basculer sans cesse en zoomant autour.
 */
const AVEC_VERSION_LEGERE = /CommonTree|Pine|Grass|Clover|Fern|Flower/;
const ARBRE = /CommonTree|Pine/;
type Niveau = 'image' | 'leger' | 'proche';
const LIMITES = { leger: 9, proche: 16 };
const niveauPour = (pixelsParMetre: number, actuel: Niveau, images: boolean): Niveau => {
  const rang = { image: 0, leger: 1, proche: 2 }[actuel];
  if (pixelsParMetre >= LIMITES.proche + (rang >= 2 ? -1 : 1)) return 'proche';
  if (!images || pixelsParMetre >= LIMITES.leger + (rang >= 1 ? -1 : 1)) return 'leger';
  return 'image';
};

/**
 * Les calques (layers) de Three.js : la caméra ne dessine que les objets de ses calques.
 * - ARBRES_3D : les arbres en 3D, cachés quand les arbres-images les remplacent. Ils restent dessinés dans la carte
 *   d'ombres (voir `dessiner`) : les ombres sont toujours celles des vrais arbres.
 * - ARBRES_IMAGES : les arbres-images.
 * - SOL_OMBRES : la copie du sol qui sert à peindre ses ombres (voir `peindreOmbresDuSol`).
 */
const CALQUE = { ARBRES_3D: 4, ARBRES_IMAGES: 5, SOL_OMBRES: 2 } as const;

/** Arbres-images : un arbre est photographié sous 8 angles ; chaque arbre de la carte est tourné d'un de ces angles. */
const ANGLES = 8;
const PAS_ANGLE = (2 * Math.PI) / ANGLES;
/** La hauteur d'une photo d'arbre, en pixels (un arbre en fait au plus une centaine à l'écran avant la 3D). */
const PHOTO_PX = 192;
/** Combien un arbre-image fonce quand son pied est à l'ombre (réglé en comparant des captures avec la forêt en 3D). */
const OMBRE_ENTRE_ARBRES = 0.4;
/** La direction dans laquelle regarde la caméra (voir `placerCamera`). */
const VERS_LA_CARTE = new THREE.Vector3(-180, -157.5, -180).normalize();

/**
 * Ombres du sol peintes une fois (qualité basse) : la zone de la carte peinte (un carré de 2 × 100 m autour du centre,
 * là où la carte d'ombres du soleil en donne) et la taille de l'image (2048 px : 10 cm par pixel).
 */
const OMBRES_SOL = { demi: 100, px: 2048 };
/** Le code de shader qui lit l'ombre peinte sous un point du sol (`vSol` : x et z du point). */
const LIRE_OMBRE_SOL = /* glsl */ `
  float ombreSol(vec2 sol) {
    vec2 uv = vec2(sol.x, -sol.y) / ${(2 * OMBRES_SOL.demi).toFixed(1)} + 0.5;
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 0.0;
    return texture2D(uOmbresSol, uv).a;
  }`;

const mat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, ...extra });
/**
 * Qualité basse : les matériaux « réalistes » (MeshStandardMaterial, reflets calculés pour chaque pixel) deviennent
 * des matériaux mats (MeshLambertMaterial), bien moins coûteux pour la puce graphique d'un téléphone. Tout est déjà
 * mat dans Flopsy (rugosité 0,9 à 1) : l'image change à peine (les vitres perdent leur petit reflet).
 * Les autres matériaux (eau, flux, fumée, LED) sont rendus tels quels.
 */
function enLambert(m: THREE.Material): THREE.Material {
  if (!(m instanceof THREE.MeshStandardMaterial)) return m;
  const l = new THREE.MeshLambertMaterial();
  THREE.Material.prototype.copy.call(l, m);
  l.color.copy(m.color); l.map = m.map; l.vertexColors = m.vertexColors; l.flatShading = m.flatShading;
  l.emissive.copy(m.emissive); l.emissiveMap = m.emissiveMap; l.emissiveIntensity = m.emissiveIntensity;
  l.alphaMap = m.alphaMap; l.aoMap = m.aoMap; l.aoMapIntensity = m.aoMapIntensity;
  // Le vent (auVent) modifie le shader : on garde sa modification.
  l.onBeforeCompile = m.onBeforeCompile; l.customProgramCacheKey = m.customProgramCacheKey;
  return l;
}

/** La lumière de la carte : le ciel et le soleil (qui ne bouge pas). Les photos d'arbres sont prises sous la même. */
function lumieres(): [THREE.HemisphereLight, THREE.DirectionalLight] {
  const soleil = new THREE.DirectionalLight(0xffe9cf, 2.0);
  soleil.position.set(-30, 50, 14);
  return [new THREE.HemisphereLight(0xf3efe2, 0x5f7046, 1.4), soleil];
}

/**
 * Photographie un arbre pour en faire un arbre-image (voir `planterImages`) : une bande de 8 photos (une par angle),
 * prises dans la direction de la caméra de la carte, sous sa lumière, avec les ombres de l'arbre sur lui-même.
 * Renvoie la texture (dans la carte graphique, rien ne repasse par le processeur) et le rectangle où la poser, dans
 * les mesures du modèle (le pied de l'arbre en 0, 0, 0).
 *
 * Le rectangle est avancé vers la caméra d'un peu plus que le rayon de l'arbre : sinon le sol devant le pied, plus
 * proche de la caméra que le rectangle, en cacherait le bas.
 */
function photographierArbre(renderer: THREE.WebGLRenderer, modele: THREE.Group, materiau: (m: THREE.Material) => THREE.Material) {
  // Les directions de l'écran : droite et haut de la caméra de la carte.
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
  camera.position.copy(VERS_LA_CARTE).multiplyScalar(-100);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const droite = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), haut = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  // L'arbre tient dans un cylindre (rayon autour du tronc, du bas au haut) : quel que soit l'angle, il tient dans ce
  // cadre.
  modele.updateMatrixWorld(true);
  let rayon = 0, bas = Infinity, sommet = -Infinity;
  const v = new THREE.Vector3();
  modele.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.attributes.position!;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      rayon = Math.max(rayon, Math.hypot(v.x, v.z)); bas = Math.min(bas, v.y); sommet = Math.max(sommet, v.y);
    }
  });
  const penteHaut = Math.hypot(haut.x, haut.z);
  const cadre = { gauche: -rayon, droite: rayon, bas: bas * haut.y - rayon * penteHaut, haut: sommet * haut.y + rayon * penteHaut };
  Object.assign(camera, { left: cadre.gauche, right: cadre.droite, bottom: cadre.bas, top: cadre.haut });
  camera.updateProjectionMatrix();

  const hauteurPx = PHOTO_PX, largeurPx = Math.ceil((PHOTO_PX * (cadre.droite - cadre.gauche)) / (cadre.haut - cadre.bas));
  const cible = new THREE.WebGLRenderTarget(largeurPx * ANGLES, hauteurPx, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });

  const studio = new THREE.Scene();
  const [ciel, soleil] = lumieres();
  soleil.castShadow = true;
  soleil.shadow.mapSize.setScalar(512);
  const portee = rayon + sommet;
  Object.assign(soleil.shadow.camera, { left: -portee, right: portee, top: portee, bottom: -portee, near: 0.1, far: 400 });
  soleil.position.setLength(200);
  soleil.shadow.bias = -0.0004;
  soleil.shadow.normalBias = 0.02;
  const copie = modele.clone();
  copie.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = materiau(mesh.material as THREE.Material);
    mesh.castShadow = true; mesh.receiveShadow = true;
  });
  studio.add(ciel, soleil, soleil.target, copie);

  // Le fond transparent a la couleur d'un feuillage à l'ombre : en réduisant la photo (de loin), les bords de l'arbre
  // se mélangent à elle. Plus claire, elle dessinait un liseré clair autour de chaque arbre.
  const fond = renderer.getClearColor(new THREE.Color()), fondAlpha = renderer.getClearAlpha();
  renderer.setClearColor(0x1c2a12, 0);
  cible.scissorTest = true;
  for (let a = 0; a < ANGLES; a++) {
    copie.rotation.y = a * PAS_ANGLE;
    cible.viewport.set(a * largeurPx, 0, largeurPx, hauteurPx);
    cible.scissor.copy(cible.viewport);
    renderer.shadowMap.needsUpdate = true;
    renderer.setRenderTarget(cible);
    renderer.render(studio, camera);
  }
  renderer.setRenderTarget(null);
  renderer.setClearColor(fond, fondAlpha);
  soleil.shadow.dispose();

  // Le rectangle : les coins du cadre, avancés vers la caméra.
  const avance = VERS_LA_CARTE.clone().multiplyScalar(-(rayon * 1.1));
  const coin = (x: number, y: number) => droite.clone().multiplyScalar(x).addScaledVector(haut, y).add(avance);
  const coins = [coin(cadre.gauche, cadre.bas), coin(cadre.droite, cadre.bas), coin(cadre.droite, cadre.haut), coin(cadre.gauche, cadre.haut)];
  const geometrie = new THREE.BufferGeometry();
  geometrie.setAttribute('position', new THREE.Float32BufferAttribute(coins.flatMap((c) => c.toArray()), 3));
  geometrie.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  geometrie.setIndex([0, 1, 2, 0, 2, 3]);
  return { texture: cible.texture, geometrie };
}

/** Un tirage au sort qui donne toujours la même suite (la carte est la même à chaque partie). */
const hasard = (graine: number) => () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
const alea = hasard(7);

/** Un oiseau : un corps et deux ailes qui battent. */
function oiseau() {
  const g = new THREE.Group();
  const m = mat(0x3d3a36);
  const corps = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.7, 5), m);
  corps.rotation.x = Math.PI / 2;
  g.add(corps);
  for (const cote of [-1, 1]) {
    const pivot = new THREE.Group();
    const aile = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.03, 0.28), m);
    aile.position.x = cote * 0.38;
    pivot.add(aile);
    pivot.userData.cote = cote;
    g.add(pivot);
  }
  // Pas d'ombre : les ombres sont figées (voir ombresAJour), et les oiseaux volent haut.
  return g;
}

/** Les couleurs des animaux de la ferme (les fichiers FBX ne les donnent pas bien : on les remet, par nom de matériau). */
const COULEURS_ANIMAUX: Record<string, number> = { White: 0xf1ede4, Black: 0x2a2522, Pink: 0xe2a39b, 'Material.003': 0x7a4a2b, 'Material.006': 0x1e1a18 };
const materiauAnimaux = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });

/**
 * Un animal FBX est découpé en dizaines de morceaux, un par matériau : autant d'appels de dessin (une cinquantaine
 * par bête, plus de 600 pour la ferme). On met plutôt la couleur de chaque morceau sur ses sommets, et un seul
 * matériau pour tout l'animal : un seul appel de dessin. À faire sur le modèle, avant de le copier (les copies
 * partagent sa géométrie).
 */
function unSeulMateriau(mesh: THREE.Mesh) {
  const g = mesh.geometry, materiaux = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const n = g.attributes.position!.count, couleurs = new Float32Array(n * 3), c = new THREE.Color();
  const groupes = g.groups.length ? g.groups : [{ start: 0, count: g.index?.count ?? n, materialIndex: 0 }];
  for (const { start, count, materialIndex } of groupes) {
    c.set(COULEURS_ANIMAUX[materiaux[materialIndex ?? 0]?.name ?? ''] ?? 0xd8d0c0);
    for (let i = start; i < start + count; i++) {
      const s = g.index ? g.index.getX(i) : i;
      couleurs[s * 3] = c.r; couleurs[s * 3 + 1] = c.g; couleurs[s * 3 + 2] = c.b;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(couleurs, 3));
  g.clearGroups();
  mesh.material = materiauAnimaux;
}

// — La scène ———————————————————————————————————————————————————————————————————————
/** Les directions du sol qui vont vers la droite et vers le bas de l'écran (caméra isométrique). */
const DROITE_ECRAN = new THREE.Vector3(1, 0, -1).normalize();
const BAS_ECRAN = new THREE.Vector3(1, 0, 1).normalize();

export class Paysage {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer | null;
  private readonly bloom: UnrealBloomPass | null;
  readonly qualite: Qualite = qualiteAuto();
  /** Résolution : de `resolutionMin` à `resolutionMax` (le ratio de pixels de l'écran, plafonné). */
  private resolution: number;
  private readonly resolutionMax: number;
  private readonly resolutionMin: number;
  private readonly mesureImages = { n: 0, duree: 0, bonnes: 0, depuis: Infinity,
    /** La dernière baisse : la résolution et la vitesse d'avant, pour vérifier qu'elle a servi. */
    baisse: null as { r: number; ips: number } | null,
    /** Une baisse n'a rien changé : ce ne sont pas les pixels qui freinent, on ne baisse plus. */
    inutile: false };
  private readonly scene = new THREE.Scene();
  private readonly soleil: THREE.DirectionalLight;
  /** Qualité basse : les ombres du sol peintes dans une image (voir `peindreOmbresDuSol`). */
  private readonly ombresSol: { cible: THREE.WebGLRenderTarget; camera: THREE.OrthographicCamera; aPeindre: boolean; derniere: number } | null;
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1000);
  private readonly cible = new THREE.Vector3(5.3, 0, -5.3);
  private zoom = 1;
  /** Les modèles de la nature sont compressés (meshopt) par `bun run jeu:modeles`. */
  private readonly gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private readonly fbx = new FBXLoader();
  private readonly cache = new Map<string, Promise<THREE.Group>>();
  /** Les plantes et leurs deux versions en 3D : voir `choisirDetail`. */
  private readonly niveaux: { im: THREE.InstancedMesh; versions: Record<'leger' | 'proche', THREE.BufferGeometry> }[] = [];
  private niveau: Niveau = 'proche';
  /** Qualité basse : les arbres deviennent des images au zoom normal. */
  private readonly avecImages: boolean;
  private readonly horloge = new THREE.Clock();
  /**
   * Qualité basse, carte au repos : 30 images par seconde au lieu de 60. Le vent, les LED et les animaux restent
   * fluides, et le téléphone travaille deux fois moins : il chauffe moins, donc il ne se met pas à ralentir de
   * lui-même au bout de quelques secondes (c'est ce qui rendait le glissement saccadé). Pendant un geste et pendant
   * 1,5 seconde après, toutes les images sont dessinées.
   */
  private derniereImage = 0;
  private dernierGeste = 0;
  private auRepos(maintenant: number) { return this.qualite === 'basse' && maintenant - this.dernierGeste > 1500; }
  private readonly temps = { value: 0 };
  private readonly animes: THREE.ShaderMaterial[] = [];
  private readonly panaches: THREE.Points[] = [];
  private readonly cliquables: THREE.Object3D[] = [];
  private readonly rayon = new THREE.Raycaster();
  private eau!: THREE.ShaderMaterial;
  private planEau!: THREE.Mesh;
  private niveauLac = -0.2;
  private readonly flux: { m: THREE.ShaderMaterial; facteur: number }[] = [];
  private readonly eauTuyaux: THREE.ShaderMaterial[] = [];
  private fumee?: THREE.Points;
  private vapeur?: THREE.Points;
  private leds!: THREE.InstancedMesh;
  private readonly ledsEtat: { couleur: THREE.Color; palier: 'petit' | 'moyen' | 'grand' }[] = [];
  private readonly ventilos: THREE.Object3D[] = [];
  private readonly halo: THREE.Mesh;
  private haloDepuis = -10;
  private readonly melangeurs: THREE.AnimationMixer[] = [];
  private readonly betes: { o: THREE.Object3D; enclos: (typeof ENCLOS)[number]; marcheuse: boolean; vers: THREE.Vector3 | null; attente: number; marche?: THREE.AnimationAction; repos?: THREE.AnimationAction }[] = [];
  private vol: { groupe: THREE.Group; depart: THREE.Vector3; direction: THREE.Vector3; debut: number } | null = null;
  private prochainVol = 8;
  readonly ancres: Ancre[] = [];
  etat: EtatScene = { charge: 0.3, eau: 1, co2ParKwh: 41, parPalier: { petit: 0, moyen: 0, grand: 1 } };

  private readonly positions: Record<Cible, [THREE.Vector3, number]> = {
'racks-petit': [new THREE.Vector3(DC.x - 10.3, 0.5, DC.z - 2.6), 3.6], 'racks-moyen': [new THREE.Vector3(DC.x - 5, 0.5, DC.z - 2.6), 3.6], 'racks-grand': [new THREE.Vector3(DC.x + 0.3, 0.5, DC.z - 2.6), 3.6],    tour: [new THREE.Vector3(TOUR.x, 0.1, TOUR.z), 4.5], centrale: [new THREE.Vector3(CENTRALE.x, 0.1, CENTRALE.z), 9], reservoir: [new THREE.Vector3(LAC.x, 0.1, LAC.z), 10],    dechets: [new THREE.Vector3(RECYCLAGE.x, 0.1, RECYCLAGE.z), 5], fibre: [new THREE.Vector3(-9.5, 0.1, 13), 4], ville: [new THREE.Vector3(-28, 0.1, 21), 13],
  };

  constructor(private readonly canvas: HTMLCanvasElement) {
    const haute = this.qualite === 'haute';
    this.avecImages = !haute;
    if (haute) this.ombresSol = null;
    else {
      const { demi, px } = OMBRES_SOL;
      const camera = new THREE.OrthographicCamera(-demi, demi, demi, -demi, 1, 400);
      // Vue de dessus : la droite de l'image est +x, le haut est -z (voir LIRE_OMBRE_SOL).
      camera.position.set(0, 200, 0);
      camera.up.set(0, 0, -1);
      camera.lookAt(0, 0, 0);
      camera.layers.set(CALQUE.SOL_OMBRES);
      this.ombresSol = { cible: new THREE.WebGLRenderTarget(px, px), camera, aPeindre: false, derniere: -Infinity };
    }
    this.camera.layers.enable(CALQUE.ARBRES_3D);
    // Anticrénelage (bords lisses) partout : sans lui, un téléphone dessiné à 1 ou 1,5 pixel par point montre des
    // escaliers sur chaque arbre. Les puces de téléphone le font presque gratuitement.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    // Au plus 2 pixels par point (au-delà, l'œil ne voit plus la différence), au moins 1 sur un écran fin de
    // téléphone (en dessous, l'image devient floue et pixelisée).
    this.resolutionMax = Math.min(window.devicePixelRatio, 2);
    this.resolutionMin = window.devicePixelRatio >= 2 ? 1 : 0.75;
    this.resolution = this.resolutionMax;
    this.renderer.setPixelRatio(this.resolution);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = haute ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    // Le soleil ne bouge pas : les ombres sont calculées une fois, puis à chaque nouvel objet posé (ombresAJour),
    // au lieu de redessiner toute la forêt dans la carte d'ombres à chaque image. Les animaux, qui bougent,
    // ont une petite ombre ronde sous eux.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.scene.background = new THREE.Color(0x9fb48a);

    const [ciel, soleil] = lumieres();
    this.scene.add(ciel);
    this.soleil = soleil;
    soleil.castShadow = true;
    soleil.shadow.mapSize.setScalar(haute ? 4096 : 2048);
    Object.assign(soleil.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 1, far: 200 });
    soleil.shadow.bias = -0.0004;
    soleil.shadow.normalBias = 0.05;
    // Le peintre des ombres du sol a besoin du soleil.
    soleil.layers.enable(CALQUE.SOL_OMBRES);
    this.scene.add(soleil, soleil.target);

    // La lueur des LED et des flux (bloom) : seulement en qualité haute (elle redessine l'image plusieurs fois).
    if (haute) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.45, 0.4, 1.1);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    } else {
      this.composer = null;
      this.bloom = null;
    }

    this.halo = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 64), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    this.halo.rotation.x = -Math.PI / 2;
    this.halo.renderOrder = 5;
    this.scene.add(this.halo);

    this.construireTerrain();
    this.construireRoutes();
    this.construireDatacenter();
    this.construireFlux();
    this.construireFerme();
    this.construireChamps();
    this.fusionnerLesPiecesFixes();
    this.alleger(this.scene);
    const debut = performance.now();
    // Les bâtiments et la nature se chargent en même temps (avant : la nature attendait la dernière maison).
    void Promise.all([this.construireBatiments(), this.construireNature()]).then(() => {
      this.alleger(this.scene);
      // La résolution ne s'ajuste qu'une fois tout chargé : les premières images (chargement, compilation des
      // shaders) sont lentes partout et la feraient baisser pour rien.
      this.mesureImages.depuis = this.horloge.elapsedTime + 1;
      if (import.meta.env.DEV) Object.assign(window, { __decorMs: performance.now() - debut });
    });
    void this.construireAnimaux().then(() => this.alleger(this.scene));
    // En développement seulement : de quoi mesurer la scène depuis la console ou un script (renderer.info…).
    if (import.meta.env.DEV) Object.assign(window, { __flopsy: { renderer: this.renderer, scene: this.scene, qualite: this.qualite, paysage: this } });

    this.brancherCamera();
    // Redessiner tout de suite après un changement de taille (barre d'adresse du téléphone qui se replie…) :
    // agrandir le canvas l'efface, et le navigateur montrerait une image vide (un flash clair) jusqu'à la suivante.
    new ResizeObserver(() => { this.redimensionner(); this.dessiner(); }).observe(canvas);
    this.redimensionner();
    this.renderer.setAnimationLoop(() => this.animer());
  }

  projeter(p: THREE.Vector3) {
    const v = p.clone().project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.canvas.clientWidth, y: (-v.y * 0.5 + 0.5) * this.canvas.clientHeight, visible: Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 };
  }

  /** Vrai si ce point de l'eau est bien dans le lac (et pas sur l'herbe, où le plan d'eau est invisible). */
  private dansLeLac(p: THREE.Vector3) { return cuvette(p.x, p.z) < lit(p.x, p.z) && this.niveauLac - cuvette(p.x, p.z) > 0; }

  /**
   * L'élément du décor sous ce point de l'écran. Avec `marge` (en pixels, pour le doigt), on cherche aussi
   * sur deux cercles autour du point : le plus proche du centre gagne.
   */
  elementSous(x: number, y: number, marge = 0): string | null {
    const ici = this.elementJusteSous(x, y);
    if (ici || !marge) return ici;
    for (const rayon of [marge / 2, marge]) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const trouve = this.elementJusteSous(x + Math.cos(a) * rayon, y + Math.sin(a) * rayon);
        if (trouve) return trouve;
      }
    }
    return null;
  }

  private elementJusteSous(x: number, y: number): string | null {
    const r = this.canvas.getBoundingClientRect();
    this.rayon.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.camera);
    for (const t of this.rayon.intersectObjects(this.cliquables, true)) {
      // Le plan d'eau couvre toute la carte (le shader le découpe) : on ne garde que les clics sur le lac.
      if (t.object === this.planEau && !this.dansLeLac(t.point)) continue;
      let o: THREE.Object3D | null = t.object;
      while (o && !o.userData.info) o = o.parent;
      if (o) return o.userData.info as string;
    }
    return null;
  }

  surligner(c: Cible) {
    const [p, rayon] = this.positions[c];
    this.halo.position.set(p.x, Math.max(0, hauteur(p.x, p.z)) + 0.2, p.z);
    this.halo.scale.setScalar(rayon);
    this.haloDepuis = this.horloge.getElapsedTime();
  }

  private cliquable(o: THREE.Object3D, info: string) { o.userData.info = info; this.cliquables.push(o); return o; }

  // Vue orthographique : reculer la caméra ne change pas l'image. Elle est loin (300 unités) pour que le bas d'un écran
  // de téléphone, très haut en mode portrait, ne parte pas sous le sol (il était coupé et laissait une bande vide).
  private placerCamera() { this.camera.position.copy(this.cible).add(new THREE.Vector3(180, 157.5, 180)); this.camera.lookAt(this.cible); }

  /**
   * Le type du dernier pointeur posé sur la carte (« mouse », « touch », « pen »). Safari envoie parfois le clic
   * sans pointerType : main.ts lit donc celui-ci pour donner une marge au doigt.
   */
  dernierPointeur = '';

  private zoomer(facteur: number) {
    const z = Math.min(2.6, Math.max(0.85, this.zoom * facteur));
    if (z !== this.zoom) { this.zoom = z; this.redimensionner(); }
  }

  /**
   * Souris : glisser pour se déplacer, molette pour zoomer.
   * Doigt : glisser à un doigt, pincer à deux doigts (`touch-action: none` dans le CSS, sinon le navigateur
   * fait défiler ou zoomer la page et coupe le geste).
   * Un geste qui a bougé n'est pas un clic : le clic qui suit est annulé.
   */
  private brancherCamera() {
    this.placerCamera();
    // Molette : un cran (deltaY ≈ 100) ≈ ±10 % ; les petits pas du pavé tactile zooment en douceur.
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.deltaY) this.zoomer(Math.exp(-Math.max(-100, Math.min(100, e.deltaY)) * 0.001));
    }, { passive: false });
    const doigts = new Map<number, { x: number; y: number }>();
    let parcouru = 0, ecart = 0, annulerClic = false;
    const distance = () => { const [a, b] = [...doigts.values()]; return Math.hypot(a!.x - b!.x, a!.y - b!.y); };
    for (const type of ['pointerdown', 'pointermove', 'wheel'] as const) this.canvas.addEventListener(type, () => { this.dernierGeste = performance.now(); }, { passive: true });
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this.dernierPointeur = e.pointerType;
      if (doigts.size >= 2) return; // au-delà de deux doigts, on ignore
      doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      // Garder le geste même si le doigt sort de la carte (sans effet si le navigateur refuse).
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
      if (doigts.size === 1) { parcouru = 0; annulerClic = false; }
      if (doigts.size === 2) { ecart = distance(); annulerClic = true; }
    });
    const lacher = (e: PointerEvent) => {
      if (!doigts.delete(e.pointerId)) return;
      // Un doigt (ou le bouton) relevé après un vrai déplacement : le clic qui suit n'ouvre rien.
      if (parcouru > (e.pointerType === 'mouse' ? 4 : 10)) annulerClic = true;
      if (doigts.size === 0) this.canvas.style.cursor = 'grab';
    };
    this.canvas.addEventListener('pointerup', lacher);
    this.canvas.addEventListener('pointercancel', lacher);
    // Un relâchement perdu (hors de la fenêtre…) laisserait un « doigt fantôme » : la capture perdue le retire.
    this.canvas.addEventListener('lostpointercapture', lacher);
    this.canvas.addEventListener('pointermove', (e) => {
      const avant = doigts.get(e.pointerId);
      if (!avant) {
        if (e.pointerType === 'mouse') this.survolerPlusTard(e.clientX, e.clientY);
        return;
      }
      const dx = e.clientX - avant.x, dy = e.clientY - avant.y;
      doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (doigts.size === 2) {
        const d = distance();
        if (ecart > 0) this.zoomer(d / ecart);
        ecart = d;
        // Les deux doigts déplacent aussi la carte, de la moitié chacun.
        this.deplacer(dx / 2, dy / 2);
        return;
      }
      parcouru += Math.abs(dx) + Math.abs(dy);
      this.deplacer(dx, dy);
      this.canvas.style.cursor = 'grabbing';
    });
    this.canvas.addEventListener('click', (e) => { if (annulerClic) { e.stopImmediatePropagation(); annulerClic = false; } }, true);
  }

  /** Fait glisser la carte de (dx, dy) pixels. 1,9 : en vue isométrique, l'écran écrase la profondeur du sol. */
  private deplacer(dx: number, dy: number) {
    if (!dx && !dy) return;
    const unite = (this.camera.right - this.camera.left) / this.canvas.clientWidth;
    this.cible.addScaledVector(DROITE_ECRAN, -dx * unite).addScaledVector(BAS_ECRAN, -dy * unite * 1.9);
    this.cible.x = Math.max(-25, Math.min(45, this.cible.x)); this.cible.z = Math.max(-25, Math.min(32, this.cible.z));
    this.placerCamera();
  }

  /** Le curseur « main » au survol : un seul lancer de rayon par image, pas un par mouvement de souris. */
  private survolEnAttente: { x: number; y: number } | null = null;
  private survolerPlusTard(x: number, y: number) {
    if (!this.survolEnAttente) requestAnimationFrame(() => {
      const s = this.survolEnAttente!;
      this.survolEnAttente = null;
      this.canvas.style.cursor = this.elementSous(s.x, s.y) ? 'pointer' : 'grab';
    });
    this.survolEnAttente = { x, y };
  }

  private redimensionner() {
    const l = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!l || !h) return;
    this.renderer.setSize(l, h, false);
    this.composer?.setPixelRatio(this.resolution);
    this.composer?.setSize(l, h);
    this.bloom?.resolution.set(l / 2, h / 2);
    const ratio = l / h;
    const demi = Math.max(40, 24 * ratio) / this.zoom;
    Object.assign(this.camera, { left: -demi, right: demi, top: demi / ratio, bottom: -demi / ratio });
    this.camera.updateProjectionMatrix();
    const pixelsParUnite = (h * this.renderer.getPixelRatio()) / (this.camera.top - this.camera.bottom);
    for (const p of this.panaches) (p.material as THREE.ShaderMaterial).uniforms.uPixelsParUnite!.value = pixelsParUnite;
    this.choisirDetail(h / (this.camera.top - this.camera.bottom));
  }

  /**
   * Niveau de détail (LOD) des plantes selon le zoom : la vue est orthographique, tous les arbres ont la même taille à
   * l'écran ; c'est donc le zoom (pixels d'écran par mètre) qui décide, pour toute la carte d'un coup.
   * Les ombres ne sont pas recalculées : elles sont figées et se voient pareil avec l'une ou l'autre version.
   */
  private choisirDetail(pixelsParMetre: number) {
    const niveau = niveauPour(pixelsParMetre, this.niveau, this.avecImages);
    if (niveau === this.niveau) return;
    this.niveau = niveau;
    for (const n of this.niveaux) n.im.geometry = n.versions[niveau === 'image' ? 'leger' : niveau];
    this.camera.layers.set(0);
    this.camera.layers.enable(niveau === 'image' ? CALQUE.ARBRES_IMAGES : CALQUE.ARBRES_3D);
  }

  // — Terrain et routes ———————————————————————————————————————————————————————————————

  private construireTerrain() {
    // Qualité basse : un sommet tous les 1,7 m au lieu de 0,85 m (80 000 triangles au lieu de 320 000), invisible à
    // l'échelle d'un téléphone.
    const taille = 340, n = this.qualite === 'haute' ? 400 : 200;
    const g = new THREE.PlaneGeometry(taille, taille, n, n);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position!, couleurs = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const herbes = [new THREE.Color(0x86ad5f), new THREE.Color(0x9bbd6c), new THREE.Color(0x70984f), new THREE.Color(0xbcc583)];
    const sable = new THREE.Color(0xe2d3a6), vase = new THREE.Color(0x968866), roche = new THREE.Color(0xa3a693), terre = new THREE.Color(0xc0aa83), pre = new THREE.Color(0xb1c278);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), y = hauteur(x, z);
      pos.setY(i, y);
      const t1 = fbm(x * 0.05, z * 0.05), t2 = fbm(x * 0.17 + 5, z * 0.17 - 3);
      c.copy(herbes[0]!).lerp(herbes[1]!, lisse(0.35, 0.7, t1)).lerp(herbes[2]!, lisse(0.55, 0.8, t2) * 0.7).lerp(herbes[3]!, lisse(0.68, 0.85, fbm(x * 0.08 - 9, z * 0.08)) * 0.5);
      if (dansEnclos(x, z)) c.lerp(pre, 0.55);
      const prof = Math.min(lit(x, z), cuvette(x, z));
      if (prof < -0.05) c.lerp(sable, lisse(-0.05, -0.5, prof)).lerp(vase, lisse(-0.9, -2, prof));
      if (dansBati(x, z, 0.8)) c.lerp(terre, 0.3 + 0.2 * t2);
      if (y > 4) c.lerp(roche, lisse(4, 11, y) * 0.55);
      couleurs[i * 3] = c.r; couleurs[i * 3 + 1] = c.g; couleurs[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(couleurs, 3));
    g.computeVertexNormals();
    const peinture = textureSol();
    peinture.repeat.set(taille / 10, taille / 10);
    const sol = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map: peinture, roughness: 1 }));
    sol.receiveShadow = true;
    if (this.ombresSol) {
      // Qualité basse : le sol lit ses ombres dans l'image peinte (voir `peindreOmbresDuSol`) au lieu de les calculer
      // à chaque pixel de chaque image dans la carte d'ombres. C'est lui qui couvre presque tout l'écran.
      const peintes = this.ombresSol.cible.texture;
      sol.material.onBeforeCompile = (sh) => {
        sh.uniforms.uOmbresSol = { value: peintes };
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSol;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvSol = (modelMatrix * vec4(transformed, 1.0)).xz;');
        // La lumière du soleil est multipliée par l'ombre peinte, au lieu de l'ombre calculée.
        const lumieres = THREE.ShaderChunk.lights_fragment_begin.replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]*;/, 'directLight.color *= 1.0 - ombreSol(vSol);');
        if (lumieres === THREE.ShaderChunk.lights_fragment_begin) throw new Error('ombres peintes : code des lumières de Three.js inattendu');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uOmbresSol;\nvarying vec2 vSol;\n${LIRE_OMBRE_SOL}`)
          .replace('#include <lights_fragment_begin>', lumieres);
      };
      sol.material.customProgramCacheKey = () => 'sol-ombres-peintes';
      // La copie du sol qui reçoit les ombres pour les peindre : seule la caméra du peintre la voit.
      const copie = new THREE.Mesh(g, new THREE.ShadowMaterial({ opacity: 1 }));
      copie.receiveShadow = true;
      copie.layers.set(CALQUE.SOL_OMBRES);
      this.scene.add(copie);
    }
    this.scene.add(sol);

    this.eau = materiauEau();
    this.planEau = new THREE.Mesh(new THREE.PlaneGeometry(taille, taille, 1, 1), this.eau);
    this.planEau.rotation.x = -Math.PI / 2;
    this.planEau.position.set(0, 0, 0);
    this.planEau.renderOrder = 1;
    this.cliquable(this.planEau, 'scene.reservoir');
    this.scene.add(this.planEau);
    this.animes.push(this.eau);
    this.ancres.push({ texte: 'Réserve d’eau de la ville', info: 'scene.reservoir', position: new THREE.Vector3(LAC.x, 2, LAC.z) });
  }

  /** Les routes : un ruban posé sur le sol, une ligne blanche au milieu. */
  private construireRoutes() {
    for (const [k, r] of ROUTES.entries()) {
      const courbe = new THREE.CatmullRomCurve3(r.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.3);
      const pts = courbe.getSpacedPoints(Math.max(20, Math.round(courbe.getLength() * 2)));
      const ruban = (largeur: number, y: number, couleur: number) => {
        const p: number[] = [], idx: number[] = [];
        pts.forEach((q, i) => {
          const t = courbe.getTangentAt(i / (pts.length - 1)), nx = -t.z, nz = t.x;
          for (const s of [-1, 1]) p.push(q.x + nx * s * largeur / 2, Math.max(0, hauteur(q.x, q.z)) + y, q.z + nz * s * largeur / 2);
          if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
        });
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        const m = new THREE.Mesh(g, mat(couleur, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
        m.receiveShadow = true;
        this.scene.add(m);
      };
      const chemin = k >= 2; // le chemin de la ferme est en terre battue
      ruban(chemin ? 1.8 : 2.4, 0.06, chemin ? 0xb9a57f : 0x8c877b);
      if (!chemin) ruban(0.12, 0.08, 0xe9e4d2);
    }
  }

  // — Datacenter ———————————————————————————————————————————————————————————————————————

  /**
   * Le campus du datacenter, vu en coupe (murs du fond seulement, comme une maison de poupée) :
   * - la grande salle des serveurs, en 3 zones vitrées (petite, moyenne, grande IA), 4 rangées de baies chacune,
   *   faux plancher, allées froides, chemins de câbles, climatiseurs contre le mur du fond ;
   * - le poste électrique (transformateurs, portique où arrive la ligne à haute tension) ;
   * - le bâtiment technique (onduleurs et batteries) avec ses groupes froids sur le toit (ventilateurs qui tournent) ;
   * - les groupes électrogènes de secours, la cuve de fuel, les réservoirs d'eau, la tour de refroidissement ;
   * - une clôture tout autour.
   */
  private construireDatacenter() {
    const dc = new THREE.Group();
    dc.position.set(DC.x, 0, DC.z);
    const boite = (l: number, h: number, p: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = dc, ombre = true) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(l, h, p), m);
      b.position.set(x, y, z); b.castShadow = ombre; b.receiveShadow = true; parent.add(b);
      return b;
    };
    const cylindre = (r: number, h: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = dc) => {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), m);
      c.position.set(x, y, z); c.castShadow = true; c.receiveShadow = true; parent.add(c);
      return c;
    };
    const beton = mat(0xd4d0c6), gravier = mat(0xa9a397), acier = mat(0x6d737a, { metalness: 0.5, roughness: 0.5 }), blanc = mat(0xe9e5dc), sombre = mat(0x3b4148);

    // Le terrain du campus : une dalle claire, du gravier sous le poste électrique, une clôture tout autour.
    boite(DC.l * 2, 0.2, DC.p * 2, beton, 0, 0.1, 0, dc, false);
    boite(9, 0.06, 5.6, gravier, 9, 0.23, -6.9, dc, false);
    const poteaux: THREE.Matrix4[] = [], q = new THREE.Quaternion();
    const tour = [[-DC.l, -DC.p], [DC.l, -DC.p], [DC.l, DC.p], [-DC.l, DC.p]] as const;
    tour.forEach(([ax, az], i) => {
      const [bx, bz] = tour[(i + 1) % 4]!, n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2.2);
      for (let k = 0; k < n; k++) poteaux.push(new THREE.Matrix4().compose(new THREE.Vector3(DC.x + ax + ((bx - ax) * k) / n, 0.9, DC.z + az + ((bz - az) * k) / n), q, new THREE.Vector3(1, 1, 1)));
      const grillage = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(bx - ax, bz - az), 1.5), new THREE.MeshStandardMaterial({ color: 0x9aa0a4, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
      grillage.position.set((ax + bx) / 2, 0.95, (az + bz) / 2);
      grillage.rotation.y = Math.atan2(bz - az, bx - ax) * -1;
      dc.add(grillage);
    });
    const p = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6), acier, poteaux.length);
    poteaux.forEach((m, i) => p.setMatrixAt(i, m));
    p.castShadow = true;
    this.scene.add(p);

    // — La salle des serveurs : x de -13 à 3, z de -9 à 3 (repère du campus). ——————————————————————
    const salle = new THREE.Group();
    dc.add(salle);
    boite(16.4, 0.4, 12.4, mat(0xc9c5bb), -5, 0.4, -3, salle);
    const plancher = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.05, 11.6), new THREE.MeshStandardMaterial({ map: textureFauxPlancher(15.6, 11.6), roughness: 0.55 }));
    plancher.position.set(-5, 0.63, -3); plancher.receiveShadow = true; salle.add(plancher);
    boite(16.4, 4.4, 0.4, blanc, -5, 2.6, -9.2, salle);
    boite(0.4, 4.4, 12.4, blanc, -13.2, 2.6, -3, salle);
    boite(16.42, 0.4, 0.42, mat(0x2f6f8f), -5, 4.4, -9.2, salle);
    boite(0.42, 0.4, 12.42, mat(0x2f6f8f), -13.2, 4.4, -3, salle);
    for (let i = 0; i < 6; i++) boite(0.22, 0.28, 12, mat(0x50565e, { metalness: 0.4, roughness: 0.5 }), -12 + i * 3, 4.75, -3, salle);
    const couleursPalier = { petit: 0x3fd0c2, moyen: 0x9d86f0, grand: 0xf2a046 } as const;
    const zones: { palier: 'petit' | 'moyen' | 'grand'; x: number }[] = [{ palier: 'petit', x: -10.33 }, { palier: 'moyen', x: -5 }, { palier: 'grand', x: 0.33 }];
    // Les vitres entre les zones, et une bande de couleur au sol (la couleur de l'IA de la zone).
    const vitre = new THREE.MeshStandardMaterial({ color: 0xcfe6ee, transparent: true, opacity: 0.22, roughness: 0.1, depthWrite: false });
    for (const x of [-7.67, -2.33]) { boite(0.06, 3.1, 11.4, vitre, x, 2.2, -3, salle, false); boite(0.12, 0.12, 11.4, acier, x, 3.75, -3, salle); }
    const corps = mat(0x1f232a, { roughness: 0.5, metalness: 0.5 }), porte = mat(0x2c323b, { roughness: 0.35, metalness: 0.6 }), chemin = mat(0xd9b23a, { metalness: 0.3, roughness: 0.6 });
    const rangees = [-6.8, -4, -1.2, 1.6];
    this.leds = new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 0.06, 0.02), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), zones.length * rangees.length * 3 * 24);
    const m4 = new THREE.Matrix4();
    let k = 0;
    for (const zone of zones) {
      boite(5.1, 0.02, 0.5, mat(couleursPalier[zone.palier], { roughness: 0.7 }), zone.x, 0.67, 2.6, salle, false);
      for (const z of rangees) {
        if (z < 1) boite(4.9, 0.02, 1.2, mat(0x8fb3c8, { roughness: 0.6 }), zone.x, 0.665, z + 1.4, salle, false); // l'allée froide, devant la rangée
        boite(4.8, 0.08, 0.4, chemin, zone.x, 3.95, z, salle, false); // le chemin de câbles, au-dessus
        for (const dx of [-1.65, 0, 1.65]) {
          const x = zone.x + dx;
          const baie = boite(1.35, 2.8, 1.1, corps, x, 2.05, z, salle);
          this.cliquable(baie, 'scene.racks');
          boite(1.22, 2.6, 0.04, porte, x, 2.05, z + 0.56, salle, false);
          for (let c = 0; c < 3; c++) for (let l = 0; l < 8; l++) {
            m4.makeTranslation(DC.x + x - 0.36 + c * 0.36, 0.95 + l * 0.29, DC.z + z + 0.59);
            this.leds.setMatrixAt(k, m4);
            const couleur = new THREE.Color(alea() < 0.1 ? 0x7dea9a : couleursPalier[zone.palier]);
            this.ledsEtat.push({ couleur, palier: zone.palier });
            this.leds.setColorAt(k++, couleur);
          }
        }
      }
      // Deux climatiseurs de salle contre le mur du fond.
      for (const dx of [-1.4, 1.4]) { boite(1.7, 2.5, 0.8, mat(0xdfe3e6, { roughness: 0.6 }), zone.x + dx, 1.9, -8.45, salle); boite(1.3, 1.4, 0.03, sombre, zone.x + dx, 2.2, -8.04, salle, false); }
    }
    boite(15.4, 0.1, 0.5, chemin, -5, 4.1, -8.3, salle, false); // le chemin de câbles principal, le long du mur
    this.cliquable(salle, 'scene.racks');

    // — Le poste électrique : 3 transformateurs et le portique où arrive la ligne à haute tension. ——————————
    const poste = new THREE.Group();
    dc.add(poste);
    const cuve = mat(0x7c8a7c, { roughness: 0.6, metalness: 0.3 }), isolant = mat(0xb8653a, { roughness: 0.5 });
    for (const x of [6.5, 9, 11.5]) {
      boite(1.6, 1.7, 1.3, cuve, x, 1.1, -6.2, poste);
      for (let a = 0; a < 5; a++) boite(0.06, 1.3, 1.5, cuve, x - 0.6 + a * 0.3, 1, -6.2, poste, false); // les ailettes
      for (const dx of [-0.45, 0, 0.45]) cylindre(0.08, 0.6, isolant, x + dx, 2.25, -6.4, poste);
    }
    for (const x of [6, 12]) boite(0.25, 5.2, 0.25, acier, x, 2.8, -8.6, poste);
    boite(6.4, 0.25, 0.25, acier, 9, 5.3, -8.6, poste);
    this.cliquable(poste, 'scene.centrale');

    // — Le bâtiment technique (onduleurs, batteries) et ses groupes froids sur le toit. ——————————————————
    const technique = new THREE.Group();
    dc.add(technique);
    boite(8, 3.6, 6, mat(0xe3ded3), 9, 2, 6.5, technique);
    boite(8.02, 0.7, 0.05, mat(0x33495a, { roughness: 0.2, metalness: 0.4 }), 9, 2.4, 9.52, technique, false);
    boite(0.05, 0.7, 6.02, mat(0x33495a, { roughness: 0.2, metalness: 0.4 }), 13.02, 2.4, 6.5, technique, false);
    boite(8.2, 0.3, 6.2, mat(0xbfb9ad), 9, 3.95, 6.5, technique);
    for (const x of [6.6, 9, 11.4]) for (const z of [5, 8]) {
      boite(2, 0.9, 1.9, mat(0xdfe3e6, { roughness: 0.6 }), x, 4.55, z, technique);
      for (const dz of [-0.45, 0.45]) {
        const grille = cylindre(0.38, 0.04, sombre, x, 5.02, z + dz, technique);
        grille.castShadow = false;
        const pales = new THREE.Group();
        for (let a = 0; a < 3; a++) { const pale = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.02, 0.12), mat(0x9aa1a8, { metalness: 0.4 })); pale.rotation.y = (a * Math.PI * 2) / 3; pales.add(pale); }
        pales.position.set(x, 5.06, z + dz);
        technique.add(pales);
        this.ventilos.push(pales);
      }
    }
    this.cliquable(technique, 'scene.tour');

    // — Les secours : 4 groupes électrogènes et leur cuve de fuel, devant la salle. ————————————————————————
    const secours = new THREE.Group();
    dc.add(secours);
    for (const x of [-11.5, -8.6, -5.7, -2.8]) {
      boite(2.3, 1.5, 1.4, mat(0x5d6b5a, { roughness: 0.7 }), x, 0.95, 6.3, secours);
      boite(2.32, 0.12, 1.42, mat(0xd9b23a), x, 1.3, 6.3, secours, false);
      cylindre(0.13, 1.1, sombre, x + 0.7, 2.1, 6, secours);
    }
    const fuel = cylindre(0.75, 4, mat(0xc9c2b2, { roughness: 0.6 }), -7.2, 0.95, 8.6, secours);
    fuel.rotation.z = Math.PI / 2;
    this.cliquable(secours, 'scene.centrale');

    // — L'eau : deux réservoirs près de la tour de refroidissement. ——————————————————————————————————
    const eau = new THREE.Group();
    dc.add(eau);
    for (const [x, z] of [[0.6, 8.4], [2.9, 8.4]] as const) { cylindre(0.95, 2.6, mat(0xd9dde0, { roughness: 0.5, metalness: 0.2 }), x, 1.5, z, eau); cylindre(1, 0.15, sombre, x, 2.85, z, eau); }
    this.cliquable(eau, 'scene.tour');

    this.scene.add(dc, this.leds);
    this.ancres.push({ texte: 'Serveurs : les IA', info: 'scene.racks', position: new THREE.Vector3(DC.x - 5, 6, DC.z - 3) });
  }

  // — Câbles, pylônes et conduite d'eau ——————————————————————————————————————————————————————

  private tube(points: THREE.Vector3[], rayon: number, m: THREE.Material, info?: string, tension = 0.2) {
    const courbe = new THREE.CatmullRomCurve3(points, false, 'catmullrom', tension);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(courbe, Math.max(64, Math.round(courbe.getLength() * 4)), rayon, 8, false), m);
    if (m instanceof THREE.ShaderMaterial && m.uniforms.uLongueur) m.uniforms.uLongueur.value = courbe.getLength();
    mesh.castShadow = true;
    if (info) this.cliquable(mesh, info);
    this.scene.add(mesh);
    return { mesh, courbe };
  }

  /** Un pylône en treillis simplifié : un fût effilé et une traverse, tourné vers le câble. */
  private pylone(x: number, z: number, h: number, angle: number) {
    const g = new THREE.Group();
    const acier = mat(0x6d737a, { metalness: 0.5, roughness: 0.5 });
    const fut = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.55, h, 4, 1, false), acier);
    fut.position.y = h / 2; fut.rotation.y = Math.PI / 4;
    const traverse = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.14, 0.14), acier);
    traverse.position.y = h - 0.4;
    g.add(fut, traverse);
    g.position.set(x, Math.max(0, hauteur(x, z)), z);
    g.rotation.y = angle;
    g.traverse((o) => { o.castShadow = true; });
    this.cliquable(g, 'scene.centrale');
    this.scene.add(g);
    return new THREE.Vector3(x, g.position.y + h - 0.45, z);
  }

  private construireFlux() {
    // Ligne à haute tension : 3 pylônes à travers champs, de la centrale au portique du poste électrique (le câble pend un peu).
    const trace = new THREE.CatmullRomCurve3(LIGNE_HT.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const tetes = [0.02, 0.5, 0.96].map((t) => {
      const p = trace.getPointAt(t), d = trace.getTangentAt(t);
      return this.pylone(p.x, p.z, 6.5, Math.atan2(d.x, d.z) + Math.PI / 2);
    });
    const points: THREE.Vector3[] = [new THREE.Vector3(CENTRALE.x + 3, 5.5, CENTRALE.z + 6)];
    tetes.forEach((t, i) => { points.push(t); const s = tetes[i + 1] ?? new THREE.Vector3(DC.x + 9, 5.2, DC.z - 8.6); points.push(t.clone().lerp(s, 0.5).add(new THREE.Vector3(0, -1, 0))); });
    points.push(new THREE.Vector3(DC.x + 9, 5.2, DC.z - 8.6));
    const elec = materiauFlux(0xf2a03a, { espacement: 4, largeur: 0.28 });
    this.tube(points, 0.09, elec, 'scene.centrale', 0.5);
    // Du poste à la salle des serveurs : un câble posé au sol.
    const elecSalle = materiauFlux(0xf2a03a, { espacement: 2, largeur: 0.3 });
    this.tube([new THREE.Vector3(DC.x + 5.7, 0.35, DC.z - 6.2), new THREE.Vector3(DC.x + 4.5, 0.35, DC.z - 6.6), new THREE.Vector3(DC.x + 3.1, 0.35, DC.z - 6.6)], 0.1, elecSalle, 'scene.centrale');
    for (const m of [elec, elecSalle]) { this.flux.push({ m, facteur: 1 }); this.animes.push(m); }

    // Internet : une fibre le long d'une haie, depuis la ville.
    const net = materiauFlux(0xb49be6, { espacement: 1.4, largeur: 0.2, base: 0.35 });
    this.tube(FIBRE.map(([x, z]) => new THREE.Vector3(x, Math.max(0, hauteur(x, z)) + 0.2, z)), 0.08, net, 'scene.fibre');
    this.flux.push({ m: net, facteur: 0.8 });
    this.animes.push(net);

    // Eau : une conduite de verre du lac à la salle des serveurs, puis de la salle à la tour de refroidissement.
    const verre = new THREE.MeshStandardMaterial({ color: 0xd8eef5, transparent: true, opacity: 0.25, roughness: 0.15, depthWrite: false });
    const parcours = [
      [[-18, 3], [-13.5, 1.5], [-9.5, 0], [DC.x - 13.5, DC.z - 2.4]],
      [[DC.x + 3.4, DC.z - 0.4], [DC.x + 5, DC.z - 0.7], [DC.x + 6.9, DC.z - 1]],
    ];
    for (const trajet of parcours) {
      const pts = trajet.map(([x, z]) => new THREE.Vector3(x!, Math.max(0, hauteur(x!, z!)) + 0.9, z!));
      const eau = materiauEauQuiCoule();
      this.tube(pts, 0.32, eau, 'scene.tour');
      this.tube(pts, 0.46, verre).mesh.castShadow = false;
      this.eauTuyaux.push(eau);
      this.animes.push(eau);
      const c = new THREE.CatmullRomCurve3(pts);
      for (let t = 0.08; t < 1; t += 0.16) { const q = c.getPoint(t); const s = new THREE.Mesh(new THREE.BoxGeometry(0.3, q.y, 0.3), mat(0x8b8a85)); s.position.set(q.x, q.y / 2, q.z); s.castShadow = true; this.scene.add(s); }
    }
  }

  /** La ferme : des clôtures en bois autour des enclos (poteaux et deux lisses). */
  private construireFerme() {
    const bois = mat(0x8a6a48), poteaux: THREE.Matrix4[] = [], lisses: THREE.Matrix4[] = [];
    const q = new THREE.Quaternion(), haut = new THREE.Vector3(0, 1, 0);
    for (const e of ENCLOS) {
      const coins: [number, number][] = [[e.x - e.l, e.z - e.p], [e.x + e.l, e.z - e.p], [e.x + e.l, e.z + e.p], [e.x - e.l, e.z + e.p]];
      coins.forEach(([ax, az], i) => {
        const [bx, bz] = coins[(i + 1) % 4]!;
        const longueur = Math.hypot(bx - ax, bz - az), n = Math.ceil(longueur / 2);
        for (let k = 0; k < n; k++) {
          const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
          poteaux.push(new THREE.Matrix4().compose(new THREE.Vector3(x, Math.max(0, hauteur(x, z)) + 0.45, z), q, new THREE.Vector3(1, 1, 1)));
        }
        const angle = Math.atan2(bx - ax, bz - az);
        for (const y of [0.38, 0.72]) {
          lisses.push(new THREE.Matrix4().compose(new THREE.Vector3((ax + bx) / 2, Math.max(0, hauteur((ax + bx) / 2, (az + bz) / 2)) + y, (az + bz) / 2), q.clone().setFromAxisAngle(haut, angle), new THREE.Vector3(1, 1, longueur)));
        }
      });
    }
    const p = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.9, 0.14), bois, poteaux.length);
    poteaux.forEach((m, i) => p.setMatrixAt(i, m));
    const l = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.08, 1), bois, lisses.length);
    lisses.forEach((m, i) => l.setMatrixAt(i, m));
    for (const m of [p, l]) { m.castShadow = true; this.scene.add(m); }
  }

  /** Les champs du bas de la carte : des sillons peints (une texture par culture) et des bottes de foin. */
  private construireChamps() {
    const bottes: THREE.Matrix4[] = [];
    const q = new THREE.Quaternion(), haut = new THREE.Vector3(0, 1, 0), couche = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
    for (const [x, z, l, p, culture] of CHAMPS) {
      const champ = new THREE.Mesh(new THREE.PlaneGeometry(l * 2, p * 2), new THREE.MeshStandardMaterial({ map: textureChamp(culture, l * 2, p * 2), roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
      champ.rotation.x = -Math.PI / 2;
      champ.position.set(x, 0.04, z);
      champ.receiveShadow = true;
      this.scene.add(champ);
      if (culture === 'foin') for (let i = 0; i < 9; i++) {
        const bx = x - l + 1.2 + alea() * (l * 2 - 2.4), bz = z - p + 1 + alea() * (p * 2 - 2);
        bottes.push(new THREE.Matrix4().compose(new THREE.Vector3(bx, 0.55, bz), q.clone().setFromAxisAngle(haut, alea() * 3).multiply(couche), new THREE.Vector3(1, 1, 1)));
      }
    }
    const b = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 14), mat(0xd8b860, { roughness: 1 }), bottes.length);
    bottes.forEach((m, i) => b.setMatrixAt(i, m));
    b.castShadow = true; b.receiveShadow = true;
    this.scene.add(b);
  }

  // — Décor ————————————————————————————————————————————————————————————————————————————

  private charger(chemin: string) {
    if (!this.cache.has(chemin)) this.cache.set(chemin, this.gltf.loadAsync(`${MODELES}/${chemin}`).then((g) => g.scene));
    return this.cache.get(chemin)!;
  }

  private async poser(chemin: string, x: number, z: number, { rot = 0, echelle = E, haut = 0, info = '' } = {}) {
    const g = (await this.charger(chemin)).clone(true);
    g.rotation.y = rot;
    if (haut) { const t = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()); g.scale.setScalar(haut / t.y); } else g.scale.setScalar(echelle);
    const b = new THREE.Box3().setFromObject(g), centre = b.getCenter(new THREE.Vector3());
    g.position.set(x - centre.x, Math.max(0, hauteur(x, z)) - b.min.y - 0.05, z - centre.z);
    g.traverse((o) => { if ((o as THREE.Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    if (info) this.cliquable(g, info);
    this.scene.add(g);
    this.ombresAJour();
    return g;
  }

  /**
   * Plante beaucoup de copies d'un modèle en instances : une forêt ou une prairie entière en quelques appels de dessin.
   * `places` : [x, z, hauteur, rotation]. `ombre` : les petites plantes ne projettent pas d'ombre (c'est plus léger).
   * Les copies sont rangées par carrés de CARRE unités : Three.js ne dessine pas un carré qui est hors de l'écran
   * (avec un seul paquet pour toute la carte, il dessinait toute la forêt même zoomé sur le datacenter).
   */
  private async planter(chemin: string, places: [number, number, number, number][], vent = 0, ombre = true) {
    if (!places.length) return;
    const [modele, leger] = await Promise.all([this.charger(chemin), AVEC_VERSION_LEGERE.test(chemin) ? this.charger(chemin.replace(/\.gltf$/, '-leger.gltf')) : null]);
    modele.updateMatrixWorld(true);
    // La version légère a les mêmes morceaux, dans le même ordre (seuls les triangles changent).
    const morceauxLegers: THREE.Mesh[] = [];
    leger?.traverse((o) => { if ((o as THREE.Mesh).isMesh) morceauxLegers.push(o as THREE.Mesh); });
    let rang = 0;
    const boite = new THREE.Box3().setFromObject(modele), taille = boite.getSize(new THREE.Vector3()), bas = boite.min.y;
    const instance = new THREE.Matrix4(), q = new THREE.Quaternion(), haut = new THREE.Vector3(0, 1, 0);
    const enImages = this.avecImages && ARBRE.test(chemin);
    // Arbres-images : chaque arbre est tourné d'un des angles photographiés (la 3D et l'image se correspondent).
    if (enImages) places = places.map(([x, z, h, r]) => [x, z, h, Math.round(r / PAS_ANGLE) * PAS_ANGLE]);
    const carres = new Map<string, [number, number, number, number][]>();
    for (const p of places) {
      const cle = `${Math.floor(p[0] / CARRE[this.qualite])},${Math.floor(p[1] / CARRE[this.qualite])}`;
      if (!carres.has(cle)) carres.set(cle, []);
      carres.get(cle)!.push(p);
    }
    modele.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const geoLegere = morceauxLegers[rang++]?.geometry;
      // Un seul matériau par modèle, partagé par tous les carrés (un seul programme de shader à compiler). Une copie :
      // le vent modifie son shader.
      const original = mesh.material as THREE.MeshStandardMaterial;
      const materiau = this.qualite === 'basse' ? enLambert(original) : original.clone();
      if (vent && /leaf|leaves|grass|flower|fern|plant/i.test(`${original.name} ${original.map?.name ?? ''} ${mesh.name}`)) auVent(materiau, this.temps, vent, true);
      for (const carre of carres.values()) {
        const im = new THREE.InstancedMesh(mesh.geometry, materiau, carre.length);
        carre.forEach(([x, z, h, r], i) => {
          const k = h / taille.y;
          instance.compose(new THREE.Vector3(x, Math.max(0, hauteur(x, z)) - bas * k - 0.05, z), q.setFromAxisAngle(haut, r), new THREE.Vector3(k, k, k));
          im.setMatrixAt(i, instance.multiply(mesh.matrixWorld));
        });
        // La sphère englobante sert à savoir si le carré est à l'écran ; un peu de marge pour le vent.
        im.computeBoundingSphere();
        im.boundingSphere!.radius += 1;
        im.castShadow = ombre;
        im.receiveShadow = true;
        if (enImages) im.layers.set(CALQUE.ARBRES_3D);
        if (geoLegere) {
          const versions = { proche: mesh.geometry, leger: geoLegere };
          this.niveaux.push({ im, versions });
          im.geometry = versions[this.niveau === 'image' ? 'leger' : this.niveau];
        }
        this.scene.add(im);
      }
    });
    if (enImages) this.planterImages(modele, places, bas, taille.y, vent);
    this.ombresAJour();
  }

  /**
   * Les arbres-images, comme dans beaucoup de jeux pour téléphone (« imposteurs ») : de loin, un arbre fait une
   * quinzaine de pixels de haut ; ses centaines de triangles ne se voient pas. On le photographie une fois en 3D, sous
   * la lumière de la carte et sous 8 angles, puis chaque arbre de la carte est dessiné comme cette photo, sur un
   * rectangle de 2 triangles tourné vers la caméra. La caméra ne tourne jamais et le soleil ne bouge pas : c'est le cas
   * idéal, la photo est presque impossible à distinguer de la 3D. Toute la forêt d'un modèle : un seul appel de dessin.
   */
  private planterImages(modele: THREE.Group, places: [number, number, number, number][], bas: number, hauteurModele: number, vent: number) {
    const { texture, geometrie } = photographierArbre(this.renderer, modele, enLambert);
    this.ombresAJour(); // la photo a utilisé le calcul des ombres
    // Bord net (alphaTest) : le bord adouci (alphaToCoverage) dessinait des points clairs autour de chaque arbre.
    const materiau = new THREE.MeshBasicMaterial({ map: texture, alphaTest: 0.5 });
    auVent(materiau, this.temps, vent, true);
    const ventSeul = materiau.onBeforeCompile;
    // Les arbres s'ombrent entre eux (une forêt est sombre sous sa cime) : la photo d'un arbre seul est trop claire. Un
    // arbre dont le pied est dans l'ombre peinte du sol (à l'ombre de ses voisins) est donc foncé d'autant.
    const ombresSol = this.ombresSol!.cible.texture;
    materiau.onBeforeCompile = (sh, r) => {
      ventSeul(sh, r);
      sh.uniforms.uOmbresSol = { value: ombresSol };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\nattribute float aAngle;\nuniform sampler2D uOmbresSol;\nvarying float vOmbre;\n${LIRE_OMBRE_SOL}`)
        .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv.x = (vMapUv.x + aAngle) / ${ANGLES}.0;\nvOmbre = ombreSol((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz);`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vOmbre;')
        .replace('#include <map_fragment>', `#include <map_fragment>\ndiffuseColor.rgb *= 1.0 - ${OMBRE_ENTRE_ARBRES.toFixed(2)} * vOmbre;`);
    };
    materiau.customProgramCacheKey = () => `arbre-image-${vent}`;
    const im = new THREE.InstancedMesh(geometrie, materiau, places.length);
    const angles = new Float32Array(places.length), m = new THREE.Matrix4(), position = new THREE.Vector3(), echelle = new THREE.Vector3();
    places.forEach(([x, z, h, r], i) => {
      const k = h / hauteurModele;
      m.compose(position.set(x, Math.max(0, hauteur(x, z)) - bas * k - 0.05, z), new THREE.Quaternion(), echelle.setScalar(k));
      im.setMatrixAt(i, m);
      angles[i] = ((Math.round(r / PAS_ANGLE) % ANGLES) + ANGLES) % ANGLES;
    });
    geometrie.setAttribute('aAngle', new THREE.InstancedBufferAttribute(angles, 1));
    im.computeBoundingSphere();
    im.boundingSphere!.radius += 1;
    im.layers.set(CALQUE.ARBRES_IMAGES);
    this.scene.add(im);
  }

  private async construireBatiments() {
    const K = (n: string) => `${n}.glb`;
    // Centrale électrique.
    await Promise.all([
      this.poser(K('industrial/building-l'), CENTRALE.x, CENTRALE.z + 2, { rot: -Math.PI / 2, info: 'scene.centrale' }),
      this.poser(K('industrial/building-r'), CENTRALE.x + 5, CENTRALE.z - 3, { rot: Math.PI, info: 'scene.centrale' }),
      this.poser(K('industrial/chimney-medium'), CENTRALE.x + 2, CENTRALE.z - 5, { echelle: E * 1.3, info: 'scene.centrale' }),
      this.poser(K('industrial/chimney-medium'), CENTRALE.x - 2, CENTRALE.z - 5.5, { echelle: E * 1.15, info: 'scene.centrale' }),
      this.poser(K('industrial/detail-tank-large'), CENTRALE.x - 5, CENTRALE.z + 5, { echelle: E * 0.8, info: 'scene.centrale' }),
    ]);
    this.fumee = panache(70, { couleur: 0x8a8580, hauteur: 14, taille: 2.6, vitesse: 0.08, vent: 5, opacite: 0.5 });
    this.fumee.position.set(CENTRALE.x + 2, E * 1.3 * 1.92 + 0.2, CENTRALE.z - 5);
    this.panaches.push(this.fumee); this.scene.add(this.fumee);
    this.ancres.push({ texte: 'Centrale électrique', info: 'scene.centrale', position: new THREE.Vector3(CENTRALE.x, 8, CENTRALE.z) });

    await this.poser(K('industrial/chimney-large'), TOUR.x, TOUR.z, { echelle: E * 1.8, info: 'scene.tour' });
    this.vapeur = panache(70, { couleur: 0xffffff, hauteur: 9, taille: 3.4, vitesse: 0.07, vent: 2.5, opacite: 0.6 });
    this.vapeur.position.set(TOUR.x, E * 1.8 * 1.7, TOUR.z);
    this.panaches.push(this.vapeur); this.scene.add(this.vapeur);
    this.ancres.push({ texte: 'Tour de refroidissement', info: 'scene.tour', position: new THREE.Vector3(TOUR.x, E * 1.8 * 1.7 + 1, TOUR.z) });

    // La déchetterie du matériel usagé : des conteneurs, des baies de serveurs empilées, du gravier.
    const R = RECYCLAGE, dechets = new THREE.Group();
    const pad = new THREE.Mesh(new THREE.BoxGeometry(9, 0.12, 7), mat(0xb3ab9c));
    pad.position.set(R.x, 0.06, R.z); pad.receiveShadow = true; dechets.add(pad);
    const vieux = [mat(0x2b2f35, { roughness: 0.6, metalness: 0.4 }), mat(0x3a3f46, { roughness: 0.6, metalness: 0.4 }), mat(0x6b7077, { roughness: 0.6 })];
    for (let i = 0; i < 14; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5 + alea() * 1.6, 1), vieux[i % 3]!);
      const etage = i < 8 ? 0 : 1;
      b.geometry.computeBoundingBox();
      const h = (b.geometry.boundingBox!.max.y - b.geometry.boundingBox!.min.y);
      b.position.set(R.x - 3.2 + (i % 4) * 1.3 + alea() * 0.2, 0.12 + h / 2 + etage * 0.9, R.z + 1 + Math.floor(i / 4) * 0.4 + alea() * 0.4);
      b.rotation.y = (alea() - 0.5) * 0.5;
      b.castShadow = true; b.receiveShadow = true;
      dechets.add(b);
    }
    this.cliquable(dechets, 'scene.dechets');
    this.scene.add(dechets);
    await Promise.all([
      this.poser(K('industrial/shipping-container-a'), R.x - 1.5, R.z - 1.8, { echelle: E * 1.2, rot: 0, info: 'scene.dechets' }),
      this.poser(K('industrial/shipping-container-c'), R.x + 2.6, R.z - 1.2, { echelle: E * 1.2, rot: Math.PI / 2, info: 'scene.dechets' }),
      this.poser(K('industrial/shipping-container-b'), R.x + 2.8, R.z + 2.2, { echelle: E * 1.2, rot: Math.PI / 2, info: 'scene.dechets' }),
    ]);
    this.ancres.push({ texte: 'Matériel usagé', info: 'scene.dechets', position: new THREE.Vector3(R.x, 3.4, R.z) });

    // La ville : des maisons le long des rues, la façade tournée vers la rue ; la ferme au bout de son chemin.
    const types = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p'].map((l) => K(`suburban/building-type-${l}`));
    await Promise.all([
      ...MAISONS.map(([x, z, r], i) => this.poser(types[(i * 7) % types.length]!, x, z, { rot: r, echelle: E * 0.95, info: 'scene.clients' })),
      this.poser(K('suburban/building-type-t'), FERME.x, FERME.z, { rot: -Math.PI / 2, echelle: E * 1.05, info: 'scene.clients' }),
    ]);
    this.ancres.push({ texte: 'Ville voisine', info: 'scene.clients', position: new THREE.Vector3(-30, 5, 21) });
  }

  /** La nature (Quaternius), en instances, sur toute la zone que la caméra peut montrer. */
  private async construireNature() {
    // Laisser d'abord s'afficher la première image : le calcul des emplacements prend un moment sur un téléphone.
    await new Promise((r) => setTimeout(r, 0));
    // Son propre tirage : les bâtiments se chargent en même temps et tirent aussi au sort.
    const alea = hasard(2026);
    const Q = (n: string) => `megakit/${n}.gltf`;
    const plantations = new Map<string, [number, number, number, number][]>();
    const ajouter = (nom: string, place: [number, number, number, number]) => { if (!plantations.has(nom)) plantations.set(nom, []); plantations.get(nom)!.push(place); };
    const libre = (x: number, z: number, marge: number) => !dansBati(x, z, marge) && !dansEnclos(x, z, marge * 0.5) && !surRoute(x, z, marge * 0.6);
    // Arbres : de vraies forêts en lisière et sur les collines, quelques arbres isolés dans la prairie, des haies le long des routes.
    const feuillus = ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_4', 'CommonTree_5'], pins = ['Pine_1', 'Pine_2', 'Pine_3', 'Pine_4'];
    for (let n = 0; n < 26000; n++) {
      const [x, z] = pointVisible(alea);
      if (!libre(x, z, 3) || eauProche(x, z, 1.5)) continue;
      const foret = fbm(x * 0.05 + 11, z * 0.05), centre = Math.hypot(x - 2, z - 8) < 30;
      if (!(foret > (centre ? 0.74 : 0.55) || (!centre && alea() < 0.012))) continue;
      const pin = hauteur(x, z) > 3 || versLeFond(x, z) > 30 || alea() < 0.25;
      const liste = pin ? pins : feuillus;
      ajouter(Q(liste[Math.floor(alea() * liste.length)]!), [x, z, 2.8 + alea() * 2.6, alea() * 6.28]);
    }
    // Des haies de buissons autour des champs (un buisson tous les 1,5 m, avec des trous).
    for (const [cx, cz, l, p] of CHAMPS) {
      const bords = [[cx - l, cz - p, cx + l, cz - p], [cx - l, cz + p, cx + l, cz + p], [cx - l, cz - p, cx - l, cz + p], [cx + l, cz - p, cx + l, cz + p]] as const;
      for (const [ax, az, bx, bz] of bords) {
        const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5);
        for (let k = 0; k <= n; k++) if (alea() < 0.7) ajouter(Q(feuillus[Math.floor(alea() * feuillus.length)]!), [ax + ((bx - ax) * k) / n + (alea() - 0.5) * 0.4, az + ((bz - az) * k) / n + (alea() - 0.5) * 0.4, 1.3 + alea() * 0.7, alea() * 6.28]);
      }
    }
    // Herbes, trèfles, fougères et fleurs : partout où il n'y a ni route, ni bâtiment, ni eau.
    for (let n = 0; n < 60000; n++) {
      const [x, z] = pointVisible(alea);
      if (!libre(x, z, 0.4) || Math.min(lit(x, z), cuvette(x, z)) < -0.15) continue;
      const touffe = fbm(x * 0.13, z * 0.13);
      if (alea() > 0.18 + touffe * 0.55) continue;
      const r = alea();
      const nom = r < 0.72 ? 'Grass_Common_Short' : r < 0.84 ? 'Grass_Wispy_Tall' : r < 0.91 ? 'Clover_1' : r < 0.95 ? 'Fern_1' : r < 0.98 ? 'Flower_4_Group' : 'Flower_3_Group';
      ajouter(Q(nom), [x, z, nom.startsWith('Grass_Common') ? 0.35 + alea() * 0.25 : nom.startsWith('Grass_Wispy') ? 0.6 + alea() * 0.4 : nom.startsWith('Flower') ? 0.3 + alea() * 0.12 : 0.4 + alea() * 0.25, alea() * 6.28]);
    }
    // Rochers et galets au bord de l'eau et sur les collines.
    for (let n = 0; n < 5000; n++) {
      const [x, z] = pointVisible(alea);
      if (!libre(x, z, 1) || Math.min(lit(x, z), cuvette(x, z)) < -0.3) continue;
      const bord = eauProche(x, z, 2.5), colline = hauteur(x, z) > 2.5;
      if (!(bord ? alea() < 0.25 : colline ? alea() < 0.04 : alea() < 0.004)) continue;
      const nom = ['Rock_Medium_1', 'Rock_Medium_2', 'Rock_Medium_3', 'Pebble_Round_1', 'Pebble_Round_3'][Math.floor(alea() * 5)]!;
      ajouter(Q(nom), [x, z, nom.startsWith('Rock') ? 0.6 + alea() * 1.1 : 0.25, alea() * 6.28]);
    }
    // Les arbres d'abord : ce sont eux qu'on remarque s'ils manquent.
    const ordre = [...plantations].sort(([a], [b]) => Number(/Tree|Pine/.test(b)) - Number(/Tree|Pine/.test(a)));
    await Promise.all(ordre.map(([nom, places]) => {
      const arbre = nom.includes('Tree') || nom.includes('Pine') || nom.includes('Bush');
      return this.planter(nom, places, arbre ? 0.006 : 0.06, arbre || nom.includes('Rock'));
    }));
  }

  /**
   * Les animaux de la ferme, chacun dans son enclos : les moutons broutent et tournent sur place (leur modèle ne sait
   * pas marcher), les vaches et les chevaux marchent de temps en temps vers un autre coin de l'enclos.
   */
  private static readonly disqueOmbre = new THREE.CircleGeometry(1, 20);
  private static readonly materiauOmbre = new THREE.MeshBasicMaterial({ color: 0x1d2a14, transparent: true, opacity: 0.28, depthWrite: false });

  private async construireAnimaux() {
    const especes: [string, number, number, number][] = [['Sheep', 1.0, 7, 0], ['Cow', 1.5, 3, 1], ['Horse', 1.8, 2, 1]];
    for (const [nom, h, n, numeroEnclos] of especes) {
      const modele = await this.fbx.loadAsync(`${MODELES}/animaux/${nom}.fbx`);
      const t = new THREE.Box3().setFromObject(modele).getSize(new THREE.Vector3());
      const clip = (re: RegExp) => modele.animations.find((c) => re.test(c.name));
      const marche = clip(/\|walk$/i) ?? clip(/walkslow/i), repos = clip(/idle/i);
      const enclos = ENCLOS[numeroEnclos]!;
      modele.traverse((m) => { if ((m as THREE.Mesh).isMesh) unSeulMateriau(m as THREE.Mesh); });
      for (let k = 0; k < n; k++) {
        const o = clonerAvecSquelette(modele);
        o.scale.multiplyScalar(h / t.y);
        // Pas d'ombre calculée (les ombres sont figées, elle resterait sur place) : une ombre ronde, plus bas.
        o.traverse((m) => { m.castShadow = false; });
        const x = enclos.x + (alea() - 0.5) * 2 * (enclos.l - 1), z = enclos.z + (alea() - 0.5) * 2 * (enclos.p - 1);
        o.position.set(x, Math.max(0, hauteur(x, z)), z);
        o.rotation.y = alea() * 6.28;
        const ombre = new THREE.Mesh(Paysage.disqueOmbre, Paysage.materiauOmbre);
        ombre.rotation.x = -Math.PI / 2;
        ombre.scale.set((h * 0.55) / o.scale.x, (h * 0.85) / o.scale.y, 1);
        ombre.position.y = 0.04 / o.scale.y;
        o.add(ombre);
        this.cliquable(o, 'scene.clients');
        this.scene.add(o);
        const mixer = new THREE.AnimationMixer(o);
        const bete = { o, enclos, marcheuse: !!marche, vers: null as THREE.Vector3 | null, attente: 3 + alea() * 12, marche: marche && mixer.clipAction(marche), repos: repos && mixer.clipAction(repos) };
        bete.repos?.play();
        if (bete.repos) bete.repos.time = alea() * 3;
        this.melangeurs.push(mixer);
        this.betes.push(bete);
      }
    }
  }

  private animerAnimaux(dt: number, t: number) {
    for (const m of this.melangeurs) m.update(dt);
    for (const b of this.betes) {
      if (!b.vers) {
        b.attente -= dt;
        if (b.attente > 0) continue;
        if (!b.marcheuse) { b.o.rotation.y += (alea() - 0.5) * 1.5; b.attente = 5 + alea() * 10; continue; }
        const e = b.enclos;
        b.vers = new THREE.Vector3(e.x + (alea() - 0.5) * 2 * (e.l - 1.2), 0, e.z + (alea() - 0.5) * 2 * (e.p - 1.2));
        b.repos?.fadeOut(0.3); b.marche?.reset().fadeIn(0.3).play();
        continue;
      }
      const d = new THREE.Vector3(b.vers.x - b.o.position.x, 0, b.vers.z - b.o.position.z);
      if (d.length() < 0.2) { b.vers = null; b.attente = 8 + alea() * 15; b.marche?.fadeOut(0.3); b.repos?.reset().fadeIn(0.3).play(); continue; }
      const cap = Math.atan2(d.x, d.z);
      b.o.rotation.y += Math.atan2(Math.sin(cap - b.o.rotation.y), Math.cos(cap - b.o.rotation.y)) * Math.min(1, dt * 3);
      b.o.position.addScaledVector(d.normalize(), dt * 0.8);
      b.o.position.y = Math.max(0, hauteur(b.o.position.x, b.o.position.z));
    }
    // Un vol d'oiseaux de temps en temps (pas tout le temps : la scène doit rester calme).
    if (!this.vol && t > this.prochainVol) {
      const groupe = new THREE.Group();
      const n = 4 + Math.floor(alea() * 6);
      for (let i = 0; i < n; i++) { const o = oiseau(); o.position.set((i % 2 ? -1 : 1) * Math.ceil(i / 2) * 1.3, alea() * 0.8, -Math.ceil(i / 2) * 1.6); o.userData.phase = alea() * 6; groupe.add(o); }
      const angle = alea() * Math.PI * 2;
      const direction = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const depart = new THREE.Vector3(-direction.x * 80 + (alea() - 0.5) * 40, 16 + alea() * 6, -direction.z * 80 + (alea() - 0.5) * 40);
      groupe.position.copy(depart);
      groupe.lookAt(depart.clone().add(direction));
      this.alleger(groupe);
      this.scene.add(groupe);
      this.vol = { groupe, depart, direction, debut: t };
    }
    if (this.vol) {
      const age = t - this.vol.debut;
      this.vol.groupe.position.copy(this.vol.depart).addScaledVector(this.vol.direction, age * 9);
      this.vol.groupe.position.y = this.vol.depart.y + Math.sin(age * 0.7) * 1.2;
      for (const o of this.vol.groupe.children) for (const aile of o.children.slice(1)) aile.rotation.z = Math.sin(t * 11 + (o.userData.phase as number)) * 0.7 * (aile.userData.cote as number);
      if (age > 18) { this.scene.remove(this.vol.groupe); this.vol = null; this.prochainVol = t + 25 + alea() * 35; }
    }
  }

  // — Animation ————————————————————————————————————————————————————————————————————————

  private animer() {
    const maintenant = performance.now(), repos = this.auRepos(maintenant);
    // Marge de 4 ms : l'écran rafraîchit toutes les 16,7 ms, on garde une image sur deux.
    if (repos && maintenant - this.derniereImage < 1000 / 30 - 4) return;
    this.derniereImage = maintenant;
    const dtReel = this.horloge.getDelta(), dt = Math.min(0.1, dtReel);
    const t = this.horloge.elapsedTime;
    this.temps.value = t;
    const { charge, eau, co2ParKwh, parPalier } = this.etat;
    for (const m of this.animes) m.uniforms.uTemps!.value = t;
    this.niveauLac = -2.6 + 2.4 * eau;
    this.eau.uniforms.uNiveauLac!.value = this.niveauLac;
    for (const f of this.flux) f.m.uniforms.uCharge!.value = charge * f.facteur;
    for (const e of this.eauTuyaux) e.uniforms.uDebit!.value = charge;
    for (const p of this.panaches) (p.material as THREE.ShaderMaterial).uniforms.uTemps!.value = t;
    if (this.fumee) {
      const u = (this.fumee.material as THREE.ShaderMaterial).uniforms, k = Math.min(1, co2ParKwh / 600);
      u.uOpacite!.value = 0.08 + 0.55 * k;
      (u.uCouleur!.value as THREE.Color).setRGB(0.62 - 0.3 * k, 0.6 - 0.3 * k, 0.58 - 0.3 * k);
    }
    if (this.vapeur) (this.vapeur.material as THREE.ShaderMaterial).uniforms.uOpacite!.value = 0.2 + 0.5 * charge;
    for (let i = 0; i < this.ledsEtat.length; i++) {
      const l = this.ledsEtat[i]!, part = parPalier[l.palier];
      if (Math.random() < 0.03 + 0.3 * part) this.leds.setColorAt(i, l.couleur.clone().multiplyScalar(Math.random() < 0.15 + 0.8 * part ? 1.3 + 1.6 * part : 0.05));
    }
    this.leds.instanceColor!.needsUpdate = true;
    for (const v of this.ventilos) v.rotation.y = t * (2 + 10 * charge);
    this.animerAnimaux(dt, t);
    const age = t - this.haloDepuis;
    (this.halo.material as THREE.MeshBasicMaterial).opacity = age < 4 ? (0.55 + 0.45 * Math.sin(age * 8)) * (1 - age / 4) : 0;
    // La résolution change avant de dessiner, jamais après : sinon le canvas effacé s'afficherait (flash clair).
    this.ajusterResolution(dtReel, repos);
    this.dessiner();
    this.peindreOmbresDuSol(maintenant);
  }

  private dessiner() {
    // La carte d'ombres est dessinée avec les objets que voit la caméra : quand elle est recalculée, on montre les
    // arbres en 3D pour cette image-là (ils ressemblent à leurs photos, rien ne saute aux yeux).
    const images = this.camera.layers.isEnabled(CALQUE.ARBRES_IMAGES) && this.renderer.shadowMap.needsUpdate;
    if (images) { this.camera.layers.disable(CALQUE.ARBRES_IMAGES); this.camera.layers.enable(CALQUE.ARBRES_3D); }
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
    if (images) { this.camera.layers.enable(CALQUE.ARBRES_IMAGES); this.camera.layers.disable(CALQUE.ARBRES_3D); }
  }

  /**
   * Le datacenter, la ferme, les champs et les routes sont faits de centaines de petites pièces fixes (boîtes,
   * cylindres). Chacune coûtait un appel de dessin, et chaque appel coûte cher au processeur d'un téléphone. On fond
   * ensemble les pièces qui ont le même aspect (même couleur, même matière) : la même image en bien moins d'appels.
   *
   * Ce qui reste à part : ce qui bouge (ventilateurs, halo), les copies en instances, et les objets qu'on touche pour
   * ouvrir une fiche quand leur fiche diffère de celle de leur parent. Une pièce rejoint le plus haut de ses parents qui
   * ouvre la même fiche qu'elle : toucher l'objet fondu ouvre donc toujours la bonne fiche.
   */
  private fusionnerLesPiecesFixes() {
    this.scene.updateMatrixWorld(true);
    const bouge = new Set<THREE.Object3D>([this.halo]);
    for (const v of this.ventilos) v.traverse((o) => bouge.add(o));
    const fiche = (o: THREE.Object3D) => { let x: THREE.Object3D | null = o; while (x && !x.userData.info) x = x.parent; return x; };
    /** Le plus haut parent qui ouvre la même fiche que cette pièce (la scène si elle n'en ouvre aucune). */
    const porteur = (o: THREE.Object3D): THREE.Object3D => {
      let p = fiche(o);
      if (!p) return this.scene;
      for (let haut = fiche(p.parent!); haut && haut.userData.info === p.userData.info; haut = fiche(haut.parent!)) p = haut;
      return p;
    };
    const aspect = (m: THREE.Material) => m instanceof THREE.MeshStandardMaterial && m.type === 'MeshStandardMaterial' && !m.map
      ? ['std', m.color.getHex(), m.roughness, m.metalness, m.emissive.getHex(), m.transparent, m.opacity, m.side, m.depthWrite, m.vertexColors, m.toneMapped].join()
      : m.uuid;
    const groupes = new Map<string, { porteur: THREE.Object3D; pieces: THREE.Mesh[] }>();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || bouge.has(m) || m.children.length || Array.isArray(m.material)) return;
      const p = porteur(m);
      // Un objet qui ouvre sa propre fiche reste tel quel (le plan d'eau, un tuyau…).
      if (p === m) return;
      const g = m.geometry, attributs = Object.keys(g.attributes).sort().join();
      const cle = `${p.uuid}|${aspect(m.material)}|${m.castShadow}|${m.receiveShadow}|${attributs}|${g.index ? 'i' : 'n'}`;
      if (!groupes.has(cle)) groupes.set(cle, { porteur: p, pieces: [] });
      groupes.get(cle)!.pieces.push(m);
    });
    const versPorteur = new THREE.Matrix4();
    for (const { porteur: p, pieces } of groupes.values()) {
      if (pieces.length < 2) continue;
      versPorteur.copy(p.matrixWorld).invert();
      const fondue = mergeGeometries(pieces.map((m) => m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(versPorteur, m.matrixWorld))));
      if (!fondue) continue;
      const modele = pieces[0]!;
      const mesh = new THREE.Mesh(fondue, modele.material);
      mesh.castShadow = modele.castShadow; mesh.receiveShadow = modele.receiveShadow; mesh.renderOrder = modele.renderOrder;
      p.add(mesh);
      for (const m of pieces) { m.removeFromParent(); m.geometry.dispose(); }
    }
    // Les pièces fondues ne sont plus dans la scène : on ne les teste plus quand on touche la carte.
    const restent = this.cliquables.filter((o) => o.parent);
    this.cliquables.splice(0, this.cliquables.length, ...restent);
  }

  /**
   * Qualité basse : passe en matériaux mats tout ce qui est sous `racine` (voir `enLambert`). Un matériau partagé par
   * plusieurs objets reste partagé (même nombre d'appels de dessin).
   */
  private readonly mats = new Map<THREE.Material, THREE.Material>();
  private alleger(racine: THREE.Object3D) {
    if (this.qualite !== 'basse') return;
    const mat = (m: THREE.Material) => { if (!this.mats.has(m)) this.mats.set(m, enLambert(m)); return this.mats.get(m)!; };
    racine.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(mat) : mat(mesh.material);
    });
  }

  /** Demande un nouveau calcul des ombres (un objet vient d'être posé). */
  private ombresAJour() {
    this.renderer.shadowMap.needsUpdate = true;
    if (this.ombresSol) this.ombresSol.aPeindre = true;
  }

  /**
   * Qualité basse : peint les ombres du sol dans une image vue de dessus (10 cm par pixel), juste après un nouveau
   * calcul de la carte d'ombres. Le sol lit ensuite cette image : une seule lecture par pixel au lieu du calcul
   * d'ombre (plusieurs lectures de la carte d'ombres et des comparaisons). Le résultat est le même : c'est la même
   * carte d'ombres, lue une fois pour toutes. Au plus deux fois par seconde pendant le chargement.
   */
  private peindreOmbresDuSol(maintenant: number) {
    const o = this.ombresSol;
    if (!o?.aPeindre || this.renderer.shadowMap.needsUpdate || maintenant - o.derniere < 500) return;
    o.aPeindre = false;
    o.derniere = maintenant;
    const fond = this.scene.background, couleur = this.renderer.getClearColor(new THREE.Color()), alpha = this.renderer.getClearAlpha();
    this.scene.background = null;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setRenderTarget(o.cible);
    this.renderer.render(this.scene, o.camera);
    this.renderer.setRenderTarget(null);
    this.renderer.setClearColor(couleur, alpha);
    this.scene.background = fond;
  }

  /**
   * Résolution dynamique : toutes les 2 secondes, si l'appareil est sous 45 images par seconde, on dessine moins de
   * pixels (d'autant moins qu'il est lent, de -10 % à -30 %) ; s'il tient 55 images par seconde 2 fois de suite, on
   * en redonne (+15 %). Jamais sous `resolutionMin`.
   * Après une baisse, on vérifie qu'elle a servi (au moins +10 % d'images par seconde). Sinon, ce ne sont pas les
   * pixels qui freinent (Safari limité à 30 images par seconde en mode économie d'énergie, processeur occupé) :
   * la résolution d'avant revient et ne baisse plus (avant ce contrôle, l'image se dégradait toute seule sur iPhone).
   * Une image très longue (onglet caché, chargement d'un modèle) ne compte pas.
   */
  private ajusterResolution(dt: number, repos: boolean) {
    const m = this.mesureImages;
    // Au repos, 30 images par seconde sont voulues (voir `auRepos`) : on ne mesure que pendant les gestes.
    if (repos) { m.n = 0; m.duree = 0; return; }
    if (dt > 0.25 || this.horloge.elapsedTime < m.depuis) return;
    m.n++; m.duree += dt;
    if (m.duree < 2) return;
    const ips = m.n / m.duree;
    m.n = 0; m.duree = 0;
    let r = this.resolution;
    const baisse = m.baisse;
    m.baisse = null;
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
    this.redimensionner();
  }
}
