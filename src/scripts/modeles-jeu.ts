/**
 * Prépare les modèles 3D du paysage pour le jeu (bun run jeu:modeles).
 *
 * Entrée : les originaux, dans interface/modeles-sources/ (ils ne sont pas servis aux joueurs) :
 * megakit/ (nature, Quaternius, CC0), suburban/ et industrial/ (bâtiments, Kenney, CC0).
 * Sortie : interface/public/modeles/<même dossier>/, des modèles plus légers à dessiner et à télécharger.
 *
 * Pour la nature (des milliers de copies sur la carte) :
 * - les troncs et branches (écorce) gardent environ 1 triangle sur 5 : la caméra est loin, ils sont sous le feuillage,
 *   et la carte en compte plus de 4 000 (c'était plus de la moitié des triangles de toute la scène) ;
 * - les herbes hautes et les fleurs en gardent la moitié ;
 * - plus de carte de relief (normal map) sur l'écorce : invisible à cette distance, et une texture de moins ;
 * - les textures passent de PNG 512 px à WebP 256 px (vues de loin, la différence ne se voit pas).
 * Pour tous : la géométrie est compressée (meshopt, décodée dans le navigateur par Three.js).
 *
 * La simplification « grossière » (sloppy) de meshoptimizer ignore les coutures du modèle : l'écorce est faite de
 * nombreux morceaux séparés, que la simplification classique ne peut presque pas réduire.
 * À relancer seulement si on change les originaux ou ces réglages ; le résultat est commité.
 */
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { Logger, NodeIO, type Primitive, type Transform } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const SOURCES = join(import.meta.dirname, '../../interface/modeles-sources');
const SORTIE = join(import.meta.dirname, '../../interface/public/modeles');

/** Nature : la part des triangles gardée, selon le matériau (le premier motif qui correspond). */
const GARDER: [RegExp, number][] = [[/Bark/i, 0.2]];
/** Nature : modèles allégés en entier (nombreux sur la carte et faits de beaucoup de petites plaques). */
const MODELES_ALLEGES: [RegExp, number][] = [
  [/Grass_Wispy_Tall/, 0.5],
  [/Flower_4_Group/, 0.5],
];
const DOSSIERS: { nom: string; nature: boolean }[] = [
  { nom: 'megakit', nature: true },
  { nom: 'suburban', nature: false },
  { nom: 'industrial', nature: false },
];

function simplifier(p: Primitive, garder: number) {
  if (garder >= 1) return;
  const indices = p.getIndices(), positions = p.getAttribute('POSITION');
  if (!indices || !positions) return;
  const idx = new Uint32Array(indices.getArray()!);
  const cible = Math.floor((idx.length * garder) / 3) * 3;
  const [res] = MeshoptSimplifier.simplifySloppy(idx, positions.getArray() as Float32Array, 3, null, cible, 1);
  indices.setArray(new Uint32Array(res));
}

await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const triangles = (p: Primitive) => (p.getIndices()?.getCount() ?? 0) / 3;

for (const { nom, nature } of DOSSIERS) {
  const source = join(SOURCES, nom), sortie = join(SORTIE, nom);
  rmSync(sortie, { recursive: true, force: true });
  mkdirSync(sortie, { recursive: true });
  let avant = 0, apres = 0;
  for (const fichier of readdirSync(source)) {
    // La licence est copiée telle quelle ; les textures sont écrites avec chaque modèle.
    if (fichier.endsWith('.txt')) copyFileSync(join(source, fichier), join(sortie, fichier));
    if (!/\.(gltf|glb)$/.test(fichier)) continue;
    const doc = await io.read(join(source, fichier));
    const modele = MODELES_ALLEGES.find(([re]) => re.test(fichier))?.[1];
    for (const p of doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) {
      avant += triangles(p);
      if (nature) simplifier(p, modele ?? GARDER.find(([re]) => re.test(p.getMaterial()?.getName() ?? ''))?.[1] ?? 1);
      apres += triangles(p);
    }
    const etapes: Transform[] = [dedup(), prune()];
    if (nature) {
      for (const m of doc.getRoot().listMaterials()) m.setNormalTexture(null);
      etapes.push(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [256, 256] }));
    }
    etapes.push(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    await doc.transform(...etapes);
    await io.write(join(sortie, fichier), doc);
  }
  console.log(`${nom} : ${avant} → ${apres} triangles (${Math.round((100 * apres) / avant)} %)`);
}
