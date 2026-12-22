"""
L'intérieur du datacenter, vu en coupe : la salle des serveurs, telle qu'on la voit quand on y entre. De dehors, elle est
cachée par le bâtiment fermé (batiment.py).

Repère : (0, 0, 0) est le centre de la salle, au niveau du faux plancher. Les murs du fond (-z) et de gauche (-x) sont
là ; les deux autres sont coupés, on voit la tranche du faux plancher (tuyaux, câbles). De gauche à droite :
le réseau et l'eau, les baies de puces au milieu, l'électricité à droite, l'air froid au fond.

Rien ne tourne ici : les faces que la caméra ne voit jamais sont retirées, et la lumière des lampes est calculée une
fois pour toutes (couleurs des sommets). Ce qui bouge (voyants, eau, air, ventilateurs) est ajouté par le jeu, à partir
des points et des chemins exportés ici.
"""
import math

import bpy
from mathutils import Vector

from outils import Modele, lineaire, melange

L, P, H = 16.2, 12.0, 4.0      # la salle : largeur (x), profondeur (z), hauteur des murs
VIDE = 0.8                     # la hauteur du vide sous le faux plancher
RANG_A, RANG_B = 2.2, -1.6     # les deux rangées de baies (z)
PAS_BAIE, X0 = 1.25, -3.6      # l'écart entre deux baies et la première
CLIMS = (-4.2, -1.9, 0.4, 2.7) # les climatiseurs, au fond (x)


# — Lumière ————————————————————————————————————————————————————————————————————————————————————————————————————————
def lampes():
    r = []
    blanc = tuple(v * 0.36 for v in lineaire('#fff4e2'))
    for z, xs in ((4.3, range(-6, 5, 2)), (0.35, range(-4, 5, 2)), (-3.7, range(-6, 5, 2))):
        r += [((x, 3.7, z), blanc, 2.3) for x in xs]
    r += [((6.2, 3.7, z), blanc, 2.3) for z in (-4.5, -2.2, 0.2, 2.6)]
    froid, chaud = tuple(v * 0.34 for v in lineaire('#4db8f0')), tuple(v * 0.42 for v in lineaire('#ff8a3c'))
    for i in range(6):
        x = X0 + i * PAS_BAIE
        r.append(((x, 0.25, RANG_A + 1.25), froid, 0.55))
        if i % 2 == 0:
            r.append(((x + 0.6, 1.5, RANG_A - 1.3), chaud, 0.75))
            r.append(((x + 0.6, 1.5, RANG_B - 1.3), chaud, 0.7))
    for x in CLIMS:
        r.append(((x, 0.5, -4.4), froid, 0.7))
    r.append(((-6.4, 1.2, -2.9), tuple(v * 0.3 for v in lineaire('#a78bff')), 0.8))
    return r


def lampes_pour(x, z):
    """Les lampes vues par une baie posée en (x, z), dans son repère."""
    return [((p[0] - x, p[1], p[2] - z), c, r) for p, c, r in lampes()]


AMBIANCE = (0.30, 0.33, 0.40)


def eclairer(m, avec=(), en=None):
    """Calcule la lumière des lampes ; `en` : la place dans la salle d'un modèle dessiné autour de zéro."""
    return m.ombrer(portee=1.3, force=0.95, rayons=40, sol=False, avec=avec, lampes=lampes() if en is None else lampes_pour(*en), ambiance=AMBIANCE if en is None else tuple(v * 1.75 for v in AMBIANCE), rebond=(0.0, 0.0, 0.0))


# — Texte ——————————————————————————————————————————————————————————————————————————————————————————————————————————
def texte(m, mot, taille, couleur, x, y, z, rot=0, epais=0.02, matiere='mat', centre=True):
    """Un mot en relief sur un mur (la police de Blender, transformée en maillage)."""
    c = bpy.data.curves.new('texte', 'FONT')
    c.body, c.size, c.resolution_u = mot, taille, 2
    c.align_x = 'CENTER' if centre else 'LEFT'
    o = bpy.data.objects.new('texte', c)
    bpy.context.scene.collection.objects.link(o)
    me = o.to_mesh()
    s = [(v.co.x, v.co.y, epais) for v in me.vertices]
    f = [tuple(p.vertices) for p in me.polygons]
    f = [q if (Vector(s[q[1]]) - Vector(s[q[0]])).cross(Vector(s[q[2]]) - Vector(s[q[0]])).z > 0 else tuple(reversed(q)) for q in f]
    o.to_mesh_clear()
    bpy.data.objects.remove(o)
    with m.dans(x, y, z, rot):
        m.piece(s, f, couleur, 'plat', matiere, fixe=True)


# — Les baies ——————————————————————————————————————————————————————————————————————————————————————————————————————
LB, HB, PB = 1.1, 2.5, 1.15


