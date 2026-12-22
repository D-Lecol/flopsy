"""
Les animaux de la ferme, un oiseau, les techniciens et les gens de la ville.

Chaque morceau qui bouge porte un code (exporté dans les coordonnées UV) : le jeu le fait tourner autour de son
articulation directement dans la carte graphique. Un troupeau entier se dessine ainsi en une fois, sans squelette :
    0 corps · 1 et 2 pattes (ou jambes) qui avancent en opposition · 3 tête · 4 aile gauche · 5 aile droite · 6 bras
    7 queue · 8 oreilles (elles suivent la tête)
Les articulations (hauteur des hanches, cou, épaule, queue) sont des points nommés, exportés avec le modèle.
"""
from mathutils import Vector, noise

from outils import Modele, degrade, deux_faces, melange


def patte(m, x, z, h, r, couleur, sabot, code, y=0.0):
    # La cuisse monte bien plus haut que la hanche : elle se perd dans le corps, sans jour entre les deux.
    m.tour([(r * 0.72, 0), (r * 0.72, h * 0.12), (r * 0.62, h * 0.15), (r * 0.75, h * 0.55), (r * 1.25, h), (r * 1.5, h * 1.3), (0, h * 1.5)], [sabot, sabot, couleur], 7, 60, code=code, x=x, y=y, z=z)


def quatre_pattes(m, dx, dz, h, r, couleur, sabot):
    patte(m, dx, dz, h, r, couleur, sabot, 1.0)
    patte(m, -dx, -dz, h, r, couleur, sabot, 1.0)
    patte(m, -dx, dz, h, r, couleur, sabot, 2.0)
    patte(m, dx, -dz, h, r, couleur, sabot, 2.0)
    m.point('hanches', 0, h * 1.15, 0)


def mouton():
    """Il regarde vers +z."""
    m = Modele('mouton', 300)
    quatre_pattes(m, 0.17, 0.27, 0.36, 0.075, 'gris', 'noir')
    laine = degrade(melange('laine', '#a99b8c', 0.55), 'laine', 0.25, 0.85, 0.2, 4)
    m.boule(0.36, laine, 0, 0.62, -0.03, 3, 0.95, 0.9, 1.42, bosses=0.2, echelle=3.2)
    m.boule(0.15, laine, 0, 0.95, 0.5, 2, 1.0, 0.7, 0.9, bosses=0.2, echelle=4, code=3.0)
    m.boule(0.14, 'gris', 0, 0.83, 0.61, 2, 0.8, 0.9, 1.35, code=3.0, rot=18, axe='X')
    for c in (-1, 1):
        m.boule(0.09, 'gris', c * 0.17, 0.9, 0.5, 1, 1.1, 0.35, 0.55, code=8.0)
        m.boite(0.03, 0.04, 0.02, 'blanc', c * 0.07, 0.9, 0.745, 0, code=3.0)
    m.boule(0.085, laine, 0, 0.64, -0.56, 1, 0.8, 1.3, 0.9, bosses=0.2, code=7.0)
    m.point('queue', 0, 0.74, -0.52)
    m.point('cou', 0, 0.8, 0.42)
    return m


