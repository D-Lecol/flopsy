# Le jeu

[← Documentation](README.md)

Le joueur dirige un datacenter pendant 3 mois de jeu. À vitesse ×1, un jour dure 8 secondes et un mois 4 minutes ;
le curseur de vitesse va de ×¼ à ×8. La partie commence en pause, pour laisser le temps d'explorer l'interface.
Le but : garder ses clients satisfaits sans dépasser le budget du datacenter ni vider la réserve d'eau partagée avec la ville voisine.

## Une partie

1. **Choisir le pays** où construire. Il fixe le mix électrique : CO₂, eau, métaux et énergie primaire d'un kWh.
2. **Piloter** : choisir quelle IA (petite, moyenne, grande) répond à chaque type de question, et comment refroidir
   les machines. Les réglages experts (taille des paquets de questions) sont repliés. Les décisions s'appliquent dès
   le jour suivant.
3. **Chaque jour**, la demande grandit. Chaque usage part vers le modèle choisi, dans la limite de sa capacité.
4. **Chaque mois**, la facture du monde réel traduit le mois en équivalences et montre le « fantôme sobre » :
   les mêmes requêtes servies chacune par le plus petit modèle suffisant.
5. **Fin** : le budget est dépassé, la réserve d'eau est vide, les clients partent (satisfaction sous 85 % pendant
   7 jours), ou les 3 mois sont tenus.

Le joueur ne répartit pas les machines : chaque jour, le datacenter attribue ses GPU aux IA selon le travail à faire
(`repartirGpu`). La jauge « Tes machines » montre la place occupée ; au-delà de 100 %, des questions restent sans
réponse. Des messages préviennent quand les machines sont pleines, quand des clients sont déçus et quand la réserve
d'eau baisse.

## Ce que coûte le datacenter

Le jeu parle de coût, pas d'argent gagné. Le coût d'une question est calculé comme ses impacts :

- **l'électricité** : l'énergie de la question × le prix du kWh dans le pays (Eurostat ou EIA) ;
- **l'usure des puces** : la part de la vie des GPU utilisée par la question (la même que pour l'impact de
  fabrication) × le nombre de GPU occupés × le prix d'un GPU (hypothèse sourcée, convertie au taux de la BCE).

L'usure des puces pèse bien plus que l'électricité. Les clients paient le prix public des modèles (OpenRouter) :
environ quatre fois moins que ce que coûte le datacenter. La facture du mois le montre.

## Lire les chiffres

L'interface est en papier, posée sur le paysage :

- **Le ticket** (à droite, `ui/ticket.ts`) va à l'essentiel : une ligne par jour (ce qu'il a coûté, l'eau et
  l'électricité utilisées), les alertes (machines pleines, clients déçus, budget, eau) en rouge, le total à payer.
- **La facture d'un jour** (`ui/facture.ts`) s'ouvre en touchant sa ligne : ce qu'il a fallu payer, qui a consommé par
  type de question, ce que ça représente ; « Jour d'avant » et « Jour d'après » passent de l'un à l'autre. Le jeu ne
  garde que les réglages de chaque jour (`decisionsPassees`) : le moteur, toujours exact, refait le calcul.
- **La facture du mois** (même fichier) s'ouvre avec le bouton du ticket, à tout moment : les mêmes tableaux pour tout le
  mois (avec, dessous, le même mois servi par la plus petite IA qui suffit), puis le détail jour par jour, dont chaque
  ligne ouvre la facture du jour. Toujours les mêmes unités : litres, kWh, kilos, euros.
