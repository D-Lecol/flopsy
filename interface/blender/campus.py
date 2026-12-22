"""
Le campus autour de la salle des serveurs : dalle, poste électrique, bâtiment technique et ses groupes froids, tours de
refroidissement, groupes électrogènes, réservoirs, clôture. Le centre du modèle est celui du campus (voir plan.ts).
Le bâtiment fermé qu'on voit de dehors est dans batiment.py ; la salle, qu'on découvre en y entrant, dans salle.py.
"""
import math

from energie import barre, transformateur
from outils import Modele, melange
from ville import fenetre, porte, voiture

L, P = 14.0, 10.0  # demi-largeur et demi-profondeur du campus


def ventilateur(m, x, y, z, r, axe='y'):
    """La couronne et la grille d'un ventilateur ; ses pales tournent dans le jeu (modèle « pales »)."""
    m.tour([(r * 1.14, 0), (r * 1.14, 0.12), (r * 1.02, 0.13), (r * 1.0, -0.02), (0, -0.02)], ['acier', 'acier', 'acier3', 'noir'], 18, 40, x=x, y=y, z=z)
    m.point('ventilos', x, y + 0.06, z)
    m.point('ventilosBord', x + r, y + 0.06, z)


def pales():
    """Les pales d'un ventilateur de rayon 1, à plat."""
    m = Modele('pales', 500)
    for i in range(5):
        with m.dans(rot=72 * i):
            m.piece([(0.12, 0.05, -0.1), (0.95, 0.07, -0.2), (0.97, -0.02, 0.22), (0.12, -0.02, 0.1)], [(3, 2, 1, 0)], 'acier', 'plat', fixe=True)
    m.cyl(0.16, 0.12, 'acier3', y=-0.03, n=10)
    return m


def groupe_froid(m, x, y, z):
    with m.dans(x, y, z):
        m.boite(2.15, 0.12, 1.95, 'acier3')
        m.boite(2.1, 0.78, 1.9, 'panneau', 0, 0.1, 0, 0.04)
        for s in (-1, 1):  # les ailettes, sur les côtés
            for i in range(11):
                m.boite(0.05, 0.56, 0.03, 'acier2', -0.8 + i * 0.16, 0.2, s * 0.955, 0)
        for i in range(9):
            m.boite(0.03, 0.56, 0.05, 'acier2', 1.055, 0.2, -0.7 + i * 0.175, 0)
        for dx in (-0.5, 0.5):
            ventilateur(m, dx, 0.88, 0, 0.42)


def tour_de_refroidissement(m, x, z):
    """
    Une cellule de tour de refroidissement : l'eau chaude tombe en pluie dans la tour, un grand ventilateur aspire
    l'air à travers, une partie de l'eau s'évapore (la vapeur au-dessus) et le reste, refroidi, tombe dans le bassin.
    """
    with m.dans(x, 0.2, z):
        l = 2.5
        m.boite(l + 0.35, 0.5, l + 0.35, 'beton2', 0, 0, 0, 0.04)
        m.boite(l + 0.1, 0.03, l + 0.1, 'bleu', 0, 0.49, 0, 0)
        for a in (-1, 1):
            for b in (-1, 1):
                m.boite(0.18, 3.3, 0.18, 'acier2', a * (l / 2 - 0.09), 0.5, b * (l / 2 - 0.09), 0.02)
        m.boite(l - 0.2, 1.4, l - 0.2, 'noir2', 0, 0.6, 0, 0)
        for i in range(6):  # les persiennes, par où l'air entre
            y = 0.72 + i * 0.22
            for rot in (0, 90, 180, 270):
                with m.dans(rot=rot):
                    m.piece([(-l / 2 + 0.16, y, l / 2 + 0.03), (l / 2 - 0.16, y, l / 2 + 0.03), (l / 2 - 0.16, y + 0.15, l / 2 - 0.13), (-l / 2 + 0.16, y + 0.15, l / 2 - 0.13)],
                            [(0, 1, 2, 3)], 'bleuclair')
        m.boite(l, 1.6, l, 'panneau', 0, 2.1, 0, 0.04)
        for rot in (0, 90):
            with m.dans(rot=rot):
                for i in range(4):
                    m.boite(0.05, 1.5, 0.03, 'panneau2', -0.75 + i * 0.5, 2.15, l / 2 + 0.01, 0)
                m.boite(l + 0.03, 0.2, 0.03, 'turquoise', 0, 3.2, l / 2 + 0.01, 0)
        m.boite(l + 0.12, 0.1, l + 0.12, 'acier', 0, 3.68, 0, 0.02)
        m.tour([(1.08, 0), (0.95, 0.25), (1.05, 0.85), (0.96, 0.86), (0.88, 0.25), (0.9, 0.15), (0, 0.15)], ['blanc', 'blanc', 'panneau2', 'noir3', 'noir2', 'noir'], 22, 40, y=3.76)
        m.point('ventilos', 0, 4.12, 0)
        m.point('ventilosBord', 0.86, 4.12, 0)
        m.point('vapeur', 0, 4.6, 0)