def coffre(m, couleur='#4a5666'):
    """L'armoire d'une baie, ouverte devant (+z) : on voit ce qu'elle contient."""
    cote = melange(couleur, '#5d6b7d', 0.5)
    m.boite(LB, 0.12, PB, 'noir3', 0, 0, 0, 0.02)
    for s in (-1, 1):
        m.boite(0.07, HB - 0.12, PB, cote, s * (LB / 2 - 0.035), 0.12, 0, 0.02)
    m.boite(LB, 0.08, PB, cote, 0, HB - 0.08, 0, 0.025)
    m.boite(LB - 0.12, HB - 0.2, 0.05, couleur, 0, 0.12, -PB / 2 + 0.05, 0)
    # Le flanc visible (+x) : deux panneaux et une poignée
    for y in (0.24, 1.3):
        m.boite(0.02, 0.98, PB - 0.24, melange(couleur, '#6b7a8d', 0.7), LB / 2 + 0.005, y, 0, 0.008)
    m.boite(0.03, 0.3, 0.05, 'acier', LB / 2 + 0.02, 1.1, 0.4, 0.008)
    # Le dessus : la grille d'aération et les passe-câbles
    for i in range(6):
        m.boite(LB - 0.35, 0.012, 0.04, 'noir', 0, HB, -0.4 + i * 0.09, 0)
    for x, c in ((-0.32, 'violet'), (0.3, 'orange')):
        m.boite(0.18, 0.04, 0.18, c, x, HB, 0.33, 0.012)


def baie_gpu():
    """
    Une baie de calcul : 4 serveurs de 8 puces (GPU). Chaque puce est un point nommé « puces », dans l'ordre : le jeu y
    pose un voyant de la couleur de l'IA qui l'occupe.
    """
    m = Modele('baie-gpu', 600)
    coffre(m)
    hs = 0.555
    for i in range(4):
        y = 0.14 + i * (hs + 0.012)
        m.boite(LB - 0.16, hs, 0.8, '#333c48', 0, y, 0.02, 0.015)
        # Le bandeau du serveur : poignées, port, étiquette
        m.boite(LB - 0.18, 0.055, 0.03, 'acier3', 0, y + hs - 0.075, 0.425, 0.006)
        for s in (-1, 1):
            m.boite(0.03, 0.3, 0.05, 'acier2', s * (LB / 2 - 0.115), y + 0.1, 0.44, 0.008)
        for k in range(8):
            c, l = k % 4, k // 4
            x, yy = -0.3 + c * 0.2, y + 0.29 - l * 0.215
            m.boite(0.175, 0.185, 0.05, '#566273', x, yy - 0.0925 + 0.03, 0.43, 0.008)
            m.point('puces', x, yy + 0.03, 0.459)
    return m


def baie_stockage():
    """Une baie de disques : les données et les modèles y sont rangés."""
    m = Modele('baie-stockage', 610)
    coffre(m, '#56606b')
    for i in range(9):
        y = 0.16 + i * 0.25
        m.boite(LB - 0.16, 0.235, 0.86, 'noir3', 0, y, 0.0, 0.01)
        for k in range(7):
            x = -0.36 + k * 0.12
            m.boite(0.105, 0.19, 0.03, 'acier2' if (i + k) % 5 else 'acier', x, y + 0.022, 0.435, 0.008)
            m.boite(0.06, 0.03, 0.012, 'noir', x, y + 0.045, 0.45, 0)
            if k % 2 == i % 2:
                m.point('voyants', x, y + 0.17, 0.455)
    return m


def cordon(m, a, b, couleur, creux=0.18, avance=0.12, r=0.013):
    """Un cordon entre deux prises (repère de la baie, prises vers +z)."""
    a, b = Vector(a), Vector(b)
    c = (a + b) / 2 + Vector((0, -creux, avance))
    pts = [a, a.lerp(c, 0.55) + Vector((0, 0, avance * 0.5)), c, b.lerp(c, 0.55) + Vector((0, 0, avance * 0.5)), b]
    m.tube(pts, r, couleur, 4, bouts=False)


def baie_reseau(m, x, z, rot, graine):
    """Une baie réseau, dans la salle : des panneaux de prises et leurs cordons de toutes les couleurs."""
    with m.dans(x, 0, z, rot):
        coffre(m)
        for i in range(8):
            y = 0.2 + i * 0.275
            m.boite(LB - 0.16, 0.24, 0.8, 'noir2' if i % 2 else 'acier3', 0, y, 0, 0.01)
            for k in range(12):
                for l in range(2 if i % 2 else 1):
                    m.boite(0.045, 0.045, 0.012, 'noir' if i % 2 == 0 else 'acier', -0.385 + k * 0.07, y + 0.06 + l * 0.08, 0.402, 0)
        r = m.alea
        for i in range(26):
            a = r.randrange(8)
            b = min(7, max(0, a + r.choice((-2, -1, 1, 2, 3))))
            cordon(m, (-0.385 + r.randrange(12) * 0.07, 0.29 + a * 0.275, 0.41), (-0.385 + r.randrange(12) * 0.07, 0.29 + b * 0.275, 0.41),
                   r.choice(('violet', 'violet', '#b49be6', 'bleuclair', 'jaune', 'turquoise')), r.uniform(0.05, 0.25), r.uniform(0.08, 0.2))


# — L'électricité ——————————————————————————————————————————————————————————————————————————————————————————————————
def onduleur(m, x, z):
    """L'onduleur : il garde un courant parfait et prend le relais, avec les batteries, à la moindre coupure."""
    with m.dans(x, 0, z):
        m.boite(1.12, 0.1, 0.9, 'noir3')
        m.boite(1.1, 2.1, 0.88, 'panneau', 0, 0.1, 0, 0.03)
        for s in (-0.27, 0.27):
            m.boite(0.5, 1.95, 0.03, 'panneau2', s, 0.18, 0.44, 0.012)
            for i in range(7):
                m.boite(0.38, 0.028, 0.012, 'acier3', s, 0.3 + i * 0.06, 0.458, 0)
        m.boite(1.1, 0.07, 0.91, 'orange', 0, 2.02, 0, 0.012)
        m.boite(0.34, 0.24, 0.02, 'noir', -0.27, 1.48, 0.458, 0.008)
        m.boite(0.29, 0.19, 0.006, '#1d5a4a', -0.27, 1.505, 0.47, 0, matiere='lueur')
        for i, h in enumerate((0.05, 0.09, 0.07, 0.12, 0.1)):
            m.boite(0.03, h, 0.004, '#7dfac0', -0.37 + i * 0.05, 1.53, 0.478, 0, matiere='lueur')
        m.boite(0.04, 0.22, 0.04, 'noir2', 0.05, 1.05, 0.46, 0.006)
        for i in range(3):
            m.point('voyants', 0.18 + i * 0.09, 1.62, 0.462)


