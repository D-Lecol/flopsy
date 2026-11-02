/**
 * Tests de bout en bout sur une vraie base. Ils sont ignorés si la base n'est pas joignable
 * ou vide : lancer d'abord `npm run db:up` puis `npm run donnees`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creerApp } from '../src/api/app.js';
import { creerPool } from '../src/db/client.js';

const pool = creerPool();
const app = creerApp(pool);
const baseDisponible = await pool
  .query('SELECT count(*)::int AS n FROM modeles')
  .then((r) => (r.rows[0] as { n: number }).n > 0)
  .catch(() => false);

const get = async (url: string) => {
  const r = await app.inject({ method: 'GET', url });
  return { code: r.statusCode, json: r.json() as Record<string, any> };
};

describe.skipIf(!baseDisponible)('API (base chargée)', () => {
  beforeAll(() => app.ready());
  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it('calcule un modèle avec un usage type', async () => {
    const { code, json } = await get('/calculs/modele?fournisseur=openai&modele=gpt-4o&scenario=small-conversation-with-a-chatbot');
    expect(code).toBe(200);
    expect(json.entrees.tokens).toBe(400);
    // Les valeurs exactes dépendent des données du jour (vitesse OpenRouter…) : on vérifie la fourchette.
    // L'exactitude des formules est vérifiée par calcul.test.ts.
    expect(json.detail.bas.energieKwh).toBeGreaterThan(0);
    expect(json.detail.bas.energieKwh).toBeLessThan(json.detail.haut.energieKwh);
  });

  it('le mix français divise le CO₂ d’usage', async () => {
    const usa = await get('/calculs/modele?fournisseur=openai&modele=gpt-4o&tokens=400');
    const fra = await get('/calculs/modele?fournisseur=openai&modele=gpt-4o&tokens=400&zone=FRA');
    expect(usa.json.detail.haut.usage.gwp / fra.json.detail.haut.usage.gwp).toBeCloseTo(384.4 / 41.44, 1);
  });

  it('répond 404 et 400 avec un message', async () => {
    expect((await get('/calculs/modele?fournisseur=openai&modele=nexistepas&tokens=10')).code).toBe(404);
    expect((await get('/calculs/modele?fournisseur=openai&modele=gpt-4o')).code).toBe(400);
    expect((await get('/calculs/modele?fournisseur=openai&modele=gpt-4o&tokens=-3')).code).toBe(400);
  });

  it('les facteurs CO₂ correspondent à Our World in Data', async () => {
    const { json } = await get('/verifications/mix');
    const lignes = json as unknown as { owid_g_par_kwh: number | null; identique: boolean | null }[];
    const avecOwid = lignes.filter((l) => l.owid_g_par_kwh !== null);
    expect(avecOwid.length).toBeGreaterThan(200);
    expect(avecOwid.every((l) => l.identique)).toBe(true);
  });

  it('classe les modèles du plus sobre au plus gourmand', async () => {
    const { json } = await get('/calculs/classement?tokens=400&limite=5');
    const energies = (json.modeles as { energieWh: { haut: number } }[]).map((m) => m.energieWh.haut);
    expect(energies).toEqual([...energies].sort((a, b) => a - b));
  });
});
