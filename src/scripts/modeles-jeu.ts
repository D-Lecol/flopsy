/**
 * Allège les modèles 3D pour le jeu (bun run jeu:modeles).
 *
 * Entrée : interface/modeles-sources/<famille>.glb, construits dans Blender par `bun run jeu:blender`
 * (interface/blender/*.py : tous les modèles de Flopsy sont dessinés pour lui, aucun ne vient d'ailleurs).
 * Sortie : interface/public/modeles/<famille>.glb, les fichiers que les joueurs téléchargent.
 *
 * Il n'y a aucune texture : la couleur (avec ses ombres de contact, calculées dans Blender) est sur les sommets. Ici,
 * on retire ce qui ne sert pas, on arrondit les nombres (position au millimètre, couleur sur 16 bits : sur 8 bits, les
 * tons sombres de la salle des serveurs faisaient des bandes) et on compresse (meshopt, décodé par Three.js).
 * À relancer seulement si on change les modèles ; le résultat est commité.
 */
import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

const SOURCES = join(import.meta.dirname, '../../interface/modeles-sources');
const SORTIE = join(import.meta.dirname, '../../interface/public/modeles');
const FAMILLES = ['nature', 'ville', 'animaux', 'energie', 'campus', 'salle'];

await MeshoptEncoder.ready;
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
mkdirSync(SORTIE, { recursive: true });
let total = 0;
for (const famille of FAMILLES) {
  const doc = await io.read(join(SOURCES, `${famille}.glb`));
  let triangles = 0;
  for (const p of doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) {
    triangles += (p.getIndices()?.getCount() ?? 0) / 3;
    // La salle des serveurs est éclairée d'avance (dans Blender), et ce qui brille l'est toujours : pas de normales.
    if (famille === 'salle' || p.getMaterial()?.getName() !== 'mat') p.setAttribute('NORMAL', null);
  }
  // `keepAttributes` : sans texture, l'outil croit que les coordonnées UV ne servent à rien et les jette. Or elles portent
  // le code des morceaux qui bougent (pattes, bras, roues) : sans elles, tout le monde glisse sans bouger les jambes.
  await doc.transform(dedup(), prune({ keepExtras: true, keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: 8, quantizeColor: 16 }));
  const sortie = join(SORTIE, `${famille}.glb`);
  await io.write(sortie, doc);
  const ko = statSync(sortie).size / 1024;
  total += ko;
  console.log(`${famille} : ${triangles} triangles, ${Math.round(ko)} Ko`);
}
console.log(`Total : ${Math.round(total)} Ko`);