def vache():
    m = Modele('vache', 310)
    quatre_pattes(m, 0.22, 0.46, 0.62, 0.11, 'laine', 'gris')

    def taches(p):
        t = noise.noise(Vector((p.x * 1.9 + 4.2, p.y * 1.9, p.z * 1.7 + 1.5)))
        return melange('laine', 'gris', 1 if t > 0.06 else 0)
    m.boule(0.5, taches, 0, 0.98, -0.05, 5, 0.78, 0.76, 1.62)
    m.boule(0.3, taches, 0, 1.2, 0.72, 3, 0.62, 0.8, 1.0, code=3.0)
    with m.dans(0, 1.26, 1.05, 22, axe='X'):
        m.boule(0.2, 'laine', 0, 0, 0, 3, 0.8, 0.85, 1.35, code=3.0)
        m.boule(0.13, 'rosebete', 0, -0.05, 0.24, 2, 1.0, 0.75, 0.6, code=3.0)
        for c in (-1, 1):
            m.boule(0.1, 'gris', c * 0.24, 0.07, -0.12, 1, 1.2, 0.4, 0.6, code=8.0)
            m.tour([(0.035, 0), (0.0, 0.15)], 'creme', 5, 60, code=3.0, x=c * 0.1, y=0.14, z=-0.1)
            m.boite(0.03, 0.05, 0.05, 'noir', c * 0.155, 0.04, 0.06, 0, code=3.0)
    m.boule(0.13, 'rosebete', 0, 0.62, -0.42, 2, 1, 0.7, 1)
    m.tube([(0, 1.22, -0.84), (0, 1.0, -0.95), (0, 0.62, -0.93)], 0.028, 'laine', 4, code=7.0)
    m.boule(0.06, 'gris', 0, 0.58, -0.93, 1, 1, 1.6, 1, code=7.0)
    m.point('queue', 0, 1.2, -0.84)
    m.point('cou', 0, 1.15, 0.5)
    return m


def cheval():
    m = Modele('cheval', 320)
    robe = degrade(melange('brun', '#5d3a24', 0.4), 'brun', 0.6, 1.4)
    quatre_pattes(m, 0.17, 0.46, 0.84, 0.1, 'brun', 'noir2')
    m.boule(0.44, robe, 0, 1.16, -0.03, 4, 0.72, 0.78, 1.72)
    m.tour([(0.27, 0), (0.17, 0.5), (0.13, 0.82), (0, 0.9)], robe, 9, 60, code=3.0, x=0, y=1.18, z=0.52)
    # L'encolure penche vers l'avant
    for x in m.faces:
        if x['code'] == 3.0:
            for i in set(x['i']):
                p = m.sommets[i]
                if not getattr(m, 'penche', None):
                    m.penche = set()
                if i not in m.penche:
                    m.penche.add(i)
                    p.z += (p.y - 1.18) * 0.5
    with m.dans(0, 1.98, 1.06, 38, axe='X'):
        m.boule(0.16, robe, 0, 0, 0, 3, 0.75, 0.88, 1.75, code=3.0)
        m.boule(0.1, 'brun2', 0, -0.02, 0.22, 2, 0.85, 0.85, 0.7, code=3.0)
        for c in (-1, 1):
            m.tour([(0.045, 0), (0, 0.16)], 'brun', 4, 60, code=8.0, x=c * 0.075, y=0.1, z=-0.17)
            m.boite(0.02, 0.045, 0.045, 'noir', c * 0.115, 0.03, 0.03, 0, code=3.0)
    for t in range(6):
        m.boule(0.1, 'brun2', 0, 2.1 - t * 0.15, 0.82 - t * 0.09, 1, 0.45, 0.95, 0.75, code=3.0)
    m.tube([(0, 1.32, -0.7), (0, 1.27, -0.84), (0, 1.0, -0.94), (0, 0.7, -0.96), (0, 0.45, -0.94)], lambda t: 0.05 + 0.2 * t * (1.05 - t), 'brun2', 7, code=7.0)
    m.point('queue', 0, 1.3, -0.72)
    m.point('cou', 0, 1.25, 0.45)
    return m


def oiseau():
    m = Modele('oiseau', 330)
    m.boule(0.16, degrade('blanc', 'gris', -0.1, 0.12), 0, 0, 0, 2, 0.8, 0.7, 2.1)
    m.tour([(0.045, 0), (0, 0.14)], 'orange', 4, 60, x=0, y=0.02, z=0.32, axe='z')
    for c, code in ((-1, 4.0), (1, 5.0)):
        s = [(c * 0.06, 0.04, 0.16), (c * 0.06, 0.04, -0.16), (c * 0.5, 0.05, -0.12), (c * 0.52, 0.05, 0.16), (c * 0.98, 0.04, -0.14)]
        f = [(0, 3, 2, 1), (3, 4, 2)] if c > 0 else [(0, 1, 2, 3), (3, 2, 4)]
        m.piece(s * 2, deux_faces(f, 5), ['gris', 'noir3'], 'plat', code=code, fixe=True)
    m.piece([(-0.1, 0.02, -0.5), (0.1, 0.02, -0.5), (0, 0.03, -0.2)] * 2, deux_faces([(0, 2, 1)], 3), 'noir3', code=0, fixe=True)
    m.point('cou', 0, 0, 0)
    m.point('hanches', 0, 0, 0)
    return m


