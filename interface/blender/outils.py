"""
L'atelier de modélisation de Flopsy : de quoi construire un modèle dans Blender, pièce par pièce.

Repère : celui du jeu (x et z au sol, y vers le haut). La conversion vers Blender (z vers le haut) est faite à la fin.
Un modèle n'a pas de texture : chaque face a une couleur de la palette, et les ombres de contact (« occlusion
ambiante » : le creux sous un toit, le pied d'un mur) sont calculées ici, une fois pour toutes, puis mises dans les
couleurs. Le jeu n'a donc rien à calculer, et tout le décor se dessine avec trois matériaux :
- « mat »   : presque tout ;
- « lueur » : ce qui éclaire (fenêtres allumées, écrans, voyants) ;
- « verre » : ce qui est transparent.
"""
import json
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

# — La palette : une seule pour tout le jeu, accordée au papier de l'interface ————————————————————————————————————
PALETTE = {
    # Murs et toits
    'creme': '#f6eddc', 'ocre': '#f2dcb2', 'rose': '#f0ccb6', 'ciel': '#d3e2e4', 'sauge': '#d8e2c4', 'blanc': '#faf7f0',
    'brique': '#cd8d72', 'tuile': '#d58468', 'tuile2': '#c97a64', 'ardoise': '#66798b', 'ardoise2': '#566a7c', 'chaume': '#d2ab6a',
    'toitvert': '#7fa58c', 'soubassement': '#c9bfae',
    # Bois, portes, vitres
    'bois': '#a87f58', 'boisclair': '#cfa877', 'boisfonce': '#7d5d44', 'porte': '#3f7480', 'porte2': '#b5583f', 'vitre': '#86b9ca',
    'vitrefonce': '#4d7f95', 'allume': '#ffe3a1',
    # Sols
    'beton': '#dcd5c7', 'beton2': '#c6beaf', 'beton3': '#a9a294', 'gravier': '#c5bba7', 'asphalte': '#93908a', 'trottoir': '#dad3c3', 'terre': '#b08b63',
    # Métaux et machines
    'acier': '#a9b3ba', 'acier2': '#7f8b94', 'acier3': '#59646d', 'panneau': '#eef0ec', 'panneau2': '#d9dedd', 'noir': '#2c3037', 'noir2': '#3a4049',
    'noir3': '#4b535d', 'cuivre': '#c87f4f', 'jaune': '#f2bd45', 'rouge': '#d3563f', 'orange': '#ee8d3e', 'bleu': '#3f8fc0', 'bleuclair': '#8fcbe0',
    'violet': '#8f78e0', 'turquoise': '#35b3a8', 'vertmachine': '#6f8f78', 'vertmachine2': '#58755f', 'kraft': '#d8b783',
    # Nature
    'feuille': '#7fb364', 'feuille2': '#94c26c', 'feuille3': '#669f5a', 'automne': '#dba557', 'automne2': '#cf8350', 'sapin': '#649f69', 'sapin2': '#4a865f',
    'tronc': '#a07a59', 'tronc2': '#8d6a50', 'herbe': '#9cc26e', 'herbe2': '#b8d37f', 'paille': '#e3c06c', 'roche': '#b3aea2', 'roche2': '#98948b',
    'roseau': '#8aa75c', 'massette': '#8a5b3a',
    # Personnages et animaux
    'peau': '#e9b48f', 'peau2': '#a8714d', 'laine': '#f6f1e6', 'gris': '#5b5550', 'brun': '#96613e', 'brun2': '#5e3e2b', 'rosebete': '#e9b2a4',
}


def lineaire(couleur):
    """Une couleur de la palette (ou « #rrggbb ») en valeurs linéaires, comme les attend le rendu."""
    if not isinstance(couleur, str):
        return tuple(couleur)
    h = PALETTE.get(couleur, couleur).lstrip('#')
    def v(i):
        c = int(h[i:i + 2], 16) / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (v(0), v(2), v(4))


