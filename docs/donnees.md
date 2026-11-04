# Les données

[← Documentation](README.md)

Toutes les données viennent d'**API publiques et de jeux de données ouverts**, interrogés par
`bun run donnees:telecharger` ; leurs réponses sont gardées telles quelles dans `data/brut/`. Seules les valeurs qui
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
| Prix de l'électricité pour un datacenter (Europe) | [Eurostat](https://ec.europa.eu/eurostat/databrowser/view/nrg_pc_205/default/table), `nrg_pc_205` | entreprises consommant 20 à 70 GWh/an, hors TVA, dernier semestre |
| Prix de l'électricité (États-Unis) | [EIA](https://www.eia.gov/electricity/monthly/epm_table_grapher.php?t=epmt_5_6_a), Electric Power Monthly, tableau 5.6.A | prix moyen pour l'industrie, dernier mois, converti en euros |
| Taux dollar / euro | [BCE](https://data.ecb.europa.eu/data/datasets/EXR) | taux de référence du jour |
| Eau d'un habitant en France (145 L par jour) | [OFB, SISPEA](https://www.ofb.gouv.fr/sites/default/files/Fichiers/Presse/CP_SISPEA_2025_VF.pdf) | `data/hypotheses.json` : chiffre national publié (les données brutes SISPEA sont par service d'eau) |
| Prix d'un GPU H100 (30 000 $) | aucun prix officiel | `data/hypotheses.json` : milieu des estimations relayées par la presse (25 000 à 40 000 $) |
| Régressions énergie / durée, GPU H100, serveur, usages types… | `data/hypotheses.json` | valeurs de la méthodologie EcoLogits, avec leur référence |

Ce que donne chaque table :

| Table | Contenu |
|---|---|
| `constantes` | Hypothèses du moteur, chacune avec `reference` et `reference_url` (+ eau par technologie) |
| `fournisseurs` | Pays, PUE et WUE des datacenters ; les auteurs de modèles ouverts prennent la configuration « Hugging Face » |
| `modeles` | ~200 modèles : paramètres, vitesse, taille publiée ou estimée, et `sources` (toutes les sources de la ligne) |
| `prix_electricite` | Prix de l'électricité pour un datacenter dans 36 pays (Eurostat, EIA), en €/kWh |
| `mix_electriques` | ~217 pays : CO₂, métaux, énergie primaire, eau par kWh ; `valeurs_mondiales` dit ce qui a été remplacé |
| `electricite_owid` | ~7 800 lignes pays × année depuis 1990 : intensité carbone, demande, part du nucléaire |
| `scenarios` | 5 usages types (mail : 250 tokens… Seigneur des anneaux : 500 000) |
| `equivalences` | 14 équivalences (voiture, streaming, piscines…) avec leur URL |
| `sources` | Chaque source : URL, licence, date de récupération, empreinte SHA-256 |

La transformation s'arrête avec un message clair si une réponse change de format, plutôt que de charger une valeur
fausse. Les modèles sans taille connue sont écartés et listés dans `data/propre/modeles_ecartes.json`.

**Modèles à experts (MoE).** Les paramètres actifs sont comptés à partir du `config.json` du modèle. Quand ce fichier
n'est pas public (dépôt protégé, comme Llama ou Gemma), seul le nom peut annoncer des experts : « …-A42B » (42 milliards
actifs) ou « …-17B-128E » (17 milliards actifs, 128 experts) ; sinon le modèle est **supposé** dense, et l'infobulle
le dit. Une config qui parle d'experts sans dire combien laisse le modèle de côté plutôt que de le croire dense.

**Contrôles bloquants** (`controler`, dans `transformer.ts`) : un modèle « dense » dont le nom annonce des experts, un
prix de vente ou une vitesse nuls ou négatifs, un prix de l'électricité nul, un PUE sous 1, des bornes inversées
(bas > haut), un usage sans tokens ou une équivalence nulle arrêtent la transformation. Un prix de modèle absent
(ou « -1 », tarif variable) reste inconnu (`null`) : le modèle n'est alors pas proposé dans le jeu.

## Écarts avec le calculateur EcoLogits

Prendre les données à la source donne des résultats proches mais pas toujours identiques :

- **CO₂, métaux et énergie primaire** : identiques à EcoLogits pour tous les pays qui ont des données. Pour les autres,
  la valeur mondiale est celle de BoaviztAPI (EcoLogits utilise une valeur dont la source n'est pas publiée).
- **Eau** : recalculée avec la méthode du WRI (son fichier n'est téléchargeable que par formulaire) ; même ordre de
  grandeur (France : 3,65 L/kWh contre 3,67), écarts plus grands pour les pays très hydrauliques.
- **Serveur** : BoaviztAPI a évolué (66 700 MJ au lieu de 70 000).
- **Vitesse** : l'API publique d'OpenRouter ne renvoie pas toujours les mesures (`null` sans clé). Avec
  `OPENROUTER_API_KEY`, elles sont demandées ; sinon la durée est estimée à partir de la taille, comme le fait
  EcoLogits faute de mesure.

## Mettre à jour

```bash
bun run donnees:maj                   # réinterroge toutes les sources et retransforme
bun run donnees:telecharger -- --source huggingface   # ne redemande qu'une source (id de sources.ts)
bun run donnees:charger               # recharge la base
```

Les API n'ont pas de numéro de version : le manifeste (`data/brut/manifeste.json`) garde pour chaque source la date de
récupération et l'empreinte SHA-256 de la réponse, qui sont aussi dans la table `sources`.


## Le pack du jeu

`bun run jeu:pack` assemble ce dont le jeu a besoin dans `interface/public/pack.json` : les 3 modèles, les 5 pays,
les 3 refroidissements, les usages, les équivalences, les constantes, et la **provenance** de chaque valeur
(source, lien, licence, date). Le choix des modèles, des pays et des refroidissements est dans `data/jeu.json` ;
leurs valeurs viennent toutes des tables ci-dessus.

Les refroidissements du jeu reprennent les PUE et WUE moyens publiés par trois opérateurs (tableur EcoLogits,
onglet Providers) : Google aux États-Unis, Microsoft aux États-Unis, Microsoft en Suède. Ce sont des moyennes de
sites réels, pas des fiches techniques de systèmes de refroidissement.
