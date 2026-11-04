# Moteur de calcul de Flopsy

Une fonction pure par formule, sans dépendance (ni base, ni réseau, ni DOM) : ce dossier s'importe tel quel
dans le jeu (navigateur), l'API et la ligne de commande.

Les formules reprennent la méthodologie et le code source d'[EcoLogits](https://github.com/mlco2/ecologits)
(`ecologits/impacts/llm.py`), sous licence **MPL-2.0** : ces fichiers restent sous MPL-2.0. Flopsy n'utilise
pas la bibliothèque EcoLogits ; il en réécrit les calculs en TypeScript et vérifie qu'ils donnent les mêmes
résultats (voir `tests/calcul.test.ts`).

Voir [docs/moteur-de-calcul.md](../../docs/moteur-de-calcul.md).
