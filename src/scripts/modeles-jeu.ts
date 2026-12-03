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
 * - les herbes et les fleurs restent entières (simplifiées grossièrement, elles perdaient leurs brins : elles ne le
 *   sont plus que finement, dans leur version légère) ;
 * - plus de carte de relief (normal map) sur l'écorce : invisible à cette distance, et une texture de moins ;
 * - les textures passent de PNG 512 px à WebP 256 px (vues de loin, la différence ne se voit pas).
 * Pour tous : la géométrie est compressée (meshopt, décodée dans le navigateur par Three.js).
 *
 * Pour chaque plante, une version légère (niveau de détail) : <nom>-leger.gltf, dessinée sur un téléphone (un arbre y
 * fait une quinzaine de pixels de haut). La vue étant orthographique (sans perspective), c'est le zoom qui décide
 * laquelle dessiner, pas la distance (paysage.ts).
 * - Arbres : environ 3 fois moins de triangles, par la simplification grossière (voir plus bas). Plus loin encore
 *   (8 fois moins), ils devenaient des boules.
 * - Herbes, trèfles, fougères, fleurs : simplification fine, qui garde la forme de chaque brin à 1 % de la taille de
 *   la plante près (environ 2 fois moins de triangles). La grossière écrasait les brins : l'herbe disparaissait.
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
/** Version légère des arbres : la part des triangles gardée en plus (après les réglages ci-dessus). */
const ARBRES: [RegExp, number] = [/CommonTree|Pine/, 0.35];
/** Version légère des petites plantes : l'écart permis, en part de la taille de la plante. */
const PETITES_PLANTES: [RegExp, number] = [/Grass|Clover|Fern|Flower/, 0.01];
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
  // La simplification grossière avance par paliers : demander 15 % peut donner 0 triangle (ou 1 %, une boule informe).
  // On remonte la cible jusqu'à obtenir au moins la moitié de ce qui était demandé, et jamais moins de 12 triangles
  // (un maillage vide casse la compression).
  const plancher = Math.max(12, Math.ceil(((idx.length / 3) * garder) / 2));
  let cible = Math.min(idx.length, Math.max(36, Math.floor((idx.length * garder) / 3) * 3));
  let res: Uint32Array = idx;
  for (;;) {
    [res] = MeshoptSimplifier.simplifySloppy(idx, positions.getArray() as Float32Array, 3, null, cible, 1);
    if (res.length / 3 >= plancher || cible >= idx.length) break;
    cible = Math.min(idx.length, Math.ceil((cible * 1.4) / 3) * 3);
  }
  if (res.length >= 3 && res.length < idx.length) indices.setArray(new Uint32Array(res));
}

/** Simplification fine : enlève les triangles tant que la forme ne bouge pas de plus de `ecart` (part de la taille). */
function affiner(p: Primitive, ecart: number) {
  const indices = p.getIndices(), positions = p.getAttribute('POSITION');
  if (!indices || !positions) return;
  const idx = new Uint32Array(indices.getArray()!);
  const [res] = MeshoptSimplifier.simplify(idx, positions.getArray() as Float32Array, 3, 0, ecart, []);
  if (res.length >= 3 && res.length < idx.length) indices.setArray(new Uint32Array(res));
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
    const arbre = nature && ARBRES[0].test(fichier), petite = nature && PETITES_PLANTES[0].test(fichier);
    const versions: [string, number][] = arbre ? [['', 1], ['-leger', ARBRES[1]]] : petite ? [['', 1], ['-leger', 1]] : [['', 1]];
    for (const [suffixe, version] of versions) {
      const doc = await io.read(join(source, fichier));
      for (const p of doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) {
        if (!suffixe) avant += triangles(p);
        if (nature) simplifier(p, (GARDER.find(([re]) => re.test(p.getMaterial()?.getName() ?? ''))?.[1] ?? 1) * version);
        if (petite && suffixe) affiner(p, PETITES_PLANTES[1]);
        if (!suffixe) apres += triangles(p);
      }
      const etapes: Transform[] = [dedup(), prune()];
      if (nature) {
        for (const m of doc.getRoot().listMaterials()) m.setNormalTexture(null);
        etapes.push(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [256, 256] }));
      }
      etapes.push(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
      await doc.transform(...etapes);
      const nomSortie = fichier.replace(/\.(gltf|glb)$/, `${suffixe}.$1`);
      // Chaque version a son propre fichier de données (.bin) : sinon les versions simplifiées écraseraient le sien.
      for (const buffer of doc.getRoot().listBuffers()) buffer.setURI(nomSortie.replace(/\.(gltf|glb)$/, '.bin'));
      await io.write(join(sortie, nomSortie), doc);
    }
  }
  console.log(`${nom} : ${avant} → ${apres} triangles (${Math.round((100 * apres) / avant)} %)`);
}
