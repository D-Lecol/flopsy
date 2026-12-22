# Flopsy

**Un jeu de gestion pour comprendre ce que coûte l'IA.** Le joueur dirige un datacenter en 3D. Il reçoit des
questions (un mail, une conversation, un rapport, du code) et décide quelle IA y répond (petite, moyenne ou grande),
comment refroidir et dans quel pays construire. Chaque réponse coûte au datacenter (électricité, usure des puces),
et consomme de l'électricité, de l'eau et des métaux. Le décor le montre : la réserve d'eau baisse, la centrale fume,
un tas de matériel usagé grandit. Chaque mois, une « facture du monde réel » traduit ces impacts en piscines, en
kilomètres de voiture et en iPhone.

Un professeur peut **préparer ses propres parties** (pays, IA, durée, budget, réserve d'eau) sur la page
`/prof` de l'API, les essayer, et charger le fichier obtenu dans le jeu (bouton « Avancé »).

Les impacts ne sont pas inventés : ils sortent du **moteur de calcul de Flopsy, fondé sur la méthodologie et le
code source d'[EcoLogits](https://ecologits.ai)**, alimenté par des **données publiques** (Our World in Data,
ADEME via BoaviztAPI, Hugging Face, OpenRouter, Impact CO2, Eurostat, EIA, BCE). Chaque chiffre affiché renvoie à sa
source.

Public visé : élèves de fin de collège et de lycée, en classe ou seuls. Une partie dure une dizaine de minutes.

**▶ Jouer en ligne : <https://flopsy.lecol.tech>** (ordinateur, tablette ou téléphone, sans compte). Sur téléphone,
Flopsy s'installe comme une appli depuis le site : plein écran, jouable sans réseau, partie gardée.

![Le datacenter de Flopsy et son paysage](docs/images/jeu.png)

On peut suivre l'électricité, l'eau et les données sous les rues, jusqu'aux maisons :

![Les données, du datacenter aux maisons](docs/images/reseau.png)

On peut aussi entrer dans la salle des serveurs, suivre l'électricité, l'eau, l'air et les données, et toucher chaque
machine pour savoir à quoi elle sert :

![Dans la salle des serveurs](docs/images/salle.png)

## Le dépôt en un coup d'œil

```mermaid
flowchart LR
    S[(Sources publiques<br/>API et open data)] -->|bun run donnees:maj| P[Pipeline de données<br/>src/donnees]
    P --> D[(data/propre<br/>et PostgreSQL)]
    D -->|bun run jeu:pack| K[Pack du jeu<br/>interface/public/pack.json]
    C[Moteur de calcul<br/>src/calcul] --> J[Moteur du jeu<br/>src/jeu]
    K --> I[Interface 3D<br/>interface/]
    J --> I
    C --> A[API et page de calcul<br/>src/api]
    D --> A
```

| Dossier | Rôle | Dépend de |
|---|---|---|
| `src/calcul/` | **Moteur de calcul** : une fonction pure par formule (mémoire, GPU, durée, énergie, eau, fabrication) | rien |
| `src/jeu/` | **Moteur du jeu** : partie, décisions, journées, fins, équivalences | `src/calcul` |
| `interface/` | **Interface du jeu** : paysage Three.js, tableau de bord, ticket, documents (Vite) | `src/jeu`, `src/calcul` |
| `src/donnees/` | **Pipeline** : récupérer les sources publiques, les transformer, construire le pack du jeu | `src/calcul` |
| `src/db/`, `src/services/`, `src/api/`, `src/cli/` | Base PostgreSQL, API HTTP, page « calcul pas à pas », ligne de commande | `src/calcul` |
| `data/` | `hypotheses.json` (valeurs sans source ouverte), `jeu.json` (réglages de jeu), `brut/`, `propre/` | — |
| `docs/` | La documentation | — |

Règle d'architecture : **le moteur de calcul ne dépend de rien, le moteur du jeu ne connaît ni la 3D ni le DOM,
l'interface n'écrit aucune règle.** Voir [docs/architecture.md](docs/architecture.md).

## Jouer

