/**
 * Applique, dans l'ordre, les fichiers SQL de src/db/migrations/ qui n'ont pas encore été appliqués.
 * Chaque fichier est déjà exécuté dans une transaction : il ne doit contenir ni BEGIN, ni COMMIT,
 * ni CREATE INDEX CONCURRENTLY (interdit dans une transaction).
 */
import { readdir, readFile } from 'node:fs/promises';
import type pg from 'pg';
import { connexionCassee, dansUneTransaction } from './client.js';

const DOSSIER = new URL('./migrations/', import.meta.url);

/**
 * Numéro du verrou PostgreSQL des migrations (au choix, le même partout). Deux programmes qui démarrent
 * en même temps (l'API et « bun run donnees ») migrent l'un après l'autre au lieu de se gêner.
 */
export const VERROU_MIGRATIONS = 4_242_001;

export async function migrer(pool: pg.Pool): Promise<string[]> {
  const client = await pool.connect();
  let casse: Error | undefined;
  try {
    await client.query('SELECT pg_advisory_lock($1)', [VERROU_MIGRATIONS]);
    try {
      // Lu après avoir pris le verrou : un autre programme a peut-être déjà tout appliqué.
      await client.query('CREATE TABLE IF NOT EXISTS migrations (nom text PRIMARY KEY, appliquee_le timestamptz DEFAULT now())');
      const dejaFaites = new Set((await client.query<{ nom: string }>('SELECT nom FROM migrations')).rows.map((r) => r.nom));
      const aFaire = (await readdir(DOSSIER)).filter((f) => f.endsWith('.sql') && !dejaFaites.has(f)).sort();
      for (const fichier of aFaire) {
        const sql = await readFile(new URL(fichier, DOSSIER), 'utf-8');
        await dansUneTransaction(client, async (c) => {
          await c.query(sql);
          await c.query('INSERT INTO migrations (nom) VALUES ($1)', [fichier]);
        });
        console.log(`migration appliquée : ${fichier}`);
      }
      return aFaire;
    } finally {
      // Verrou non rendu → la connexion est détruite : PostgreSQL rend le verrou en fermant la session.
      // (Sinon elle reviendrait dans le pool en gardant le verrou, et bloquerait les prochaines migrations.)
      const r = await client.query<{ ok: boolean }>('SELECT pg_advisory_unlock($1) AS ok', [VERROU_MIGRATIONS]).catch((u: unknown) => u);
      if (r instanceof Error || !(r as pg.QueryResult<{ ok: boolean }>).rows?.[0]?.ok) {
        casse = r instanceof Error ? r : new Error('verrou des migrations non rendu');
      }
    }
  } catch (e) {
    casse ??= connexionCassee(e);
    throw e;
  } finally {
    client.release(casse);
  }
}
