"""La ville et la ferme : maisons, immeuble, école, mairie, château d'eau, voitures, ferme, clôtures."""
import math

from outils import Modele, deux_faces, melange


def fenetre(m, x, y, z, rot=0, l=0.62, h=0.72, volets=None, allumee=False, cadre='blanc'):
    """Une fenêtre posée sur un mur (x, z : son centre ; rot : vers où elle regarde, 0 = vers +z)."""
    with m.dans(x, y, z, rot):
        m.boite(l + 0.14, h + 0.14, 0.05, cadre, 0, -0.07, 0.02, 0.015)
        m.piece([(-l / 2, 0, 0.05), (l / 2, 0, 0.05), (l / 2, h, 0.05), (-l / 2, h, 0.05)], [(0, 1, 2, 3)], 'allume' if allumee else 'vitre', matiere='lueur' if allumee else 'mat')
        if not allumee:  # un reflet en biais
            m.piece([(-l * 0.3, 0.02, 0.056), (-l * 0.05, 0.02, 0.056), (l * 0.32, h - 0.02, 0.056), (l * 0.07, h - 0.02, 0.056)], [(0, 1, 2, 3)], '#b9dbe4')
        m.boite(0.045, h, 0.03, cadre, 0, 0, 0.045, 0)
        m.boite(l, 0.045, 0.03, cadre, 0, h * 0.55, 0.045, 0)
        m.boite(l + 0.22, 0.06, 0.12, cadre, 0, -0.11, 0.05, 0.015)
        if volets:
            for c in (-1, 1):
                m.boite(l * 0.42, h + 0.08, 0.05, volets, c * (l * 0.74 + 0.05), -0.04, 0.03, 0.015)


def porte(m, x, z, rot=0, couleur='porte', y=0.0, l=0.62, h=1.25, marche=True, auvent=None):
    with m.dans(x, y, z, rot):
        m.boite(l + 0.16, h + 0.1, 0.07, 'blanc', 0, 0, 0.02, 0.015)
        m.boite(l, h, 0.06, couleur, 0, 0, 0.05, 0.02)
        m.boite(l * 0.6, h * 0.3, 0.02, 'vitre', 0, h * 0.58, 0.08, 0)
        m.boite(0.06, 0.06, 0.04, 'jaune', l * 0.33, h * 0.42, 0.09, 0)
        if marche:
            m.boite(l + 0.4, 0.14, 0.42, 'beton2', 0, -y, 0.25, 0.03)
        if auvent:
            m.boite(l + 0.5, 0.07, 0.55, auvent, 0, h + 0.2, 0.25, 0.02)
            for c in (-1, 1):
                m.boite(0.06, h + 0.2, 0.06, 'blanc', c * (l / 2 + 0.18), 0, 0.46, 0.01)


def cheminee(m, x, y, z, couleur='brique', h=0.8):
    m.boite(0.36, h, 0.36, couleur, x, y, z, 0.02)
    m.boite(0.46, 0.09, 0.46, 'beton2', x, y + h, z, 0.02)
    m.cyl(0.09, 0.16, 'noir3', x, y + h + 0.09, z, 8, biseau=0)


def panneaux(m, l, p, h, x, y, z, n=3, rang=2):
    """Des panneaux solaires sur le pan de toit qui regarde +z."""
    import math
    from mathutils import Matrix
    a = math.atan2(h, p / 2)
    m.pile.append(m.pile[-1] @ Matrix.Translation((x, y + h, z)) @ Matrix.Rotation(a, 4, 'X'))
    lp, pp = l / n, 0.62
    for i in range(n):
        for j in range(rang):
            m.boite(lp - 0.06, 0.05, pp - 0.05, '#3a5a80', (i - (n - 1) / 2) * lp, 0.13, 0.42 + j * pp, 0.015)
            m.boite(lp - 0.16, 0.012, 0.015, '#9fc0dc', (i - (n - 1) / 2) * lp, 0.178, 0.42 + j * pp, 0)
    m.pile.pop()