def batteries(m, x, z):
    with m.dans(x, 0, z):
        for a in (-0.76, 0.76):
            for b in (-0.36, 0.36):
                m.boite(0.06, 1.95, 0.06, 'orange', a, 0, b, 0.008)
        for e in range(4):
            y = 0.12 + e * 0.47
            m.boite(1.56, 0.05, 0.8, 'acier3', 0, y, 0, 0.008)
            for k in range(6):
                bx = -0.62 + k * 0.248
                m.boite(0.215, 0.27, 0.62, '#39424d' if (k + e) % 2 else '#465160', bx, y + 0.05, 0, 0.012)
                m.boite(0.12, 0.07, 0.006, 'jaune', bx, y + 0.15, 0.312, 0)
                m.cyl(0.022, 0.04, 'rouge', bx - 0.05, y + 0.32, 0.2, 5, biseau=0)
                m.cyl(0.022, 0.04, 'acier', bx + 0.05, y + 0.32, 0.2, 5, biseau=0)
                if k < 5:
                    m.boite(0.15, 0.014, 0.03, 'cuivre', bx + 0.124, y + 0.355, 0.2, 0)
            m.point('voyants', 0.7, y + 0.03, 0.405)


def tableau(m, x, z):
    """Le tableau électrique : des rangées de disjoncteurs, un départ pour chaque rangée de baies."""
    with m.dans(x, 0, z):
        m.boite(2.5, 0.1, 0.55, 'noir3')
        m.boite(2.46, 1.9, 0.52, 'panneau2', 0, 0.1, 0, 0.03)
        for k in range(3):
            cx = -0.8 + k * 0.8
            m.boite(0.7, 1.62, 0.02, 'panneau', cx, 0.24, 0.262, 0.012)
            for r in range(4):
                m.boite(0.56, 0.24, 0.02, 'noir2', cx, 0.42 + r * 0.34, 0.275, 0.006)
                for i in range(7):
                    m.boite(0.05, 0.1, 0.02, 'panneau', cx - 0.225 + i * 0.075, 0.49 + r * 0.34, 0.29, 0)
                    m.boite(0.026, 0.045, 0.024, 'vertmachine' if (i * 3 + r + k) % 7 else 'rouge', cx - 0.225 + i * 0.075, 0.54 + r * 0.34, 0.3, 0)
        m.boite(2.48, 0.06, 0.54, 'orange', 0, 1.93, 0, 0.01)
        m.piece([(-0.94, 1.76, 0.28), (-0.74, 1.76, 0.28), (-0.84, 1.92, 0.28)], [(0, 1, 2)], 'jaune')


# — Le froid ———————————————————————————————————————————————————————————————————————————————————————————————————————
def climatiseur(m, x, z):
    """Le climatiseur de salle : il aspire l'air chaud en haut, le refroidit avec l'eau froide, le souffle sous le plancher."""
    with m.dans(x, 0, z):
        m.boite(2.0, 0.12, 1.0, 'noir3')
        m.boite(1.96, 2.5, 0.96, 'panneau', 0, 0.12, 0, 0.04)
        m.boite(1.98, 0.09, 0.98, 'bleu', 0, 0.62, 0, 0.01)
        for s in (-0.47, 0.47):
            m.boite(0.86, 0.9, 0.03, 'panneau2', s, 0.98, 0.48, 0.015)
            m.tour([(0.4, 0), (0.4, 0.05), (0.36, 0.055), (0.35, 0.01), (0, 0.01)], ['acier', 'acier', 'acier3', 'noir'], 18, 40, x=s, y=1.43, z=0.49, axe='z')
            m.point('ventilosMur', s, 1.43, 0.525)
        for i in range(5):  # la bouche de soufflage, en bas
            m.boite(1.7, 0.035, 0.02, 'noir2', 0, 0.2 + i * 0.075, 0.485, 0)
        m.boite(0.36, 0.22, 0.02, 'noir', 0.68, 2.12, 0.485, 0.006)
        m.boite(0.3, 0.16, 0.006, '#174a66', 0.68, 2.15, 0.497, 0, matiere='lueur')
        m.boite(0.16, 0.035, 0.004, '#8fe3ff', 0.65, 2.23, 0.503, 0, matiere='lueur')
        m.boite(0.1, 0.03, 0.004, '#8fe3ff', 0.62, 2.18, 0.503, 0, matiere='lueur')
        # La hotte de reprise de l'air chaud
        m.boite(1.7, 0.5, 0.8, 'acier', 0, 2.62, 0, 0.03, haut=1.1)
        for i in range(8):
            m.boite(0.05, 0.36, 0.015, 'acier3', -0.7 + i * 0.2, 2.7, 0.415, 0)


