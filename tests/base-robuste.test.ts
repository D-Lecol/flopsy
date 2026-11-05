/**
 * La base de données, sans PostgreSQL : transactions dont l'annulation échoue, verrou des migrations,
 * connexion perdue qui n'arrête pas le programme. Une fausse connexion note les requêtes reçues.
 */
import { EventEmitter } from 'node:events';
import { readdirSync } from 'node:fs';
import type pg from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { creerPool, transaction } from '../src/db/client.js';
import { migrer, VERROU_MIGRATIONS } from '../src/db/migrer.js';

const MIGRATIONS = readdirSync(new URL('../src/db/migrations/', import.meta.url)).filter((f) => f.endsWith('.sql')).sort();

/** Une fausse connexion : `echoue(sql)` dit si une requête doit échouer ; `faites` liste les migrations déjà là. */
function fausseBase(echoue: (sql: string) => boolean = () => false, faites: string[] = [], verrouGarde = false) {
  const requetes: string[] = [];
  const release = vi.fn();
  const client = {
    query: async (sql: string) => {
      const texte = sql.trim().split('\n')[0]!.slice(0, 60);
      requetes.push(texte);
      if (echoue(sql)) throw new Error(`échec : ${texte}`);
      if (sql.startsWith('SELECT pg_advisory_unlock')) return { rows: [{ ok: !verrouGarde }] };
      return { rows: sql.startsWith('SELECT nom FROM migrations') ? faites.map((nom) => ({ nom })) : [] };
    },
    release,
  };
  const pool = { connect: async () => client } as unknown as pg.Pool;
  return { pool, requetes, release };
}

describe('transaction', () => {
  it('erreur : annule et rend la connexion intacte', async () => {
    const b = fausseBase();
    await expect(transaction(b.pool, async (c) => { await c.query('UPDATE x'); throw new Error('données fausses'); })).rejects.toThrow('données fausses');
    expect(b.requetes).toEqual(['BEGIN', 'UPDATE x', 'ROLLBACK']);
    expect(b.release).toHaveBeenCalledWith(undefined);
  });

  it('annulation impossible : l’erreur d’origine remonte, la connexion est détruite', async () => {
    const b = fausseBase((sql) => sql === 'ROLLBACK');
    await expect(transaction(b.pool, async () => { throw new Error('données fausses'); })).rejects.toThrow('données fausses');
    expect(b.release).toHaveBeenCalledWith(expect.any(Error));
  });
});

describe('migrations', () => {
  it('prend le verrou avant de lire ce qui est fait, et le rend à la fin', async () => {
    const b = fausseBase(() => false, MIGRATIONS.slice(0, 2));
    expect(await migrer(b.pool)).toEqual(MIGRATIONS.slice(2));
    expect(b.requetes[0]).toBe('SELECT pg_advisory_lock($1)');
    expect(b.requetes.indexOf('SELECT nom FROM migrations')).toBeGreaterThan(0);
    expect(b.requetes.at(-1)).toBe('SELECT pg_advisory_unlock($1) AS ok');
    expect(b.requetes.filter((r) => r === 'COMMIT')).toHaveLength(MIGRATIONS.length - 2);
  });

  it('rien à faire si un autre programme a déjà tout appliqué', async () => {
    const b = fausseBase(() => false, MIGRATIONS);
    expect(await migrer(b.pool)).toEqual([]);
    expect(b.requetes).not.toContain('BEGIN');
  });

  it('migration en erreur : annulée, verrou rendu, connexion rendue', async () => {
    const b = fausseBase((sql) => sql.startsWith('INSERT INTO migrations'));
    await expect(migrer(b.pool)).rejects.toThrow(/INSERT/);
    expect(b.requetes).toContain('ROLLBACK');
    expect(b.requetes.at(-1)).toBe('SELECT pg_advisory_unlock($1) AS ok');
    expect(b.release).toHaveBeenCalledOnce();
  });

  it('le numéro du verrou est un entier PostgreSQL (bigint)', () => {
    expect(Number.isSafeInteger(VERROU_MIGRATIONS)).toBe(true);
  });
});

describe('connexion perdue', () => {
  it('une erreur du pool est notée, sans arrêter le programme', async () => {
    const pool = creerPool('postgres://personne:rien@127.0.0.1:1/aucune');
    const journal = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    // Sans gestionnaire « error », emit lèverait l'erreur et arrêterait Node.
    expect(() => pool.emit('error', new Error('terminating connection due to administrator command'))).not.toThrow();
    expect(journal).toHaveBeenCalledWith(expect.stringMatching(/connexion perdue/));
    journal.mockRestore();
    await pool.end();
  });
});

describe('cas relevés par la relecture', () => {
  it('BEGIN refusé : la connexion est détruite', async () => {
    const b = fausseBase((sql) => sql === 'BEGIN');
    await expect(transaction(b.pool, async () => 1)).rejects.toThrow(/BEGIN/);
    expect(b.release).toHaveBeenCalledWith(expect.any(Error));
  });

  it('migrations réussies : connexion rendue intacte', async () => {
    const b = fausseBase(() => false, MIGRATIONS);
    await migrer(b.pool);
    expect(b.release).toHaveBeenCalledWith(undefined);
  });

  it('verrou non rendu : la connexion est détruite (PostgreSQL rend alors le verrou)', async () => {
    const b = fausseBase(() => false, MIGRATIONS, true);
    await migrer(b.pool);
    expect(b.release).toHaveBeenCalledWith(expect.any(Error));
  });

  it('déverrouillage en erreur : la connexion est détruite', async () => {
    const b = fausseBase((sql) => sql.startsWith('SELECT pg_advisory_unlock'), MIGRATIONS);
    await migrer(b.pool);
    expect(b.release).toHaveBeenCalledWith(expect.any(Error));
  });

  it('connexion en cours d’utilisation perdue : notée, sans arrêter le programme', async () => {
    const pool = creerPool('postgres://personne:rien@127.0.0.1:1/aucune');
    const journal = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const client = new EventEmitter();
    pool.emit('connect', client);
    expect(() => client.emit('error', new Error('socket fermé'))).not.toThrow();
    expect(journal).toHaveBeenCalledWith(expect.stringMatching(/pendant une requête/));
    journal.mockRestore();
    await pool.end();
  });
});