def maison(k):
    m = Modele(f'maison-{k}', 200 + k)
    mur, toit, por, vol = [('creme', 'tuile', 'porte', 'porte'), ('ocre', 'ardoise', 'porte2', None), ('rose', 'tuile2', 'porte', None), ('ciel', 'ardoise2', 'porte2', 'blanc'),
                           ('sauge', 'tuile', 'boisfonce', 'boisfonce'), ('creme', 'toitvert', 'porte2', None), ('brique', 'ardoise', 'blanc', 'blanc')][k - 1]
    if k in (1, 5):  # la maison simple, à un étage et pignon
        l, p, h = 3.5, 2.7, 1.75
        m.boite(l + 0.12, 0.18, p + 0.12, 'soubassement')
        m.boite(l, h, p, mur, y=0.1)
        m.toit(l, p, 1.35, toit, y=h + 0.08, pignon=mur)
        cheminee(m, -0.95, h + 0.55, -0.45)
        porte(m, 0, p / 2, couleur=por, y=0.14, auvent=toit if k == 5 else None)
        for x in (-1.15, 1.15):
            fenetre(m, x, 0.72, p / 2, volets=vol, allumee=k == 5 and x > 0)
        fenetre(m, l / 2, 0.72, -0.1, 90, l=0.9)
        fenetre(m, l / 2, 2.0, 0, 90, l=0.42, h=0.5)
        fenetre(m, -l / 2, 0.72, -0.1, -90)
        fenetre(m, -l / 2, 2.0, 0, -90, l=0.42, h=0.5)
        for x in (-0.8, 0.9):
            fenetre(m, x, 0.72, -p / 2, 180)
        if k == 1:
            panneaux(m, 1.9, p, 1.35, 0.6, h + 0.08, 0)
    elif k in (2, 6):  # la maison en L, avec garage
        l, p, h = 2.7, 2.6, 2.5
        m.boite(l + 0.12, 0.18, p + 0.12, 'soubassement', -0.55)
        m.boite(l, h, p, mur, -0.55, 0.1)
        m.toit(p, l, 1.1, toit, -0.55, h + 0.08, 0, 90, pignon=mur)
        m.boite(1.55, 1.5, 2.1, mur, 1.5, 0.05, -0.1)
        m.boite(1.75, 0.14, 2.3, toit, 1.5, 1.55, -0.1)
        m.boite(1.05, 1.05, 0.05, 'blanc', 1.55, 0.06, 0.97, 0.015)
        for j in range(3):
            m.boite(0.97, 0.03, 0.02, 'panneau2', 1.55, 0.36 + j * 0.27, 1.0, 0)
        porte(m, -0.1, p / 2, couleur=por, y=0.14, auvent=toit)
        fenetre(m, -1.25, 0.68, p / 2, l=0.7, volets=vol)
        for x in (-1.2, 0.05):
            fenetre(m, x, 1.75, p / 2, volets=vol, h=0.6, allumee=x > 0 and k == 2)
        fenetre(m, -0.55, 2.75, p / 2, l=0.36, h=0.4)
        fenetre(m, 0.8, 1.85, 0.1, 90, h=0.55)
        fenetre(m, 2.28, 0.6, -0.1, 90, h=0.6)
        for z in (-0.6, 0.6):
            fenetre(m, -1.9, 0.72, z, -90)
        fenetre(m, -0.55, 1.6, -p / 2, 180)
        cheminee(m, -1.35, h + 0.3, -0.6, 'creme')
        m.boite(1.5, 0.04, 1.4, 'beton', 1.55, 0, 1.75, 0)
    elif k in (3, 7):  # la maison de ville : haute et étroite, avec lucarne
        l, p, h = 2.6, 2.9, 3.1
        m.boite(l + 0.12, 0.22, p + 0.12, 'soubassement')
        m.boite(l, h, p, mur, y=0.1)
        m.boite(l + 0.06, 0.09, p + 0.06, 'blanc', y=1.62)
        m.toit(l, p, 1.25, toit, y=h + 0.08, pignon=mur)
        porte(m, -0.65, p / 2, couleur=por, y=0.16)
        fenetre(m, 0.55, 0.72, p / 2, l=0.85, h=0.75)
        for x in (-0.62, 0.62):
            fenetre(m, x, 2.05, p / 2, volets=vol, l=0.52, h=0.75, allumee=k == 3 and x < 0)
        for z in (-0.7, 0.7):
            fenetre(m, l / 2, 0.75, z, 90, l=0.55)
            fenetre(m, l / 2, 2.05, z, 90, l=0.55)
            fenetre(m, -l / 2, 2.05, z, -90, l=0.55)
        fenetre(m, 0, 0.8, -p / 2, 180)
        # La lucarne
        m.boite(0.8, 0.75, 0.9, mur, 0, h + 0.4, 0.72, 0.02)
        m.toit(0.9, 0.8, 0.36, toit, 0, h + 1.15, 0.7, 90, debord=0.1, epais=0.07, pignon=mur)
        fenetre(m, 0, h + 0.52, 1.17, l=0.4, h=0.45)
        cheminee(m, 0.85, h + 0.5, -0.7)
    else:  # la grande maison : deux corps, un balcon, un perron
        m.boite(3.6, 0.18, 2.5, 'soubassement', 0, 0, -0.15)
        m.boite(3.5, 1.8, 2.4, mur, 0, 0.1, -0.15)
        m.toit(3.5, 2.4, 1.15, toit, 0, 1.88, -0.15, pignon=mur)
        m.boite(1.5, 2.3, 1.2, mur, -0.8, 0.1, 1.05)
        m.toit(1.6, 1.5, 0.75, toit, -0.8, 2.38, 0.95, 90, pignon=mur)
        fenetre(m, -0.8, 0.7, 1.65, l=0.75, volets=vol)
        fenetre(m, -0.8, 1.65, 1.65, l=0.5, h=0.55, allumee=True)
        porte(m, 0.75, 1.05, couleur=por, y=0.14, auvent=toit)
        fenetre(m, 1.42, 0.75, 1.05, l=0.36)
        fenetre(m, 1.75, 0.72, -0.15, 90, l=0.9)
        fenetre(m, 1.75, 2.05, -0.15, 90, l=0.42, h=0.45)
        fenetre(m, -1.75, 0.72, -0.3, -90)
        for x in (-0.9, 0.9):
            fenetre(m, x, 0.75, -1.35, 180)
        cheminee(m, 1.15, 2.4, -0.7)
        panneaux(m, 1.5, 2.4, 1.15, 0.95, 1.88, -0.15, 2, 1)
    return m


