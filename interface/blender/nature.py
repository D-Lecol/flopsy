"""La nature : arbres, buissons, herbes, fleurs, rochers, cultures. Chaque plante a une version légère (« -leger »)."""
import math

from mathutils import Vector, noise

from outils import Modele, degrade, geodesique, melange


def houppier(m, lobes, n, bas, haut, y0, y1, grain=0.35):
    """
    Un feuillage d'un seul tenant, comme un nuage : une boule dont chaque point est poussé jusqu'au bord de l'ensemble
    des lobes (x, y, z, rayon). Aucune face cachée à l'intérieur : peu de triangles, un contour rond et net.
    """
    c = sum((Vector(l[:3]) * l[3] ** 3 for l in lobes), Vector()) / sum(l[3] ** 3 for l in lobes)
    s, f = geodesique(n)
    pts = []
    for d in s:
        loin = 0.05
        for x, y, z, r in lobes:
            o = Vector((x, y, z)) - c
            b = o.dot(d)
            delta = b * b - o.dot(o) + r * r
            if delta > 0:
                loin = max(loin, b + math.sqrt(delta))
        pts.append(c + d * loin)
    m.piece(pts, f, degrade(bas, haut, y0, y1, grain, 1.3), 'rond')


# (nom, lobes, couleur du bas, couleur du haut, hauteur du tronc, rayon du tronc, couleur du tronc)
FEUILLUS = [
    ('feuillu-1', [(0, 2.6, 0, 1.25), (0.75, 2.2, 0.35, 0.85), (-0.7, 2.25, 0.3, 0.9), (0.1, 2.2, -0.8, 0.85), (-0.1, 3.4, 0.1, 0.85)], 'feuille3', 'feuille2', 1.5, 0.17, 'tronc'),
    ('feuillu-2', [(0, 2.9, 0, 0.95), (0, 3.9, 0, 0.75), (0.25, 2.1, 0.2, 0.85), (-0.3, 2.3, -0.15, 0.85)], 'feuille', 'herbe2', 1.4, 0.13, 'tronc2'),
    ('feuillu-3', [(0, 2.3, 0, 1.1), (1.0, 2.5, -0.1, 0.8), (-0.95, 2.45, 0.25, 0.85), (0.1, 2.6, 0.9, 0.8), (0.1, 3.0, -0.6, 0.8)], 'sapin2', 'feuille', 1.5, 0.2, 'tronc'),
    ('feuillu-4', [(0, 2.5, 0, 1.05), (0.6, 2.9, 0.3, 0.75), (-0.55, 2.95, -0.1, 0.8), (0, 3.4, 0.1, 0.7)], 'automne2', 'automne', 1.5, 0.15, 'tronc2'),
]


def feuillu(nom, lobes, bas, haut, h, r, tronc, leger, graine):
    m = Modele(nom + ('-leger' if leger else ''), graine)
    y0, y1 = min(l[1] - l[3] for l in lobes), max(l[1] + l[3] for l in lobes)
    m.tour([(r * 1.7, 0), (r * 1.1, h * 0.25), (r * 0.8, h * 1.25)], degrade(melange(tronc, '#3a2c22', 0.25), tronc, 0, h * 0.7), 5 if leger else 7, 60)
    if not leger:
        for a, l in ((0.6, lobes[1]), (3.6, lobes[2])):
            m.tube([(0, h * 0.75, 0), (l[0] * 0.75, l[1] - 0.35, l[2] * 0.75)], lambda t: r * (0.55 - 0.25 * t), tronc, 4, bouts=False)
    houppier(m, lobes, 2 if leger else 4, bas, haut, y0, y1 - 0.2)
    return m


def sapin(k, leger):
    m = Modele(f'sapin-{k}' + ('-leger' if leger else ''), 20 + k)
    etages = [4, 5, 3][k - 1]
    h, r = [4.4, 5.6, 3.4][k - 1], [1.25, 1.35, 1.2][k - 1]
    m.tour([(0.2, 0), (0.13, 0.9)], 'tronc2', 5, 60)
    n = 7 if leger else 14
    etages = max(3, etages - 1) if leger else etages
    y = 0.55
    for e in range(etages):
        t = e / etages
        rayon, haut = r * (1 - 0.72 * t), (h - 0.55) / etages * 1.75
        s, f = [(0, min(h, y + haut), 0)], []
        tour = m.alea.uniform(0, 6)
        for i in range(n):  # la jupe : une pointe sur deux descend plus bas
            a = 2 * math.pi * i / n + tour
            pointe = 1.0 if leger else (1.06 if i % 2 else 0.86)
            s.append((rayon * pointe * math.cos(a), y - (0.1 if i % 2 else -0.06), rayon * pointe * math.sin(a)))
        s.append((0, y + haut * 0.32, 0))
        for i in range(n):
            j = (i + 1) % n
            f += [(0, 1 + j, 1 + i), (n + 1, 1 + i, 1 + j)]
        clair = melange('sapin', 'feuille2', 0.1 + 0.4 * t)
        m.piece(s, f, degrade(melange('sapin2', 'noir', 0.12), clair, y - 0.1, y + haut * 0.75), 75)
        y += (h - 0.55) / etages * (1 - 0.12 * e)
        if y > h - 0.3:
            break
    return m