- **Le tableau de bord** (en bas) : ce que tu surveilles (réserve d'eau, budget, clients contents) sur des compteurs à
  rouleaux avec leur équivalence ; l'électricité, le CO₂ et les métaux jour après jour ; le choix de l'IA pour chaque
  usage ; le refroidissement ; les puces (GPU) et leur usure. Les compteurs avancent en continu pendant la journée,
  au rythme de la journée en cours calculée par le moteur.
- **Le temps** (au-dessus du ticket) : un calendrier à effeuiller, une horloge, Lancer/Pause et les vitesses.
- **Les fiches de calcul** montrent le calcul avec les valeurs de la partie en cours, sous un titre en clair, par
  exemple « Pour écrire 1 mail, avec la grande IA (Kimi K2.5) : 0,799 Wh × (0,999 L/kWh + 1,09 × 3,65 L/kWh) =
  3,98 mL ». Les chiffres de la facture et du tableau de bord en ouvrent une.
- **Chaque valeur du calcul est cliquable** : l'élément du décor concerné est mis en évidence et la source de la
  valeur s'affiche en une ligne, avec le détail repliable « D'où vient ce chiffre ? ».
- **Un clic sur le décor** (serveurs, réserve, tour, centrale, matériel usagé, ville et ferme) ouvre le calcul qu'il
  représente. Cliquer dans le vide, ou deux fois sur le même élément, referme la fiche.
- **La facture de fin de mois** tient en une page : le montant à payer, trois équivalences (l'eau en jours d'eau d'un
  habitant en France, 145 L par jour ; le CO₂ en km de voiture ; les métaux en iPhone), ce qu'aurait changé la plus petite
  IA qui suffit, et un « Le savais-tu ? » différent chaque mois. « Voir le détail » ouvre la facture détaillée.
- **Sur téléphone**, la carte prend tout l'écran. Le tableau de bord est un tiroir en bas, en onglets : on le tire
  avec le doigt (poignée ou onglets) et il s'arrête replié, à moitié ou presque plein écran ; toucher un onglet
  l'ouvre. Le ticket est dans un autre tiroir (bouton « Facture »).

## Les décisions du joueur

Chaque bouton correspond à un paramètre du moteur de calcul.

| Décision | Effet calculé | Le dilemme |
|---|---|---|
| Quelle IA répond à chaque type de question | Énergie, eau, CO₂ et métaux de chaque question ; prix de vente ; GPU occupés | La grande IA rapporte plus et consomme beaucoup plus ; trop petite, le client est déçu |
| Refroidissement (eau, mixte, air) | PUE (électricité en plus) et WUE (eau sur place) | Moins d'électricité ou moins d'eau |
| Pays (au début) | Mix électrique et prix de l'électricité | Peu de CO₂ ne veut pas dire peu d'eau, ni électricité bon marché |
| Paquets de questions (réglage replié) | Énergie par token (baisse) et durée de réponse (hausse) | Économiser de l'énergie ou répondre vite |

Chaque choix d'IA affiche son coût avant le clic : les gouttes d'eau pour une question et l'argent pour
1 000 questions, calculés par le moteur avec les réglages en cours.

## La carte

La carte est en vue isométrique et remplit toute la fenêtre : un paysage sans bord (relief, rivière, bois, champs,
animaux de la ferme). Au centre, le campus du datacenter : le grand bâtiment des serveurs, fermé, le poste électrique, les
bureaux et leurs groupes froids, les groupes électrogènes, les réservoirs et les tours de refroidissement. Autour : la
ville et sa réserve d'eau à gauche, la ferme et les champs en bas, la déchetterie (matériel usagé) à droite, la centrale
et la ligne à haute tension au fond.

La carte vit : les voitures ralentissent dans les virages, des passants marchent en ville, le tracteur herse son champ,
les animaux broutent et se promènent, quelqu'un nourrit les poules entre les deux enclos.

Ce que montre le décor suit la partie : le niveau de la réserve baisse, la fumée de la centrale fonce avec le CO₂ du kWh
du pays, et la vapeur des tours, l'eau dans les tuyaux, le courant dans les câbles, les ventilateurs et les puces
suivent l'activité des serveurs.

| Pour… | Souris | Doigt | Clavier |
|---|---|---|---|
| se déplacer | glisser | glisser | flèches |
| zoomer | molette, boutons + et − | pincer | `+` et `−` |
| revenir à la vue de départ | bouton ⌖ | bouton ⌖ | `0` |
| voir un calcul, une fiche | cliquer un objet | toucher | `Tab` puis `Entrée` (liste dans le panneau) |
| suivre un réseau | boutons du panneau | toucher | `Tab` puis `Entrée` |
| entrer dans le datacenter | « Entrer dans le datacenter » (panneau, ou fiche du bâtiment) | « Entrer » | bouton « Entrer » |
| en sortir | « Sortir », ou dézoomer à fond | « Sortir » | `Échap` |

Rien n'est écrit sur le décor. Le nom de ce que la souris survole s'affiche dans le panneau de la carte, en bas à gauche.
La carte se centre sur ce que l'interface ne cache pas (le ticket à droite, le tiroir en bas).

Sur téléphone, ce panneau devient une colonne de petites icônes au bord droit (électricité, eau, données, « Entrer »,
recentrer). Quand on suit un réseau, une bulle d'une phrase s'affiche en bas ; « Lire la suite » donne l'explication
complète, et la croix ferme.

Aucune route ne s'arrête sous les yeux du joueur : elle sort de la carte dans la brume, rejoint une autre route ou mène à
un bâtiment (vérifié dans `tests/carte.test.ts`). La rue principale passe la rivière sur un pont.

### Suivre un réseau jusqu'aux maisons

Dehors, le panneau propose l'électricité, l'eau et les données. La carte recule et pâlit comme un plan, et le réseau
choisi avance depuis sa source, rue par rue, jusqu'à chaque maison :

- **l'électricité** part de la centrale ; le datacenter, lui, est relié par la ligne à haute tension ;
- **l'eau** va du lac au château d'eau, puis aux maisons ; le datacenter puise dans le même lac ;
- **les données** suivent la fibre optique, du datacenter aux maisons, puis vers les autres villes.

En vrai, ces conduites sont enterrées : le jeu les montre comme si le sol était transparent. Les tracés sont dans
`scene/reseaux.ts` ; un test vérifie que chaque maison est reliée aux trois réseaux.

### Entrer dans le datacenter

Vu de dehors, le bâtiment est fermé : on n'en voit que les murs, le toit et ses centrales d'air. Quand on demande à
entrer (jamais en zoomant), le toit s'envole, les murs descendent et le dehors s'éteint. On découvre alors :

- **les baies de calcul** : 4 serveurs de 8 puces chacune. Une puce allumée travaille ; sa couleur dit pour quelle IA
  (la même que dans le tableau de bord), et son rythme suit l'activité. Leur nombre vient de la partie (1 à 12) ;
- **les baies de stockage**, **le réseau** (la fibre arrive de la ville), **le poste de contrôle** ;
- **l'électricité** (orange) : du poste électrique aux onduleurs et aux batteries, puis aux chemins de câbles ;
- **l'eau** : froide (bleu), elle va de l'échangeur aux baies et aux climatiseurs ; chaude (rouge), elle repart vers les
  tours ;
- **l'air** : froid, il sort des dalles percées devant les baies ; chaud, il remonte vers les climatiseurs.

Le panneau « Dans le datacenter » met un de ces flux en avant et efface les autres ; il dit aussi combien de puces occupe
chaque IA. Toucher une machine ouvre une fiche :
deux ou trois phrases, puis un lien vers le vrai calcul du jeu (`interface/src/ui/visite.ts`). Ces fiches n'inventent
aucun chiffre : ceux qui s'y trouvent viennent du pack, avec leur source.

### Les modèles 3D

Tous les modèles sont construits dans Blender par des scripts Python (`interface/blender/`, un fichier par famille :
nature, ville, animaux, énergie, campus, salle). Pour en changer un :

```bash
bun run jeu:blender salle   # construit dans Blender (sans argument : tout, en moins d'une minute) ; demande `uv`
bun run jeu:modeles         # allège les fichiers pour le jeu → interface/public/modeles/ (commité)
```

`interface/modeles-sources/flopsy.blend`, créé au passage, s'ouvre dans Blender pour regarder les modèles ; la page
`atelier.html` les montre avec `bun run jeu:dev` (`/atelier.html?famille=salle`). Quatre choix les gardent légers :

- **pas d'image collée dessus** : la couleur est sur les sommets, avec l'ombre des creux calculée par Blender ;
- **pas de squelette** pour ce qui bouge : chaque patte, bras, tête, queue ou roue porte un code (rangé dans les
  coordonnées UV, voir `animaux.py` et `roue` dans `ville.py`), et la carte graphique le fait tourner autour de son
  articulation ;
- **des points nommés** partent avec chaque modèle (où est chaque puce, d'où sort la fumée, par où passe un câble) : le
  jeu y accroche ce qui bouge, sans recopier de coordonnées ;
- **1,5 Mo en tout** (4,3 Mo avant), compressés avec meshopt, décodé en WebAssembly : d'où `'wasm-unsafe-eval'` dans la
  CSP de `deploy/web/Caddyfile`.

### Pour que la carte tourne sur un téléphone ou un vieux PC

L'idée : **calculer d'avance tout ce qui ne change pas**. Le soleil est fixe et la caméra ne tourne jamais, donc presque
toute la lumière peut être prête avant la première image.

- **Lumière peinte sur les sommets** : le sol, les bâtiments et la salle ont déjà leur couleur éclairée
  (`modeles.ts`, `matieres.ts`). La carte graphique n'a qu'à la recopier.
- **Ombres peintes une fois** (`ombres.ts`) : pendant les premières images, les ombres du soleil et celles des pieds de
  murs sont peintes dans une image du sol vu de dessus. Ce qui bouge a une petite ombre ronde.
- **Presque rien à dessiner séparément** : tout ce qui est fixe est fondu en quelques gros morceaux (`monde.ts`), et
  chaque espèce de plante, d'animal ou de voiture est un seul dessin, copié à plusieurs endroits.
- **Seulement les plantes visibles** (`nature.ts`) : celles hors de l'écran ne sont pas envoyées, et de loin des modèles
  plus simples suffisent.
- **Pas de retouche de l'image** : les halos des lampes et des puces sont de simples dégradés ajoutés par-dessus, au lieu
  de redessiner tout l'écran plusieurs fois.
- **Gestes calculés par la carte graphique** : pattes, bras, queues, roues, pales, fumée, air et câbles bougent dans les shaders.
- **Deux qualités, choisies toutes seules** : « haute » sur un ordinateur à souris d'au moins 6 cœurs ; « basse » sur un
  téléphone, une tablette ou un petit PC (terrain moins fin, moins d'herbe, ombres plus petites). `?qualite=basse` ou
  `?qualite=haute` dans l'adresse force l'une ou l'autre.
- **La résolution baisse toute seule** si l'appareil passe sous 45 images par seconde, et remonte s'il suit ; jamais sous
  1 pixel par point sur un écran fin de téléphone. Après chaque baisse, le jeu vérifie qu'elle a servi ; sinon (Safari
  limité à 30 images par seconde en mode économie d'énergie), il remet la résolution d'avant et ne baisse plus.
- **Du repos** : en qualité basse, 30 images par seconde quand personne ne touche la carte ; 12 derrière une fenêtre
  ouverte (facture, mode d'emploi), dans les deux qualités.
- **Pas de flash clair** : quand le canvas change de taille, il est redessiné tout de suite (agrandir un canvas l'efface).

Mesuré le 22 décembre 2026, dans Chromium **sans carte graphique** (le processeur dessine tout : c'est le pire cas ; les
temps ne valent que pour comparer). Les v0.5.0 et v0.6.0 donnent les mêmes temps que la v0.4.0, à quelques millisecondes
près, malgré les arbres plus détaillés et les passants : le bâtiment fermé évite de dessiner la salle.


| | v0.3.4 | v0.4.0 |
|---|---|---|
| Ordinateur (haute, 1440 × 900) : triangles par image | 3,3 millions | 0,3 million |
| appels de dessin par image | 850 | 47 |
| temps d'une image | 714 ms | 88 ms |
| Téléphone (basse, 390 × 844) : triangles par image | 2 millions | 0,26 million |
| appels de dessin par image | 290 | 46 |
| temps d'une image | 294 ms | 57 ms |
| Modèles 3D à télécharger | 4,3 Mo | 1,3 Mo (1,5 Mo en v0.6.0) |

## Ce qui est donnée, ce qui est choix de jeu

**Donnée sourcée** (moteur de calcul + sources publiques) : la taille des modèles et leur prix, le nombre de GPU
nécessaires, l'énergie, l'eau, le CO₂, les métaux et l'énergie primaire de chaque requête, le mix des pays,
les PUE et WUE, les équivalences.

**Choix de jeu** (`data/jeu.json`, signalé dans l'interface) :

| Réglage | Valeur | Pourquoi |
|---|---|---|
| Demande au départ, croissance | 30 000 requêtes par jour, +2,5 % par jour | Aucune source ouverte ne donne le trafic d'un datacenter ; ces valeurs font que la capacité devient une contrainte pendant la partie |
| Part de chaque usage | mail 45 %, conversation 37 %, rapport 17 %, code 1 % | Les usages courts dominent ; le code (100 000 tokens) écraserait tout le reste au-delà |
| Modèle minimum par usage | petit pour mail et conversation, moyen pour rapport et code | Le cœur de la leçon : le plus gros modèle n'est pas toujours nécessaire |
| Attente acceptable | 30 s (mail, conversation), 10 min (rapport), 2 h (code) | Rend le choix du batch visible |
| Taille du datacenter | 5 racks de 4 serveurs de 8 GPU (160 GPU) | La grande IA le remplit en fin de partie, la petite presque jamais |
| Réserve d'eau | 0,07 piscine olympique (175 m³) | Elle peut se vider en Suède, où l'électricité consomme beaucoup d'eau |
| Budget | 60 000 € pour la partie | Tout envoyer au grand modèle le dépasse vers le 50ᵉ jour ; router sobrement en utilise environ 60 % |
| Satisfaction minimale | 85 % pendant 7 jours | Tout confier à la petite IA déçoit trop de clients |

## Sur un téléphone : comme une appli

Flopsy s'installe sur l'écran d'accueil, depuis le site (iPhone : `•••` → Partager → « Sur l'écran d'accueil » ;
Android : Chrome propose « Installer », et le jeu peut ouvrir cette fenêtre lui-même). Le jeu invite à le faire,
discrètement, sur l'accueil et dans le mode d'emploi, seulement sur un écran tactile et s'il n'est pas déjà installé
(document « Installer Flopsy », `interface/src/ui/fenetres.ts`).

- **Plein écran** : plus de barre du navigateur ; sur iPhone, la carte passe sous l'heure
  (`apple-mobile-web-app-status-bar-style`), et l'en-tête descend d'autant (`env(safe-area-inset-top)`).
  Dans le navigateur, une page ne peut pas dessiner sous les barres : Safari et Chrome les colorent avec le papier
  des menus (fond de la page et `theme-color`).
- **Sans réseau** : `sw.js` (service worker, construit par `interface/vite.config.ts` depuis
  `interface/hors-ligne/modele-sw.js`) garde tout le jeu dans l'appareil, environ 5 Mo : page, code, pack de données,
  modèles 3D. L'API (`/prof`, calculateur) passe toujours par le réseau.
- **La partie est gardée** dans l'appareil (`localStorage`, `interface/src/appli/sauvegarde.ts`) après chaque jour et
  chaque décision ; l'accueil propose « Reprendre ». Une sauvegarde qui ne correspond plus aux données (pays ou
  refroidissement disparu) est ignorée.
- **Mises à jour avec l'accord du joueur** (`interface/src/appli/hors-ligne.ts`) : une nouvelle version se
  télécharge en arrière-plan avec une barre d'avancée, puis le bandeau propose « Mettre à jour » ou « Plus tard ».
  La partie est enregistrée, le jeu redémarre et la reprend directement. Le serveur ne laisse jamais le navigateur
  garder `sw.js` ni la page en cache (`deploy/web/Caddyfile`), sinon les mises à jour arriveraient en retard.
- **Icône** : `bun run jeu:icones` la dessine dans `interface/public/icones/` (commité).

## Ce que les tests garantissent

`tests/jeu.test.ts` rejoue des parties entières :

- un petit modèle consomme plus de 20 fois moins d'énergie que le grand pour le même mail ;
- le refroidissement à air consomme moins d'eau, et un plus gros batch moins d'énergie par token mais plus de temps ;
- tout envoyer au grand modèle fait perdre (budget, ou eau en Suède), alors qu'un routage sobre tient les 3 mois ;
- les clients paient moins que ce que coûte le datacenter ;
- tout envoyer au petit modèle fait partir les clients ;
- le datacenter partage ses GPU quand il est plein.

## Limites

- Les impacts de fabrication sont comptés par requête servie (part de la vie du matériel utilisée), comme dans la
  méthodologie : un rack éteint ne coûte rien dans le jeu.
- Un seul GPU est décrit par les données (H100) : le jeu ne propose pas de matériel « plus efficace ».
- L'eau compte le refroidissement sur place et la production de l'électricité ; elle ne distingue pas l'eau
  douce de l'eau de mer, ni les saisons.

## Une partie préparée par un professeur

La page **« Préparer une partie »** (`/prof`, servie par l'API) permet de choisir les pays (parmi les 36 qui ont un prix
d'électricité), les trois IA (parmi les 197 modèles de la base), la durée, la demande, le nombre de racks, le budget,
la réserve d'eau, la satisfaction minimale, et la part de chaque type de question.

- **Essayer la partie** : la simule avec trois stratégies dans chaque pays (tout à la grande IA, la plus petite IA qui
  suffit, tout à la petite IA). Une partie bien réglée fait perdre les deux extrêmes.
- **Télécharger le fichier de partie** : un fichier `.json` à charger dans le jeu, depuis l'accueil, bouton
  « Avancé ». Le jeu le vérifie avant de l'utiliser, et l'accueil affiche le nom de la partie.

Le fichier contient tout ce que le jeu utilise (comme le pack standard) : la partie se joue ensuite sans serveur.
Voir [docs/api.md](api.md) pour les routes.
