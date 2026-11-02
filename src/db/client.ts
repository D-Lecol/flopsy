/** Connexion à PostgreSQL. L'adresse vient de DATABASE_URL (voir .env.example). */
import { existsSync } from 'node:fs';
import pg from 'pg';

// Lit le fichier .env s'il existe (Node 20.12+), sans dépendance.
if (existsSync('.env')) process.loadEnvFile('.env');

export const URL_PAR_DEFAUT = 'postgres://ecologits:ecologits@localhost:5432/ecologits';

export const creerPool = (url = process.env.DATABASE_URL ?? URL_PAR_DEFAUT) => new pg.Pool({ connectionString: url });

export type Base = pg.Pool | pg.PoolClient;

/** Exécute `fn` dans une transaction : tout est enregistré, ou rien. */
export async function transaction<T>(pool: pg.Pool, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const resultat = await fn(client);
    await client.query('COMMIT');
    return resultat;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}
