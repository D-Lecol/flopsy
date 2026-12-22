"""La nature : arbres, buissons, herbes, fleurs, rochers, cultures. Chaque plante a une version légère (« -leger »)."""
import math

from mathutils import Vector, noise

from outils import Modele, degrade, geodesique, melange


def feuilles(m, lobes, combien, taille, bas, haut, y0, y1, leger=False):
    """
    Des feuilles posées sur le feuillage comme des tuiles : chacune suit la boule qui la porte et se soulève au bout. Ce
    sont elles qui donnent le grain de l'arbre et son contour dentelé. Leur lumière est celle de la boule, pas celle de
    la feuille : l'arbre reste doux, sans scintiller. `leger` : un triangle par feuille au lieu de deux.
    """
    milieu = sum((Vector(l[:3]) for l in lobes), Vector()) / len(lobes)
    poids = sum(l[3] ** 2 for l in lobes)
    haut_du_monde = Vector((0, 1, 0))
    for q, (cx, cy, cz, r) in enumerate(lobes):
        c, n = Vector((cx, cy, cz)), max(3, round(combien * r * r / poids))
        for i in range(n):
            # Une spirale régulière, un peu bousculée : pas de trou ni de paquet. Rien dessous, on ne le voit jamais.
            y = 0.985 - 1.32 * (i + 0.5) / n
            a, h = i * 2.39996 + q * 1.7 + m.alea.uniform(-0.25, 0.25), math.sqrt(max(0, 1 - y * y))
            d = Vector((h * math.cos(a), y, h * math.sin(a)))
            p = c + d * r
            if any((p - Vector(o[:3])).length < o[3] * 0.96 for k, o in enumerate(lobes) if k != q):
                continue
            pend = d.cross(haut_du_monde).cross(d) * -1  # vers le bas, le long de la boule
            pend = pend.normalized() if pend.length > 1e-3 else Vector((math.cos(a), 0, math.sin(a)))
            tourne = m.alea.uniform(-0.7, 0.7)
            cote = d.cross(pend)
            t = pend * math.cos(tourne) + cote * math.sin(tourne)
            w = d.cross(t).normalized()
            lo = taille * m.alea.uniform(0.8, 1.25)
            leve = 0.16 if leger else 0.24
            base, bout = p - t * lo * 0.5 - d * lo * 0.1, p + t * lo * 0.62 + d * lo * leve
            g, dr = p - w * lo * 0.34 - t * lo * 0.14 + d * lo * 0.08, p + w * lo * 0.34 - t * lo * 0.14 + d * lo * 0.08
            pts, faces = ([base, dr, bout, g], [(0, 1, 2, 3)]) if not leger else ([p - w * lo * 0.46 - t * lo * 0.35, p + w * lo * 0.46 - t * lo * 0.35, bout], [(0, 1, 2)])
            v = (pts[1] - pts[0]).cross(pts[2] - pts[0])
            if v.dot(d) < 0:
                faces = [tuple(reversed(f)) for f in faces]
            f = (p.y - y0) / (y1 - y0) + m.alea.uniform(-0.15, 0.15)
            clair = melange(bas, haut, f + 0.06)
            m.piece(pts, faces, clair, 'plat', fixe=True)
            nor = (d + haut_du_monde * 0.18 + (p - milieu).normalized() * 0.35).normalized()
            m.faces[-1]['n'] = [nor] * len(faces[0])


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


