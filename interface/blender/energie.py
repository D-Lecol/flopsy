"""L'énergie et l'eau autour du campus : la centrale, les pylônes, la station de pompage, la déchetterie."""
import math

from outils import Modele, degrade, melange
from ville import fenetre, porte


def barre(m, a, b, e, couleur, **k):
    m.tube([a, b], e, couleur, 4, bouts=False, **k)


def portillon(m, l, x, z, rot=0, h=1.1, couleur='acier'):
    """Un grillage : poteaux et lisses (de loin, la maille ne se voit pas)."""
    with m.dans(x, 0, z, rot):
        n = max(1, round(l / 1.8))
        for i in range(n + 1):
            m.boite(0.07, h, 0.07, 'acier3', -l / 2 + l * i / n, 0, 0, 0)
        for y in (0.25, h * 0.55, h - 0.08):
            m.boite(l, 0.035, 0.035, couleur, 0, y, 0, 0)


def cheminee_rayee(m, x, z, h, r):
    n = 7
    prof = [(r * (1.25 - 0.35 * i / n), h * i / n) for i in range(n + 1)]
    m.tour(prof + [(r * 0.62, h), (r * 0.6, h - 0.5)], ['beton2', 'beton', 'beton', 'blanc', 'rouge', 'blanc', 'rouge', 'noir3', 'noir'], 16, 40, x=x, z=z)
    for y in (h * 0.45, h * 0.86):
        m.tour([(r * 1.45, 0), (r * 1.45, 0.09), (r * 0.8, 0.09)], 'acier2', 16, 40, x=x, y=y, z=z)
    m.point('fumee', x, h, z)


def tour_hyperboloide(m, x, z, h, r):
    """La grande tour d'une centrale : l'eau y refroidit et s'évapore (l'« eau des centrales » du calcul)."""
    prof = []
    for i in range(11):
        t = i / 10
        y = 0.55 + (h - 0.55) * t
        prof.append((r * (0.62 + 0.38 * ((t - 0.74) / 0.74) ** 2 * (1 if t < 0.74 else 1.7)), y))
    m.tour(prof + [(prof[-1][0] - 0.16, h), (prof[-1][0] - 0.3, h - 1.2)], ['blanc'] * 9 + ['panneau2', 'beton2', 'beton3'], 28, 40, x=x, z=z)
    for i in range(20):
        a, b = 2 * math.pi * i / 20, 2 * math.pi * (i + 0.5) / 20
        barre(m, (x + r * 1.05 * math.cos(a), 0, z + r * 1.05 * math.sin(a)), (x + r * math.cos(b), 0.62, z + r * math.sin(b)), 0.05, 'beton2')
    m.tour([(r * 1.12, 0), (r * 1.12, 0.14), (r * 1.02, 0.16), (r * 1.0, 0.08), (0, 0.08)], ['beton', 'beton', 'beton2', 'bleu'], 28, 40, x=x, z=z)
    m.point('vapeur', x, h, z)