def immeuble():
    m = Modele('immeuble', 220)
    l, p, etages = 3.9, 3.2, 4
    m.boite(l + 0.2, 0.2, p + 0.2, 'soubassement')
    m.boite(l, 1.35, p, 'brique', y=0.1)
    m.boite(l - 0.02, (etages - 1) * 1.15, p - 0.02, 'creme', y=1.42)
    m.boite(l + 0.16, 0.16, p + 0.16, 'blanc', y=1.38)
    haut = 1.42 + (etages - 1) * 1.15
    m.boite(l + 0.2, 0.18, p + 0.2, 'blanc', y=haut)
    m.boite(l - 0.2, 0.06, p - 0.2, 'gravier', y=haut + 0.15)
    for e in range(etages - 1):
        y = 1.72 + e * 1.15
        for x in (-1.25, 0, 1.25):
            fenetre(m, x, y, p / 2, l=0.62, h=0.7, allumee=(e * 3 + int(x * 2)) % 4 == 1)
        for z in (-0.95, 0, 0.95):
            fenetre(m, l / 2, y, z, 90, l=0.52, h=0.7, allumee=(e + int(z * 2)) % 3 == 1)
        for z in (-0.8, 0.8):
            fenetre(m, -l / 2, y, z, -90, h=0.7)
        if e:  # un balcon
            m.boite(1.05, 0.07, 0.45, 'beton2', 1.25, y - 0.2, p / 2 + 0.22, 0.015)
            m.boite(1.05, 0.34, 0.04, 'porte', 1.25, y - 0.13, p / 2 + 0.43, 0.01)
    # Le commerce du rez-de-chaussée et son store
    m.boite(1.9, 0.85, 0.05, 'vitrefonce', 0.7, 0.28, p / 2, 0.015)
    m.boite(2.05, 0.1, 0.06, 'blanc', 0.7, 1.12, p / 2, 0.01)
    for i in range(6):
        with m.dans(0.7 - 0.83 + i * 0.333, 1.2, p / 2 + 0.02):
            m.piece([(-0.166, 0, 0), (0.166, 0, 0), (0.166, -0.24, 0.5), (-0.166, -0.24, 0.5)] * 2, deux_faces([(3, 2, 1, 0)], 4), 'rouge' if i % 2 else 'blanc')
    porte(m, -1.25, p / 2, couleur='porte', y=0.14)
    m.boite(1.0, 0.6, 0.8, 'panneau2', -0.9, haut + 0.18, -0.5)
    m.cyl(0.3, 0.55, 'acier', 0.9, haut + 0.18, 0.3, 10)
    return m


