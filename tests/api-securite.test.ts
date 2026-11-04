/**
 * Sécurité de l'API, sans base de données : demandes mal formées refusées avant tout calcul,
 * limite de demandes, entêtes de sécurité, polices servies sans Google Fonts.
 */
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creerApp, SIMULATIONS_PAR_MINUTE } from '../src/api/app.js';

// Une « base » qui refuse tout : ces tests ne doivent jamais l'atteindre.
const sansBase = { query: () => Promise.reject(new Error('la base ne devait pas être appelée')) } as unknown as pg.Pool;

const partie = {
  pays: ['FRA'],
  modeles: {
    petit: { fournisseur: 'google', nom: 'gemma-4-26b-a4b-it' },
    moyen: { fournisseur: 'openai', nom: 'gpt-oss-120b' },
    grand: { fournisseur: 'deepseek', nom: 'deepseek-v3.2' },
  },
};

describe('API : demandes refusées avant tout calcul', () => {
  const app = creerApp(sansBase);
  beforeAll(() => app.ready());
  afterAll(() => app.close());
  const envoyer = (corps: unknown, url = '/jeu/simulation') =>
    app.inject({ method: 'POST', url, payload: typeof corps === 'string' ? corps : JSON.stringify(corps), headers: { 'content-type': 'application/json' } });

  it.each([
    ['code pays piégé', { ...partie, pays: ['FR"A'] }],
    ['trop de pays', { ...partie, pays: ['FRA', 'USA', 'SWE', 'POL', 'IRL', 'DEU', 'ESP'] }],
    ['modèle manquant', { pays: ['FRA'], modeles: { petit: partie.modeles.petit } }],
    ['identifiant d’usage piégé', { ...partie, usages: [{ id: '"><img>', part: 1, palierMinimum: 'grand' }] }],
    ['réglage en texte', { ...partie, reglages: { moisParPartie: 'beaucoup' } }],
    ['nom trop long', { ...partie, nom: 'x'.repeat(61) }],
    ['réglage mal écrit (budgetEur)', { ...partie, reglages: { budgetEur: 1000 } }],
  ])('%s → 400', async (_, corps) => {
    for (const url of ['/jeu/simulation', '/jeu/pack']) {
      const r = await envoyer(corps, url);
      expect(r.statusCode).toBe(400);
      expect(r.json()).toHaveProperty('erreur');
    }
  });

  it('JSON illisible → 400, pas une erreur interne', async () => {
    expect((await envoyer('{ pas du json', '/jeu/pack')).statusCode).toBe(400);
  });

  it('corps trop gros (plus de 64 Ko) → 413', async () => {
    expect((await envoyer({ ...partie, nom: 'x'.repeat(70_000) })).statusCode).toBe(413);
  });
});

describe('API : entêtes de sécurité et polices locales', () => {
  const app = creerApp(sansBase);
  beforeAll(() => app.ready());
  afterAll(() => app.close());

  it('chaque réponse porte les entêtes de sécurité', async () => {
    const r = await app.inject({ method: 'GET', url: '/polices.css' });
    expect(r.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-frame-options']).toBe('DENY');
  });

  it('les polices viennent de l’API, pas de Google', async () => {
    const css = await app.inject({ method: 'GET', url: '/polices.css' });
    expect(css.body).toContain('/polices/titre.woff2');
    expect(css.body).not.toContain('google');
    const police = await app.inject({ method: 'GET', url: '/polices/titre.woff2' });
    expect(police.statusCode).toBe(200);
    expect(police.headers['content-type']).toBe('font/woff2');
  });

  it.each(['..%2Fpackage.json', 'constructor', 'titre.woff'])('fichier hors liste refusé : %s', async (nom) => {
    expect((await app.inject({ method: 'GET', url: `/polices/${nom}` })).statusCode).toBe(404);
  });
});

describe('API : limite de demandes', () => {
  const app = creerApp(sansBase);
  beforeAll(() => app.ready());
  afterAll(() => app.close());

  it('au-delà de la limite d’essais de partie par minute → 429 avec un message clair', async () => {
    const essai = () => app.inject({ method: 'POST', url: '/jeu/simulation', payload: { pays: [] } });
    for (let i = 0; i < SIMULATIONS_PAR_MINUTE; i++) expect((await essai()).statusCode).toBe(400);
    const r = await essai();
    expect(r.statusCode).toBe(429);
    expect(r.json().erreur).toMatch(/trop de demandes/);
  });
});