def echangeur(m, x, z):
    """L'échangeur : l'eau du dehors refroidit l'eau qui circule dans la salle, sans jamais se mélanger à elle."""
    with m.dans(x, 0, z):
        m.boite(1.5, 0.12, 2.3, 'noir3', 0, 0, 0, 0.02)
        m.boite(1.1, 1.75, 1.3, 'panneau', -0.1, 0.12, -0.4, 0.04)
        m.boite(1.12, 0.12, 1.32, 'bleu', -0.1, 1.6, -0.4, 0.015)
        # Les plaques de l'échangeur, serrées par des tirants
        for i in range(12):
            m.boite(0.9, 1.05, 0.035, 'acier' if i % 2 else 'bleuclair', 0.0, 0.2, 0.42 + i * 0.045, 0.006)
        for a in (-0.38, 0.38):
            for y in (0.35, 1.08):
                m.tour([(0.025, 0), (0.025, 0.75)], 'acier3', 6, 40, x=a, y=y, z=0.36, axe='z')
        m.boite(1.0, 1.15, 0.06, 'turquoise', 0.0, 0.16, 0.98, 0.015)
        for a, y, c in ((-0.28, 0.42, 'bleu'), (0.28, 0.42, 'rouge'), (-0.28, 1.0, 'rouge'), (0.28, 1.0, 'bleu')):
            m.tour([(0.12, 0), (0.12, 0.05), (0.08, 0.06), (0.08, 0.14)], ['acier', 'acier', c], 10, 40, x=a, y=y, z=1.0, axe='z')
        # Les manomètres et l'écran, sur le flanc droit
        for i in range(3):
            m.tour([(0.1, 0), (0.1, 0.04), (0.085, 0.045), (0, 0.045)], ['noir2', 'acier', 'blanc'], 14, 40, x=0.45, y=1.35, z=-0.8 + i * 0.27, axe='x')
            m.boite(0.006, 0.07, 0.014, 'rouge', 0.5, 1.35, -0.8 + i * 0.27, 0)
        m.boite(0.02, 0.3, 0.42, 'noir', 0.455, 0.85, -0.55, 0.006)
        m.boite(0.006, 0.23, 0.34, '#174a66', 0.468, 0.885, -0.55, 0, matiere='lueur')
        m.boite(0.004, 0.04, 0.2, '#8fe3ff', 0.474, 1.02, -0.6, 0, matiere='lueur')
        m.boite(0.004, 0.04, 0.12, '#8fe3ff', 0.474, 0.95, -0.64, 0, matiere='lueur')
    # Deux pompes devant
    for i in range(2):
        with m.dans(x + 0.3, 0, z + 1.75 + i * 0.75):
            m.boite(1.1, 0.1, 0.42, 'noir3', 0, 0, 0, 0.02)
            m.tour([(0.17, -0.3), (0.17, 0.15), (0.21, 0.16), (0.21, 0.32), (0.1, 0.34)], ['bleu', 'acier', 'acier', 'acier3'], 12, 40, x=0.05, y=0.32, z=0, axe='x')
            for k in range(5):
                m.tour([(0.185, 0), (0.185, 0.025)], 'bleu', 12, 40, x=-0.2 + k * 0.06, y=0.32, z=0, axe='x')
            m.tube([(-0.45, 0.32, 0), (-0.75, 0.32, 0), (-0.75, 1.1, 0)], 0.075, 'bleuclair', 8, 0.15)


# — Câbles, tuyaux, lampes —————————————————————————————————————————————————————————————————————————————————————————
def echelle_a_cables(m, a, b, l=0.5):
    """Un chemin de câbles en échelle, entre deux points (le long de x ou de z), avec ses gros faisceaux gris."""
    a, b = Vector(a), Vector(b)
    lo = (b - a).length
    rot = 0 if abs(b.x - a.x) > abs(b.z - a.z) else 90
    c = (a + b) / 2
    with m.dans(c.x, c.y, c.z, rot):
        for s in (-1, 1):
            m.boite(lo, 0.1, 0.03, 'jaune', 0, 0, s * l / 2, 0.006)
        n = round(lo / 0.42)
        for i in range(n):
            m.boite(0.05, 0.02, l, 'jaune', -lo / 2 + (i + 0.5) * lo / n, 0.01, 0, 0)
        for k, (z, coul) in enumerate(((-0.17, 'noir2'), (0.18, 'noir3'))):
            m.tube([(-lo / 2, 0.06, z), (0, 0.06, z + 0.02), (lo / 2, 0.06, z)], 0.035, coul, 5, bouts=False)


def lampe(m, x, z, l, rot=0):
    """Une réglette lumineuse suspendue."""
    with m.dans(x, 3.72, z, rot):
        m.boite(l, 0.07, 0.16, 'acier2', 0, 0.03, 0, 0.01)
        m.boite(l - 0.06, 0.03, 0.12, '#fff6e0', 0, 0.0, 0, 0, matiere='lueur')
        m.boite(l - 0.06, 0.045, 0.012, '#fff6e0', 0, 0.02, 0.083, 0, matiere='lueur')
    m.point('lampes', x, 3.72, z)
    m.point('lampesTaille', l, rot, 0)


