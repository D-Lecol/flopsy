"""
Le bâtiment de la salle des serveurs, vu de dehors : fermé. Quand on entre, le jeu descend les murs et soulève le toit
(matiereCoque, dans scene/matieres.ts) : la salle de salle.py est dessous, à la même place.

Repère : le centre de la salle, y = 0 au niveau du sol du campus. Tout ce qui est au-dessus de TOIT se soulève, tout ce
qui est au-dessous descend. La caméra ne voit que les faces +z (l'entrée) et +x (les livraisons).
"""
from outils import Modele, degrade, melange

L, P = 16.9, 12.7      # l'emprise : juste autour des murs de la salle
BAS, TOIT = 0.32, 5.4  # le dessus du socle, le toit
MUR = TOIT - 0.03      # le haut des murs, juste sous le toit : ils ne partent pas du même côté
AVANT, DROITE = P / 2, L / 2


def bardage(m):
    """Les murs : un soubassement sombre, des panneaux clairs à nervures, un bandeau d'ardoise en haut."""
    m.boite(L + 0.1, 0.62, P + 0.1, 'beton3', 0, BAS - 0.02, 0, 0.03)
    mur = degrade('panneau2', 'panneau', 0.8, 3.2)
    for l, x, z, rot in ((L, 0, AVANT, 0), (P, DROITE, 0, 90)):
        m.mur(l, 3.55, mur, x, 0.9, z, rot, 0.75)
        with m.dans(x, 0, z, rot):
            n = round(l / 0.65)
            for i in range(n + 1):
                m.boite(0.05, 3.5, 0.045, 'panneau2', -l / 2 + 0.06 + i * (l - 0.12) / n, 0.92, 0.01, 0)
            m.boite(l + 0.06, 0.96, 0.1, 'ardoise2', 0, MUR - 0.96, 0, 0.02)
            m.boite(l + 0.08, 0.09, 0.13, 'turquoise', 0, MUR - 1.02, 0.01, 0.01)
    # Le dos : jamais vu, mais il fait de l'ombre.
    a, b = L / 2, P / 2
    m.piece([(-a, BAS, -b), (a, BAS, -b), (a, MUR, -b), (-a, MUR, -b)], [(3, 2, 1, 0)], 'panneau2', fixe=True)
    m.piece([(-a, BAS, -b), (-a, BAS, b), (-a, MUR, b), (-a, MUR, -b)], [(0, 1, 2, 3)], 'panneau2', fixe=True)
    # L'angle, un peu en relief
    m.boite(0.2, MUR - 0.9, 0.2, 'ardoise2', a - 0.02, 0.9, b - 0.02, 0.03)


def grille(m, l, h, x, y, z, rot=0):
    """Une prise d'air : des lames inclinées dans un cadre."""
    with m.dans(x, y, z, rot):
        m.boite(l, h, 0.1, 'acier2', 0, 0, 0.03, 0.02)
        m.boite(l - 0.16, h - 0.16, 0.02, 'noir2', 0, 0.08, 0.08, 0)
        n = round((h - 0.2) / 0.17)
        for i in range(n):
            y0 = 0.12 + i * (h - 0.24) / n
            m.piece([(-l / 2 + 0.09, y0, 0.15), (l / 2 - 0.09, y0, 0.15), (l / 2 - 0.09, y0 + 0.12, 0.09), (-l / 2 + 0.09, y0 + 0.12, 0.09)], [(0, 1, 2, 3)], 'acier')
        m.boite(0.05, h - 0.1, 0.05, 'acier2', 0, 0.05, 0.14, 0)