def ecole():
    """L'école : c'est là que se trouvent les joueurs. Un long bâtiment, un clocheton avec l'horloge, un drapeau, un préau."""
    m = Modele('ecole', 230)
    m.boite(7.2, 0.2, 2.9, 'soubassement', 0, 0, -0.4)
    m.boite(7.0, 2.3, 2.7, 'ocre', 0, 0.1, -0.4)
    m.toit(7.0, 2.7, 1.1, 'tuile', 0, 2.38, -0.4, pignon='ocre')
    m.boite(1.9, 3.1, 3.2, 'creme', 0, 0.1, -0.25)
    m.toit(3.2, 1.9, 0.85, 'tuile', 0, 3.18, -0.25, 90, pignon='creme')
    m.boite(0.9, 0.7, 0.9, 'blanc', 0, 3.8, -0.4)
    m.tour([(0.82, 0), (0, 0.95)], 'ardoise', 4, 10, y=4.48, z=-0.4, dephasage=0.5)
    m.tour([(0.34, 0), (0.34, 0.05), (0, 0.05)], ['bois', 'blanc'], 14, 40, y=3.0, z=1.37, axe='z')
    m.boite(0.04, 0.22, 0.02, 'noir', 0, 3.0, 1.43, 0)
    m.boite(0.17, 0.04, 0.02, 'noir', 0.07, 2.98, 1.43, 0)
    porte(m, 0, 1.35, couleur='porte', y=0.14, l=0.95, h=1.4, auvent='tuile')
    for x in (-3.0, -2.2, -1.4, 1.4, 2.2, 3.0):
        fenetre(m, x, 0.8, 0.95, l=0.58, h=1.0, allumee=x in (-2.2, 3.0))
    for z in (-1.1, 0.2):
        fenetre(m, 3.5, 0.8, z, 90, l=0.6, h=1.0)
        fenetre(m, -3.5, 0.8, z, -90, l=0.6, h=1.0)
    panneaux(m, 2.2, 2.7, 1.1, 2.2, 2.38, -0.4, 4, 2)
    # La cour : marelle, bancs, mât
    m.dalle(7.4, 0.05, 2.6, 'trottoir', 0, 0, 2.3, 0.9)
    for i, c in enumerate(('jaune', 'bleuclair', 'rouge', 'jaune', 'bleuclair')):
        m.boite(0.34, 0.012, 0.34, c, 1.7 + i * 0.38, 0.05, 2.5, 0)
    for x in (-2.6, -1.5):
        m.boite(0.8, 0.06, 0.24, 'boisclair', x, 0.32, 2.9, 0.02)
        for c in (-0.3, 0.3):
            m.boite(0.06, 0.32, 0.2, 'acier3', x + c, 0, 2.9, 0)
    m.cyl(0.035, 3.6, 'blanc', -3.3, 0, 1.7, 6)
    for i, c in enumerate(('#3d63a8', 'blanc', 'rouge')):
        m.boite(0.3, 0.55, 0.03, c, -3.12 + i * 0.3, 2.95, 1.7, 0)
    return m