# — La salle ———————————————————————————————————————————————————————————————————————————————————————————————————————
def structure(m):
    # Le vide sous le plancher : radier, fonds sombres, vérins, tranche du plancher
    m.dalle(L, 0.06, P, 'beton3', 0, -VIDE - 0.0, 0, 0.6)
    m.boite(L, 0.075, 0.05, 'ardoise', 0, -0.075, P / 2 - 0.02, 0.008)
    m.boite(0.05, 0.075, P, 'ardoise', L / 2 - 0.02, -0.075, 0, 0.008)
    for i in range(14):
        x = -L / 2 + 0.15 + i * (L - 0.3) / 13
        m.boite(0.06, VIDE - 0.14, 0.06, 'acier2', x, -VIDE + 0.06, P / 2 - 0.12, 0)
        m.boite(0.18, 0.03, 0.18, 'acier3', x, -VIDE + 0.06, P / 2 - 0.12, 0)
    for i in range(10):
        z = -P / 2 + 0.6 + i * (P - 0.75) / 9
        m.boite(0.06, VIDE - 0.14, 0.06, 'acier2', L / 2 - 0.12, -VIDE + 0.06, z, 0)
        m.boite(0.18, 0.03, 0.18, 'acier3', L / 2 - 0.12, -VIDE + 0.06, z, 0)
    m.mur(L, VIDE, '#39485a', 0, -VIDE, P / 2 - 1.3)
    m.mur(P, VIDE, '#39485a', L / 2 - 1.3, -VIDE, 0, 90)
    # Des faisceaux de câbles sous le plancher, au bord droit
    for k, c in enumerate(('noir2', 'orange', 'noir3')):
        m.tube([(L / 2 - 0.5 - k * 0.16, -VIDE + 0.12, -P / 2 + 0.3), (L / 2 - 0.52 - k * 0.16, -VIDE + 0.12, 0), (L / 2 - 0.5 - k * 0.16, -VIDE + 0.12, 1.2)], 0.05, c, 6)

    # Le faux plancher : des dalles de 60 cm ; devant les baies, elles sont percées (l'air froid en sort)
    n, p, t = 27, 20, 0.6
    s, f, coul = [], [], []
    for j in range(p):
        for i in range(n):
            x, z = -L / 2 + (i + 0.5) * t, -P / 2 + (j + 0.5) * t
            percee = -4.3 < x < 3.3 and (RANG_A + 0.72 < z < RANG_A + 1.95 or RANG_B + 0.72 < z < RANG_B + 1.95)
            a, b = t / 2 - 0.012, len(s)
            s += [(x - a, 0, z - a), (x - a, 0, z + a), (x + a, 0, z + a), (x + a, 0, z - a)]
            f.append((b, b + 1, b + 2, b + 3))
            base = melange('#c3ccd2', '#d2d8dc', m.alea.random())
            coul.append(melange(base, '#9fb6c4', 0.6) if percee else base)
            if percee:
                for k in range(5):
                    m.boite(0.44, 0.004, 0.045, '#3d5566', x, 0, z - 0.2 + k * 0.1, 0)
    m.piece([(-L / 2, -0.012, -P / 2), (-L / 2, -0.012, P / 2), (L / 2, -0.012, P / 2), (L / 2, -0.012, -P / 2)], [(0, 1, 2, 3)], '#66737d', fixe=True)
    m.piece(s, f, coul, 'plat', fixe=True)
    # Les marquages au sol
    for x0, x1, z in ((-4.6, 3.5, 4.35), (-4.6, 3.5, -5.0 + 1.35)):
        m.boite(x1 - x0, 0.005, 0.07, 'jaune', (x0 + x1) / 2, 0, z, 0)
    for z0, z1, x in ((-3.6, 5.6, -4.85), (3.1, 5.6, 3.9)):
        m.boite(0.07, 0.005, z1 - z0, 'jaune', x, 0, (z0 + z1) / 2, 0)

    # Les deux murs, leur couronnement, et la coupe
    def peinture(p):
        return melange('#e9ebe6', '#dfe5e6', 0.5) if p.y < 3.4 else '#4a6b80'
    m.mur(L, H, lambda p: lineaire(peinture(p)) if isinstance(peinture(p), str) else peinture(p), 0, 0, -P / 2, 0, 0.45)
    m.mur(P, H, lambda p: lineaire(peinture(p)) if isinstance(peinture(p), str) else peinture(p), -L / 2, 0, 0, 90, 0.45)
    for i in range(1, 9):
        m.boite(0.025, H - 0.62, 0.015, '#b9c3c6', -L / 2 + i * 1.8, 0.02, -P / 2, 0)
    for i in range(1, 7):
        m.boite(0.015, H - 0.62, 0.025, '#b9c3c6', -L / 2, 0.02, -P / 2 + i * 1.7, 0)
    m.boite(L + 0.3, 0.12, 0.3, 'ardoise', -0.15, H, -P / 2 - 0.15, 0.02)
    m.boite(0.3, 0.12, P + 0.3, 'ardoise', -L / 2 - 0.15, H, -0.15, 0.02)
    m.boite(0.3, H + VIDE, 0.3, 'ardoise2', L / 2 - 0.15, -VIDE, -P / 2 - 0.15, 0.01)
    m.boite(0.3, H + VIDE, 0.3, 'ardoise2', -L / 2 - 0.15, -VIDE, P / 2 - 0.15, 0.01)
    m.boite(L, 0.14, 0.03, 'ardoise', 0, 0, -P / 2 + 0.01, 0)
    m.boite(0.03, 0.14, P, 'ardoise', -L / 2 + 0.01, 0, 0, 0)
    texte(m, 'FLOPSY', 0.62, 'blanc', -3.4, 3.42, -P / 2 + 0.01)
    texte(m, 'ÉLECTRICITÉ', 0.36, 'orange', 6.2, 3.5, -P / 2 + 0.01)
    texte(m, 'RÉSEAU', 0.36, '#cdbcff', -L / 2 + 0.01, 3.5, -2.9, 90)
    texte(m, 'EAU', 0.36, 'bleuclair', -L / 2 + 0.01, 3.5, 1.4, 90)


