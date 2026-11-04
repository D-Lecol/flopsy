/**
 * Lecture des données dans PostgreSQL. Chaque fonction fait une requête et renvoie des objets
 * prêts à l'emploi (types du moteur de calcul quand c'est utile).
 */
import type { Echelle, Equivalence } from '../calcul/equivalences.js';
import type { Constantes, Datacenter, MixElectrique, Modele } from '../calcul/types.js';
import type {
  LigneConstante,
  LigneElectriciteOwid,
  LigneEquivalence,
  LigneFournisseur,
  LigneMix,
  LigneModele,
  LignePrixElectricite,
  LigneScenario,
  LigneSource,
} from '../donnees/lignes.js';
import type { Base } from './client.js';
import { versConstantes, versDatacenter, versEquivalence, versMix, versModele } from './conversions.js';

/** Toutes les lignes d'une requête. */
const lignes = async <T extends object>(db: Base, sql: string, params: unknown[] = []): Promise<T[]> =>
  (await db.query<T & Record<string, unknown>>(sql, params)).rows;

/** La première ligne d'une requête, ou null. */
const uneLigne = async <T extends object>(db: Base, sql: string, params: unknown[] = []): Promise<T | null> =>
  (await lignes<T>(db, sql, params))[0] ?? null;

// --- Constantes ---------------------------------------------------------------

export const listerConstantes = (db: Base) => lignes<LigneConstante>(db, 'SELECT * FROM constantes ORDER BY cle');

export const lireConstantes = async (db: Base): Promise<Constantes> => versConstantes(await listerConstantes(db));

export async function lireEchelle(db: Base): Promise<Echelle> {
  const parCle = new Map((await listerConstantes(db)).map((c) => [c.cle, c.valeur]));
  return { personnes: parCle.get('echelle.personnes') ?? 80_000_000, jours: parCle.get('echelle.jours') ?? 365 };
}

// --- Modèles ------------------------------------------------------------------

export interface FiltreModeles {
  fournisseur?: string | undefined;
  recherche?: string | undefined;
}

export const listerModeles = (db: Base, f: FiltreModeles = {}) =>
  lignes<LigneModele>(
    db,
    `SELECT * FROM modeles
     WHERE ($1::text IS NULL OR fournisseur = $1) AND ($2::text IS NULL OR nom ILIKE '%' || $2 || '%')
     ORDER BY fournisseur, nom`,
    [f.fournisseur ?? null, f.recherche ?? null],
  );

export const lireLigneModele = (db: Base, fournisseur: string, nom: string) =>
  uneLigne<LigneModele>(db, 'SELECT * FROM modeles WHERE fournisseur = $1 AND nom = $2', [fournisseur, nom]);

export async function lireModele(db: Base, fournisseur: string, nom: string): Promise<Modele | null> {
  const l = await lireLigneModele(db, fournisseur, nom);
  return l && versModele(l);
}

// --- Fournisseurs (datacenters) -------------------------------------------------

export const listerFournisseurs = (db: Base) => lignes<LigneFournisseur>(db, 'SELECT * FROM fournisseurs ORDER BY id');

export const lireLigneFournisseur = (db: Base, fournisseur: string) =>
  uneLigne<LigneFournisseur>(db, 'SELECT * FROM fournisseurs WHERE id = $1', [fournisseur]);

export async function lireDatacenter(db: Base, fournisseur: string): Promise<Datacenter | null> {
  const l = await lireLigneFournisseur(db, fournisseur);
  return l && versDatacenter(l);
}

// --- Électricité ----------------------------------------------------------------

export const listerMix = (db: Base) => lignes<LigneMix>(db, 'SELECT * FROM mix_electriques ORDER BY zone');

export const lireLigneMix = (db: Base, zone: string) =>
  uneLigne<LigneMix>(db, 'SELECT * FROM mix_electriques WHERE zone = $1', [zone.toUpperCase()]);

export async function lireMix(db: Base, zone: string): Promise<MixElectrique | null> {
  const l = await lireLigneMix(db, zone);
  return l && versMix(l);
}

export const historiqueElectricite = (db: Base, zone: string) =>
  lignes<LigneElectriciteOwid>(db, 'SELECT * FROM electricite_owid WHERE zone = $1 ORDER BY annee', [zone.toUpperCase()]);

export const verificationMix = (db: Base) => lignes<Record<string, unknown>>(db, 'SELECT * FROM verification_mix ORDER BY zone');

// --- Scénarios, équivalences, sources ------------------------------------------

export const listerScenarios = (db: Base) => lignes<LigneScenario>(db, 'SELECT * FROM scenarios ORDER BY tokens');

export const lireScenario = (db: Base, id: string) =>
  uneLigne<LigneScenario>(db, 'SELECT * FROM scenarios WHERE id = $1', [id]);

export const listerLignesEquivalences = (db: Base) =>
  lignes<LigneEquivalence>(db, 'SELECT * FROM equivalences ORDER BY grandeur, cle');

export const listerEquivalences = async (db: Base): Promise<Equivalence[]> =>
  (await listerLignesEquivalences(db)).map(versEquivalence);

export const listerSources = (db: Base) => lignes<LigneSource>(db, 'SELECT * FROM sources ORDER BY id');

// --- Jeu ------------------------------------------------------------------------

/** Toutes les tables dont le pack du jeu a besoin, lues dans la base. */
export async function lireDonneesDuPack(db: Base) {
  const [sources, constantes, fournisseurs, modeles, mix_electriques, prix_electricite, scenarios, equivalences] = await Promise.all([
    listerSources(db),
    listerConstantes(db),
    listerFournisseurs(db),
    lignes<LigneModele>(db, 'SELECT * FROM modeles ORDER BY fournisseur, nom'),
    listerMix(db),
    lignes<LignePrixElectricite>(db, 'SELECT * FROM prix_electricite ORDER BY zone'),
    listerScenarios(db),
    listerLignesEquivalences(db),
  ]);
  return { sources, constantes, fournisseurs, modeles, mix_electriques, prix_electricite, scenarios, equivalences };
}

/** Le nom (anglais, Our World in Data) de chaque pays, pour les pays choisis hors de la liste par défaut. */
export const nomsDesPays = async (db: Base) =>
  new Map((await lignes<{ zone: string; pays: string }>(db, 'SELECT DISTINCT zone, pays FROM electricite_owid')).map((l) => [l.zone, l.pays]));
