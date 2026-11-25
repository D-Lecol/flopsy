# Flopsy — notes pour Claude Code

Ce fichier est lu automatiquement par Claude Code. Il permet de reprendre le travail sur une autre machine.

## Le projet

Flopsy est un jeu de gestion d'un datacenter en 3D isométrique (Three.js), pour la fin du collège et le lycée.
Il fait comprendre les impacts de l'IA : eau, électricité, CO₂, métaux, coût, avec des équivalences parlantes.

- Le **moteur de calcul** (`src/calcul/`) reprend les formules et la méthode d'EcoLogits. On ne l'appelle pas
  « EcoLogits » : le projet s'appelle Flopsy, et on **cite** EcoLogits comme base de la méthode.
- Le **moteur du jeu** (`src/jeu/`) ne touche ni au DOM ni à Three.js. L'**interface** est dans `interface/`.
- Le **pipeline de données** (`src/donnees/`) : sources publiques → `data/brut/` → `data/propre/` → PostgreSQL et
  `interface/public/pack.json`.
- L'**API** Fastify (`src/api/`, `src/services/`, `src/db/`) sert le calculateur et le mode professeur (`/prof`).

La documentation détaillée est dans `docs/` (architecture, jeu, moteur de calcul, données, API).

## Règles à respecter

1. **Toujours répondre en français**, simplement, avec des exemples concrets et peu de jargon. Poser les questions
   dans le texte, numérotées (« 1 : … 2 : … »), jamais avec des onglets à choix.
2. **Données publiques uniquement** : chaque donnée vient d'une API ou d'un open data primaire déclaré dans
   `src/donnees/sources.ts` (OWID, BoaviztAPI/ADEME, Hugging Face, OpenRouter, Impact CO2, Eurostat, EIA, BCE,
   tableur public EcoLogits). Jamais les fichiers JSON/py des dépôts EcoLogits. Ce qui n'a aucune source ouverte va
   dans `data/hypotheses.json` avec sa référence. Les résultats peuvent différer un peu d'EcoLogits s'ils sont
   corrects.
3. **Vue isométrique** : la caméra reste orthographique isométrique ; les objets restent alignés sur la grille 3D.
4. Commits sur `main`, seulement quand l'utilisateur le demande. Ne jamais lire `.env`.
5. Garder la séparation calcul / jeu / interface, et la provenance de chaque chiffre (infobulles « D'où vient ce
   chiffre ? »).

## Commandes

```bash
bun install
docker compose up -d db              # PostgreSQL
bun run donnees                      # télécharger, transformer, charger (voir package.json)
bun run test                         # vitest (163 tests, dont 8 qui demandent la base) — pas « bun test »
bun run test:couverture              # la même chose + ce qui est testé ou non (coverage/index.html)
bun run jeu:dev                      # le jeu (Vite)
bun run jeu:build                    # pack.json + build dans dist/jeu
bun run jeu:modeles                  # modèles 3D allégés (modeles-sources/ → public/modeles/), résultat commité
bun run api                          # l'API (port 3000 ; PORT=3001 pour un autre)
docker compose up -d --build api     # l'API en conteneur (image oven/bun)
```

Le gestionnaire de paquets est **Bun** (fichier `bun.lock`), pas npm.
Version : `version` de `package.json` + un tag git `vX.Y.Z` à chaque mise en ligne notable. Elle s'affiche à côté du logo
(commit et date au survol) et dans `https://flopsy.lecol.tech/version.json` : c'est ainsi qu'on vérifie ce qui tourne en
prod sans accès à GitHub Actions.
Vite doit rester en 6.4.1 (la 6.3.5 casse vitest 5).

## Où on en est (novembre 2026)

Fait et commité :
- jeu complet : routage des questions entre 3 IA, taille des paquets, refroidissement, 5 pays (FRA, USA, SWE, POL,
  IRL), coût du datacenter (électricité + usure des GPU) avec budget, réserve d'eau, satisfaction des clients,
  facture mensuelle avec équivalences (jours d'eau d'un habitant, d'une classe…), fantôme « sobre » ;
- mode professeur : page `/prof` → essai de la partie → fichier `.json` à charger dans le jeu (bouton « Avancé ») ;
- nouvelle interface (ancienne « maquette v6 », intégrée le 18 novembre) : paysage 3D plein écran
  (`interface/src/scene/paysage.ts`, modèles CC0 Kenney et Quaternius dans `interface/public/modeles/`), ticket qui
  s'imprime, tableau de bord papier, documents, gestes tactiles (glisser, pincer) ;
- documentation à jour.

**Urgent (demandé le 18 novembre)** : déployer sur le VPS OVH de l'utilisateur pour sa présentation, avec CI/CD
GitHub (Actions).

Ensuite, **en attente de l'accord de l'utilisateur** : intégrer **Compar:IA** (jeu de données
data.gouv, licence Etalab) comme nouvelle source.
- `conversations.parquet` (2,6 Go) contient `categories` (thèmes : santé, droit, administration, économie…),
  `total_conv_a_output_tokens`, `total_conv_a_kwh`, la taille des modèles.
- Le serveur accepte les lectures partielles : lire à distance avec DuckDB seulement les colonnes utiles et garder
  dans `data/brut/` des moyennes par thème.
- Usage : ajouter 2 ou 3 usages professionnels (santé, administration, industrie) avec de vraies longueurs de
  réponse, et vérifier nos scénarios.
- Limites à dire dans le jeu : usages grand public (site de comparaison), thèmes attribués par une IA, on ne reprend
  que les tokens (pas leurs kWh).

Performances de la scène 3D (25 novembre) : qualité haute/basse automatique (`?qualite=basse` pour forcer), résolution
dynamique, ombres figées, forêts par carrés, modèles allégés par `bun run jeu:modeles`. Détail et mesures dans
`docs/jeu.md` (« Pour que la carte tourne sur un téléphone »). Le décodeur meshopt demande `'wasm-unsafe-eval'` dans la
CSP (`deploy/web/Caddyfile`).

Sur téléphone (25 novembre, v0.2.1) : carte plein écran, tableau de bord en tiroir qu'on tire au doigt
(`interface/src/ui/tiroir.ts`).

Autres pistes : animaux en FBX (2,3 Mo, les plus
lourds à télécharger) à convertir en glTF compressé.