def groupe_electrogene(m, x, z):
    with m.dans(x, 0.2, z):
        m.boite(2.5, 0.16, 1.5, 'beton2')
        m.boite(2.25, 1.3, 1.25, 'vertmachine', 0, 0.16, 0, 0.05)
        m.boite(2.3, 0.1, 1.3, 'vertmachine2', 0, 1.42, 0, 0.03)
        m.boite(2.27, 0.1, 1.27, 'jaune', 0, 0.42, 0, 0.01)
        for i in range(7):
            m.boite(0.62, 0.05, 0.03, 'vertmachine2', -0.6, 0.66 + i * 0.09, 0.63, 0)
        m.boite(0.6, 0.72, 0.03, 'vertmachine2', 0.45, 0.6, 0.625, 0.01)
        m.boite(0.05, 0.12, 0.04, 'noir', 0.68, 0.92, 0.645, 0)
        for i in range(6):
            m.boite(0.03, 0.08, 0.8, 'noir2', 1.135, 0.62 + i * 0.11, 0, 0)
        m.tour([(0.13, 0), (0.13, 0.75), (0.17, 0.76), (0.17, 0.85), (0.12, 0.86), (0.1, 0.7)], ['acier3', 'acier3', 'acier3', 'acier3', 'noir'], 10, 40, x=0.65, y=1.5, z=-0.25)
        m.tour([(0.22, -0.45), (0.22, 0.45)], 'acier2', 10, 40, x=-0.1, y=1.72, z=-0.25, axe='x')


def reservoir(m, x, z):
    m.tour([(0.98, 0), (0.98, 0.12), (0.92, 0.14), (0.92, 2.35), (0.8, 2.52), (0, 2.75)], ['beton2', 'beton2', 'blanc', 'panneau2', 'panneau2'], 22, 35, x=x, y=0.2, z=z)
    m.tour([(0.93, 0), (0.93, 0.3)], 'bleu', 22, 35, x=x, y=1.55, z=z)
    for i in range(8):
        m.boite(0.26, 0.03, 0.03, 'acier3', x + 0.5, 0.5 + i * 0.26, z + 0.86, 0)
    for d in (-0.14, 0.14):
        m.boite(0.03, 2.4, 0.03, 'acier3', x + 0.5 + d, 0.35, z + 0.87, 0)


def cloture(m):
    """Le grillage du campus : des poteaux fins, un muret, un portail coulissant devant."""
    bords = [((-L, -P), (L, -P)), ((L, -P), (L, P)), ((L, P), (-L, P)), ((-L, P), (-L, -P))]
    for (ax, az), (bx, bz) in bords:
        lo = math.hypot(bx - ax, bz - az)
        n = round(lo / 2)
        rot = -math.degrees(math.atan2(bz - az, bx - ax))
        with m.dans((ax + bx) / 2, 0.2, (az + bz) / 2, rot):
            m.boite(lo, 0.16, 0.16, 'beton2', 0, 0, 0, 0.02)
            for i in range(n):
                m.boite(0.05, 1.2, 0.05, 'acier2', -lo / 2 + lo * i / n, 0.1, 0, 0)
            for y in (0.55, 0.9, 1.25):
                m.boite(lo, 0.025, 0.025, 'acier', 0, y, 0, 0)
    for x in (-L + 0.1, L - 0.1):
        for z in (-P + 0.1, P - 0.1):
            m.boite(0.18, 1.6, 0.18, 'acier3', x, 0.2, z, 0.02)
            m.boite(0.22, 0.12, 0.3, 'blanc', x, 1.8, z, 0.02)