def buisson(k, leger):
    m = Modele(f'buisson-{k}' + ('-leger' if leger else ''), 40 + k)
    lobes = [[(0, 0.45, 0, 0.55), (0.45, 0.4, 0.1, 0.42), (-0.4, 0.42, 0.15, 0.45), (0.05, 0.42, -0.4, 0.42)], [(0, 0.5, 0, 0.6), (0.2, 0.75, 0.05, 0.4), (-0.3, 0.4, 0.2, 0.42)]][k - 1]
    houppier(m, lobes, 2 if leger else 3, 'feuille3', ['feuille2', 'herbe2'][k - 1], 0, 1.0)
    return m


def touffe(k, leger):
    """Une touffe d'herbe : quelques brins courbés. Leurs normales sont celles du sol, pour s'y fondre."""
    m = Modele(f'touffe-{k}' + ('-leger' if leger else ''), 60 + k)
    brins = (5 if leger else 9) + k
    s, f = [], []
    for i in range(brins):
        a, d = 6.283 * i / brins + m.alea.uniform(-0.3, 0.3), m.alea.uniform(0.02, 0.2)
        h, pli = m.alea.uniform(0.55, 1.0) * (0.75 if k == 1 else 1.15), m.alea.uniform(0.08, 0.3)
        x, z = d * math.cos(a), d * math.sin(a)
        # Le brin fait face à la caméra (elle ne tourne jamais) : sa largeur se voit toujours.
        lx, lz = 0.055, -0.055
        b = len(s)
        s += [(x - lx, 0, z - lz), (x + lx, 0, z + lz), (x + pli * math.cos(a), h, z + pli * math.sin(a))]
        f.append((b, b + 1, b + 2))
    m.piece(s, f, degrade('feuille', 'herbe2', 0, 0.9), 'plat', fixe=True)
    for x in m.faces:
        x['n'] = [Vector((0, 1, 0))] * 3
    return m


def fleurs(k, leger):
    m = Modele(f'fleurs-{k}' + ('-leger' if leger else ''), 80 + k)
    petale, coeur = [('blanc', 'jaune'), ('jaune', 'orange'), ('violet', 'creme')][k - 1]
    for i in range(3 if leger else 6):
        a, d = 6.283 * i / 6 * (2 if leger else 1), 0.12 + 0.3 * m.alea.random()
        x, z, h = d * math.cos(a), d * math.sin(a), m.alea.uniform(0.3, 0.55)
        m.piece([(x - 0.02, 0, z + 0.02), (x + 0.02, 0, z - 0.02), (x, h, z)], [(0, 1, 2)], 'feuille', 'plat', fixe=True)
        with m.dans(x, h, z, m.alea.uniform(0, 90)):
            with m.dans(rot=22, axe='X'):
                n = 5 if leger else 6
                s = [(0, 0.02, 0)] + [((0.13 if q % 2 else 0.1) * math.cos(6.283 * q / n), 0, (0.13 if q % 2 else 0.1) * math.sin(6.283 * q / n)) for q in range(n)]
                m.piece(s, [(0, 1 + (q + 1) % n, 1 + q) for q in range(n)], petale, 'rond', fixe=True)
                if not leger:
                    m.piece([(0.045 * math.cos(2.09 * q), 0.035, 0.045 * math.sin(2.09 * q)) for q in range(3)], [(2, 1, 0)], coeur, 'plat', fixe=True)
    return m


def roseaux(leger):
    m = Modele('roseaux' + ('-leger' if leger else ''), 90)
    for i in range(5 if leger else 11):
        x, z, h = m.alea.uniform(-0.4, 0.4), m.alea.uniform(-0.4, 0.4), m.alea.uniform(0.8, 1.5)
        p = m.alea.uniform(-0.15, 0.15)
        m.piece([(x - 0.035, 0, z + 0.035), (x + 0.035, 0, z - 0.035), (x + p, h, z)], [(0, 1, 2)], degrade('feuille3', 'roseau', 0, 1), 'plat', fixe=True)
        if i % 3 == 0:
            m.tour([(0.05, h * 0.82), (0.06, h * 0.9), (0.02, h * 1.05)], 'massette', 4, 60, x=x + p * 0.85, z=z)
    return m