def entree(m):
    """Le hall : bois et verre, une marquise. Les vitres sont sombres, on ne voit rien de la salle."""
    with m.dans(4.7, 0, AVANT):
        m.boite(4.4, 0.16, 1.1, 'beton2', 0, BAS - 0.02, 0.35, 0.03)
        m.boite(4.0, 3.1, 0.62, 'boisclair', 0, BAS + 0.1, 0.24, 0.04)
        for i in range(13):
            m.boite(0.03, 3.0, 0.02, 'bois', -1.86 + i * 0.31, BAS + 0.12, 0.555, 0)
        # La baie vitrée et la porte à deux battants
        m.boite(2.5, 2.35, 0.08, 'ardoise2', -0.35, BAS + 0.14, 0.55, 0.02)
        for i, x in enumerate((-1.27, -0.66, -0.04, 0.57)):
            m.boite(0.55, 2.15, 0.04, degrade('vitrefonce', 'vitre', 0.5, 2.6), x, BAS + 0.24, 0.575, 0)
            m.piece([(x - 0.2, BAS + 0.4, 0.6), (x - 0.04, BAS + 0.4, 0.6), (x + 0.22, BAS + 2.2, 0.6), (x + 0.06, BAS + 2.2, 0.6)], [(0, 1, 2, 3)], '#a9d2de', fixe=True)
            if i in (1, 2):
                m.boite(0.04, 0.5, 0.05, 'acier', x + (0.2 if i == 1 else -0.2), BAS + 0.95, 0.62, 0.01)
        # L'interphone et sa lumière
        m.boite(0.24, 0.42, 0.05, 'noir2', 1.35, BAS + 1.05, 0.57, 0.01)
        m.boite(0.14, 0.05, 0.01, '#7dfac0', 1.35, BAS + 1.32, 0.6, 0, matiere='lueur')
        # La marquise et ses lampes
        m.boite(4.3, 0.16, 1.35, 'turquoise', 0, BAS + 3.02, 0.55, 0.03)
        m.boite(4.1, 0.03, 1.2, 'panneau', 0, BAS + 3.18, 0.55, 0)
        for x in (-1.5, 0, 1.5):
            m.boite(0.4, 0.04, 0.05, '#fff0c8', x, BAS + 3.07, 1.23, 0, matiere='lueur')
        for x in (-2.0, 2.0):
            m.boite(0.1, 3.0, 0.1, 'ardoise2', x, BAS + 0.05, 1.1, 0.01)
        for x in (-2.55, 2.55):  # deux bacs plantés
            m.boite(0.7, 0.4, 0.55, 'beton2', x, BAS - 0.02, 0.4, 0.03)
            m.boule(0.36, lambda p: melange('feuille3', 'feuille2', (p.y - 0.6) / 0.6), x, 0.95, AVANT * 0 + 0.4, 3, 1.05, 0.8, 0.85, bosses=0.3, echelle=2.4)


def facades(m):
    from salle import texte
    # L'enseigne, sur le bardage
    texte(m, 'FLOPSY', 1.25, 'ardoise2', -4.9, 2.95, AVANT + 0.03, epais=0.07)
    m.boite(4.3, 0.09, 0.05, 'turquoise', -4.9, 2.66, AVANT + 0.05, 0)
    for x in (-6.9, -4.6, -2.3):
        grille(m, 2.0, 1.25, x, 1.15, AVANT)
    for i in range(3):  # un ruban de fenêtres fumées, à droite du nom
        m.boite(0.95, 0.75, 0.05, 'ardoise2', -0.9 + i * 1.05, 3.1, AVANT + 0.02, 0.01)
        m.boite(0.83, 0.63, 0.02, degrade('vitrefonce', 'vitre', 3.0, 3.9), -0.9 + i * 1.05, 3.16, AVANT + 0.045, 0)
    entree(m)

    # Côté livraisons (+x) : la porte sectionnelle, son quai, les entrées des câbles et des tuyaux
    with m.dans(DROITE, 0, 4.55, 90):
        m.boite(2.5, 3.0, 0.1, 'ardoise2', 0, BAS + 0.05, 0.02, 0.02)
        for k in range(6):
            m.boite(2.2, 0.42, 0.06, 'acier' if k % 2 else melange('acier', 'panneau', 0.35), 0, BAS + 0.12 + k * 0.45, 0.06, 0.02)
        m.boite(2.7, 0.14, 0.5, 'turquoise', 0, BAS + 3.05, 0.2, 0.02)
        for x in (-1.32, 1.32):
            m.cyl(0.08, 0.75, 'jaune', x, BAS, 0.28, 8)
            m.boite(0.17, 0.12, 0.17, 'noir2', x, BAS + 0.4, 0.28, 0)
        m.boite(0.3, 0.1, 0.12, '#fff0c8', 0, BAS + 2.86, 0.12, 0, matiere='lueur')
    for z, y, h, l in ((-2.6, 0.38, 0.62, 0.95), (4.78, 4.05, 0.62, 0.7)):  # l'eau par le bas, l'électricité par le haut
        with m.dans(DROITE, y, -z, 90):
            m.boite(l, h, 0.16, 'acier3', 0, 0, 0.05, 0.02)
    grille(m, 2.6, 1.7, DROITE, 2.15, 0.6, 90)
    grille(m, 2.6, 1.7, DROITE, 2.15, -2.4, 90)


def centrale_d_air(m, x, z):
    """Sur le toit : une centrale de traitement d'air, avec ses deux ventilateurs."""
    from campus import ventilateur
    with m.dans(x, TOIT, z):
        for a in (-1.5, 0, 1.5):
            m.boite(0.12, 0.2, 1.9, 'acier3', a, 0.06, 0, 0)
        m.boite(3.6, 1.05, 1.95, 'panneau', 0, 0.22, 0, 0.05)
        m.boite(3.64, 0.13, 1.99, 'turquoise', 0, 1.02, 0, 0.01)
        for i in range(3):  # les portes de visite
            m.boite(1.02, 0.72, 0.03, 'panneau2', -1.15 + i * 1.15, 0.3, 0.98, 0.015)
            m.boite(0.04, 0.16, 0.05, 'acier3', -0.76 + i * 1.15, 0.55, 1.0, 0)
        for i in range(8):
            m.boite(0.03, 0.62, 0.05, 'acier2', 1.81, 0.32, -0.7 + i * 0.2, 0)
        for dx in (-0.88, 0.88):
            ventilateur(m, dx, 1.27, 0, 0.66)
        # La gaine qui plonge dans le bâtiment
        m.boite(0.9, 0.55, 1.5, 'acier', -0.6, 0.3, 1.7, 0.03)
        for k in range(4):
            m.boite(0.96, 0.61, 0.05, 'acier2', -0.6, 0.27, 1.15 + k * 0.38, 0.01)
        m.boite(1.05, 0.95, 0.75, 'acier', -0.6, 0.02, 2.75, 0.06)


