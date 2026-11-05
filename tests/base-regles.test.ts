/**
 * Les règles que la base fait respecter elle-même : une fourchette n'est jamais à l'envers (bas ≤ haut).
 * Sur une vraie base, ignorés si elle n'est pas joignable : lancer d'abord `docker compose up -d db` et `bun run donnees`.
 * Chaque essai se fait dans une transaction annulée : la base n'est pas modifiée.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { creerPool } from '../src/db/client.js';

const pool = creerPool();
const baseDisponible = await pool
  .query('SELECT count(*)::int AS n FROM modeles')
  .then((r) => (r.rows[0] as { n: number }).n > 0)
  .catch(() => false);

/** Lance `sql` dans une transaction toujours annulée ; rend le code d'erreur PostgreSQL, ou null si accepté. */
async function essayer(sql: string, valeurs: unknown[]): Promise<string | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql, valeurs);
    return null;
  } catch (e) {
    return (e as { code?: string }).code ?? 'inconnu';
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

const source = async () => ((await pool.query('SELECT id FROM sources LIMIT 1')).rows[0] as { id: string }).id;
const FOURNISSEUR = `INSERT INTO fournisseurs (id, pays, pue_bas, pue_haut, wue_bas, wue_haut, source_id)
  VALUES ('essai-regles', 'FRA', $1, $2, $3, $4, $5)`;
const MODELE = `INSERT INTO modeles (fournisseur, nom, architecture, params_actifs_bas, params_actifs_haut,
  params_total_bas, params_total_haut, architecture_publiee, multimodal, liens, source_id)
  SELECT id, 'essai-regles', 'dense', $1, $2, $3, $4, true, false, '{}', $5 FROM fournisseurs LIMIT 1`;
const VIOLATION = '23514'; // check_violation

describe.skipIf(!baseDisponible)('règles de la base : bas ≤ haut', () => {
  afterAll(() => pool.end());

  it('accepte une fourchette dans le bon sens, ou un seul chiffre (bas = haut)', async () => {
    expect(await essayer(FOURNISSEUR, [1.09, 1.14, 0.5, 0.5, await source()])).toBeNull();
    expect(await essayer(MODELE, [7, 7, 7, 8, await source()])).toBeNull();
  });

  it('refuse un PUE ou un WUE à l’envers', async () => {
    expect(await essayer(FOURNISSEUR, [1.14, 1.09, 0.1, 0.5, await source()])).toBe(VIOLATION);
    expect(await essayer(FOURNISSEUR, [1.09, 1.14, 0.9, 0.1, await source()])).toBe(VIOLATION);
  });

  it('refuse des paramètres à l’envers, ou plus de paramètres actifs que de paramètres en tout', async () => {
    expect(await essayer(MODELE, [20, 10, 30, 30, await source()])).toBe(VIOLATION);
    expect(await essayer(MODELE, [10, 10, 30, 20, await source()])).toBe(VIOLATION);
    expect(await essayer(MODELE, [40, 40, 30, 30, await source()])).toBe(VIOLATION);
  });
});
