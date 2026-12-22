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
bun run test                         # vitest (187 tests, dont 8 qui demandent la base) — pas « bun test »
bun run test:couverture              # la même chose + ce qui est testé ou non (coverage/index.html)
bun run jeu:dev                      # le jeu (Vite)
bun run jeu:build                    # pack.json + build dans dist/jeu
bun run jeu:blender                  # modèles 3D construits dans Blender (interface/blender/*.py → modeles-sources/), demande uv
bun run jeu:modeles                  # puis allégés pour le jeu (modeles-sources/ → public/modeles/), résultat commité
bun run api                          # l'API (port 3000 ; PORT=3001 pour un autre)
docker compose up -d --build api     # l'API en conteneur (image oven/bun)
```

Le gestionnaire de paquets est **Bun** (fichier `bun.lock`), pas npm.
Version : `version` de `package.json` + un tag git `vX.Y.Z` à chaque mise en ligne notable. Elle s'affiche à côté du logo
(commit et date au survol) et dans `https://flopsy.lecol.tech/version.json` : c'est ainsi qu'on vérifie ce qui tourne en
prod sans accès à GitHub Actions.
Vite doit rester en 6.4.1 (la 6.3.5 casse vitest 5).

## Points techniques à connaître

- Scène 3D (`interface/src/scene/`, plan des fichiers en tête de `paysage.ts`) : tout ce qui est fixe est calculé
  d'avance (lumière sur les sommets, ombres du sol peintes une fois, morceaux fondus). Garder cette règle : pas de
  lumière Three.js, pas de passe de post-traitement, un objet répété = un `InstancedMesh`. Qualité haute/basse
  automatique (`?qualite=basse` pour forcer), résolution dynamique, 30 images par seconde au repos en basse. Mesures dans
  `docs/jeu.md`.
- Modèles 3D : tous faits par nos scripts Blender (`interface/blender/`), jamais de pack externe. Couleurs sur les
  sommets (pas de texture) ; les endroits utiles (puces, câbles, fumée) sont des points nommés exportés avec le modèle.
  Ce qui bouge (pattes, bras, roues) porte un code dans les UV : l'allègement doit les garder (`keepAttributes`, testé).
- Vu de dehors, le datacenter est fermé et opaque (`batiment.py`). On n'en voit l'intérieur qu'après « Entrer dans le
  datacenter » : ni zoom, ni clic direct sur le bâtiment (il ouvre une fiche avec ce bouton). Choix de l'utilisateur.
- Dans le datacenter (`paysage.entrer()`) : fiches et panneau dans `interface/src/ui/visite.ts`, sans chiffre écrit à la
  main ; cliquables déclarés dans `paysage.ts` (`DEDANS`).
- Aucune étiquette sur le décor (choix de l'utilisateur) : les noms vont dans le panneau `#visite`, commun à la ville et à la
  salle. Dehors, il fait suivre un réseau jusqu'aux maisons (`scene/reseaux.ts`).
- Facture : le ticket reste court (une ligne par jour, qu'on touche pour ouvrir la facture de ce jour) ; tout détail va dans `interface/src/ui/facture.ts`, en tableaux
  sobres, sans icônes ni tampons.
- Aucun bout de route visible : tout ajout à `ROUTES` (`plan.ts`) doit finir dans la brume, sur une route ou à un bâtiment.
- Le décodeur meshopt demande `'wasm-unsafe-eval'` dans la CSP (`deploy/web/Caddyfile`).
- Sur téléphone (760 px de large ou moins, ou 500 px de haut quand il est couché) : carte plein écran, tableau de bord en tiroir flottant qu'on tire au doigt
  (`interface/src/ui/tiroir.ts` pour le geste, fin de `interface/src/style.css` pour l'aspect). Ce qu'on peut suivre y
  est une colonne de petites icônes au bord droit, avec une bulle d'une phrase : pas de gros panneau.
- Appli installable et hors ligne (`interface/src/appli/`, `interface/hors-ligne/modele-sw.js`) : le service worker
  n'existe que dans le build (`bun run jeu:build`, `bunx vite preview interface` pour l'essayer), pas avec
  `jeu:dev`. Chaque build (version + commit + date) est une nouvelle version proposée aux joueurs. Détail dans
  `docs/jeu.md` (« Sur un téléphone : comme une appli »).
- Les barres du navigateur ne peuvent pas montrer la carte (vérifié dans Safari) : seulement une couleur unie, le
  papier des menus.

## Pistes

- Intégrer **Compar:IA** (jeu de données data.gouv, licence Etalab), **à faire seulement avec l'accord de
  l'utilisateur** :
  - `conversations.parquet` (2,6 Go) contient `categories` (thèmes : santé, droit, administration, économie…),
    `total_conv_a_output_tokens`, `total_conv_a_kwh`, la taille des modèles ;
  - le serveur accepte les lectures partielles : lire à distance avec DuckDB seulement les colonnes utiles et garder
    dans `data/brut/` des moyennes par thème ;
  - usage : ajouter 2 ou 3 usages professionnels (santé, administration, industrie) avec de vraies longueurs de
    réponse, et vérifier nos scénarios ;
  - limites à dire dans le jeu : usages grand public (site de comparaison), thèmes attribués par une IA, on ne
    reprend que les tokens (pas leurs kWh).
