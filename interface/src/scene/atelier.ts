/**
 * L'atelier (développement seulement, /atelier.html) : regarder les modèles un par un, avec la caméra et la lumière du
 * jeu, sans lancer une partie. `?famille=ville&nom=maison&zoom=2`.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const FAMILLES = ['nature', 'ville', 'animaux', 'energie', 'campus', 'salle'];
const q = new URLSearchParams(location.search);
const famille = q.get('famille') ?? 'nature', filtre = new RegExp(q.get('nom') ?? '.'), zoom = Number(q.get('zoom') ?? 1);
document.getElementById('familles')!.innerHTML = FAMILLES.map((f) => `<a href="?famille=${f}">${f}</a>`).join(' ');

const canvas = document.getElementById('c') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
const nuit = famille === 'salle';
const scene = new THREE.Scene();
scene.background = new THREE.Color(nuit ? 0x1c222b : 0xb5cc8b);
const soleil = new THREE.DirectionalLight(0xfff0d8, 2.3);
soleil.position.set(-26, 50, 30).multiplyScalar(2);
soleil.castShadow = true;
soleil.shadow.mapSize.setScalar(2048);
Object.assign(soleil.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, far: 300 });
scene.add(new THREE.HemisphereLight(0xf2f4f2, 0xd6cfae, 2.1), soleil);
const sol = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: 0xb5cc8b }));
sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true;
if (!nuit) scene.add(sol);

const materiaux: Record<string, THREE.Material> = {
  mat: nuit ? new THREE.MeshBasicMaterial({ vertexColors: true }) : new THREE.MeshLambertMaterial({ vertexColors: true }),
  lueur: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  verre: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.25, depthWrite: false }),
};
const { scene: contenu } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`./${q.has('final') ? 'modeles' : 'modeles-sources'}/${famille}.glb`);
const objets = [...contenu.children].filter((o) => filtre.test(o.name));
const noms: [HTMLElement, THREE.Vector3][] = [];
const boites = objets.map((o) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()));
const pas = Math.max(1, ...boites.map((b) => Math.max(b.x, b.z))) + 0.8, colonnes = Math.ceil(Math.sqrt(objets.length * 1.6));
objets.forEach((o, i) => {
  const c = i % colonnes, l = Math.floor(i / colonnes);
  // Rangés dans le repère de l'écran : les colonnes vers la droite, les rangs vers le bas.
  const u = (c - (colonnes - 1) / 2) * pas * 1.25, v = (l - (Math.ceil(objets.length / colonnes) - 1) / 2) * pas * 1.9;
  if (objets.length > 1) o.position.set((u + v) / Math.SQRT2, 0, (v - u) / Math.SQRT2);
  o.traverse((m) => { const x = m as THREE.Mesh; if (x.isMesh) { x.material = materiaux[(x.material as THREE.Material).name] ?? materiaux.mat!; x.castShadow = x.receiveShadow = !nuit; } });
  const e = document.createElement('span'); e.textContent = o.name; document.getElementById('noms')!.append(e);
  noms.push([e, o.position.clone().add(new THREE.Vector3(pas * 0.3, 0, pas * 0.3))]);
  scene.add(o);
});
const ratio = innerWidth / innerHeight, demi = Math.max(colonnes * pas * 0.68, Math.ceil(objets.length / colonnes) * pas * 0.62 * ratio) / zoom;
const camera = new THREE.OrthographicCamera(-demi, demi, demi / ratio, -demi / ratio, 1, 1000);
const vise = new THREE.Vector3(Number(q.get('x') ?? 0), Number(q.get('y') ?? 1), Number(q.get('z') ?? 0));
camera.position.set(180, 157.5, 180).add(vise); camera.lookAt(vise); camera.updateMatrixWorld();
for (const [e, p] of noms) { const v = p.clone().project(camera); e.style.transform = `translate(${(v.x / 2 + 0.5) * innerWidth}px, ${(-v.y / 2 + 0.5) * innerHeight}px) translate(-50%, 0)`; }
renderer.render(scene, camera);
Object.assign(window, { __decorMs: 1 });
