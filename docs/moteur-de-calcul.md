# Le moteur de calcul

[← Documentation](README.md)

Le moteur de calcul de Flopsy (`src/calcul/`) estime ce que coûte **une requête à un modèle de langage** :
électricité, CO₂, eau, énergie primaire et métaux. Il reprend la **méthodologie et le code source
d'[EcoLogits](https://ecologits.ai/latest/methodology/llm_inference/)** (fichier `ecologits/impacts/llm.py`,
licence MPL-2.0), réécrits en TypeScript. Flopsy n'utilise pas la bibliothèque EcoLogits.

**Vérification** : `tests/calcul.test.ts` compare le moteur à la bibliothèque officielle (version 0.11.3) sur
1 404 cas, générés par `tests/fixtures/generer_reference.py`. Avec les mêmes entrées, les résultats sont
identiques à 10⁻¹² près.

## Les étapes

Chaque formule est une petite fonction dans `src/calcul/`, sans base de données ni réseau. On peut les lire dans
l'ordre :

| Étape | Ce qu'on calcule | Formule | Fonction |
|---|---|---|---|
| **1. Matériel** | Mémoire du modèle | 1,2 × paramètres totaux × 16 bits ÷ 8 | `memoireModeleGo` (`materiel.ts`) |
| | Nombre de GPU | ⌈mémoire ÷ 80 Go⌉, arrondi à 1, 2, 4, 8… | `nombreDeGpu`, `arrondiPuissanceDeDeux` |
| **2. Durée** | Durée par token | 1 ÷ vitesse mesurée, sinon α·P + β·B + γ | `secondesParToken` (`latence.ts`) |
| | Durée de génération | délai du 1er token + tokens × durée par token | `latenceGenerationS` |
| **3. Énergie** | Énergie d'un GPU par token | α·e^(β·B)·P + γ (Wh) | `energieParTokenWh` (`energie.ts`) |
| | Énergie des GPU | GPU × tokens × énergie par token | `energieGpusKwh` |
| | Reste du serveur | durée × 1,2 kW × (GPU ÷ 8) ÷ B | `energieServeurKwh` |
| | Avec le datacenter | (GPU + serveur) × PUE | `energieInformatiqueKwh`, `energieAvecDatacenterKwh` |
| **4. Impacts** | Usage | énergie × impact d'un kWh dans le pays | `impactsUsage` (`impacts.ts`) |
| | Part de la vie du matériel | durée ÷ (3 ans × B) | `partDeVieUtilisee` |
| | Fabrication | part de vie × (GPU/8 × serveur + GPU × H100) | `impactsFabrication` |
| | Eau | énergie informatique × (WUE site + PUE × WUE du mix) | `eauConsommeeL` (`eau.ts`) |

P = paramètres actifs en milliards, B = 64 requêtes traitées en même temps. `calculerRequete` (`requete.ts`)
enchaîne tout et renvoie **chaque valeur intermédiaire** ; `calculerModele` fait le calcul deux fois (estimation basse
et haute) parce que la taille des modèles fermés et le PUE de certains fournisseurs sont des fourchettes.

Pour éviter de répéter du code :

- les trois impacts (CO₂ `gwp`, métaux `adpe`, énergie primaire `pe`) suivent les mêmes formules : un seul code,
  appliqué aux trois avec `parCritere` (`criteres.ts`) ;
- le bas et le haut d'une fourchette passent par `appliquer` (`fourchette.ts`) ;
- la description des étapes (libellé, formule, unité) est écrite une seule fois dans `etapes.ts`, et sert à la fois à
  la ligne de commande et à la page web (via `GET /etapes`) ;
- toutes les tables se chargent avec la même fonction (`requeteInsertion`, `charger.ts`).

Méthodologie complète : <https://ecologits.ai/latest/methodology/llm_inference/>.


## Dans le jeu

Le moteur du jeu (`src/jeu/simulation.ts`) appelle `calculerRequete` pour chaque usage et chaque modèle, avec les
décisions du joueur comme paramètres :

| Décision du joueur | Paramètre du moteur |
|---|---|
| Requêtes traitées en même temps | `tailleBatch` (B) |
| Refroidissement | `pue` et `wueLParKwh` du datacenter |
| Pays du datacenter | le mix électrique (`MixElectrique`) |
| Modèle qui répond | `paramsActifsMd`, `paramsTotalMd`, vitesse mesurée |

Le nombre de GPU par copie d'un modèle vient de l'étape 1 (`memoireModeleGo`, `nombreDeGpu`).