def melange(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(x + (y - x) * t for x, y in zip(lineaire(a), lineaire(b)))


def degrade(bas, haut, y0, y1, grain=0.0, echelle=1.0):
    """Une couleur qui change avec la hauteur (un feuillage : sombre en bas, clair en haut), avec un peu de hasard."""
    def f(p):
        t = (p.y - y0) / max(1e-6, y1 - y0)
        if grain:
            t += grain * noise.noise(Vector((p.x, p.y, p.z)) * echelle)
        return melange(bas, haut, t)
    return f


class Modele:
    """Un modèle en construction : des sommets, des faces, et pour chaque face sa couleur, sa matière et ses normales."""

    def __init__(self, nom, graine=1):
        self.nom = nom
        self.sommets, self.faces = [], []
        self.points, self.alea = {}, random.Random(graine)
        self.pile = [Matrix.Identity(4)]

    # — Placement ————————————————————————————————————————————————————————————————————————————————————————————————
    def dans(self, x=0, y=0, z=0, rot=0, e=1, axe='Y', ex=1, ey=1, ez=1):
        """`with m.dans(x, y, z, rot):` : les pièces suivantes sont posées dans ce repère (rot en degrés)."""
        modele = self

        class Repere:
            def __enter__(self):
                t = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(rot), 4, axe) @ Matrix.Diagonal((e * ex, e * ey, e * ez, 1))
                modele.pile.append(modele.pile[-1] @ t)
                return modele

            def __exit__(self, *_):
                modele.pile.pop()

        return Repere()

    def point(self, nom, x, y, z):
        """Un point utile au jeu (haut d'une cheminée, accroche d'un câble), exporté avec le modèle."""
        p = self.pile[-1] @ Vector((x, y, z))
        self.points.setdefault(nom, []).append([round(c, 3) for c in p])

    def chemin(self, nom, pts):
        """Un tracé (câble, tuyau, courant d'air) que le jeu anime."""
        self.points.setdefault(nom, []).append([[round(c, 3) for c in self.pile[-1] @ Vector(p)] for p in pts])

    # — Pièces ———————————————————————————————————————————————————————————————————————————————————————————————————
    def piece(self, sommets, faces, couleur, lissage='plat', matiere='mat', code=0.0, fixe=False):
        """
        Ajoute des sommets et des faces. `lissage` : « plat » (arêtes vives), « rond » (tout lisse), « biseau » (les
        grandes faces restent plates, les biseaux prennent la lumière) ou un angle en degrés.
        """
        m = self.pile[-1]
        s = [m @ Vector(p) for p in sommets]
        if m.determinant() < 0:
            faces = [tuple(reversed(f)) for f in faces]
        base = len(self.sommets)
        self.sommets.extend(s)
        normales, aires = [], []
        for f in faces:
            n = Vector((0, 0, 0))
            for i in range(len(f)):  # méthode de Newell : marche pour toute face plane
                a, b = s[f[i]], s[f[(i + 1) % len(f)]]
                n += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
            aires.append(n.length / 2)
            normales.append(n.normalized() if n.length > 1e-12 else Vector((0, 1, 0)))
        parsommet = {}
        for k, f in enumerate(faces):
            for i in f:
                parsommet.setdefault(i, []).append(k)
        for k, f in enumerate(faces):
            if lissage == 'plat':
                ns = [normales[k]] * len(f)
            else:
                ns = []
                for i in f:
                    somme = Vector((0, 0, 0))
                    for q in parsommet[i]:
                        if isinstance(lissage, (int, float)) and normales[q].dot(normales[k]) < math.cos(math.radians(lissage)):
                            continue
                        somme += normales[q] * (aires[q] ** (2 if lissage == 'biseau' else 1))
                    ns.append(somme.normalized() if somme.length > 1e-12 else normales[k])
            coul = couleur[k % len(couleur)] if isinstance(couleur, list) else couleur
            cs = [coul(s[i]) for i in f] if callable(coul) else [lineaire(coul)] * len(f)
            self.faces.append({'i': [base + i for i in f], 'n': ns, 'c': cs, 'm': matiere, 'code': code, 'nf': normales[k], 'aire': aires[k],
                               'partage': lissage != 'plat', 'fixe': fixe})
        return self

    def boite(self, l, h, p, couleur, x=0, y=0, z=0, biseau=0.03, rot=0, matiere='mat', code=0.0, haut=1.0, **k):
        """Une boîte posée : (x, z) son centre, y son dessous. `haut` : largeur du dessus (1 = droite, 0,8 = effilée)."""
        with self.dans(x, y, z, rot):
            a, b = l / 2, p / 2
            if not biseau:
                s = [(sx * a * (haut if sy else 1), sy * h, sz * b * (haut if sy else 1)) for sy in (0, 1) for sz in (-1, 1) for sx in (-1, 1)]
                f = [(0, 1, 3, 2), (4, 6, 7, 5), (2, 3, 7, 6), (1, 0, 4, 5), (0, 2, 6, 4), (3, 1, 5, 7)]
                return self.piece(s, f, couleur, 'plat', matiere, code, **k)
            bm = bmesh.new()
            bmesh.ops.create_cube(bm, size=1)
            for v in bm.verts:
                g = haut if v.co.y > 0 else 1
                v.co = Vector((v.co.x * l * g, (v.co.y + 0.5) * h, v.co.z * p * g))
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(biseau, 0.45 * min(l, h, p)), segments=1, affect='EDGES', profile=0.5)
            return self._bm(bm, couleur, 'biseau', matiere, code, **k)

    def _bm(self, bm, couleur, lissage, matiere='mat', code=0.0, **k):
        bm.normal_update()
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.verts.index_update()
        s = [v.co.copy() for v in bm.verts]
        f = [tuple(v.index for v in fa.verts) for fa in bm.faces]
        bm.free()
        return self.piece(s, f, couleur, lissage, matiere, code, **k)

    def dalle(self, l, h, p, couleur, x=0, y=0, z=0, pas=0.6, cotes=True, matiere='mat'):
        """Un sol ou un mur découpé en carreaux : les ombres de contact y sont précises. `couleur` peut dépendre du point."""
        nx, nz = max(1, round(l / pas)), max(1, round(p / pas))
        s = [(x - l / 2 + l * i / nx, y + h, z - p / 2 + p * j / nz) for j in range(nz + 1) for i in range(nx + 1)]
        f = [(j * (nx + 1) + i, (j + 1) * (nx + 1) + i, (j + 1) * (nx + 1) + i + 1, j * (nx + 1) + i + 1) for j in range(nz) for i in range(nx)]
        self.piece(s, f, couleur, 30, matiere)
        if cotes and h > 0:
            for (ax, az), (bx, bz), n in (((-1, 1), (1, 1), nx), ((1, 1), (1, -1), nz), ((1, -1), (-1, -1), nx), ((-1, -1), (-1, 1), nz)):
                a, b = Vector((x + ax * l / 2, 0, z + az * p / 2)), Vector((x + bx * l / 2, 0, z + bz * p / 2))
                s = []
                for i in range(n + 1):
                    q = a.lerp(b, i / n)
                    s += [(q.x, y, q.z), (q.x, y + h, q.z)]
                self.piece(s, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)], couleur, 'plat', matiere)
        return self

    def mur(self, l, h, couleur, x=0, y=0, z=0, rot=0, pas=0.6, matiere='mat'):
        """Un panneau vertical fin (une seule face, vers +z avant rotation), découpé en carreaux."""
        nx, ny = max(1, round(l / pas)), max(1, round(h / pas))
        with self.dans(x, y, z, rot):
            s = [(-l / 2 + l * i / nx, h * j / ny, 0) for j in range(ny + 1) for i in range(nx + 1)]
            f = [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)]
            return self.piece(s, f, couleur, 'plat', matiere)

    def tour(self, profil, couleur, n=16, lissage=35, matiere='mat', code=0.0, x=0, y=0, z=0, axe='y', dephasage=0.0):
        """
        Une pièce de tour (cylindre, dôme, cheminée) : `profil` = [(rayon, hauteur), …] de bas en haut. `couleur` peut
        être une liste, une couleur par tronçon. `axe` : la direction de son axe.
        """
        s, f, c = [], [], []
        rangs = []
        for r, h in profil:
            if r < 1e-6:
                rangs.append([len(s)] * n)
                s.append((0, h, 0))
            else:
                rangs.append(list(range(len(s), len(s) + n)))
                s += [(r * math.cos(2 * math.pi * (i + dephasage) / n), h, r * math.sin(2 * math.pi * (i + dephasage) / n)) for i in range(n)]
        for k in range(len(profil) - 1):
            a, b = rangs[k], rangs[k + 1]
            for i in range(n):
                j = (i + 1) % n
                face = [a[i], b[i], b[j], a[j]]
                face = [v for q, v in enumerate(face) if v != face[q - 1]]
                if len(face) >= 3:
                    f.append(tuple(face))
                    c.append(couleur[min(k, len(couleur) - 1)] if isinstance(couleur, list) else couleur)
        rot = {'y': Matrix.Identity(4), 'x': Matrix.Rotation(-math.pi / 2, 4, 'Z'), 'z': Matrix.Rotation(math.pi / 2, 4, 'X')}[axe]
        self.pile.append(self.pile[-1] @ Matrix.Translation((x, y, z)) @ rot)
        self.piece(s, f, c, lissage, matiere, code)
        self.pile.pop()
        return self

    def cyl(self, r, h, couleur, x=0, y=0, z=0, n=12, r2=None, biseau=0.02, axe='y', matiere='mat', code=0.0, fond=False):
        """Un cylindre posé (y = son dessous), au bord supérieur adouci."""
        r2 = r if r2 is None else r2
        b = min(biseau, 0.4 * h, 0.4 * r2)
        profil = ([(0, 0)] if fond else []) + [(r, 0), (r2, h - b), (r2 - b, h), (0, h)] if b else ([(0, 0)] if fond else []) + [(r, 0), (r2, h), (0, h)]
        return self.tour(profil, couleur, n, 50 if b else 40, matiere, code, x, y, z, axe)

    def boule(self, r, couleur, x=0, y=0, z=0, n=2, ex=1, ey=1, ez=1, bosses=0.0, echelle=1.0, lissage='rond', code=0.0, matiere='mat', rot=0, axe='Y'):
        """Une boule (géodésique de 20 n² triangles), étirée ou cabossée. (x, y, z) : son centre."""
        s, f = geodesique(n)
        d = self.alea.uniform(-50, 50)
        s = [p * (r * (1 + bosses * noise.noise(p * echelle + Vector((d, d, d))))) for p in s]
        with self.dans(x, y, z, rot, 1, axe, ex, ey, ez):
            return self.piece(s, f, couleur, lissage, matiere, code)

    def tube(self, pts, r, couleur, n=6, courbe=0, matiere='mat', bouts=True, code=0.0):
        """Un tuyau qui suit des points ; `courbe` : rayon des coudes."""
        pts = [Vector(p) for p in pts]
        if courbe:
            pts = arrondir(pts, courbe)
        s, f = [], []
        haut = Vector((0, 1, 0))
        for i, p in enumerate(pts):
            d = ((pts[min(i + 1, len(pts) - 1)] - p).normalized() + (p - pts[max(i - 1, 0)]).normalized())
            d = d.normalized() if d.length > 1e-6 else haut
            a = d.cross(Vector((1, 0, 0)) if abs(d.y) > 0.9 else haut).normalized()
            b = d.cross(a)
            rr = r(i / (len(pts) - 1)) if callable(r) else r
            s += [p + (a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n)) * rr for k in range(n)]
        for i in range(len(pts) - 1):
            for k in range(n):
                q = (k + 1) % n
                f.append((i * n + k, i * n + q, (i + 1) * n + q, (i + 1) * n + k))
        if bouts:
            f.append(tuple(reversed(range(n))))
            f.append(tuple((len(pts) - 1) * n + k for k in range(n)))
        return self.piece(s, f, couleur, 60, matiere, code)

    def prisme(self, contour, p, couleur, x=0, y=0, z=0, rot=0, biseau=0.0, lissage='plat', matiere='mat', code=0.0):
        """Un contour (x, y) épaissi de `p` selon z (un pignon, une rampe). Contour dans le sens inverse des aiguilles."""
        n = len(contour)
        with self.dans(x, y, z, rot):
            if biseau:
                bm = bmesh.new()
                av = [bm.verts.new((a, b, p / 2)) for a, b in contour]
                ar = [bm.verts.new((a, b, -p / 2)) for a, b in contour]
                bm.faces.new(av)
                bm.faces.new(list(reversed(ar)))
                for i in range(n):
                    j = (i + 1) % n
                    bm.faces.new((av[i], ar[i], ar[j], av[j]))
                bmesh.ops.bevel(bm, geom=list(bm.edges), offset=biseau, segments=1, affect='EDGES', profile=0.5)
                return self._bm(bm, couleur, 'biseau', matiere, code)
            s = [(a, b, p / 2) for a, b in contour] + [(a, b, -p / 2) for a, b in contour]
            f = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]
            return self.piece(s, f, couleur, lissage, matiere, code)

    def toit(self, l, p, h, couleur, x=0, y=0, z=0, rot=0, debord=0.18, epais=0.1, pignon=None):
        """Un toit à deux pans (le faîte suit x), avec débord ; `pignon` : couleur du triangle de mur sous le toit."""
        with self.dans(x, y, z, rot):
            if pignon:
                self.prisme([(-p / 2, 0), (p / 2, 0), (0, h)], l, pignon, rot=90)
            a = math.atan2(h, p / 2)
            long = math.hypot(h, p / 2) + debord
            for c in (-1, 1):
                pente = Matrix.Translation((0, h + 0.01, 0)) @ Matrix.Rotation(c * a, 4, 'X')
                self.pile.append(self.pile[-1] @ pente)
                self.boite(l + 2 * debord, epais, long, couleur, 0, 0, c * long / 2, 0.025)
                self.pile.pop()
            self.boite(l + 2 * debord + 0.02, 0.09, 0.14, couleur, 0, h + 0.06, 0, 0.03)
        return self

    def copie(self, autre, x=0, y=0, z=0, rot=0, e=1.0):
        """Pose une copie d'un autre modèle (déjà construit, sans ses ombres) dans celui-ci."""
        with self.dans(x, y, z, rot, e):
            m = self.pile[-1]
            r = m.to_3x3().normalized()
            base = len(self.sommets)
            self.sommets.extend(m @ s for s in autre.sommets)
            for f in autre.faces:
                self.faces.append({**f, 'i': [base + i for i in f['i']], 'n': [r @ n for n in f['n']], 'nf': r @ f['nf'], 'aire': f['aire'] * e * e})
            for nom, pts in autre.points.items():
                for p in pts:
                    if isinstance(p[0], list):
                        self.chemin(nom, p)
                    else:
                        self.point(nom, *p)
        return self

    # — Finitions —————————————————————————————————————————————————————————————————————————————————————————————————
    def _arbre(self, avec=()):
        s, f = list(self.sommets), [x['i'] for x in self.faces if x['m'] != 'verre']
        for a in avec:
            b = len(s)
            s += a.sommets
            f += [[b + i for i in x['i']] for x in a.faces if x['m'] != 'verre']
        return s, f

    def nettoyer(self, dos=False, sol=True):
        """
        Retire les faces qu'on ne verra jamais : posées par terre, collées à une autre pièce ou enfermées dedans et,
        avec `dos`, celles qui tournent le dos à la caméra (elle ne tourne jamais, le modèle non plus).
        """
        s, f = self._arbre()
        bvh = BVHTree.FromPolygons(s, f)
        cam = Vector((180, 157.5, 180)).normalized()
        garde = []
        for x in self.faces:
            pts = [self.sommets[i] for i in x['i']]
            c = sum(pts, Vector()) / len(pts)
            n = x['nf']
            if sol and n.y < -0.9 and c.y < 0.03:
                continue
            if dos and n.dot(cam) < -0.02 and x['m'] != 'verre' and not x['fixe']:
                continue
            if x['m'] == 'mat' and not x['fixe'] and all(self._cache(bvh, c.lerp(p, 0.92), n) for p in [c, *pts]):
                continue
            garde.append(x)
        self.faces = garde
        return self

    @staticmethod
    def _cache(bvh, p, n):
        o = p + n * 0.002
        touche, nh, _, d = bvh.ray_cast(o, n, 60)
        return touche is not None and (nh.dot(n) > 0 or d < 0.012)

    def ombrer(self, portee=1.2, force=0.85, rayons=40, sol=True, avec=(), teinte=(0.42, 0.36, 0.46), lampes=None, ambiance=1.0, rebond=(0, 0, 0)):
        """
        Calcule les ombres de contact : de chaque sommet partent des rayons vers le demi-espace libre ; plus il y en a
        d'arrêtés de près, plus le point est dans un creux, plus sa couleur est sombre. Avec `lampes` (l'intérieur), la
        lumière des lampes est calculée et mise dans les couleurs aussi : [(position, couleur, portée), …].
        """
        s, f = self._arbre(avec)
        if sol:
            b = len(s)
            s += [Vector((-400, 0, -400)), Vector((-400, 0, 400)), Vector((400, 0, 400)), Vector((400, 0, -400))]
            f.append([b, b + 1, b + 2, b + 3])
        bvh = BVHTree.FromPolygons(s, f)
        tirage = random.Random(5)
        directions = []
        for i in range(rayons):  # demi-sphère, plus dense vers la normale (loi du cosinus)
            u, a = (i + 0.5) / rayons, i * 2.399963
            r = math.sqrt(u)
            directions.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u))))
        memoire = {}

        def eclairage(p, n):
            cle = (round(p.x, 3), round(p.y, 3), round(p.z, 3), round(n.x, 1), round(n.y, 1), round(n.z, 1))
            if cle in memoire:
                return memoire[cle]
            t = n.cross(Vector((0, 1, 0)) if abs(n.y) < 0.9 else Vector((1, 0, 0))).normalized()
            b = n.cross(t)
            angle = tirage.random() * 6.283
            ca, sa = math.cos(angle), math.sin(angle)
            o = p + n * 0.012
            total = 0.0
            for d in directions:
                x, y = d.x * ca - d.y * sa, d.x * sa + d.y * ca
                touche, _, _, dist = bvh.ray_cast(o, t * x + b * y + n * d.z, portee)
                if touche is not None:
                    total += 1 - (dist / portee) ** 0.7
            ao = 1 - force * total / rayons
            lumiere = None
            if lampes is not None:
                lumiere = [0.0, 0.0, 0.0]
                for pos, coul, rayon in lampes:
                    v = Vector(pos) - o
                    d = v.length
                    v /= d
                    cosinus = v.dot(n)
                    if cosinus <= 0 or d > rayon * 5:
                        continue
                    if bvh.ray_cast(o, v, d - 0.12)[0] is not None:
                        continue
                    k = cosinus / (1 + (d / rayon) ** 2)
                    for q in range(3):
                        lumiere[q] += coul[q] * k
            memoire[cle] = (ao, lumiere)
            return memoire[cle]

        # Une pièce lissée partage ses sommets : une seule valeur par sommet (moyenne pondérée par l'aire des faces).
        partage = {}
        for x in self.faces:
            if x['m'] != 'mat':
                continue
            c = sum((self.sommets[i] for i in x['i']), Vector()) / len(x['i'])
            x['o'] = []
            for i, n in zip(x['i'], x['n']):
                e = eclairage(self.sommets[i].lerp(c, 0.1), n)
                x['o'].append(e)
                if x['partage']:
                    a = partage.setdefault((i, round(n.x, 2), round(n.y, 2), round(n.z, 2)), [0, 0, [0, 0, 0]])
                    a[0] += e[0] * x['aire']
                    a[1] += x['aire']
                    if e[1]:
                        for q in range(3):
                            a[2][q] += e[1][q] * x['aire']
        for x in self.faces:
            if x['m'] != 'mat':
                continue
            cs = []
            for (i, n, c, e) in zip(x['i'], x['n'], x['c'], x['o']):
                ao, lum = e
                if x['partage']:
                    a = partage[(i, round(n.x, 2), round(n.y, 2), round(n.z, 2))]
                    if a[1] > 0:
                        ao, lum = a[0] / a[1], [v / a[1] for v in a[2]]
                if lampes is None:
                    cs.append(tuple(v * (t + (1 - t) * ao) if ao < 1 else v for v, t in zip(c, [q * (1 - ao) for q in teinte])))
                else:
                    amb = ambiance if isinstance(ambiance, tuple) else (ambiance,) * 3
                    ciel = 0.75 + 0.25 * n.y
                    cs.append(tuple(v * (am * ao * ciel + l * (0.35 + 0.65 * ao) + rb) for v, am, l, rb in zip(c, amb, lum, rebond)))
            x['c'] = cs
        return self

    # — Vers Blender ———————————————————————————————————————————————————————————————————————————————————————————————
    def objet(self):
        """Crée l'objet Blender : maillage, couleurs, normales, matériaux, et les points utiles en propriété."""
        utiles = sorted({i for x in self.faces for i in x['i']})
        rang = {i: k for k, i in enumerate(utiles)}
        me = bpy.data.meshes.new(self.nom)
        me.from_pydata([(self.sommets[i].x, -self.sommets[i].z, self.sommets[i].y) for i in utiles], [], [[rang[i] for i in x['i']] for x in self.faces])
        couleurs = me.color_attributes.new('Couleur', 'FLOAT_COLOR', 'CORNER')
        coins, normales = [], []
        for x in self.faces:
            for c, n in zip(x['c'], x['n']):
                coins += [min(1, max(0, v)) for v in c] + [1.0]
                normales.append((n.x, -n.z, n.y))
        couleurs.data.foreach_set('color', coins)
        if any(x['code'] for x in self.faces):
            uv = me.uv_layers.new(name='Code')
            uv.data.foreach_set('uv', [v for x in self.faces for _ in x['i'] for v in (x['code'], 0.0)])
        for nom in ('mat', 'lueur', 'verre'):
            if any(x['m'] == nom for x in self.faces):
                me.materials.append(matiere(nom))
        noms = [m.name for m in me.materials]
        me.polygons.foreach_set('material_index', [noms.index(x['m']) for x in self.faces])
        me.polygons.foreach_set('use_smooth', [True] * len(self.faces))
        me.normals_split_custom_set(normales)
        me.update()
        o = bpy.data.objects.new(self.nom, me)
        if self.points:
            o['points'] = json.dumps(self.points)
        bpy.context.scene.collection.objects.link(o)
        return o

    def triangles(self):
        return sum(len(x['i']) - 2 for x in self.faces)