# (nom, lobes, couleur du bas, couleur du haut, hauteur du tronc, rayon du tronc, couleur du tronc, feuilles)
FEUILLUS = [
    # Le chêne : large, plusieurs masses de feuillage portées par de grosses branches
    ('feuillu-1', [(0, 3.0, 0, 1.0), (0.95, 2.55, 0.35, 0.78), (-0.95, 2.6, 0.3, 0.8), (0.15, 2.45, -0.98, 0.75), (-0.15, 2.4, 0.95, 0.72), (0.45, 3.55, 0.1, 0.68), (-0.45, 3.6, -0.25, 0.7)], '#4f8a4c', '#a5cf72', 1.7, 0.19, 'tronc', 400),
    # Le tilleul des rues : un ovale net
    ('feuillu-2', [(0, 2.35, 0, 0.86), (0.12, 3.05, 0.08, 0.84), (-0.08, 3.75, 0, 0.62), (0.34, 2.5, -0.3, 0.6), (-0.36, 2.6, 0.3, 0.62), (0.02, 4.2, 0.02, 0.34)], '#5f9a4e', '#c0dc7c', 1.45, 0.12, 'tronc2', 300),
    # Le hêtre : étalé, sombre dessous, en plateaux
    ('feuillu-3', [(0, 2.5, 0, 0.98), (1.15, 2.7, -0.1, 0.72), (-1.1, 2.55, 0.25, 0.75), (0.15, 2.75, 1.0, 0.7), (0.1, 3.0, -0.85, 0.74), (0.55, 3.35, 0.45, 0.66), (-0.5, 3.4, -0.1, 0.72)], '#3f7a50', '#86bb66', 1.6, 0.2, 'tronc', 410),
    # L'érable d'automne
    ('feuillu-4', [(0, 2.55, 0, 0.92), (0.68, 2.85, 0.35, 0.66), (-0.62, 2.9, -0.12, 0.7), (0.05, 3.5, 0.08, 0.72), (0.1, 2.6, -0.66, 0.58), (-0.2, 2.45, 0.64, 0.58), (0, 4.1, 0, 0.38)], '#c4693f', '#f0c05e', 1.6, 0.14, 'tronc2', 320),
    # Le pommier des jardins : bas, rond, avec ses pommes
    ('feuillu-5', [(0, 2.1, 0, 0.92), (0.78, 1.95, 0.25, 0.66), (-0.74, 2.0, 0.2, 0.68), (0.1, 1.95, -0.76, 0.64), (0.05, 2.7, 0.05, 0.66)], '#56944c', '#a9d06c', 1.1, 0.15, 'tronc', 260),
]


def feuillu(nom, lobes, bas, haut, h, r, tronc, combien, leger, graine):
    m = Modele(nom + ('-leger' if leger else ''), graine)
    y0, y1 = min(l[1] - l[3] for l in lobes), max(l[1] + l[3] for l in lobes)
    ecorce = degrade(melange(tronc, '#3a2c22', 0.35), tronc, 0, h * 0.8)
    if leger:
        m.tour([(r * 1.7, 0), (r * 1.1, h * 0.25), (r * 0.8, h * 1.3)], ecorce, 5, 60)
    else:
        # Le tronc : évasé au pied, avec trois racines ; puis de vraies branches vers chaque masse de feuillage.
        m.tour([(r * 1.6, 0), (r * 1.12, h * 0.14), (r * 0.95, h * 0.5), (r * 0.8, h), (r * 0.5, h * 1.5)], ecorce, 8, 60)
        for i in range(3):
            a = 2.1 * i + graine
            m.tube([(r * 0.7 * math.cos(a), h * 0.2, r * 0.7 * math.sin(a)), (r * 1.7 * math.cos(a), h * 0.03, r * 1.7 * math.sin(a)), (r * 2.7 * math.cos(a), -0.03, r * 2.7 * math.sin(a))], lambda t: r * (0.45 - 0.33 * t), ecorce, 4, bouts=False)
        for x, y, z, rr in lobes[1:5]:
            m.tube([(0, h * 0.72, 0), (x * 0.4, h * 0.72 + (y - rr * 0.5 - h * 0.72) * 0.55, z * 0.4), (x * 0.85, y - rr * 0.45, z * 0.85)], lambda t: r * (0.55 - 0.32 * t), tronc, 5, bouts=False)
    # Le cœur du feuillage, plus sombre et un peu en retrait ; par-dessus, les feuilles.
    dedans = [(x, y, z, rr * (0.99 if leger else 0.94)) for x, y, z, rr in lobes]
    fond = (melange(bas, haut, 0.12), melange(bas, haut, 0.9)) if leger else (melange(bas, '#2c5038', 0.12) if bas[1] != 'c' else melange(bas, '#7a3f2c', 0.15), melange(bas, haut, 0.78))
    houppier(m, dedans, 2 if leger else 4, *fond, y0, y1 - 0.2, 0.2)
    feuilles(m, lobes, 34 if leger else combien, 0.52 if leger else 0.29, bas, haut, y0, y1 - 0.1, leger)
    if nom == 'feuillu-5' and not leger:
        for x, y, z, rr in lobes:
            for i in range(4):
                a, d = 6.283 * i / 4 + x * 9, 1.06
                q = Vector((math.cos(a) * 0.86, -0.12 + 0.3 * (i % 2), math.sin(a) * 0.86)).normalized() * rr * d + Vector((x, y, z))
                if all((q - Vector(o[:3])).length > o[3] for o in lobes):
                    m.boule(0.085, '#d8432f', q.x, q.y, q.z, 1)
    return m