def mairie():
    m = Modele('clocher', 240)
    m.boite(3.0, 0.2, 4.2, 'soubassement', 0, 0, -0.3)
    m.boite(2.8, 2.4, 4.0, 'creme', 0, 0.1, -0.3)
    m.toit(4.0, 2.8, 1.5, 'ardoise', 0, 2.48, -0.3, 90, pignon='creme')
    m.boite(1.5, 4.6, 1.4, 'creme', 0, 0.1, 1.7)
    m.boite(1.66, 0.16, 1.56, 'blanc', 0, 4.65, 1.7)
    m.boite(1.3, 0.9, 1.2, 'creme', 0, 4.8, 1.7)
    m.boite(1.5, 0.12, 1.4, 'blanc', 0, 5.7, 1.7)
    m.tour([(1.12, 0), (0.5, 0.9), (0, 2.6)], 'ardoise', 4, 10, y=5.8, z=1.7, dephasage=0.5)
    m.boule(0.1, 'jaune', 0, 8.45, 1.7, 1)
    for x, z, r in ((0, 2.31, 0), (0.66, 1.7, 90)):
        with m.dans(x, 4.95, z, r):
            m.boite(0.5, 0.6, 0.03, 'noir3', 0, 0, 0, 0)
    m.tour([(0.4, 0), (0.4, 0.05), (0, 0.05)], ['bois', 'blanc'], 14, 40, y=3.9, z=2.4, axe='z')
    m.boite(0.05, 0.28, 0.02, 'noir', 0, 3.9, 2.46, 0)
    m.boite(0.2, 0.05, 0.02, 'noir', 0.08, 3.88, 2.46, 0)
    porte(m, 0, 2.4, couleur='boisfonce', y=0.14, l=0.8, h=1.5)
    for z in (-1.7, -0.5, 0.6):
        fenetre(m, 1.4, 0.9, z, 90, l=0.45, h=1.1)
        fenetre(m, -1.4, 0.9, z, -90, l=0.45, h=1.1)
    return m


def chateau_eau():
    m = Modele('chateau-eau', 250)
    m.tour([(1.05, 0), (0.75, 0.8), (0.62, 3.4), (0.85, 4.4), (1.75, 5.5), (1.85, 5.75), (1.85, 7.0), (1.7, 7.2), (0.4, 7.75), (0, 7.8)],
           ['beton2', 'beton', 'beton', 'beton', 'blanc', 'bleuclair', 'blanc', 'beton', 'beton'], 20, 30)
    m.boite(0.5, 1.0, 0.08, 'porte', 0, 0, 0.92, 0.02)
    for i in range(3):
        m.boite(0.26, 0.4, 0.05, 'vitre', 0, 1.6 + i * 0.8, 0.68, 0.01)
    m.cyl(0.03, 0.8, 'acier3', 0.2, 7.7, 0, 5)
    return m