def matiere(nom):
    """Les trois matériaux du jeu, visibles dans Blender avec les couleurs des sommets."""
    if nom in bpy.data.materials:
        return bpy.data.materials[nom]
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    n = m.node_tree.nodes
    bsdf = next(x for x in n if x.type == 'BSDF_PRINCIPLED')
    c = n.new('ShaderNodeVertexColor')
    c.layer_name = 'Couleur'
    m.node_tree.links.new(c.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.9
    if nom == 'lueur':
        m.node_tree.links.new(c.outputs['Color'], bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = 1.0
    if nom == 'verre':
        bsdf.inputs['Alpha'].default_value = 0.3
    return m


_geo = {}


def geodesique(n):
    """Une sphère de 20 n² triangles réguliers."""
    if n in _geo:
        return _geo[n]
    t = (1 + math.sqrt(5)) / 2
    b = [Vector(v).normalized() for v in ((-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1))]
    tri = ((0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8),
           (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1))
    s, f, vus = [], [], {}

    def sommet(p):
        p = p.normalized()
        cle = (round(p.x, 5), round(p.y, 5), round(p.z, 5))
        if cle not in vus:
            vus[cle] = len(s)
            s.append(p)
        return vus[cle]

    for a, c, d in tri:
        A, C, D = b[a], b[c], b[d]
        g = [[sommet(A + (C - A) * (i / n) + (D - A) * (j / n)) for j in range(n - i + 1)] for i in range(n + 1)]
        for i in range(n):
            for j in range(n - i):
                f.append((g[i][j], g[i + 1][j], g[i][j + 1]))
                if j < n - i - 1:
                    f.append((g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]))
    _geo[n] = (s, f)
    return s, f


def arrondir(pts, r, pas=4):
    """Remplace chaque angle d'une ligne brisée par un petit arc de rayon `r`."""
    res = [pts[0]]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        u, v = (a - b), (c - b)
        k = min(r, u.length * 0.49, v.length * 0.49)
        p, q = b + u.normalized() * k, b + v.normalized() * k
        for i in range(pas + 1):
            t = i / pas
            res.append(p * (1 - t) ** 2 + b * 2 * t * (1 - t) + q * t * t)
    res.append(pts[-1])
    return res


def deux_faces(faces, n):
    """Une feuille visible des deux côtés : les mêmes faces, retournées, sur une copie des `n` sommets."""
    return faces + [tuple(i + n for i in reversed(f)) for f in faces]


def vider():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def exporter(modeles, chemin):
    """Écrit tous les modèles dans un seul fichier GLB (un nœud par modèle, à l'origine)."""
    for o in bpy.context.scene.objects:
        o.select_set(o.name in {m.nom for m in modeles})
    bpy.ops.export_scene.gltf(filepath=chemin, export_format='GLB', use_selection=True, export_yup=True, export_normals=True, export_texcoords=True,
                              export_vertex_color='NAME', export_vertex_color_name='Couleur', export_extras=True, export_animations=False, export_skins=False, export_morph=False, export_materials='EXPORT')