def mobilier(m):
    # Le poste de contrôle : trois écrans, un clavier, une chaise
    with m.dans(-6.3, 0, 4.85):
        m.boite(2.2, 0.06, 0.8, 'boisclair', 0, 0.72, 0, 0.015)
        for x in (-1.0, 1.0):
            m.boite(0.06, 0.72, 0.7, 'acier3', x, 0, 0, 0.01)
        m.boite(2.0, 0.42, 0.03, 'acier2', 0, 0.28, -0.32, 0)
        for i, (x, r) in enumerate(((-0.68, 16), (0, 0), (0.68, -16))):
            with m.dans(x, 0.78, -0.2 + (0.05 if r else 0), r):
                m.boite(0.05, 0.16, 0.05, 'noir2', 0, 0, 0, 0)
                m.boite(0.62, 0.4, 0.04, 'noir', 0, 0.12, 0, 0.01)
                m.boite(0.57, 0.35, 0.006, '#16303f', 0, 0.145, 0.024, 0, matiere='lueur')
                for k in range(8):
                    h = [[0.1, 0.13, 0.12, 0.17, 0.2, 0.19, 0.25, 0.27], [0.22, 0.2, 0.24, 0.2, 0.17, 0.18, 0.14, 0.12], [0.08, 0.2, 0.12, 0.24, 0.16, 0.27, 0.19, 0.23]][i][k]
                    m.boite(0.045, h, 0.004, ['#f2a046', '#5cc3ef', '#a78bff'][i], -0.235 + k * 0.067, 0.165, 0.03, 0, matiere='lueur')
        m.boite(0.5, 0.02, 0.17, 'noir2', 0, 0.78, 0.22, 0.006)
        m.boule(0.045, 'blanc', 0.42, 0.79, 0.22, 1, 1, 0.5, 1.3)
        m.cyl(0.05, 0.1, 'rouge', -0.8, 0.78, 0.2, 8)
    with m.dans(-5.3, 0, 5.45, 25):
        m.cyl(0.05, 0.42, 'acier3', 0, 0.05, 0, 6)
        for a in range(5):
            with m.dans(rot=72 * a):
                m.boite(0.3, 0.05, 0.05, 'noir2', 0.15, 0.03, 0, 0.01)
        m.boite(0.5, 0.09, 0.48, 'turquoise', 0, 0.46, 0, 0.03)
        m.boite(0.46, 0.5, 0.07, 'turquoise', 0, 0.62, 0.24, 0.03)
    # Les bouteilles de gaz contre le feu (on n'arrose pas des serveurs)
    for i in range(3):
        x = -7.75 + i * 0.4
        m.tour([(0.17, 0), (0.17, 1.25), (0.12, 1.42), (0.05, 1.47), (0.05, 1.6)], ['rouge', 'rouge', 'rouge', 'acier'], 12, 45, x=x, z=-5.6)
        m.tour([(0.173, 0), (0.173, 0.14)], 'jaune', 12, 40, x=x, y=0.95, z=-5.6)
        m.tube([(x, 1.6, -5.6), (x, 1.8, -5.6), (-7.9, 1.8, -5.75)], 0.025, 'acier2', 5)
    # La porte, et sa lampe de sortie
    with m.dans(-L / 2 + 0.02, 0, 3.55, 90):
        m.boite(1.15, 2.3, 0.05, 'ardoise', 0, 0, 0, 0.015)
        m.boite(0.98, 2.2, 0.05, 'turquoise', 0, 0, 0.02, 0.015)
        m.boite(0.22, 0.75, 0.02, 'vitrefonce', 0.24, 1.15, 0.045, 0.006)
        m.boite(0.05, 0.22, 0.05, 'acier', -0.36, 0.95, 0.05, 0.008)
        m.boite(0.62, 0.2, 0.04, '#2f9e64', 0, 2.42, 0.02, 0.008, matiere='lueur')
        texte(m, 'SORTIE', 0.15, '#f2fff6', 0, 2.47, 0.065, matiere='lueur')
        m.boite(0.12, 0.18, 0.04, 'noir', 0.78, 1.15, 0.01, 0.008)
        m.boite(0.05, 0.03, 0.01, '#7dfac0', 0.78, 1.26, 0.032, 0, matiere='lueur')
    # Les caméras de surveillance
    for x, z, r in ((-7.7, -5.7, 45), (7.6, -5.75, -35)):
        with m.dans(x, 3.1, z, r):
            m.boite(0.05, 0.05, 0.3, 'acier2', 0, 0, 0, 0)
            m.boite(0.16, 0.13, 0.3, 'blanc', 0, -0.09, 0.22, 0.02)
            m.boite(0.1, 0.08, 0.01, 'noir', 0, -0.065, 0.375, 0)
    # L'atelier : on remplace les puces usées
    with m.dans(6.3, 0, 4.4):
        m.boite(2.5, 0.07, 0.95, 'boisclair', 0, 0.8, 0, 0.015)
        for x in (-1.15, 1.15):
            for z in (-0.38, 0.38):
                m.boite(0.07, 0.8, 0.07, 'acier3', x, 0, z, 0.008)
        m.boite(2.2, 0.04, 0.8, 'acier2', 0, 0.22, 0, 0.008)
        # Un serveur ouvert : carte, puces, radiateurs
        m.boite(1.0, 0.06, 0.66, 'noir2', -0.45, 0.87, 0.02, 0.01)
        m.boite(0.92, 0.012, 0.58, '#3f8a68', -0.45, 0.93, 0.02, 0)
        for i in range(4):
            for j in range(2):
                m.boite(0.15, 0.07, 0.19, 'acier', -0.8 + i * 0.23, 0.94, -0.12 + j * 0.27, 0.006)
                for k in range(4):
                    m.boite(0.02, 0.05, 0.19, 'panneau', -0.855 + i * 0.23 + k * 0.036, 1.01, -0.12 + j * 0.27, 0)
        for s in (-1, 1):
            m.boite(1.0, 0.12, 0.025, 'noir3', -0.45, 0.87, 0.02 + s * 0.33, 0.004)
        # Des cartes neuves dans leur boîte, un tournevis
        for i in range(3):
            m.boite(0.34, 0.11, 0.26, 'kraft', 0.55, 0.87 + i * 0.115, -0.15 + 0.02 * i, 0.01)
        m.boite(0.12, 0.004, 0.08, 'turquoise', 0.55, 1.215, -0.12, 0)
        m.boite(0.28, 0.02, 0.03, 'orange', 0.62, 0.87, 0.27, 0.005)
        m.boite(0.2, 0.012, 0.012, 'acier', 0.86, 0.875, 0.27, 0)
    # Le chariot de matériel usagé
    with m.dans(6.9, 0, 5.45, -8):
        m.boite(1.25, 0.06, 0.62, 'acier2', 0, 0.2, 0, 0.012)
        for x in (-0.5, 0.5):
            for z in (-0.24, 0.24):
                m.tour([(0.075, -0.03), (0.075, 0.03), (0, 0.03)], 'noir', 8, 40, x=x, y=0.09, z=z, axe='z')
        m.tube([(0.6, 0.25, -0.28), (0.6, 0.95, -0.28), (0.6, 0.95, 0.28), (0.6, 0.25, 0.28)], 0.022, 'acier', 5, 0.1)
        for i, a in enumerate((3, -5, 4)):
            with m.dans(-0.1, 0.27 + i * 0.16, 0, a):
                m.boite(0.86, 0.145, 0.54, ['noir2', 'noir3', 'acier3'][i], 0, 0, 0, 0.012)
                for k in range(4):
                    m.boite(0.13, 0.08, 0.01, 'noir', -0.3 + k * 0.2, 0.035, 0.272, 0)
        m.boite(0.4, 0.02, 0.27, '#3f8a68', -0.2, 0.76, 0.02, 0)
        m.boite(0.13, 0.04, 0.13, 'noir', -0.22, 0.78, 0.02, 0)