def pont():
    """Le pont de pierre de la rue principale, le long de x. Le jeu connaît sa courbe (PONT et chaussee, dans plan.ts)."""
    m = Modele('pont', 255)
    long, bombe, porte, large = 8.5, 1.2, 5.3, 1.72
    tablier = lambda x: bombe * (1 - min(1, abs(x) / long) ** 2) ** 2
    voute = lambda x: -1.25 + 2.02 * max(0.0, 1 - (x / porte) ** 2) ** 0.5  # le dessous de l'arche
    pierre = lambda p: melange('roche', 'creme', 0.35 + 0.3 * m.alea.random() + 0.12 * p.y)
    n = 30
    xs = [-long + 2 * long * i / n for i in range(n + 1)]
    xs = sorted(xs + [-porte, porte])

    def bande(x, bas, haut, z, p, couleur):
        """Un mur le long du pont, dont le bas et le haut suivent des courbes."""
        s = []
        for a in x:
            s += [(a, bas(a), z + p / 2), (a, haut(a), z + p / 2), (a, haut(a), z - p / 2), (a, bas(a), z - p / 2)]
        f = []
        for i in range(len(x) - 1):
            for k in range(4):
                q = (k + 1) % 4
                f.append((4 * i + k, 4 * i + 4 + k, 4 * i + 4 + q, 4 * i + q))
        e = 4 * (len(x) - 1)
        m.piece(s, f + [(0, 1, 2, 3), (e + 3, e + 2, e + 1, e)], couleur, 'plat')

    # Un mur de chaque côté, percé par l'arche ; le tablier entre les deux ; un couronnement clair.
    for c in (-1, 1):
        bande(xs, lambda x: voute(x) if abs(x) < porte else -1.25, lambda x: tablier(x) + 0.5, c * large, 0.28, pierre)
        bande(xs, lambda x: tablier(x) + 0.5, lambda x: tablier(x) + 0.6, c * large, 0.4, 'creme')
        # Les pierres taillées de l'arche.
        for i in range(17):
            a = math.pi * (i + 0.5) / 17
            x, y = porte * math.cos(a), -1.25 + 2.02 * math.sin(a)
            if y > -0.75:
                with m.dans(x, y, c * (large + 0.13), math.degrees(math.atan2(2.02 * math.cos(a), porte * math.sin(a))) * -1, axe='Z'):
                    m.boite(0.84, 0.3, 0.1, 'creme', 0, 0, 0, 0.03)
        for x in (-long, long):
            m.boite(0.52, 1.0, 0.52, pierre, x, -0.2, c * large, 0.05)
            m.boite(0.62, 0.12, 0.62, 'creme', x, 0.8, c * large, 0.04)
    s = []
    for x in xs:
        s += [(x, tablier(x) - 0.02, large), (x, tablier(x) - 0.02, -large)]
    m.piece(s, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(len(xs) - 1)], 'beton2', 'plat')
    # Dessous, l'arche est sombre.
    d = [x for x in xs if abs(x) <= porte]
    s = []
    for x in d:
        s += [(x, voute(x), large), (x, voute(x), -large)]
    m.piece(s, [(2 * i + 1, 2 * i + 3, 2 * i + 2, 2 * i) for i in range(len(d) - 1)], 'roche2', 'plat')
    return m


def roue(m, x, z, r, large, jante='acier'):
    """
    Une roue. Son code dit au jeu autour de quel point la faire tourner : dix fois le rayon en centimètres, plus la
    place de l'essieu (x + 5). Deux barres sombres sur la jante : sans elles, on ne la verrait pas tourner.
    """
    code, c = round(r * 100) * 10 + x + 5, 1 if z > 0 else -1
    e, h = large / 2, r * 0.56
    m.tour([(0, -e), (r, -e), (r, e), (h, e + 0.006), (0, e + 0.006)] if c > 0 else [(0, -e - 0.006), (h, -e - 0.006), (r, -e), (r, e), (0, e)],
           ['noir', 'noir', 'noir', jante] if c > 0 else [jante, 'noir', 'noir', 'noir'], 12, 40, x=x, y=r, z=z, axe='z', code=code)
    ou, b = z + c * (e + 0.011), h * 0.17
    for dx, dy in ((h * 0.94, b), (b, h * 0.94)):
        s = [(x - dx, r - dy, ou), (x + dx, r - dy, ou), (x + dx, r + dy, ou), (x - dx, r + dy, ou)]
        m.piece(s, [(0, 1, 2, 3) if c > 0 else (3, 2, 1, 0)], 'noir3', 'plat', code=code)


def voiture(k):
    m = Modele(f'voiture-{k}', 260 + k)
    c = ['rouge', 'bleu', 'blanc'][k - 1]
    m.prisme([(-0.95, 0.2), (0.95, 0.2), (0.98, 0.5), (0.9, 0.56), (-0.9, 0.6), (-0.98, 0.5)], 0.82, c, biseau=0.05)
    m.prisme([(-0.62, 0.56), (0.45, 0.54), (0.2, 0.94), (-0.48, 0.94)], 0.7, 'vitrefonce', biseau=0.04)
    m.boite(0.7, 0.05, 0.68, c, -0.14, 0.92, 0, 0.02)
    for x in (-0.58, 0.58):
        for z in (-0.38, 0.38):
            roue(m, x, z, 0.19, 0.14)
    for z in (-0.27, 0.27):
        m.boite(0.03, 0.09, 0.14, 'allume', 0.965, 0.4, z, 0, matiere='lueur')
        m.boite(0.03, 0.09, 0.14, 'rouge', -0.965, 0.42, z, 0)
    return m