def rocher(k):
    m = Modele(f'rocher-{k}', 100 + k)
    s, f = geodesique(2)
    e = [(1, 0.75, 0.85), (0.8, 1.0, 0.75), (1.1, 0.5, 0.9)][k - 1]
    d = Vector((7.3 * k, 1.1 * k, 3.7))
    pts = []
    for p in s:
        q = p * (1 + 0.32 * noise.noise(p * 1.3 + d))
        pts.append((q.x * e[0], max(-0.12, q.y * e[1] + e[1] * 0.55), q.z * e[2]))
    m.piece(pts, f, degrade('roche2', 'roche', 0, 1.2, 0.5, 1.2), 'plat')
    return m


def galets():
    m = Modele('galets', 110)
    for x, z, r in ((0, 0, 0.3), (0.42, 0.12, 0.2), (-0.3, 0.3, 0.17), (0.12, -0.36, 0.22)):
        m.boule(r, melange('roche', 'creme', m.alea.random() * 0.5), x, r * 0.35, z, 1, ey=0.6, bosses=0.2)
    return m


def champ(culture, l=11.0, p=6.4):
    """Un champ : des rangs en relief, avec des irrégularités. Il se lit de loin comme de près."""
    m = Modele(f'champ-{culture}', 120 + len(culture))
    terre, bas, haut, h, ecart = {
        'ble': ('#c9a452', '#cf9f43', '#eccb74', 0.42, 0.42), 'labour': ('#8f6b4a', '#7d5b3f', '#a57f5a', 0.16, 0.55), 'vert': ('#8c7350', '#5f9a4c', '#9bcb68', 0.34, 0.6),
        'colza': ('#8e9a45', '#a7b13f', '#f2da4e', 0.46, 0.45), 'foin': ('#d8c288', '#cfb878', '#e8d59c', 0.05, 0.8),
    }[culture]
    m.dalle(l, 0.05, p, terre, pas=1.6)
    n = int(p / ecart)
    for i in range(n):
        z = -p / 2 + (i + 0.5) * p / n
        pas = 1.1
        k = int((l - 0.3) / pas)
        s, f = [], []
        for j in range(k + 1):
            x = -l / 2 + 0.15 + j * pas
            hh = h * m.alea.uniform(0.78, 1.08) * (0.55 if j in (0, k) else 1)
            w = ecart * 0.44
            s += [(x, 0.04, z - w), (x + m.alea.uniform(-0.1, 0.1), 0.04 + hh, z + m.alea.uniform(-0.04, 0.04)), (x, 0.04, z + w)]
        for j in range(k):
            a, b = 3 * j, 3 * j + 3
            f += [(a, a + 1, b + 1, b), (a + 1, a + 2, b + 2, b + 1)]
        f += [(0, 2, 1), (3 * k, 3 * k + 1, 3 * k + 2)]
        m.piece(s, f, degrade(bas, haut, 0.02, h * 0.95), 70)
    return m


def botte():
    m = Modele('botte', 130)
    m.tour([(0, -0.5), (0.18, -0.52), (0.2, -0.5), (0.5, -0.5), (0.55, -0.44), (0.55, 0.44), (0.5, 0.5), (0.2, 0.5), (0.18, 0.52), (0, 0.5)],
           ['#d9b45e', '#c79f4c', '#e6c777', '#d9b45e', 'paille', '#d9b45e', '#e6c777', '#c79f4c', '#d9b45e'], 14, 40, axe='x', y=0.55)
    return m


def tous():
    r = []
    for leger in (False, True):
        r += [feuillu(*a, leger, 11 + i) for i, a in enumerate(FEUILLUS)]
        r += [sapin(k, leger) for k in (1, 2, 3)]
        r += [buisson(k, leger) for k in (1, 2)]
        r += [touffe(k, leger) for k in (1, 2)] + [fleurs(k, leger) for k in (1, 2, 3)] + [roseaux(leger)]
    for m in r:
        if any(m.nom.startswith(x) for x in ('feuillu', 'sapin', 'buisson')):
            m.ombrer(portee=1.4, force=0.75, rayons=32, teinte=(0.3, 0.42, 0.4))
    autres = [rocher(k) for k in (1, 2, 3)] + [galets(), botte()]
    for m in autres:
        m.nettoyer().ombrer(portee=0.8, force=0.8)
    champs = [champ(c) for c in ('ble', 'labour', 'vert', 'colza', 'foin')]
    for m in champs:
        m.nettoyer().ombrer(portee=0.5, force=0.75, rayons=24)
    return r + autres + champs