def centrale():
    m = Modele('centrale', 400)
    m.dalle(17.5, 0.12, 14.5, lambda p: melange('beton', 'beton2', 0.4), 0, 0, 0, 0.9)
    # La salle des machines : grand bâtiment nervuré, sheds sur le toit
    with m.dans(-1.2, 0.1, 2.6):
        m.boite(7.4, 2.7, 3.6, 'panneau', biseau=0.05)
        m.boite(7.46, 0.5, 3.66, 'ardoise', 0, 0, 0, 0.03)
        m.boite(7.5, 0.18, 3.7, 'ardoise', 0, 2.66, 0, 0.03)
        for i in range(12):
            m.boite(0.1, 2.1, 0.06, 'panneau2', -3.4 + i * 0.62, 0.52, 1.8, 0.015)
        for i in range(5):
            with m.dans(-2.9 + i * 1.45, 2.8, 0):
                m.prisme([(-0.62, 0), (0.62, 0), (0.62, 0.62)], 3.0, 'panneau2')
                m.piece([(0.625, 0.08, 1.4), (0.625, 0.08, -1.4), (0.625, 0.54, -1.4), (0.625, 0.54, 1.4)], [(0, 1, 2, 3)], 'vitre')
        m.boite(1.5, 1.5, 0.08, 'jaune', 2.5, 0.05, 1.82, 0.02)
        for j in range(4):
            m.boite(1.44, 0.04, 0.02, 'orange', 2.5, 0.35 + j * 0.32, 1.87, 0)
        for x in (-2.7, -1.6, -0.5, 0.6):
            m.boite(0.8, 0.42, 0.05, 'vitre', x, 1.75, 1.82, 0.01)
        for z in (-0.9, 0.3):
            m.boite(0.05, 0.42, 0.8, 'vitre', 3.72, 1.75, z, 0.01)
    # La chaufferie, plus haute, ses passerelles et ses conduits
    with m.dans(-1.8, 0.1, -2.4):
        m.boite(4.2, 4.8, 3.4, 'ciel', biseau=0.05)
        m.boite(4.26, 0.6, 3.46, 'ardoise', 0, 0, 0, 0.03)
        m.boite(4.3, 0.2, 3.5, 'ardoise', 0, 4.75, 0, 0.03)
        for y in (1.7, 3.1):
            m.boite(4.7, 0.08, 0.5, 'acier2', 0, y, 1.9, 0.02)
            for i in range(9):
                m.boite(0.04, 0.42, 0.04, 'jaune', -2.3 + i * 0.575, y + 0.08, 2.12, 0)
            m.boite(4.7, 0.04, 0.04, 'jaune', 0, y + 0.48, 2.12, 0)
        for x in (-1.4, 0, 1.4):
            for y in (2.1, 3.5):
                m.boite(0.7, 0.75, 0.05, 'vitre', x, y, 1.71, 0.01)
        for z in (-0.9, 0.6):
            m.boite(0.05, 3.2, 0.36, 'vitre', 2.11, 0.9, z, 0.01)
        m.boite(1.3, 0.8, 1.1, 'panneau2', -0.9, 4.95, 0.2)
        m.boite(0.8, 0.5, 1.6, 'acier2', 1.0, 4.95, -0.3)
    for x, h in ((2.3, 8.4), (4.2, 7.6)):
        m.tube([(-0.2 if x < 3 else 2.3, 3.4, -4.0), (x, 3.4, -4.0)], 0.34, 'acier2', 8)
        cheminee_rayee(m, x, -4.0, h, 0.62)
    tour_hyperboloide(m, 5.7, 1.3, 7.4, 2.45)
    m.tube([(2.6, 0.55, 1.6), (3.6, 0.55, 1.6)], 0.28, 'bleu', 8)
    m.tube([(2.6, 0.55, 2.5), (3.7, 0.55, 2.4)], 0.28, 'rouge', 8)
    # La cuve et le poste de départ de la ligne
    m.tour([(1.5, 0), (1.5, 1.7), (1.35, 1.85), (0, 2.2)], ['blanc', 'panneau2', 'panneau2'], 22, 35, x=-6.6, y=0.1, z=-3.9)
    m.tour([(1.52, 0), (1.52, 0.25)], 'turquoise', 22, 35, x=-6.6, y=1.1, z=-3.9)
    for i in range(12):
        m.boite(0.5, 0.05, 0.05, 'acier3', -6.6 + 1.62 * math.cos(-0.4 + i * 0.13), 0.2 + i * 0.15, -3.9 + 1.62 * math.sin(-0.4 + i * 0.13) + 0.0, 0)
    transformateur(m, -6.4, 1.6)
    transformateur(m, -6.4, 4.1)
    for x in (-7.6, -5.2):
        m.boite(0.14, 3.4, 0.14, 'acier2', x, 0.1, 5.7, 0.02)
    m.boite(2.7, 0.14, 0.14, 'acier2', -6.4, 3.4, 5.7, 0.02)
    m.point('depart', 3.1, 5.0, 6.1)
    for x in (2.2, 4.0):
        m.boite(0.16, 4.9, 0.16, 'acier2', x, 0.1, 6.1, 0.02)
    m.boite(2.1, 0.16, 0.16, 'acier2', 3.1, 4.9, 6.1, 0.02)
    portillon(m, 17.0, 0, 7.05)
    portillon(m, 14.1, 8.5, 0, 90)
    return m


