"""
Construit tous les modèles 3D de Flopsy dans Blender (lancé par `bun run jeu:blender`).

    python construire.py [nature ville …]    sans argument : tout.

Sortie : interface/modeles-sources/<famille>.glb (un modèle par nœud) et, quand tout est construit, flopsy.blend, à
ouvrir dans Blender pour regarder ou retoucher. src/scripts/modeles-jeu.ts compresse ensuite les GLB pour le jeu.
"""
import importlib
import os
import sys
import time

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)

import bpy  # noqa: E402
import addon_utils  # noqa: E402  (il n'existe qu'une fois bpy chargé)

import outils  # noqa: E402

FAMILLES = ['nature', 'ville', 'animaux', 'energie', 'campus', 'salle']
SORTIE = os.path.join(ICI, '..', 'modeles-sources')

demandees = [a for a in sys.argv[1:] if a in FAMILLES] or FAMILLES
os.makedirs(SORTIE, exist_ok=True)
outils.vider()
addon_utils.enable('io_scene_gltf2')
rangee = 0
for famille in demandees:
    debut = time.time()
    modeles = importlib.import_module(famille).tous()
    for m in modeles:
        m.objet()
    outils.exporter(modeles, os.path.join(SORTIE, f'{famille}.glb'))
    # Dans le fichier .blend : une collection par famille, les modèles alignés.
    collection = bpy.data.collections.new(famille)
    bpy.context.scene.collection.children.link(collection)
    x = 0
    for m in modeles:
        o = bpy.data.objects[m.nom]
        bpy.context.scene.collection.objects.unlink(o)
        collection.objects.link(o)
        x += o.dimensions.x / 2 + 1
        o.location = (x, rangee, 0)
        x += o.dimensions.x / 2
    rangee -= 14
    total = sum(m.triangles() for m in modeles)
    print(f'{famille} : {len(modeles)} modèles, {total} triangles, {time.time() - debut:.0f} s', flush=True)
    if '-v' in sys.argv:
        for m in modeles:
            print(f'   {m.nom} {m.triangles()}', flush=True)
if demandees == FAMILLES:
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SORTIE, 'flopsy.blend'), compress=True)
