# Architecture

[← Documentation](README.md)

Flopsy est découpé en couches qui ne dépendent que de celles du dessous. Chacune se teste seule.

```mermaid
flowchart TB
    subgraph Interface["interface/ — l'interface du jeu (navigateur)"]
        M[main.ts : relie tout] --> SC[scene/ : décor Three.js]
        M --> UI[ui/ : tableau de bord, ticket, documents, fiches de calcul]
    end
    subgraph Jeu["src/jeu/ — le moteur du jeu"]
        SIM[simulation.ts : partie, décisions, journées, fins]
        EQ[equivalences.ts]
        PK[pack.ts : format du pack de données]
    end
    subgraph Calcul["src/calcul/ — le moteur de calcul"]
        F[une fonction pure par formule]
    end
    subgraph Donnees["src/donnees/ — le pipeline"]
        SRC[sources.ts : API et open data] --> EX[extraire/ : lecture et contrôles] --> TR[transformer.ts]
        TR --> PJ[pack-jeu.ts]
    end
    M --> SIM
    SIM --> F
    PJ -->|interface/public/pack.json| M
    API[src/api, src/services, src/db, src/cli] --> F
    API -->|mode professeur : fichier de partie .json| M
```

Le jeu fonctionne sans serveur : il lit `pack.json`, construit à partir des données propres. Le mode professeur
(`/prof`) passe par l'API et la base : il construit un pack du même format avec `construirePack` et
`appliquerConfiguration` (src/donnees/pack-jeu.ts), que le jeu vérifie (`verifierPack`, src/jeu/pack.ts) avant de
le charger.

## Les règles

| Couche | Peut utiliser | N'utilise jamais |
|---|---|---|
| `src/calcul/` | rien (TypeScript pur) | base, réseau, DOM, Three.js |
| `src/jeu/` | `src/calcul/` | DOM, Three.js, réseau |
| `interface/src/scene/` | Three.js | les règles du jeu : elle affiche une « vue » qu'on lui donne |
| `interface/src/ui/` | `src/jeu/` (lecture de l'état) | Three.js |
| `interface/src/appli/` | `src/jeu/` (sauvegarde), API du navigateur (service worker, stockage) | Three.js, règles du jeu |
| `interface/src/main.ts` | tout ce qui précède | aucune règle de jeu ni formule |
| `src/donnees/` | `src/calcul/` (types et conversions) | l'interface |

Conséquences :

- **Les règles du jeu se testent sans navigateur** (`tests/jeu.test.ts`) : on rejoue des parties entières en
  quelques millisecondes.
- **Le décor est remplaçable** : `Paysage` (scene/paysage.ts) ne reçoit qu’un petit état (charge des serveurs, puces
  de chaque IA, refroidissement, eau restante, CO₂ du kWh). Une autre scène, ou une version 2D, n’a qu’à afficher le même état.
- **Sans WebGL, le jeu reste jouable** : `main.ts` continue sans la scène si elle ne peut pas démarrer.

## Le chemin d'un chiffre

1. `bun run donnees:telecharger` interroge une source (par exemple Our World in Data) et garde sa réponse brute
   dans `data/brut/`, avec sa date et son empreinte SHA-256.
2. `bun run donnees:transformer` en tire une valeur contrôlée (par exemple le CO₂ d'un kWh en France) dans
   `data/propre/`, avec sa provenance.
3. `bun run jeu:pack` met la valeur et sa provenance dans le pack du jeu.
4. Pendant la partie, le moteur du jeu appelle le moteur de calcul avec cette valeur et les décisions du joueur.
5. L'interface affiche le résultat ; une infobulle montre la source, le lien, la licence et la date.

## Les tests

| Fichier | Ce qu'il vérifie |
|---|---|
| `tests/calcul.test.ts` | Le moteur de calcul face à la bibliothèque EcoLogits (1 404 cas) |
| `tests/extraire.test.ts` | La lecture de chaque source (CSV, tableur, tailles des MoE, mix, équivalences) |
| `tests/etapes.test.ts` | Les calculs détaillés de la page web ne citent que des valeurs qui existent |
| `tests/jeu.test.ts` | Les règles du jeu : GPU par modèle, capacité, refroidissement, batch, fins de partie |
| `tests/carte.test.ts` | La carte : rien ne pousse sur une route, dans l'eau ou dans un bâtiment ; chaque machine a sa fiche |
| `tests/api.test.ts` | L'API de bout en bout (base chargée) |
