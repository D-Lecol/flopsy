# API, page « calcul pas à pas » et ligne de commande

[← Documentation](README.md)

En plus du jeu, Flopsy expose son moteur de calcul et ses données : une base PostgreSQL, une API HTTP, une page
web qui détaille chaque calcul avec la source de chaque valeur, et une ligne de commande.

## Démarrer

Il faut Docker en plus de Node.

```bash
cp .env.example .env          # facultatif : pour changer les mots de passe et les ports
npm run db:up                 # démarre PostgreSQL
npm run donnees               # télécharge, transforme et charge les données
npm run api                   # http://localhost:3000
```

Tout dans Docker : `docker compose up -d`, puis `docker compose run --rm api npm run donnees`.
L'API crée ses tables au démarrage ; si la base est vide, elle l'indique dans ses journaux.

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