def transformateur(m, x, z, rot=0, e=1.0):
    with m.dans(x, 0.12, z, rot, e):
        m.boite(1.7, 0.14, 1.4, 'beton2')
        m.boite(1.3, 1.15, 0.85, 'vertmachine', 0, 0.14, 0, 0.05)
        m.boite(1.36, 0.1, 0.92, 'vertmachine2', 0, 1.28, 0, 0.03)
        for c in (-1, 1):
            for i in range(6):
                m.boite(0.06, 0.85, 0.24, 'vertmachine2', -0.5 + i * 0.2, 0.28, c * 0.53, 0.01)
        for i in range(3):
            with m.dans(-0.42 + i * 0.42, 1.38, 0):
                m.tour([(0.1, 0), (0.06, 0.08), (0.1, 0.12), (0.06, 0.2), (0.09, 0.24), (0.05, 0.32), (0.07, 0.36), (0.03, 0.44), (0, 0.46)], 'cuivre', 8, 60)
        m.tour([(0.2, -0.5), (0.2, 0.5)], 'vertmachine2', 10, 40, x=0, y=1.62, z=-0.32, axe='x')
        m.boite(0.2, 0.26, 0.03, 'jaune', 0.42, 0.72, 0.68, 0)


def pylone():
    """Un pylône en treillis. La ligne arrive de -z et repart vers +z ; ses bras sont le long de x."""
    m = Modele('pylone', 410)
    h, a, b, e = 6.6, 0.8, 0.2, 0.045
    y = [0, 1.5, 2.8, 3.9, 4.9, 6.0]
    larg = [a + (b - a) * min(1, v / 5.2) for v in y]
    coins = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    for i in range(len(y) - 1):
        for k in range(4):
            p, q = coins[k], coins[(k + 1) % 4]
            A, B, C, D = [(c[0] * w, yy, c[1] * w) for c, w, yy in ((p, larg[i], y[i]), (p, larg[i + 1], y[i + 1]), (q, larg[i], y[i]), (q, larg[i + 1], y[i + 1]))]
            barre(m, A, B, e, 'acier2')
            barre(m, A, D, e * 0.6, 'acier')
            barre(m, C, B, e * 0.6, 'acier')
    for yy, l in ((4.7, 1.55), (5.8, 1.15)):
        for c in (-1, 1):
            for z in (-0.18, 0.18):
                barre(m, (0, yy, z), (c * l, yy + 0.12, 0), e * 0.9, 'acier2')
            barre(m, (0, yy + 0.55, 0), (c * l, yy + 0.12, 0), e * 0.7, 'acier')
            m.tour([(0.03, 0), (0.07, 0.06), (0.03, 0.12), (0.07, 0.18), (0.03, 0.24), (0.07, 0.3), (0.03, 0.36)], 'cuivre', 6, 60, x=c * l, y=yy - 0.26, z=0)
            m.point('accroche', c * l, yy - 0.28, 0)
    barre(m, (0, 6.0, 0), (0, h, 0), 0.05, 'acier2')
    for k in range(4):
        m.boite(0.34, 0.16, 0.34, 'beton2', coins[k][0] * a, 0, coins[k][1] * a, 0.03)
    return m


