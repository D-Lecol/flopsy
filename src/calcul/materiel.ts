/**
 * Étape 1 — Le matériel : combien de GPU faut-il pour faire tourner le modèle ?
 *
 * Source : ecologits/impacts/llm.py, fonctions model_required_memory et gpu_required_count.
 */

/** Taille des poids du modèle, en Go : paramètres (milliards) × bits ÷ 8 bits par octet. */
export const tailleDesPoidsGo = (paramsTotalMd: number, bitsParParametre: number): number =>
  (paramsTotalMd * bitsParParametre) / 8;

/** Mémoire nécessaire pour l'inférence : les poids + un surcoût (cache, activations…). */
export const memoireModeleGo = (paramsTotalMd: number, bitsParParametre: number, surcoutMemoire: number): number =>
  surcoutMemoire * tailleDesPoidsGo(paramsTotalMd, bitsParParametre);

/** Arrondit à la puissance de 2 supérieure : 3 → 4, 5 → 8. On déploie 1, 2, 4, 8… GPU. */
export const arrondiPuissanceDeDeux = (n: number): number => 2 ** Math.ceil(Math.log2(n));

/** Nombre de GPU pour loger le modèle en mémoire, arrondi à la puissance de 2. */
export const nombreDeGpu = (memoireGo: number, memoireGpuGo: number): number =>
  arrondiPuissanceDeDeux(Math.ceil(memoireGo / memoireGpuGo));

/** Part du serveur occupée par le modèle (2 GPU sur 8 = 0,25). */
export const partDuServeur = (nbGpu: number, gpuParServeur: number): number => nbGpu / gpuParServeur;
