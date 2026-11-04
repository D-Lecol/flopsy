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

- **Les jauges** (en haut) : une icône, le total, et une équivalence courte (pintes, km, iPhone). Leur largeur est
  fixe : le nombre garde 3 chiffres et c’est l’unité qui change (507 $ → 1,77 k$, 916 kWh → 1,06 MWh). Elles avancent en
  continu pendant la journée, au rythme de la journée en cours calculée par le moteur.
- **Les infobulles** montrent le calcul avec les valeurs de la partie en cours, par exemple
  « 0,799 Wh × (0,999 L/kWh + 1,09 × 2,13 L/kWh) = 2,65 mL ». Un clic les garde ouvertes.
- **Chaque valeur du calcul est cliquable** : l'élément du décor concerné est mis en évidence (halo et faisceau
  roses) et la source de la valeur s'affiche en une ligne, avec le détail repliable « D'où vient ce chiffre ? ».
- **Un clic sur le décor** (réserve, tour, centrale, éoliennes, tas de matériel, racks) ouvre le calcul qu'il
  représente.
- **La facture du monde réel** : le coût du mois (électricité et usure des puces), puis une grande icône, un grand
  chiffre et trois mots par équivalence. L'eau se compte en jours d'eau d'un habitant en France (145 L par jour) et
  en jours d'eau pour toute la classe.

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

La carte est fixe, en vue isométrique, et remplit toute la fenêtre : un terrain sans bord (champs, arbres, rivière), avec le datacenter au
centre, la réserve et la ville à gauche, la tour et la centrale à droite, les éoliennes en haut. Chaque élément porte une étiquette cliquable qui ouvre son calcul : serveurs, câble internet,
réserve d'eau, tour de refroidissement, centrale électrique, ville voisine, matériel usagé, éoliennes. Des flux
animés montrent ce qui circule : les questions qui arrivent (bleu) et les réponses qui repartent (vert) par le câble,
l'électricité qui arrive de la centrale (jaune), l'eau qui va de la réserve aux serveurs puis à la tour (bleu).
Leur débit suit la partie.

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