def pompage():
    """La station de pompage au bord du lac : un ponton, une petite maison technique, deux pompes."""
    m = Modele('pompage', 420)
    m.dalle(3.4, 0.16, 3.0, 'beton', 0, 0, 0, 0.7)
    m.boite(1.7, 1.35, 1.5, 'creme', -0.5, 0.12, -0.55)
    m.boite(1.95, 0.12, 1.75, 'turquoise', -0.5, 1.47, -0.55, 0.03)
    porte(m, -0.7, 0.2, couleur='turquoise', y=0.14, l=0.5, h=0.95, marche=False)
    fenetre(m, 0.35, 0.6, -0.55, 90, l=0.6, h=0.4)
    for z in (0.75, 1.15):
        m.tour([(0.2, -0.35), (0.2, 0.2), (0.12, 0.22), (0.12, 0.4)], ['bleu', 'bleu', 'acier3'], 12, 40, x=0.3, y=0.5, z=z, axe='x')
        m.boite(0.6, 0.16, 0.26, 'acier3', 0.3, 0.14, z, 0.02)
    # Le ponton et la prise d'eau, vers -x (le lac)
    for i in range(9):
        m.boite(0.4, 0.07, 1.0, 'boisclair', -1.95 - i * 0.44, 0.1, 0.9, 0.015)
    for i in range(3):
        for z in (0.45, 1.35):
            m.cyl(0.07, 1.9, 'bois', -2.3 - i * 1.5, -1.55, z, 6)
    m.tube([(0.0, 0.5, 0.95), (-1.6, 0.5, 0.95), (-5.0, 0.5, 0.95), (-5.0, -1.3, 0.95)], 0.13, 'bleu', 8, 0.3)
    m.boite(0.7, 0.7, 0.7, 'acier2', -5.0, -1.6, 0.95, 0.03)
    return m


def conteneur(k):
    m = Modele(f'conteneur-{k}', 430 + k)
    c = ['rouge', 'bleu', 'vertmachine'][k - 1]
    sombre = melange(c, 'noir', 0.25)
    m.boite(3.2, 1.4, 1.35, c, 0, 0.08, 0, 0.04)
    for i in range(13):
        m.boite(0.1, 1.16, 1.41, sombre, -1.44 + i * 0.24, 0.2, 0, 0)
    for x in (-1.55, 1.55):
        for z in (-0.63, 0.63):
            m.boite(0.12, 1.5, 0.12, sombre, x, 0.02, z, 0.015)
    for z in (-0.3, 0.3):
        m.boite(0.03, 1.2, 0.04, 'acier', 1.62, 0.18, z, 0)
        m.boite(0.04, 0.06, 0.22, 'acier', 1.63, 0.7, z, 0)
    return m


def vieux_serveur(m, x, y, z, rot=0, casse=False):
    with m.dans(x, y, z, rot):
        m.boite(0.95, 0.26, 0.7, m.alea.choice(['noir2', 'noir3', 'acier3', 'noir']), 0, 0, 0, 0.02)
        for i in range(5):
            m.boite(0.13, 0.13, 0.02, 'acier3', -0.36 + i * 0.18, 0.065, 0.352, 0)
        if casse:
            m.boite(0.4, 0.03, 0.4, '#4f9a68', 0.1, 0.27, 0, 0.005)
            m.boite(0.14, 0.05, 0.14, 'acier', 0.05, 0.3, 0.03, 0.01)