def toit(m):
    l, p = L - 0.5, P - 0.5
    m.dalle(l, 0.04, p, lambda q: melange('gravier', 'beton', 0.35 + 0.25 * ((int(q.x * 1.9 + 40) * 7 + int(q.z * 1.9 + 40) * 13) % 5) / 5), 0, TOIT + 0.02, 0, 0.75, cotes=False)
    # L'acrotère, et sa couvertine
    for lo, pr, x, z in ((L + 0.1, 0.3, 0, P / 2 - 0.1), (L + 0.1, 0.3, 0, -P / 2 + 0.1), (0.3, P + 0.1, L / 2 - 0.1, 0), (0.3, P + 0.1, -L / 2 + 0.1, 0)):
        m.boite(lo, 0.45, pr, 'panneau', x, TOIT + 0.005, z, 0.02)
        m.boite(lo + 0.08, 0.09, pr + 0.1, 'ardoise', x, TOIT + 0.44, z, 0.02)
    for x in (-5.4, -0.6, 4.2):
        centrale_d_air(m, x, -3.6)
    # L'eau froide, le long des centrales d'air
    for dz, c in ((0, 'bleu'), (0.22, 'bleuclair')):
        m.tube([(-7.4, TOIT + 0.22, -5.05 + dz), (6.4, TOIT + 0.22, -5.05 + dz), (6.4, TOIT + 0.22, -1.6), (6.4, TOIT + 0.01, -1.6)] if not dz else [(-7.4, TOIT + 0.22, -4.83), (6.18, TOIT + 0.22, -4.83)], 0.085, c, 7, 0.25)
    # Une allée de dalles, pour ne pas marcher dans le gravier
    for i in range(14):
        m.boite(0.86, 0.05, 0.8, 'beton2', -6.6 + i * 0.92, TOIT + 0.04, 0.95, 0.02)
    # Des lanterneaux : du verre dépoli
    for x in (-5.6, -2.7, 0.2, 3.1):
        with m.dans(x, TOIT + 0.04, 3.4):
            m.boite(2.0, 0.28, 1.7, 'blanc', 0, 0, 0, 0.03)
            m.prisme([(-0.75, 0), (0.75, 0), (0, 0.42)], 1.8, degrade('#8fb7c4', '#cfe6ea', 5.7, 6.1), 0, 0.28, 0, 90)
            for a in (-0.92, 0, 0.92):
                m.prisme([(-0.79, 0), (0.79, 0), (0, 0.46)], 0.06, 'blanc', a, 0.28, 0, 90)
    # L'édicule de l'escalier, l'antenne
    with m.dans(6.7, TOIT, 3.9):
        m.boite(1.7, 1.75, 2.0, 'panneau', 0, 0, 0, 0.04)
        m.boite(1.9, 0.13, 2.2, 'ardoise', 0, 1.75, 0, 0.03)
        m.boite(0.8, 1.4, 0.06, 'turquoise', 0, 0.06, 1.0, 0.02)
        m.boite(0.05, 0.16, 0.06, 'acier', 0.26, 0.7, 1.05, 0)
        m.boite(0.3, 0.09, 0.1, '#fff0c8', 0, 1.55, 1.03, 0, matiere='lueur')
    with m.dans(-7.2, TOIT, 1.4):
        m.cyl(0.06, 1.9, 'acier3', 0, 0, 0, 7)
        m.tour([(0.02, 0), (0.24, 0.05), (0.42, 0.17), (0.4, 0.18), (0.22, 0.09), (0, 0.06)], ['blanc', 'blanc', 'acier', 'panneau2', 'panneau2'], 14, 50, x=0.05, y=1.25, z=0.08, axe='z')
        m.boite(0.3, 0.2, 0.3, 'acier2', 0, 0, 0, 0.02)
        m.cyl(0.05, 0.08, 'rouge', 0, 1.9, 0, 6, matiere='lueur')


def batiment():
    m = Modele('batiment', 640)
    bardage(m)
    facades(m)
    toit(m)
    return m.nettoyer(dos=True).ombrer(portee=1.6, force=0.85, rayons=40)