def reseaux(m):
    """Les chemins de câbles, les tuyaux et les tracés que le jeu anime (électricité, données, eau)."""
    y = 2.98
    xe, xr = 3.95, -5.15
    echelle_a_cables(m, (xr - 0.25, y, RANG_A), (xe + 0.25, y, RANG_A))
    echelle_a_cables(m, (xr - 0.25, y, RANG_B), (xe + 0.25, y, RANG_B))
    echelle_a_cables(m, (xr, y - 0.12, -3.9), (xr, y - 0.12, RANG_A + 0.3))
    echelle_a_cables(m, (xe, y - 0.12, -5.4), (xe, y - 0.12, RANG_A + 0.3))
    echelle_a_cables(m, (-7.3, y - 0.12, -2.95), (xr + 0.2, y - 0.12, -2.95), 0.4)
    echelle_a_cables(m, (xe - 0.2, y - 0.12, -5.25), (7.6, y - 0.12, -5.25), 0.4)
    for z in (RANG_A, RANG_B):
        for i in range(6):
            for dz in (-0.2, 0.2):
                m.boite(0.04, y - HB, 0.04, 'acier3', X0 + i * PAS_BAIE + 0.45, HB, z + dz, 0)
    # Les poteaux qui portent les chemins de câbles là où il n'y a pas de baie
    for x, z in ((xr - 0.2, RANG_A), (xr - 0.2, RANG_B), (xe + 0.2, RANG_A), (xe + 0.2, RANG_B), (xr, -3.85)):
        m.boite(0.08, y - 0.1, 0.08, 'acier2', x, 0, z, 0.01)
        m.boite(0.24, 0.03, 0.24, 'acier3', x, 0, z, 0)
    yc = y + 0.09
    # Électricité : du dehors à l'onduleur, puis au-dessus des rangées
    m.chemin('elec', [(10.6, 1.4, -3.4), (8.9, 3.3, -4.6), (7.5, 3.1, -5.2), (7.5, 2.25, -5.3)])
    m.chemin('elec', [(5.15, 2.25, -5.3), (5.15, yc - 0.1, -5.22), (xe + 0.05, yc - 0.1, -5.22), (xe + 0.05, yc - 0.1, RANG_A - 0.1), (xe - 0.15, yc, RANG_A - 0.05), (X0 - 0.5, yc, RANG_A - 0.05)])
    m.chemin('elec', [(xe + 0.12, yc - 0.06, -5.1), (xe + 0.12, yc - 0.06, RANG_B - 0.1), (xe - 0.15, yc, RANG_B - 0.05), (X0 - 0.5, yc, RANG_B - 0.05)])
    m.chemin('elec', [(6.35, 2.25, -5.3), (6.35, 2.75, -5.0), (6.2, 2.75, -3.2), (5.6, 2.35, -2.6), (5.6, 1.95, -2.5)])
    # Données : la fibre du dehors, les baies réseau, puis au-dessus des rangées
    m.chemin('fibre', [(-8.05, 1.9, -1.0), (-7.85, 1.9, -1.0), (-7.85, 3.0, -1.6), (-7.4, 3.0, -2.2), (-7.4, 2.55, -2.35)])
    m.chemin('fibre', [(-7.3, 2.55, -3.5), (-7.2, yc - 0.1, -3.0), (xr, yc - 0.1, -2.95), (xr, yc - 0.1, RANG_A - 0.1), (xr + 0.25, yc, RANG_A + 0.1), (X0 + 5.4 * PAS_BAIE, yc, RANG_A + 0.1)])
    m.chemin('fibre', [(xr - 0.1, yc - 0.1, -2.9), (xr - 0.1, yc - 0.1, RANG_B - 0.1), (xr + 0.2, yc, RANG_B + 0.1), (X0 + 5.4 * PAS_BAIE, yc, RANG_B + 0.1)])
    # Eau : elle arrive froide, passe par l'échangeur, circule au-dessus des baies et repart tiède sous le plancher
    ye, zf, zc = y + 0.2, RANG_A - 0.5, RANG_A - 0.74
    m.chemin('eauFroide', [(-8.05, 0.95, 0.1), (-7.5, 0.95, 0.1), (-7.5, 1.3, 0.5)])
    m.chemin('eauFroide', [(-6.7, 1.75, 0.6), (-6.7, ye, 0.6), (-5.6, ye, zf), (3.4, ye, zf)])
    m.chemin('eauFroide', [(-5.6, ye + 0.0, zf), (-5.6, ye, RANG_B - 0.5), (3.4, ye, RANG_B - 0.5)])
    m.chemin('eauFroide', [(-5.6, ye, RANG_B - 0.4), (-5.6, ye, -5.2), (CLIMS[-1], ye, -5.2)])
    m.chemin('eauChaude', [(3.4, ye, zc), (-5.85, ye, zc), (-7.1, ye, 0.85), (-7.1, 1.75, 0.85)])
    m.chemin('eauChaude', [(3.4, ye, RANG_B - 0.74), (-5.85, ye, RANG_B - 0.74), (-5.85, ye, zc)])
    m.chemin('eauChaude', [(-6.8, 0.45, 2.1), (-6.8, -0.38, 2.3), (-6.8, -0.38, P / 2 - 0.42), (L / 2 - 0.42, -0.38, P / 2 - 0.42), (L / 2 - 0.42, -0.38, 2.6), (11.1, -0.4, 2.6)])
    m.chemin('eauFroide', [(11.1, -0.62, 2.95), (L / 2 - 0.66, -0.62, 2.95), (L / 2 - 0.66, -0.62, P / 2 - 0.66), (-6.4, -0.62, P / 2 - 0.66)])