def camion():
    m = Modele('camion', 266)
    m.boite(3.0, 0.16, 1.0, 'noir3', 0, 0.32, 0, 0.02)
    m.boite(2.1, 1.35, 1.1, 'blanc', -0.45, 0.48, 0)
    m.boite(2.12, 0.22, 1.12, 'turquoise', -0.45, 0.85, 0, 0.02)
    m.prisme([(0, 0), (0.85, 0), (0.85, 0.55), (0.66, 1.1), (0, 1.1)], 1.02, 'turquoise', 0.66, 0.36, 0, biseau=0.05)
    m.prisme([(0, 0), (0.17, 0), (0, 0.44)], 0.88, 'vitrefonce', 1.36, 0.97, 0)
    for z in (-0.52, 0.52):
        m.boite(0.4, 0.36, 0.02, 'vitrefonce', 1.05, 0.95, z, 0)
    for x in (-1.1, -0.55, 1.0):
        for z in (-0.44, 0.44):
            roue(m, x, z, 0.26, 0.18)
    for z in (-0.36, 0.36):
        m.boite(0.03, 0.12, 0.18, 'allume', 1.525, 0.5, z, 0, matiere='lueur')
    return m


def lampadaire():
    m = Modele('lampadaire', 270)
    m.cyl(0.11, 0.16, 'noir3', n=8)
    m.cyl(0.045, 2.5, 'noir3', n=6, r2=0.035)
    m.tube([(0, 2.45, 0), (0, 2.62, 0), (0.42, 2.66, 0)], 0.032, 'noir3', 5, 0.12)
    m.boite(0.36, 0.06, 0.16, 'noir3', 0.5, 2.63, 0, 0.02)
    m.boite(0.28, 0.02, 0.11, 'allume', 0.5, 2.615, 0, 0, matiere='lueur')
    return m


def haie():
    m = Modele('haie', 272)
    m.boite(2.0, 0.62, 0.5, lambda p: melange('feuille3', 'feuille2', p.y / 0.62 + 0.15 * m.alea.random()), biseau=0.12)
    return m


def cloture():
    """Deux mètres de clôture en bois, le long de x."""
    m = Modele('cloture', 274)
    for x in (-1, 0):
        m.boite(0.13, 0.95, 0.13, 'bois', x, 0, 0, 0.025)
    for y in (0.34, 0.66):
        m.boite(2.0, 0.09, 0.05, 'boisclair', 0, y, 0.07, 0.015)
    return m


