/**
 * Étape C du pipeline : charger les données propres dans PostgreSQL.
 *
 * Tout est rechargé à chaque fois dans une seule transaction (on vide puis on remplit),
 * donc on peut relancer sans risque de doublon.
 */
import type pg from 'pg';
import { transaction } from '../db/client.js';
import type { DonneesPropres } from './lignes.js';

/** Ordre de chargement : une table après celles qu'elle référence. */
export const ORDRE_DES_TABLES: (keyof DonneesPropres)[] = [
  'sources',
  'constantes',
  'fournisseurs',
  'modeles',
  'mix_electriques',
  'prix_electricite',
  'electricite_owid',
  'scenarios',
  'equivalences',
];

const TAILLE_LOT = 500;

const decouperEnLots = <T>(lignes: T[], taille: number): T[][] =>
  Array.from({ length: Math.ceil(lignes.length / taille) }, (_, i) => lignes.slice(i * taille, (i + 1) * taille));

/** INSERT d'un lot de lignes : les colonnes sont les champs des objets. */
export function requeteInsertion(table: string, lignes: object[]): { texte: string; valeurs: unknown[] } {
  const colonnes = Object.keys(lignes[0] ?? {});
  const valeurs: unknown[] = [];
  const tuples = lignes.map((ligne) => {
    const marqueurs = colonnes.map((c) => {
      valeurs.push((ligne as Record<string, unknown>)[c]);
      return `$${valeurs.length}`;
    });
    return `(${marqueurs.join(', ')})`;
  });
  return { texte: `INSERT INTO ${table} (${colonnes.join(', ')}) VALUES ${tuples.join(', ')}`, valeurs };
}

async function insererTable(client: pg.PoolClient, table: string, lignes: object[]): Promise<void> {
  for (const lot of decouperEnLots(lignes, TAILLE_LOT)) {
    const { texte, valeurs } = requeteInsertion(table, lot);
    await client.query(texte, valeurs);
  }
}

export async function chargerTout(pool: pg.Pool, donnees: DonneesPropres): Promise<void> {
  await transaction(pool, async (client) => {
    await client.query(`TRUNCATE ${[...ORDRE_DES_TABLES].reverse().join(', ')}`);
    for (const table of ORDRE_DES_TABLES) {
      await insererTable(client, table, donnees[table]);
      console.log(`chargé : ${table.padEnd(18)} ${donnees[table].length} lignes`);
    }
  });
}
