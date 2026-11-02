/** Lance un script : affiche l'erreur proprement et ferme la connexion à la base à la fin. */
import { creerPool } from '../db/client.js';
import type pg from 'pg';

export async function executer(fn: (pool: () => pg.Pool) => Promise<void>): Promise<void> {
  let pool: pg.Pool | undefined;
  try {
    await fn(() => (pool ??= creerPool()));
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  } finally {
    await pool?.end();
  }
}
