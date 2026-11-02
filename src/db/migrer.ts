/** Applique, dans l'ordre, les fichiers SQL de src/db/migrations/ qui n'ont pas encore été appliqués. */
import { readdir, readFile } from 'node:fs/promises';
import type pg from 'pg';
import { transaction } from './client.js';

const DOSSIER = new URL('./migrations/', import.meta.url);

export async function migrer(pool: pg.Pool): Promise<string[]> {
  await pool.query('CREATE TABLE IF NOT EXISTS migrations (nom text PRIMARY KEY, appliquee_le timestamptz DEFAULT now())');
  const dejaFaites = new Set((await pool.query<{ nom: string }>('SELECT nom FROM migrations')).rows.map((r) => r.nom));
  const aFaire = (await readdir(DOSSIER)).filter((f) => f.endsWith('.sql') && !dejaFaites.has(f)).sort();
  for (const fichier of aFaire) {
    const sql = await readFile(new URL(fichier, DOSSIER), 'utf-8');
    await transaction(pool, async (client) => {
      await client.query(sql);
      await client.query('INSERT INTO migrations (nom) VALUES ($1)', [fichier]);
    });
    console.log(`migration appliquée : ${fichier}`);
  }
  return aFaire;
}