def campus():
    m = Modele('campus', 510)
    # La dalle, plus claire autour de la salle ; les allées de service sont en enrobé.
    def sol(p):
        voie = (3.6 < p.x < 4.9) or (3.1 < p.z < 4.6 and p.x < 4.9)
        return melange('beton', 'asphalte', 0.55) if voie else melange('beton', 'beton2', 0.25)
    m.dalle(2 * L, 0.2, 2 * P, sol, pas=0.5)
    cloture(m)
    # Le socle de la salle des serveurs
    m.boite(17.0, 0.22, 13.0, 'beton2', -5, 0.12, -3, 0.05)

    # Le poste électrique
    m.dalle(8.8, 0.06, 5.4, 'gravier', 9.2, 0.2, -6.7, 0.6)
    for x in (6.6, 9.2, 11.8):
        transformateur(m, x, -5.9, e=1.05)
    for x in (6.2, 12.2):
        for z in (-0.16, 0.16):
            barre(m, (x, 0.2, -8.7 + z * 3), (x, 5.3, -8.7 + z), 0.06, 'acier2')
        for i in range(5):
            barre(m, (x, 0.6 + i * 0.9, -9.1 + i * 0.07), (x, 1.5 + i * 0.9, -8.3 - i * 0.07), 0.035, 'acier')
    m.boite(6.3, 0.16, 0.3, 'acier2', 9.2, 5.2, -8.7, 0.02)
    for x in (7.4, 9.2, 11.0):
        m.tour([(0.03, 0), (0.09, 0.07), (0.04, 0.13), (0.09, 0.2), (0.04, 0.26), (0.09, 0.33), (0.03, 0.4)], 'cuivre', 7, 60, x=x, y=4.78, z=-8.7)
        barre(m, (x, 4.8, -8.7), (x - 0.7 * (x - 9.2) / 1.8 * -0.45, 2.2, -5.9), 0.025, 'noir3')
    m.point('portique', 9.2, 4.76, -8.7)
    m.boite(1.5, 1.7, 1.0, 'panneau', 6.0, 0.2, -3.6)
    m.boite(1.7, 0.1, 1.2, 'ardoise', 6.0, 1.9, -3.6, 0.02)
    m.boite(0.5, 1.2, 0.04, 'porte', 5.9, 0.3, -3.09, 0.01)
    m.piece([(6.3, 1.2, -3.08), (6.6, 1.2, -3.08), (6.45, 1.5, -3.08)], [(0, 1, 2)], 'jaune')

    # Les tours de refroidissement
    for x in (7.3, 10.2):
        tour_de_refroidissement(m, x, -0.9)
    with m.dans(12.4, 0.2, -0.9):  # le local des pompes, au pied des tours
        m.boite(1.5, 1.3, 2.2, 'panneau2', 0.1, 0, 0)
        m.boite(1.7, 0.1, 2.4, 'turquoise', 0.1, 1.3, 0, 0.02)
        for z in (-0.5, 0.5):
            m.tour([(0.2, -0.4), (0.2, 0.3)], 'bleu', 10, 40, x=0.1, y=1.65, z=z, axe='z')
    m.tube([(8.7, 0.65, 0.75), (12.4, 0.65, 0.75), (12.4, 1.0, 0.75)], 0.14, 'bleu', 8, 0.25)

    # Le bâtiment technique : onduleurs de secours, bureaux ; ses groupes froids sur le toit
    with m.dans(9, 0.2, 6.1):
        m.boite(8.2, 0.3, 5.6, 'ardoise', 0, 0, 0, 0.03)
        m.boite(8, 3.3, 5.4, 'blanc', 0, 0.2, 0, 0.05)
        m.boite(8.04, 0.75, 5.44, 'vitrefonce', 0, 2.1, 0, 0.02)
        for i in range(9):
            m.boite(0.08, 0.8, 0.05, 'blanc', -4 + i, 2.08, 2.73, 0)
        for i in range(6):
            m.boite(0.05, 0.8, 0.08, 'blanc', 4.03, 2.08, -2.2 + i * 0.9, 0)
        for i, c in enumerate(('allume', 'allume', 'allume')):
            m.boite(0.86, 0.68, 0.02, c, [-2.5, 0.5, 2.5][i], 2.13, 2.725, 0, matiere='lueur')
        m.boite(8.3, 0.24, 5.7, 'ardoise', 0, 3.48, 0, 0.04)
        m.boite(7.9, 0.04, 5.3, 'gravier', 0, 3.7, 0, 0)
        for x in (-2.55, 0, 2.55):
            for z in (-1.28, 1.28):
                groupe_froid(m, x, 3.74, z)
        m.tube([(-3.8, 3.9, 0), (3.7, 3.9, 0)], 0.07, 'bleu', 6)
        porte(m, -3.0, 2.72, couleur='turquoise', y=0.2, l=0.8, h=1.3, auvent='ardoise')
        for x in (-1.4, -0.4, 0.6):
            fenetre(m, x, 0.75, 2.71, l=0.7, h=0.7)
        m.boite(1.7, 1.55, 0.07, 'acier', 2.6, 0.2, 2.71, 0.02)
        for j in range(4):
            m.boite(1.64, 0.03, 0.02, 'acier2', 2.6, 0.5 + j * 0.32, 2.76, 0)
        for z in (-1.4, 0.2, 1.6):
            fenetre(m, 4.0, 0.75, z, 90, l=0.8, h=0.7)
        # La parabole et l'antenne
        m.boite(0.08, 0.6, 0.08, 'acier3', -3.7, 3.7, 2.4, 0)

    # Les secours : groupes électrogènes et cuve de fuel
    for x in (-12.2, -9.3, -6.4, -3.5):
        groupe_electrogene(m, x, 6.0)
    m.tour([(0, -1.9), (0.5, -1.85), (0.72, -1.6), (0.72, 1.6), (0.5, 1.85), (0, 1.9)], ['kraft', 'kraft', 'creme', 'kraft', 'kraft'], 18, 40, x=-10.6, y=1.15, z=8.5, axe='x')
    for x in (-11.7, -9.5):
        m.boite(0.3, 0.6, 1.2, 'beton2', x, 0.2, 8.5, 0.03)
    # L'eau : deux réservoirs tampons
    reservoir(m, -0.4, 6.6)
    reservoir(m, 1.9, 6.6)
    m.tube([(-0.4, 0.6, 7.5), (-0.4, 0.6, 8.0), (1.9, 0.6, 8.0), (1.9, 0.6, 7.5)], 0.12, 'bleu', 8, 0.2)
    # Le parking : une livraison, deux voitures
    for i in range(5):
        m.boite(0.06, 0.012, 1.7, 'blanc', -7.0 + i * 1.25, 0.2, 8.7, 0)
    m.copie(voiture(2), -6.35, 0.2, 8.75, 90)
    m.copie(voiture(3), -3.85, 0.2, 8.7, 90)
    # Un peu de vert
    for x, z in ((-13.2, 8.9), (-13.2, 4.6), (3.7, 8.9), (13.3, 2.6)):
        m.boite(0.9, 0.35, 0.9, 'beton2', x, 0.2, z, 0.04)
        m.boule(0.52, lambda p: melange('feuille3', 'feuille2', (p.y - 0.5) / 0.9), x, 0.85, z, 3, bosses=0.25, echelle=2)
    return m


def tous():
    from batiment import batiment
    c, p = campus(), pales()
    c.nettoyer().ombrer(portee=1.8, force=0.9, rayons=44)
    return [c, p, batiment()]