def sapin(k, leger):
    """Un sapin : des étages de branches qui retombent, chacune avec sa pointe ; clair au bout, sombre près du tronc."""
    m = Modele(f'sapin-{k}' + ('-leger' if leger else ''), 20 + k)
    h, r, etages = [(4.5, 1.3, 6), (5.8, 1.45, 8), (3.4, 1.2, 5)][k - 1]
    m.tour([(0.2, 0), (0.13, 0.95)], 'tronc2', 5, 60)
    n = 7 if leger else 11
    etages = max(3, etages - 3) if leger else etages
    pied, pas = 0.55, (h - 0.55) / (etages + 0.35)
    sombre, vif = melange('sapin2', '#1f4a3c', 0.45), melange('sapin', 'feuille2', 0.35)
    for e in range(etages):
        t = e / etages
        y, rayon, monte = pied + e * pas, r * (1 - t) ** 0.85 + 0.12, pas * (2.0 if leger else 1.75)
        s, f, c = [(0, min(h, y + monte), 0)], [], [melange(sombre, vif, 0.25 + 0.4 * t)]
        tour = m.alea.uniform(0, 6)
        if leger:  # une jupe simple
            for i in range(n):
                a = 2 * math.pi * i / n + tour
                s.append((rayon * math.cos(a), y - (0.1 if i % 2 else -0.06), rayon * math.sin(a)))
                c.append(melange(vif, '#cfe08a', 0.1) if i % 2 else melange(sombre, vif, 0.7))
            f = [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)]
        else:  # un rang à mi-pente, creusé, puis les pointes et les creux entre deux branches
            for i in range(n):
                a, v = 2 * math.pi * i / n + tour, m.alea.uniform(0.9, 1.12)
                da = math.pi / n
                s += [(rayon * 0.42 * math.cos(a), y + monte * 0.36, rayon * 0.42 * math.sin(a)),
                      (rayon * v * math.cos(a), y - 0.13 * v, rayon * v * math.sin(a)),
                      (rayon * 0.66 * math.cos(a + da), y + 0.1, rayon * 0.66 * math.sin(a + da))]
                c += [melange(sombre, vif, 0.4 + 0.3 * t), melange(vif, '#cfe08a', 0.18 + 0.2 * m.alea.random()), melange(sombre, vif, 0.3 + 0.2 * t)]
            for i in range(n):
                a, b, q, A, Q = 1 + 3 * i, 2 + 3 * i, 3 + 3 * i, 1 + 3 * ((i + 1) % n), 1 + 3 * ((i - 1) % n) + 2
                f += [(0, A, a), (a, q, b), (a, A, q), (a, b, Q)]
        bas = len(s)
        s.append((0, y + monte * 0.3, 0))
        c.append(sombre)
        if leger:
            f += [(bas, 1 + i, 1 + (i + 1) % n) for i in range(n)]
        debut = len(m.faces)
        m.piece(s, f, 'sapin', 62)
        base = len(m.sommets) - len(s)
        for x in m.faces[debut:]:
            x['c'] = [c[i - base] for i in x['i']]
    return m


def buisson(k, leger):
    m = Modele(f'buisson-{k}' + ('-leger' if leger else ''), 40 + k)
    lobes = [[(0, 0.45, 0, 0.55), (0.45, 0.4, 0.1, 0.42), (-0.4, 0.42, 0.15, 0.45), (0.05, 0.42, -0.4, 0.42)], [(0, 0.5, 0, 0.6), (0.2, 0.75, 0.05, 0.4), (-0.3, 0.4, 0.2, 0.42)]][k - 1]
    bas, haut = '#4b8448', ['#9ac86c', '#b7d67a'][k - 1]
    houppier(m, [(x, y, z, r * 0.94) for x, y, z, r in lobes], 2 if leger else 3, melange(bas, haut, 0.05), melange(bas, haut, 0.6 if not leger else 0.85), 0, 1.0, 0.2)
    feuilles(m, lobes, 14 if leger else 130, 0.3 if leger else 0.17, bas, haut, 0, 1.0, leger)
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
            m.ombrer(portee=1.3, force=0.72, rayons=32, teinte=(0.3, 0.42, 0.4))
    autres = [rocher(k) for k in (1, 2, 3)] + [galets(), botte()]
    for m in autres:
        m.nettoyer().ombrer(portee=0.8, force=0.8)
    champs = [champ(c) for c in ('ble', 'labour', 'vert', 'colza', 'foin')]
    for m in champs:
        m.nettoyer().ombrer(portee=0.5, force=0.75, rayons=24)
    return r + autres + champs