def ferme():
    """La maison, la grange rouge, le silo."""
    m = Modele('ferme', 280)
    m.copie(maison(5), 2.6, 0, -2.4, 0, 1.0)
    # La grange
    with m.dans(-1.9, 0, 1.6):
        m.boite(4.7, 0.16, 3.5, 'beton2')
        m.boite(4.5, 2.0, 3.3, '#c9705a', y=0.1)
        contour = [(-1.65, 0), (1.65, 0), (1.35, 0.95), (0, 1.75), (-1.35, 0.95)]
        m.prisme(contour, 4.5, '#c9705a', 0, 2.1, 0, 90)
        import math
        from mathutils import Matrix
        for c in (-1, 1):
            for (za, ya), (zb, yb) in ((((1.35), 0.95), (0, 1.75)), ((1.78, -0.28), (1.35, 0.95))):
                lo = math.hypot(zb - za, yb - ya)
                a = math.atan2(yb - ya, za - zb)
                m.pile.append(m.pile[-1] @ Matrix.Translation((0, 2.1 + (ya + yb) / 2, c * (za + zb) / 2)) @ Matrix.Rotation(c * a, 4, 'X'))
                m.boite(4.9, 0.1, lo + 0.05, 'ardoise', 0, 0, 0, 0.02)
                m.pile.pop()
        with m.dans(2.25, 0.1, 0, 90):
            m.boite(1.7, 1.75, 0.06, 'blanc', 0, 0, 0.0, 0.015)
            for c in (-0.42, 0.42):
                m.boite(0.76, 1.62, 0.05, '#b86250', c, 0.03, 0.04, 0.015)
                with m.dans(c, 0.84, 0.075, 42, axe='Z'):
                    m.boite(1.5, 0.08, 0.02, 'blanc', 0, -0.04, 0, 0)
            m.boite(0.8, 0.75, 0.05, 'blanc', 0, 2.35, 0.0, 0.015)
            m.boite(0.64, 0.6, 0.04, 'boisfonce', 0, 2.42, 0.03, 0.01)
        for x in (-1.3, 0, 1.3):
            fenetre(m, x, 0.95, 1.65, l=0.5, h=0.5)
    # Le silo
    with m.dans(-3.3, 0, -1.6):
        m.tour([(0.95, 0), (0.95, 3.6), (0.8, 4.1), (0.35, 4.55), (0, 4.65)], ['acier', 'panneau2', 'panneau2', 'panneau2'], 18, 40)
        for y in (0.7, 1.4, 2.1, 2.8, 3.5):
            m.tour([(0.95, 0), (0.985, 0.03), (0.985, 0.07), (0.95, 0.1)], 'acier2', 18, 40, y=y)
        m.boite(0.06, 3.7, 0.22, 'acier3', 0.98, 0, 0, 0)
    return m


def tracteur():
    """Le tracteur ; il avance vers +x et tire une petite herse."""
    m = Modele('tracteur', 285)
    m.boite(1.05, 0.42, 0.5, 'vertmachine2', 0.35, 0.42, 0, 0.06)
    m.boite(0.03, 0.3, 0.36, 'noir3', 0.875, 0.48, 0, 0)
    m.boite(0.62, 0.35, 0.72, 'vertmachine2', -0.45, 0.45, 0, 0.05)
    m.boite(0.3, 0.3, 0.34, 'noir3', -0.42, 0.8, 0, 0.05)
    for x, z in ((-0.7, -0.3), (-0.7, 0.3), (-0.1, -0.3), (-0.1, 0.3)):
        m.boite(0.05, 0.72, 0.05, 'noir', x, 0.8, z, 0)
    m.boite(0.8, 0.07, 0.8, 'jaune', -0.4, 1.5, 0, 0.02)
    m.cyl(0.04, 0.5, 'noir', 0.55, 0.82, 0.12, 6)
    for c in (-1, 1):
        roue(m, -0.5, c * 0.43, 0.44, 0.2, 'jaune')
        roue(m, 0.65, c * 0.35, 0.25, 0.14, 'jaune')
        m.boite(0.03, 0.08, 0.1, 'allume', 0.895, 0.7, c * 0.16, 0, matiere='lueur')
    m.boite(0.5, 0.06, 0.08, 'noir3', -1.1, 0.32, 0, 0)
    m.boite(0.1, 0.1, 1.5, 'rouge', -1.35, 0.27, 0, 0.02)
    m.boite(0.1, 0.1, 1.5, 'rouge', -1.62, 0.27, 0, 0.02)
    for i in range(6):
        for x in (-1.35, -1.62):
            m.boite(0.04, 0.27, 0.04, 'acier3', x, 0.02, -0.65 + 0.26 * i + (0.13 if x < -1.5 else 0) - 0.05, 0)
    return m


def tous():
    r = [maison(k) for k in range(1, 8)] + [immeuble(), ecole(), mairie(), chateau_eau(), pont(), voiture(1), voiture(2), voiture(3), camion(), lampadaire(), haie(), cloture(), ferme(), tracteur()]
    for m in r:
        m.nettoyer().ombrer(portee=1.3, force=0.85, rayons=40)
    return r