def dechetterie():
    """Le matériel usagé : des serveurs empilés, des bennes de cartes et de câbles, une pince."""
    m = Modele('dechetterie', 440)
    m.dalle(10.4, 0.12, 8.4, lambda p: melange('beton2', 'beton', 0.4), pas=0.8)
    m.copie(conteneur(1), -3.0, 0.1, -2.9)
    m.copie(conteneur(2), 0.7, 0.1, -2.9)
    m.copie(conteneur(3), -2.9, 1.55, -2.85, 4)
    # Les palettes de serveurs
    for px, pz, n in ((-3.6, 0.2, 5), (-2.1, 0.5, 4), (-3.4, 1.9, 3), (-1.9, 2.2, 6), (-0.5, 0.6, 3)):
        for i in range(4):
            m.boite(1.15, 0.05, 0.16, 'boisclair', px, 0.22, pz - 0.36 + i * 0.24, 0.01)
        for x in (-0.45, 0, 0.45):
            m.boite(0.1, 0.1, 0.9, 'bois', px + x, 0.12, pz, 0)
        for i in range(n):
            vieux_serveur(m, px + m.alea.uniform(-0.05, 0.05), 0.27 + i * 0.27, pz + m.alea.uniform(-0.05, 0.05), m.alea.uniform(-9, 9), i == n - 1)
    # Deux bennes : cartes électroniques, câbles
    for bx, bz, c, quoi in ((1.6, 2.4, 'turquoise', 'cartes'), (3.9, 0.4, 'jaune', 'cables')):
        with m.dans(bx, 0.12, bz, 90 if quoi == 'cables' else 0):
            for z in (-0.72, 0.72):
                m.prisme([(-1.0, 0), (1.0, 0), (1.3, 0.95), (-1.3, 0.95)], 0.08, c, 0, 0.05, z, biseau=0.02)
            for s in (-1, 1):
                m.prisme([(s * 1.0, 0), (s * 1.0 + 0.09, 0), (s * 1.3 + 0.09, 0.95), (s * 1.3, 0.95)], 1.5, c, 0, 0.05, 0)
            m.boite(2.3, 0.1, 1.4, 'noir3', 0, 0.5, 0, 0)
            for i in range(26):
                x, z, r = m.alea.uniform(-0.95, 0.95), m.alea.uniform(-0.5, 0.5), m.alea.uniform(0, 180)
                y = 0.58 + 0.32 * (1 - abs(x)) * m.alea.random()
                if quoi == 'cartes':
                    with m.dans(x, y, z, r):
                        with m.dans(rot=m.alea.uniform(-25, 25), axe='X'):
                            m.boite(0.42, 0.025, 0.28, m.alea.choice(['#4f9a68', '#3f8a72', '#5aa06a']), 0, 0, 0, 0)
                            m.boite(0.12, 0.05, 0.12, m.alea.choice(['noir', 'acier', 'jaune']), 0.03, 0.02, 0, 0)
                else:
                    m.tour([(0.15, 0), (0.2, 0.04), (0.15, 0.08), (0.1, 0.04)], m.alea.choice(['noir2', 'orange', 'bleu', 'gris', 'violet']), 9, 60, x=x, y=y, z=z)
    # Le chariot élévateur
    with m.dans(1.6, 0.12, 0.2, 200):
        m.boite(0.95, 0.4, 0.62, 'jaune', -0.1, 0.16, 0, 0.05)
        m.boite(0.4, 0.4, 0.6, 'jaune', -0.4, 0.5, 0, 0.05)
        for x, z in ((-0.5, -0.26), (-0.5, 0.26), (0.28, -0.26), (0.28, 0.26)):
            m.boite(0.05, 0.75, 0.05, 'noir', x, 0.55, z, 0)
        m.boite(0.95, 0.05, 0.66, 'noir2', -0.12, 1.3, 0, 0.01)
        for z in (-0.18, 0.18):
            m.boite(0.06, 1.35, 0.06, 'noir2', 0.46, 0.05, z, 0)
            m.boite(0.62, 0.04, 0.1, 'acier3', 0.8, 0.12, z, 0)
        for x in (-0.38, 0.26):
            for z in (-0.32, 0.32):
                m.tour([(0, -0.06), (0.16, -0.06), (0.16, 0.06), (0, 0.06)], 'noir', 10, 40, x=x, y=0.16, z=z, axe='z')
    portillon(m, 10.2, 0, -4.1)
    portillon(m, 8.2, -5.1, 0, 90)
    return m


def tous():
    r = [centrale(), pylone(), pompage(), dechetterie()]
    for m in r:
        m.nettoyer(dos=m.nom in ()).ombrer(portee=1.8 if m.nom == 'centrale' else 1.1, force=0.88, rayons=40)
    return r
