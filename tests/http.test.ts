/**
 * Les appels aux API publiques, sans réseau (un faux `fetch`) : nouveaux essais en cas de panne passagère,
 * pas d'essai inutile pour une page absente, délai maximal, et nom du programme envoyé aux sites.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enParallele, json, jsonOuNull, postJson, texte } from '../src/donnees/http.js';

/** Une réponse neuve à chaque appel (le corps d'une Response ne se lit qu'une fois). */
class Reponse { constructor(readonly statut: number, readonly corps: string) {} }
const reponse = (statut: number, corps = '{}') => new Reponse(statut, corps);

let appels: { url: string; init: RequestInit }[];
const fauxFetch = (...reponses: (Reponse | Error)[]) => {
  appels = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    appels.push({ url, init });
    const r = reponses[Math.min(appels.length, reponses.length) - 1]!;
    if (r instanceof Error) throw r;
    return new Response(r.corps, { status: r.statut });
  }));
};

it('enParallele : liste vide, et la première erreur remonte', async () => {
  expect(await enParallele([], 3, async () => 1)).toEqual([]);
  await expect(enParallele([1, 2], 2, async (n) => { if (n === 2) throw new Error('raté'); return n; })).rejects.toThrow('raté');
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

/** Lance l'appel en faisant passer les pauses entre deux essais. */
const avecPauses = async <T>(promesse: Promise<T>) => {
  const resultat = promesse.then((v) => ({ v }), (e: unknown) => ({ e }));
  await vi.runAllTimersAsync();
  const r = await resultat;
  if ('e' in r) throw r.e;
  return r.v;
};

describe('appels aux API publiques', () => {
  it('panne passagère (503, puis réseau coupé) : nouvel essai, puis succès', async () => {
    fauxFetch(reponse(503), new TypeError('fetch failed'), reponse(200, '{"ok":true}'));
    expect(await avecPauses(json<{ ok: boolean }>('https://exemple.org/a'))).toEqual({ ok: true });
    expect(appels).toHaveLength(3);
  });

  it('pause de 1 s avant le 2e essai, de 2 s avant le 3e', async () => {
    fauxFetch(reponse(503), reponse(503), reponse(200));
    const appel = json('https://exemple.org/pauses');
    await vi.advanceTimersByTimeAsync(999);
    expect(appels).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(appels).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1999);
    expect(appels).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(appels).toHaveLength(3);
    await appel;
  });

  it('postJson envoie du JSON en POST', async () => {
    fauxFetch(reponse(200, '{"recu":1}'));
    expect(await avecPauses(postJson('https://exemple.org/p', { a: 1 }))).toEqual({ recu: 1 });
    expect(appels[0]!.init).toMatchObject({ method: 'POST', body: '{"a":1}', headers: { 'Content-Type': 'application/json' } });
  });

  it('jsonOuNull renvoie les données quand la page existe', async () => {
    fauxFetch(reponse(200, '{"x":2}'));
    expect(await avecPauses(jsonOuNull('https://exemple.org/x'))).toEqual({ x: 2 });
  });

  it('trop de demandes (429) : on réessaie aussi', async () => {
    fauxFetch(reponse(429), reponse(200, 'bonjour'));
    expect(await avecPauses(texte('https://exemple.org/b'))).toBe('bonjour');
    expect(appels).toHaveLength(2);
  });

  it('3 échecs : erreur claire qui cite l’adresse', async () => {
    fauxFetch(reponse(500));
    await expect(avecPauses(json('https://exemple.org/c'))).rejects.toThrow(/échec de l'appel à https:\/\/exemple\.org\/c : HTTP 500/);
    expect(appels).toHaveLength(3);
  });

  it('page absente (404) : pas de nouvel essai ; json échoue, jsonOuNull renvoie null', async () => {
    fauxFetch(reponse(404));
    await expect(avecPauses(json('https://exemple.org/d'))).rejects.toThrow(/404/);
    expect(appels).toHaveLength(1);
    fauxFetch(reponse(401));
    expect(await avecPauses(jsonOuNull('https://exemple.org/protege'))).toBeNull();
  });

  it('chaque appel a un délai maximal et le nom du programme', async () => {
    fauxFetch(reponse(200));
    await avecPauses(json('https://exemple.org/e', { headers: { Accept: 'application/json' } }));
    const { init } = appels[0]!;
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.headers).toMatchObject({ 'User-Agent': 'flopsy/0.1', Accept: 'application/json' });
  });

  it('un signal fourni par l’appelant garde son effet (en plus du délai)', async () => {
    fauxFetch(reponse(200));
    const annulation = new AbortController();
    await avecPauses(json('https://exemple.org/f', { signal: annulation.signal }));
    const signal = appels[0]!.init.signal!;
    expect(signal.aborted).toBe(false);
    annulation.abort();
    expect(signal.aborted).toBe(true);
  });
});

describe('enParallele', () => {
  it('garde l’ordre et ne dépasse jamais le maximum d’appels en même temps', async () => {
    vi.useRealTimers();
    let enCours = 0, maxVu = 0;
    const resultats = await enParallele([5, 1, 4, 2, 3], 2, async (n) => {
      maxVu = Math.max(maxVu, ++enCours);
      await new Promise((r) => setTimeout(r, n));
      enCours--;
      return n * 10;
    });
    expect(resultats).toEqual([50, 10, 40, 20, 30]);
    expect(maxVu).toBe(2);
  });
});
