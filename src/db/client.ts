/** Connexion à PostgreSQL. L'adresse vient de DATABASE_URL (voir .env.example). */
import { existsSync } from 'node:fs';
import pg from 'pg';

// Lit le fichier .env s'il existe (Node 20.12+), sans dépendance.
if (existsSync('.env')) process.loadEnvFile('.env');

export const URL_PAR_DEFAUT = 'postgres://flopsy:flopsy@localhost:5432/flopsy';

/**
 * Un ensemble de connexions, avec des délais : une base injoignable ou une requête bloquée donnent une erreur
 * au lieu de faire attendre l'API pour toujours.
 */
export function creerPool(url = process.env.DATABASE_URL ?? URL_PAR_DEFAUT): pg.Pool {
  const pool = new pg.Pool({
    connectionString: url,
    max: 10,
    connectionTimeoutMillis: 10_000, // obtenir une connexion
    idleTimeoutMillis: 30_000, // fermer une connexion inutilisée
    statement_timeout: 120_000, // une requête (le chargement des données compris)
  });
  // Sans ce gestionnaire, une connexion perdue (PostgreSQL redémarre) arrêterait tout le programme.
  // pg retire la connexion cassée ; la suivante en ouvre une neuve.
  pool.on('error', (e) => console.error(`PostgreSQL : connexion perdue (${e.message}) ; une nouvelle sera ouverte`));
  // Même chose pour une connexion en cours d'utilisation (pool.on('error') ne couvre que les connexions au repos) :
  // la requête en cours échoue normalement, mais le programme continue.
  pool.on('connect', (client) => {
    client.on('error', (e) => console.error(`PostgreSQL : connexion perdue pendant une requête (${e.message})`));
  });
  return pool;
}

export type Base = pg.Pool | pg.PoolClient;

/**
 * Exécute `fn` dans une transaction, sur une connexion déjà ouverte : tout est enregistré, ou rien.
 * Si l'annulation (ROLLBACK) échoue aussi, c'est l'erreur d'origine qui remonte, et la connexion est marquée
 * comme cassée (`casse`) pour que l'appelant ne la remette pas dans le pool.
 */
export async function dansUneTransaction<T>(client: pg.PoolClient, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  try {
    await client.query('BEGIN');
  } catch (e) {
    // Une connexion qui refuse même BEGIN n'est plus sûre.
    throw marquerCassee(e, e);
  }
  try {
    const resultat = await fn(client);
    await client.query('COMMIT');
    return resultat;
  } catch (e) {
    try {
      await client.query('ROLLBACK');
    } catch (annulation) {
      throw marquerCassee(e, annulation);
    }
    throw e;
  }
}

/** L'erreur `e`, marquée « connexion cassée » (`casse`) ; une valeur qui n'est pas une Error est gardée en `cause`. */
export function marquerCassee(e: unknown, casse: unknown): Error {
  return Object.assign(e instanceof Error ? e : new Error(String(e), { cause: e }), { casse });
}

/** Exécute `fn` dans une transaction : tout est enregistré, ou rien. */
export async function transaction<T>(pool: pg.Pool, fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let casse: Error | undefined;
  try {
    return await dansUneTransaction(client, fn);
  } catch (e) {
    casse = connexionCassee(e);
    throw e;
  } finally {
    // Une connexion cassée est détruite au lieu de revenir dans le pool.
    client.release(casse);
  }
}

/** La connexion est-elle inutilisable après cette erreur (annulation impossible) ? */
export function connexionCassee(e: unknown): Error | undefined {
  const casse = (e as { casse?: unknown } | null)?.casse;
  return casse === undefined ? undefined : casse instanceof Error ? casse : new Error(String(casse));
}
