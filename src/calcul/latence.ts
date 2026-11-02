/**
 * Étape 2 — La durée : combien de temps le serveur travaille-t-il pour cette requête ?
 *
 * Source : ecologits/impacts/llm.py, fonction generation_latency.
 * Si on connaît la vitesse réelle du modèle (mesurée par OpenRouter), on l'utilise ;
 * sinon on l'estime avec une régression sur les mesures du ML.ENERGY Leaderboard.
 */
import type { Regression } from './types.js';

/** Durée par token estimée : α·P + β·B + γ (P = paramètres actifs en milliards, B = batch). */
export const secondesParTokenEstimees = (paramsActifsMd: number, tailleBatch: number, r: Regression): number =>
  r.alpha * paramsActifsMd + r.beta * tailleBatch + r.gamma;

/** Durée par token mesurée : l'inverse de la vitesse. */
export const secondesParTokenMesurees = (tokensParSeconde: number): number => 1 / tokensParSeconde;

/** Choisit la mesure si elle existe, sinon l'estimation. */
export const secondesParToken = (
  tokensParSeconde: number | null | undefined,
  paramsActifsMd: number,
  tailleBatch: number,
  r: Regression,
): number =>
  tokensParSeconde == null
    ? secondesParTokenEstimees(paramsActifsMd, tailleBatch, r)
    : secondesParTokenMesurees(tokensParSeconde);

/**
 * Durée de génération : délai avant le premier token + tokens × durée par token,
 * sans dépasser la durée réellement mesurée (si on l'a).
 */
export const latenceGenerationS = (
  tokens: number,
  sParToken: number,
  delaiPremierTokenS: number | null | undefined,
  latenceMesureeS = Infinity,
): number => Math.min((delaiPremierTokenS ?? 0) + tokens * sParToken, latenceMesureeS);