def poule(k):
    """Une poule ; elle regarde vers +z."""
    m = Modele(f'poule-{k}', 335 + k)
    plume, bout = [('laine', 'creme'), ('#b5683a', '#7a4128')][k - 1]
    for c, code in ((-1, 1.0), (1, 2.0)):
        m.tour([(0.012, 0), (0.014, 0.12), (0.035, 0.2)], 'orange', 4, 60, code=code, x=c * 0.05)
        m.boite(0.05, 0.012, 0.07, 'orange', c * 0.05, 0, 0.02, 0, code=code)
    m.boule(0.14, degrade(melange(plume, bout, 0.4), plume, 0.14, 0.36), 0, 0.25, 0, 2, 0.85, 0.85, 1.3)
    m.boule(0.1, bout, 0, 0.35, -0.17, 1, 0.45, 1.15, 0.8, code=7.0, rot=-35, axe='X')
    m.tour([(0.085, 0), (0.055, 0.12), (0.055, 0.17), (0, 0.22)], plume, 7, 60, code=3.0, x=0, y=0.27, z=0.12)
    m.tour([(0.026, 0), (0, 0.07)], 'orange', 4, 60, code=3.0, x=0, y=0.43, z=0.165, axe='z')
    m.boite(0.018, 0.055, 0.08, 'rouge', 0, 0.48, 0.12, 0.005, code=3.0)
    m.point('hanches', 0, 0.2, 0)
    m.point('cou', 0, 0.3, 0.1)
    m.point('queue', 0, 0.3, -0.12)
    return m


def bonhomme(nom, graine, peau, haut, bas, chaussures='noir', manches=None, long=0.0):
    """Une personne ; elle regarde vers +z. `long` : de combien le manteau descend sous la taille."""
    m = Modele(nom, graine)
    for c, code in ((-1, 1.0), (1, 2.0)):
        m.boite(0.15, 0.5, 0.17, bas, c * 0.095, 0.05, 0, 0.03, code=code)
        m.boite(0.16, 0.1, 0.27, chaussures, c * 0.095, 0, 0.04, 0.03, code=code)
    m.boite(0.4, 0.5, 0.25, haut, 0, 0.53, 0, 0.06, haut=0.92)
    if long:
        m.boite(0.47, long + 0.1, 0.33, haut, 0, 0.53 - long, 0, 0.05, haut=0.84)
    for c in (-1, 1):
        m.boite(0.12, 0.42, 0.14, manches or haut, c * 0.26, 0.6, 0, 0.04, code=6.0)
        m.boule(0.065, peau, c * 0.26, 0.56, 0, 1, code=6.0)
    m.boule(0.165, peau, 0, 1.21, 0, 2, code=3.0)
    for c in (-1, 1):
        m.boite(0.025, 0.035, 0.02, 'noir', c * 0.06, 1.17, 0.155, 0, code=3.0)
    m.point('hanches', 0, 0.54, 0)
    m.point('cou', 0, 1.05, 0)
    m.point('epaule', 0.26, 0.98, 0)
    return m