Il faut [Bun](https://bun.sh) (gestionnaire de paquets) et Node 20.12 ou plus récent (les scripts passent par `tsx`).

```bash
bun install
bun run jeu:dev        # http://localhost:5173 ; le pack de données est déjà dans le dépôt
```

Construire la version à déployer (site statique, sans serveur ni compte) :

```bash
bun run jeu:build      # régénère le pack, puis produit dist/jeu/
bun run jeu:preview    # pour l'essayer en local
```

Le dossier `dist/jeu/` se dépose tel quel sur GitHub Pages, Netlify ou Vercel : tous ses chemins sont relatifs.

## Mettre à jour les données

```bash
bun run donnees:maj    # réinterroge toutes les sources publiques et retransforme (environ 15 s)
bun run jeu:pack       # reconstruit le pack du jeu
```

Pour la base PostgreSQL, l'API et la page « calcul pas à pas », voir [docs/api.md](docs/api.md).

## Les commandes

| Commande | Rôle |
|---|---|
| `bun run jeu:dev` · `jeu:build` · `jeu:preview` | Le jeu : développement, construction, aperçu |
| `bun run jeu:pack` | `data/propre/` et `data/jeu.json` → `interface/public/pack.json` |
| `bun run donnees:maj` | Réinterroge les sources et retransforme |
| `bun run donnees:telecharger [-- --forcer]` | Sources publiques → `data/brut/` (avec un manifeste : date, SHA-256) |
| `bun run donnees:transformer` | `data/brut/` → `data/propre/*.json`, avec contrôles |
| `bun run donnees:charger` | `data/propre/` → PostgreSQL |
| `bun run db:up` · `db:down` | Démarrer / arrêter PostgreSQL (Docker) |
| `bun run api` | API HTTP et page « calcul pas à pas » (port 3000) |
| `bun run calculer -- …` | Ligne de commande |
| `bun run test` · `bun run typecheck` | Tests (ceux de l'API demandent une base chargée) · vérification TypeScript |

## Mise en ligne

En ligne sur <https://flopsy.lecol.tech> : le jeu sur `/`, la page du professeur sur `/prof`, le calcul pas à pas sur
`/calculateur`. Chaque push sur `main` passe par `.github/workflows/ci-cd.yml` :

1. **vérifier** : types, tests avec une vraie base PostgreSQL, build du jeu ;
2. **construire** deux images dans le registre privé de GitHub : `web` (le jeu, servi par Caddy, qui envoie le
   reste à l'API ; `deploy/web/`) et `api` (`Dockerfile`) ;
3. **déployer** sur le VPS par SSH (`deploy/compose.yml` : web, api, PostgreSQL), remplir la base, vérifier que le
   site répond.

Pour héberger Flopsy ailleurs, `dist/jeu/` suffit pour le jeu seul ; `deploy/compose.yml` donne l'ensemble (jeu, API,
base), derrière un proxy HTTPS.

## Documentation

- [Architecture](docs/architecture.md) : les couches et ce qui a le droit de dépendre de quoi
- [Le jeu](docs/jeu.md) : règles, décisions du joueur, ce qui est donnée et ce qui est choix de jeu
- [Le moteur de calcul](docs/moteur-de-calcul.md) : chaque formule, d'où elle vient, comment elle est vérifiée
- [Les données](docs/donnees.md) : sources publiques, hypothèses, écarts avec EcoLogits, mise à jour
- [API, page de calcul et ligne de commande](docs/api.md)

## Contribuer

Les retours d'enseignants, d'élèves et de développeurs sont les bienvenus : ouvrez une *issue* pour un chiffre qui
semble faux, une idée de règle ou un bug.

Pour proposer du code :

1. `bun install`, puis `bun run typecheck` et `bun run test` doivent passer (les tests de l'API demandent PostgreSQL :
   `docker compose up -d db && bun run donnees`) ;
2. garder la séparation des couches : le calcul ne dépend de rien, le jeu ne touche ni au DOM ni à Three.js ;
3. chaque nouveau chiffre vient d'une source publique déclarée dans `src/donnees/sources.ts`, ou, à défaut, de
   `data/hypotheses.json` avec sa référence. Le joueur doit pouvoir savoir d'où il vient.

## Crédits et licences

- **Méthodologie et formules** : [EcoLogits](https://github.com/mlco2/ecologits), © les contributeurs d'EcoLogits
  et de CodeCarbon, licence MPL-2.0. Flopsy n'utilise pas la bibliothèque : il réécrit ses calculs en TypeScript
  dans `src/calcul/`, qui restent sous MPL-2.0. Le projet entier est publié sous MPL-2.0 ([LICENSE](LICENSE)).
- À citer : Rincé, S. et Banse, A. (2025). *EcoLogits: Evaluating the Environmental Impacts of Generative AI*.
  Journal of Open Source Software, 10(111), 7471. <https://doi.org/10.21105/joss.07471>
- **Données** : Our World in Data (CC BY 4.0) ; BoaviztAPI (AGPL-3.0) et ses facteurs ADEME Base IMPACTS® ;
  tableur public d'EcoLogits (CC BY-SA 4.0) ; Hugging Face ; OpenRouter ; Impact CO2 (ADEME) ;
  Macknick et al. (2012). La liste complète, avec licences et dates de récupération, est dans l'écran « Sources »
  du jeu, dans la table `sources` et dans [docs/donnees.md](docs/donnees.md).
- **Bibliothèques** : Three.js, Vite, Fastify, node-postgres (MIT).
- **Modèles 3D** : tous faits pour Flopsy avec [Blender](https://www.blender.org) (GPL), par des scripts Python qu'on
  peut relire et modifier (`interface/blender/`). Voir [docs/jeu.md](docs/jeu.md#les-modèles-3d).
