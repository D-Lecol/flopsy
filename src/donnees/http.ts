/** Appels aux API publiques : quelques essais en cas d'erreur réseau, et un nombre limité d'appels en parallèle. */

const ENTETES = { 'User-Agent': 'flopsy/0.1' };
const ESSAIS = 3;
/**
 * Durée maximale d'un appel, lecture du corps comprise (les gros CSV d'OWID pèsent quelques dizaines de Mo).
 * Sans elle, un serveur qui ne répond plus bloquerait le téléchargement pour toujours.
 */
const DELAI_MAX_MS = 5 * 60_000;

async function appeler(url: string, init: RequestInit = {}): Promise<Response> {
  let derniere: unknown;
  for (let essai = 1; essai <= ESSAIS; essai++) {
    try {
      const delai = AbortSignal.timeout(DELAI_MAX_MS);
      const signal = init.signal ? AbortSignal.any([init.signal, delai]) : delai;
      const reponse = await fetch(url, { ...init, signal, headers: { ...ENTETES, ...init.headers } });
      if (reponse.ok || (reponse.status < 500 && reponse.status !== 429)) return reponse;
      derniere = new Error(`HTTP ${reponse.status}`);
    } catch (e) {
      derniere = e;
    }
    await new Promise((r) => setTimeout(r, 1000 * essai));
  }
  throw new Error(`échec de l'appel à ${url} : ${derniere instanceof Error ? derniere.message : derniere}`);
}

/** Le corps d'une réponse, ou une erreur si le statut n'est pas 2xx. */
async function corps(url: string, init?: RequestInit): Promise<Response> {
  const reponse = await appeler(url, init);
  if (!reponse.ok) throw new Error(`échec de l'appel (${reponse.status}) : ${url}`);
  return reponse;
}

export const texte = async (url: string, init?: RequestInit) => (await corps(url, init)).text();

export const json = async <T>(url: string, init?: RequestInit) => (await (await corps(url, init)).json()) as T;

/** Comme `json`, mais renvoie null pour une page absente ou interdite (dépôt privé, modèle supprimé…). */
export async function jsonOuNull<T>(url: string, init?: RequestInit): Promise<T | null> {
  const reponse = await appeler(url, init);
  return reponse.ok ? ((await reponse.json()) as T) : null;
}

export const postJson = <T>(url: string, corpsJson: unknown) =>
  json<T>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpsJson) });

/** Applique `fn` à chaque élément, avec au plus `max` appels en même temps ; garde l'ordre. */
export async function enParallele<T, R>(elements: T[], max: number, fn: (e: T) => Promise<R>): Promise<R[]> {
  const resultats = new Array<R>(elements.length);
  let suivant = 0;
  const travailleur = async () => {
    while (suivant < elements.length) {
      const i = suivant++;
      resultats[i] = await fn(elements[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(max, elements.length) }, travailleur));
  return resultats;
}