def technicien(k):
    """Un technicien : gilet à bande claire et casque."""
    gilet, casque, peau, pantalon = [('orange', 'blanc', 'peau', '#4a5d78'), ('jaune', 'bleu', 'peau2', '#3f4650'), ('turquoise', 'jaune', 'peau', '#5a4f63')][k - 1]
    m = bonhomme(f'technicien-{k}', 340 + k, peau, gilet, pantalon)
    m.boite(0.41, 0.05, 0.262, 'blanc', 0, 0.68, 0, 0.01)
    m.tour([(0.21, 0), (0.205, 0.03), (0.185, 0.04), (0.17, 0.12), (0.1, 0.19), (0, 0.2)], casque, 12, 45, y=1.23, code=3.0)
    m.boite(0.2, 0.025, 0.12, casque, 0, 1.23, 0.18, 0.01, code=3.0)
    if k == 2:  # une tablette, tenue devant
        m.boite(0.3, 0.02, 0.2, 'noir', 0, 0.72, 0.36, 0.008)
        m.boite(0.25, 0.004, 0.16, 'bleuclair', 0, 0.741, 0.36, 0, matiere='lueur')
    return m


def passant(k):
    """Les gens de la ville : un long manteau et un sac, un pull et une écharpe, un enfant avec son cartable."""
    peau, haut, bas, cheveux = [('peau', '#c1503f', '#3d4552', '#5b3a26'), ('peau2', '#4d79a8', '#8d7a5e', '#2d2622'), ('peau', '#edb93f', '#4a6a8a', '#a8652f')][k - 1]
    m = bonhomme(f'passant-{k}', 350 + k, peau, haut, bas, ['#4a3528', '#e8e2d4', 'rouge'][k - 1], long=0.22 if k == 1 else 0)
    m.boule(0.183, cheveux, 0, 1.25, -0.03, 2, 1.0, 0.92, 0.98, code=3.0)
    if k == 1:
        m.boule(0.085, cheveux, 0, 1.4, -0.1, 1, code=3.0)
        m.boite(0.09, 0.22, 0.26, '#8a5a34', 0.35, 0.42, 0, 0.03, code=6.0)
        m.boite(0.03, 0.18, 0.03, '#8a5a34', 0.35, 0.62, 0, 0, code=6.0)
    elif k == 2:
        m.tour([(0.13, 0), (0.16, 0.03), (0.15, 0.09), (0.1, 0.11)], '#d9a441', 9, 60, y=1.0)
        m.boite(0.09, 0.26, 0.04, '#d9a441', 0.08, 0.78, 0.135, 0.01)
    else:
        m.boite(0.3, 0.32, 0.16, '#3f8f86', 0, 0.62, -0.2, 0.05)
        m.boite(0.2, 0.13, 0.05, '#57aca1', 0, 0.65, -0.29, 0.02)
    return m


def fermier():
    """À la ferme : salopette, chemise, chapeau de paille et un seau de grain."""
    m = bonhomme('fermier', 360, 'peau2', '#46688f', '#46688f', '#6b4a30', manches='#cf6b52')
    m.boite(0.41, 0.2, 0.256, '#cf6b52', 0, 0.84, 0, 0.05, haut=0.92)
    m.boite(0.22, 0.2, 0.03, '#46688f', 0, 0.82, 0.125, 0.01)
    m.tour([(0.31, 0), (0.3, 0.025), (0.17, 0.045), (0.15, 0.15), (0, 0.17)], ['paille', 'paille', 'paille', 'paille'], 14, 45, y=1.27, code=3.0)
    m.tour([(0.172, 0), (0.168, 0.04)], '#b5563f', 14, 45, y=1.31, code=3.0)
    m.tour([(0, 0), (0.08, 0), (0.11, 0.17), (0.095, 0.17), (0.09, 0.13), (0, 0.13)], ['acier', 'acier', 'acier2', 'acier2', '#e0b04a'], 10, 40, x=0.27, y=0.36, z=0.02, code=6.0)
    return m


def tous():
    r = [mouton(), vache(), cheval(), oiseau(), poule(1), poule(2)] + [technicien(k) for k in (1, 2, 3)] + [passant(k) for k in (1, 2, 3)] + [fermier()]
    for m in r:
        m.nettoyer(sol=False).ombrer(portee=0.6, force=0.75, rayons=40, sol=m.nom != 'oiseau')
    return r
