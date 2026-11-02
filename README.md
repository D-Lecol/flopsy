# ecologits-ts

Le moteur de calcul d'[EcoLogits](https://ecologits.ai) en TypeScript, avec toutes ses données dans PostgreSQL.

EcoLogits estime ce que coûte **une requête à une IA générative** : électricité, CO₂, eau, énergie primaire et
métaux. C'est le moteur du [calculateur en ligne](https://calculator.ecologits.ai). Ce projet :

- **récupère** les données à leurs **sources publiques** (API et open data : Our World in Data, BoaviztAPI / ADEME,
  Hugging Face, OpenRouter, Impact CO2, tableur public d'EcoLogits), et non les fichiers déjà compilés par EcoLogits ;
- les **transforme** en tables propres et contrôlées ;
- les **charge** dans PostgreSQL (lancé avec Docker Compose) ;
- refait **les mêmes calculs** qu'EcoLogits : avec les mêmes entrées, les 1 404 cas de test donnent les mêmes
  résultats que la librairie officielle (0.11.3), à 10⁻¹² près. Les données étant prises à la source, les résultats
  peuvent s'écarter un peu de ceux du calculateur (voir « Les données ») ;
- les rend utilisables par une **API HTTP**, une **page web** et une **ligne de commande**.

## Démarrer

Il faut Node 20.12 ou plus récent, et Docker.

```bash
npm install
cp .env.example .env          # facultatif : pour changer les mots de passe et les ports
npm run db:up                 # démarre PostgreSQL
npm run donnees               # télécharge, transforme et charge les données (~10 s)
npm run api                   # http://localhost:3000 : la page web pour essayer les calculs
```

Tout dans Docker, sans Node sur la machine :

```bash
docker compose up -d                              # base + API
docker compose run --rm api npm run donnees       # remplit la base
```

## Les commandes

| Commande                                          | Rôle                                                        |
|---------------------------------------------------|-------------------------------------------------------------|
| `npm run db:up` / `npm run db:down`               | Démarrer / arrêter PostgreSQL                               |
| `npm run donnees`                                 | Les trois étapes ci-dessous à la suite                      |
| `npm run donnees:maj`                             | Réinterroge toutes les sources puis retransforme (voir « Mettre à jour ») |
| `npm run donnees:telecharger [-- --forcer]`       | A. Sources publiques → `data/brut/` (+ `manifeste.json` : date, SHA-256) |
| `npm run donnees:transformer`                     | B. `data/brut/` → `data/propre/*.json`, avec contrôles      |
| `npm run donnees:charger`                         | C. `data/propre/` → PostgreSQL (crée les tables si besoin)  |
| `npm run api`                                     | API et page web sur le port 3000                            |
| `npm run calculer -- …`                           | Ligne de commande (exemples plus bas)                       |
| `npm test`                                        | Tests (ceux de l'API demandent une base chargée)            |
| `npm run typecheck`                               | Vérification TypeScript                                     |

Le chargement vide puis remplit les tables dans une seule transaction : on peut le relancer sans doublons.

## Le calcul, étape par étape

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

## Utiliser les calculs

**Page web** : <http://localhost:3000>. On choisit un modèle, un usage et un pays, et on voit chaque étape avec sa
formule, puis les équivalences. Un clic sur une étape affiche son **calcul détaillé avec les vraies valeurs** (estimation
basse et haute) ; au survol d'une valeur, une infobulle donne **sa source** (lien, licence, date de récupération), comment
elle a été obtenue (année Our World in Data, calcul des experts d'un MoE, justification du tableur…) et des liens pour
la vérifier. Un résultat d'étape renvoie à l'étape qui l'a calculé. Le calcul détaillé de chaque étape est décrit une
seule fois dans `src/calcul/etapes.ts` ; la provenance de chaque valeur est construite par `src/services/provenance.ts`
et renvoyée par `GET /calculs/modele` (champs `provenance` et `provenanceEquivalences`).

**API** (toutes les réponses en JSON) :

| Route | Rôle |
|---|---|
| `GET /calculs/modele?fournisseur=openai&modele=gpt-4o&tokens=400&zone=FRA` | Calcul détaillé d'un modèle (aussi en `POST` avec le même JSON) ; `scenario=…` à la place de `tokens` |
| `POST /calculs/libre` `{"paramsActifsMd":8,"tokens":400,"pue":1.2,"wueLParKwh":0.5,"zone":"FRA"}` | Calcul avec vos propres hypothèses (modèle imaginaire, datacenter d'un jeu…) |
| `GET /calculs/classement?scenario=write-an-email&limite=10` | Modèles du plus sobre au plus gourmand |
| `GET /modeles?fournisseur=&recherche=` · `GET /modeles/:fournisseur/:nom` | Modèles |
| `GET /fournisseurs` · `GET /mix` · `GET /electricite/FRA` | Datacenters, mix électriques, historique Our World in Data depuis 1990 |
| `GET /constantes` · `GET /scenarios` · `GET /equivalences` · `GET /etapes` | Hypothèses, usages types, équivalences, étapes |
| `GET /sources` · `GET /verifications/mix` | Sources et licences ; CO₂ d'EcoLogits comparé à Our World in Data |

**Ligne de commande** (ajouter `--json` pour une sortie brute) :

```bash
npm run calculer -- --fournisseur openai --modele gpt-4o --tokens 400
npm run calculer -- --fournisseur mistralai --modele mistral-small-2603 --scenario write-a-5-page-report --zone FRA
npm run calculer -- --libre --actifs 70 --tokens 400 --pue 1.2 --wue 0.5 --zone FRA
npm run calculer -- --classement --scenario write-an-email --limite 10
npm run calculer -- --modeles --fournisseur mistralai
```

**Dans du code** : `src/calcul/` ne dépend de rien. On peut l'importer ailleurs (un jeu, par exemple) et lui passer
les données lues dans l'API.

## Les données

Toutes les données viennent d'**API publiques et de jeux de données ouverts**, interrogés par
`npm run donnees:telecharger` ; leurs réponses sont gardées telles quelles dans `data/brut/`. Seules les valeurs qui
n'existent dans aucune source ouverte sont écrites à la main, dans [`data/hypotheses.json`](data/hypotheses.json),
chacune avec sa référence (article, rapport, page de la méthodologie).

| Donnée | Source publique | Comment |
|---|---|---|
| CO₂ d'un kWh par pays | [Our World in Data](https://ourworldindata.org/energy), CSV energy-data | `carbon_intensity_elec`, dernière année connue |
| Métaux (ADPe) et énergie primaire d'un kWh par pays | [BoaviztAPI](https://doc.api.boavizta.org/) (facteurs ADEME Base IMPACTS®) | `adp_factor`, `adpf_factor` ; sans donnée pour le pays (`DEFAULT`) : valeur mondiale |
| Eau d'un kWh par pays | Our World in Data × [Macknick et al. 2012](https://iopscience.iop.org/article/10.1088/1748-9326/7/4/045802) | méthode du [WRI](https://www.wri.org/research/guidance-calculating-water-use-embedded-purchased-electricity) : Σ part de la technologie × eau de la technologie |
| Fabrication du serveur sans GPU | BoaviztAPI, instance `p5.48xlarge` | impacts de l'instance − ceux de ses 8 GPU |
| Catalogue des modèles | [OpenRouter](https://openrouter.ai/models), `/api/v1/models` | modèles qui produisent du texte |
| Taille d'un modèle ouvert | [Hugging Face](https://huggingface.co/docs/hub/api) | paramètres des fichiers safetensors ; paramètres actifs d'un MoE comptés depuis `config.json` |
| Taille d'un modèle fermé | [tableur public d'EcoLogits](https://docs.google.com/spreadsheets/d/1XkPTkrGxpwWpIVIxpVvgRJuInSZsqbndTQbFGcHhdd0), onglet Models | estimation publiée et argumentée par EcoLogits |
| Pays, PUE et WUE des datacenters | même tableur, onglet Providers | chaque valeur y cite le rapport du fournisseur |
| Vitesse des modèles | OpenRouter, `/endpoints` | médiane (p50) du débit et du délai du 1er token ; absente : estimation par la taille |
| Voiture, avion, streaming | [Impact CO2](https://impactco2.fr/) (ADEME) | API transport et numérique |
| Électricité de l'Irlande, population mondiale | Our World in Data | dernière année connue |
| Régressions énergie / durée, GPU H100, serveur, usages types… | `data/hypotheses.json` | valeurs de la méthodologie EcoLogits, avec leur référence |

Ce que donne chaque table :

| Table | Contenu |
|---|---|
| `constantes` | Hypothèses du moteur, chacune avec `reference` et `reference_url` (+ eau par technologie) |
| `fournisseurs` | Pays, PUE et WUE des datacenters ; les auteurs de modèles ouverts prennent la configuration « Hugging Face » |
| `modeles` | ~200 modèles : paramètres, vitesse, taille publiée ou estimée, et `sources` (toutes les sources de la ligne) |
| `mix_electriques` | ~217 pays : CO₂, métaux, énergie primaire, eau par kWh ; `valeurs_mondiales` dit ce qui a été remplacé |
| `electricite_owid` | ~7 800 lignes pays × année depuis 1990 : intensité carbone, demande, part du nucléaire |
| `scenarios` | 5 usages types (mail : 250 tokens… Seigneur des anneaux : 500 000) |
| `equivalences` | 14 équivalences (voiture, streaming, piscines…) avec leur URL |
| `sources` | Chaque source : URL, licence, date de récupération, empreinte SHA-256 |

La transformation s'arrête avec un message clair si une réponse change de format, plutôt que de charger une valeur
fausse. Les modèles sans taille connue sont écartés et listés dans `data/propre/modeles_ecartes.json`.

### Écarts avec le calculateur EcoLogits

Prendre les données à la source donne des résultats proches mais pas toujours identiques :

- **CO₂, métaux et énergie primaire** : identiques à EcoLogits pour tous les pays qui ont des données. Pour les autres,
  la valeur mondiale est celle de BoaviztAPI (EcoLogits utilise une valeur dont la source n'est pas publiée).
- **Eau** : recalculée avec la méthode du WRI (son fichier n'est téléchargeable que par formulaire) ; même ordre de
  grandeur (France : 3,65 L/kWh contre 3,67), écarts plus grands pour les pays très hydrauliques.
- **Serveur** : BoaviztAPI a évolué (66 700 MJ au lieu de 70 000).
- **Vitesse** : l'API publique d'OpenRouter ne renvoie pas toujours les mesures (`null` sans clé). Avec
  `OPENROUTER_API_KEY`, elles sont demandées ; sinon la durée est estimée à partir de la taille, comme le fait
  EcoLogits faute de mesure.

### Mettre à jour

```bash
npm run donnees:maj                   # réinterroge toutes les sources et retransforme
npm run donnees:charger               # recharge la base
```

Les API n'ont pas de numéro de version : le manifeste (`data/brut/manifeste.json`) garde pour chaque source la date de
récupération et l'empreinte SHA-256 de la réponse, qui sont aussi dans la table `sources`.

## Organisation

```
src/
├── calcul/        le moteur : une fonction par formule, sans dépendance
├── donnees/       pipeline : sources, téléchargement, extraction (extraire/), transformation, chargement
├── db/            connexion, migrations SQL, lectures (depots.ts), conversions lignes → types du moteur
├── services/      calculs proposés (partagés par l'API et la ligne de commande)
├── api/           API Fastify et page web (public/index.html)
├── cli/           ligne de commande
└── scripts/       points d'entrée des commandes npm
tests/
├── calcul.test.ts        1 404 cas comparés à la librairie officielle
├── extraire.test.ts      CSV, tableur, tailles des modèles (MoE), mix électriques, équivalences
├── api.test.ts           de bout en bout (base chargée)
└── fixtures/             références générées par generer_reference.py (pip install ecologits)
```

## Limites

- Ce sont des **estimations**, à afficher en fourchette.
- La taille des modèles fermés (GPT, Claude, Gemini) n'est pas publiée : on reprend l'estimation publique d'EcoLogits.
  Les modèles fermés absents du tableur (Mistral, Cohere, xAI…) sont écartés.
- Les paramètres actifs d'un MoE sont comptés à partir de `config.json` (architecture standard) : un modèle à
  l'architecture inhabituelle est écarté plutôt que mal compté.
- Texte seulement : pas d'images, de vidéo ni d'outils ; pas de réseau, de stockage ni d'entraînement.
- Mix électrique moyen par pays, sans tenir compte de l'heure ni de la région.

## Licences

- Code repris d'EcoLogits (formules de `src/calcul/`) : **MPL-2.0**, © les contributeurs d'EcoLogits / CodeCarbon.
  Ce projet est donc sous MPL-2.0.
- Méthodologie EcoLogits et son tableur : CC BY-SA 4.0. Our World in Data : CC BY 4.0. BoaviztAPI : AGPL-3.0
  (facteurs ADEME Base IMPACTS®). Impact CO2 : ADEME. Licences des sources : table `sources`.
- À citer : Rincé, S. et Banse, A. (2025). *EcoLogits: Evaluating the Environmental Impacts of Generative AI*.
  Journal of Open Source Software, 10(111), 7471. <https://doi.org/10.21105/joss.07471>