def salle():
    m = Modele('salle', 620)
    structure(m)
    for x in CLIMS:
        climatiseur(m, x, -5.4)
        m.point('clims', x, 0, -5.4)
    baie_reseau(m, -7.4, -2.35, 90, 1)
    baie_reseau(m, -7.4, -3.5, 90, 2)
    echangeur(m, -7.0, 0.9)
    for x in (5.15, 6.35, 7.55):
        onduleur(m, x, -5.35)
    batteries(m, 5.6, -2.5)
    batteries(m, 7.25, -2.5)
    tableau(m, 6.4, 0.9)
    mobilier(m)
    reseaux(m)
    # La cloison vitrée du local électrique
    x = 4.55
    for z in (-5.9, -3.9, -1.9, 0.1, 2.0):
        m.boite(0.07, 2.7, 0.07, 'acier2', x, 0, z, 0.01)
    for y in (0.0, 2.7):
        m.boite(0.08, 0.07, 8.0, 'acier2', x, y, -1.95, 0.01)
    m.piece([(x, 0.07, 2.0), (x, 0.07, -5.9), (x, 2.7, -5.9), (x, 2.7, 2.0)], [(0, 1, 2, 3)], '#bfe6f5', 'plat', 'verre', fixe=True)
    for xx, z, l, rot in ((-1.0, 4.3, 10.4, 0), (0, 0.35, 8.4, 0), (-1.0, -3.7, 10.4, 0), (6.2, -1.0, 8.6, 90)):
        lampe(m, xx, z, l, rot)
    for z in (RANG_A, RANG_B):
        for i in range(6):
            m.point('emplacements', X0 + i * PAS_BAIE, 0, z)
    return m


def tous():
    s = salle()
    gpu, stock = baie_gpu(), baie_stockage()
    for m in (s, gpu, stock):
        m.nettoyer(dos=True, sol=False)
    # Les baies font de l'ombre dans la salle : on les y met le temps du calcul.
    presentes = Modele('presentes')
    for i in range(5):
        presentes.copie(gpu, X0 + i * PAS_BAIE, 0, RANG_A)
    for i in range(6):
        presentes.copie(stock, X0 + i * PAS_BAIE, 0, RANG_B)
    eclairer(s, (presentes,))
    eclairer(gpu, en=(X0 + 2 * PAS_BAIE, RANG_A))
    eclairer(stock, en=(X0 + 2 * PAS_BAIE, RANG_B))
    return [s, gpu, stock]
