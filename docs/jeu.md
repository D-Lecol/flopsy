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

- **Le ticket** (à droite) s'imprime à la fin de chaque journée : une ligne par usage (nombre de questions, eau,
  électricité, coût, IA utilisée), puis le total du jour. Les alertes (machines pleines, clients déçus, budget, eau)
  s'impriment en rouge. En bas : les totaux du mois et une équivalence en tampon.
- **Le tableau de bord** (en bas) : ce que tu surveilles (réserve d'eau, budget, clients contents) sur des compteurs à
  rouleaux avec leur équivalence ; l'électricité, le CO₂ et les métaux jour après jour ; le choix de l'IA pour chaque
  usage ; le refroidissement ; les puces (GPU) et leur usure. Les compteurs avancent en continu pendant la journée,
  au rythme de la journée en cours calculée par le moteur.
- **Le temps** (au-dessus du ticket) : un calendrier à effeuiller, une horloge, Lancer/Pause et les vitesses.
- **Les fiches de calcul** montrent le calcul avec les valeurs de la partie en cours, sous un titre en clair, par
  exemple « Pour écrire 1 mail, avec la grande IA (Kimi K2.5) : 0,799 Wh × (0,999 L/kWh + 1,09 × 3,65 L/kWh) =
  3,98 mL ». Tout chiffre du ticket ou du tableau de bord en ouvre une.
- **Chaque valeur du calcul est cliquable** : l'élément du décor concerné est mis en évidence et la source de la
  valeur s'affiche en une ligne, avec le détail repliable « D'où vient ce chiffre ? ».
- **Un clic sur le décor** (serveurs, réserve, tour, centrale, matériel usagé, ville et ferme) ouvre le calcul qu'il
  représente. Cliquer dans le vide, ou deux fois sur le même élément, referme la fiche.
- **La facture du mois** : le coût du mois (électricité et usure des puces), les équivalences (l'eau en jours d'eau
  d'un habitant en France, 145 L par jour, et en jours d'eau pour toute la classe), le coupon « sobre » et un encart
  « Le savais-tu ? » différent chaque mois.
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

La carte est en vue isométrique et remplit toute la fenêtre : un paysage sans bord (relief, rivière, champs, arbres,
animaux de la ferme). Au centre, le campus du datacenter vu en coupe : la salle des serveurs en 3 zones (petite,
moyenne, grande IA) dont les LED suivent la charge, le poste électrique, le bâtiment technique et ses groupes froids,
les groupes électrogènes, les réservoirs et la tour de refroidissement. Autour : la ville et son lac de retenue à
gauche, la ferme en bas, la déchetterie (matériel usagé) à droite, la centrale et la ligne à haute tension au fond.

Ce que montre le décor suit la partie : le niveau du lac baisse avec la réserve d'eau, la fumée de la centrale
fonce avec le CO₂ du kWh du pays, et la vapeur de la tour, l’eau dans les tuyaux, les ventilateurs et les LED des
baies suivent l’activité des serveurs.

On se déplace en glissant (souris ou un doigt) et on zoome avec la molette ou en pinçant à deux doigts. Les
étiquettes (serveurs, réserve d'eau, tour, centrale, ville voisine, matériel usagé) ouvrent aussi leur calcul.

### Pour que la carte tourne sur un téléphone ou un vieux PC

La carte compte plus de 30 000 plantes. Ce qui la garde fluide (`interface/src/scene/paysage.ts`) :

- **Deux qualités, choisies toutes seules** : « haute » sur un ordinateur à souris d'au moins 6 cœurs ; « basse »
  sur un téléphone, une tablette ou un petit PC (pas de lueur sur les LED, ombres moins fines, arbres-images,
  moins de pixels). `?qualite=basse` ou `?qualite=haute` dans l'adresse force l'une ou l'autre.
- **La résolution baisse toute seule** si l'appareil passe sous 45 images par seconde, et remonte s'il suit ;
  jamais sous 1 pixel par point sur un écran fin de téléphone (sinon l'image devient pixelisée). Après chaque
  baisse, le jeu vérifie qu'elle a servi ; sinon (Safari limité à 30 images par seconde en mode économie d'énergie),
  il remet la résolution d'avant et ne baisse plus. Les bords sont
  lissés (anticrénelage) partout.
- **Pas de flash clair** : quand le canvas change de taille, il est redessiné tout de suite (agrandir un canvas
  l'efface).
- **Ombres calculées une fois** : le soleil ne bouge pas, la forêt n'est pas redessinée dans la carte d'ombres à
  chaque image. Les animaux, qui bougent, ont une petite ombre ronde.
- **Forêts et prairies par carrés** : un carré hors de l'écran n'est pas dessiné.
- **Un animal = un seul dessin** : leurs couleurs sont mises sur les sommets (avant : une cinquantaine de morceaux
  par bête).
- **Arbres-images (« imposteurs », qualité basse)** : de loin, un arbre fait une quinzaine de pixels de haut. Chaque
  modèle d'arbre est photographié une fois au chargement (`photographierArbre`), sous la lumière de la carte et sous
  8 angles ; chaque arbre de la carte est tourné d'un de ces angles et dessiné comme sa photo, sur 2 triangles tournés
  vers la caméra, qui se balancent au vent. La caméra ne tourne jamais et le soleil ne bouge pas : c'est le cas idéal.
  Un arbre dont le pied est à l'ombre de ses voisins est foncé d'autant (une forêt est sombre sous sa cime). Les ombres
  restent celles des vrais arbres en 3D. Toute la forêt d'un modèle : un seul appel de dessin.
- **Niveaux de détail (LOD) selon le zoom** : la vue étant orthographique, tous les arbres ont la même taille à
  l'écran : c'est le zoom (pixels d'écran par mètre) qui choisit, pour toute la carte d'un coup (`choisirDetail`).
  Moins de 9 (téléphone, même zoomé au maximum en portrait) : arbres-images ; de 9 à 16 (tablette) : version 3D légère
  (`<nom>-leger.gltf` : arbres environ 3 fois moins de triangles, herbe et fleurs 2 fois moins par une simplification
  fine qui garde chaque brin) ; au-delà (ordinateur) : la version complète. Une version encore plus simple (v0.3.3) a
  été retirée : arbres en boules, herbe disparue.
- **Ombres du sol peintes une fois (qualité basse)** : juste après chaque calcul de la carte d'ombres, les ombres du
  sol sont peintes dans une image vue de dessus (2048 px pour 200 m, `peindreOmbresDuSol`). Le sol, qui couvre presque
  tout l'écran, lit cette image au lieu de calculer ses ombres à chaque pixel de chaque image.
- **Toute l'herbe, même sur téléphone** : plus de « 2 touffes sur 5 » ni de simplification grossière des herbes et des
  fleurs (elle effaçait leurs brins).
- **Matériaux mats en qualité basse** : les matériaux « réalistes » deviennent des `MeshLambertMaterial`, bien moins
  coûteux par pixel (`enLambert`) ; tout est déjà mat dans Flopsy, l'image change à peine.
- **30 images par seconde au repos en qualité basse** : 60 pendant un geste et 1,5 s après. Le téléphone chauffe
  moins : il ne ralentit plus de lui-même au bout de quelques secondes (ce qui faisait aussi baisser la résolution).
- **Pièces fixes fondues** : les centaines de petites boîtes du datacenter, de la ferme et des champs sont fondues par
  aspect (`fusionnerLesPiecesFixes`), sans changer la fiche qu'ouvre chaque objet touché.
- **Moins d'appels de dessin sur téléphone** : carrés de forêt de 48 m au lieu de 24 (presque toute la carte est à
  l'écran), terrain à 80 000 triangles au lieu de 320 000.
- **Modèles allégés** : `bun run jeu:modeles` prépare `interface/public/modeles/` depuis les originaux
  (`interface/modeles-sources/`) : troncs simplifiés (1 triangle sur 5), textures WebP, géométrie compressée
  (meshopt, décodée en WebAssembly : d'où `'wasm-unsafe-eval'` dans la CSP de `deploy/web/Caddyfile`).

Mesuré le 25 novembre 2026 (Chromium, puce Apple M4) : de 27 à 60 images par seconde, de 42 à 7 millions de
triangles par image, de 13 à 7 secondes pour voir tout le décor sur un téléphone en 4G.

Mesuré le 3 décembre 2026, écran d'iPhone en qualité basse : de 5,8 à 1,1 million de triangles par image et de 1 014
à 435 appels de dessin au zoom normal ; de 5,2 à 2,1 millions de triangles au zoom maximal. En v0.3.4
(arbres-images, ombres du sol peintes, toute l'herbe revenue) : 2 millions de triangles (dont l'essentiel pour l'herbe)
et 285 appels au zoom normal, 1,5 million au zoom maximal, 30 images par seconde au repos.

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
