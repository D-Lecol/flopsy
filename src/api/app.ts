/**
 * L'API HTTP. Les routes « données » lisent la base ; les routes « calculs » appellent
 * src/services/calculs.ts. Les paramètres sont décrits en JSON Schema : Fastify les vérifie
 * et convertit les nombres de l'URL tout seul.
 */
import { readFile } from 'node:fs/promises';
import Fastify, { type FastifyInstance } from 'fastify';
import type pg from 'pg';
import { ETAPES } from '../calcul/etapes.js';
import {
  historiqueElectricite,
  lireLigneModele,
  listerConstantes,
  listerFournisseurs,
  listerLignesEquivalences,
  listerMix,
  listerModeles,
  listerScenarios,
  listerSources,
  verificationMix,
} from '../db/depots.js';
import {
  calculerLibre,
  calculerPourModele,
  classerModeles,
  exiger,
  Introuvable,
  SaisieInvalide,
  type DemandeCalculLibre,
  type DemandeCalculModele,
  type DemandeClassement,
} from '../services/calculs.js';
import { optionsDuJeu, packPersonnalise, simulerStrategies } from '../services/jeu.js';
import type { ConfigurationPartie } from '../donnees/pack-jeu.js';

// --- Schémas des paramètres -------------------------------------------------------

const texte = { type: 'string' } as const;
const nombre = { type: 'number' } as const;
const nombrePositif = { type: 'number', exclusiveMinimum: 0 } as const;
const zone = { type: 'string', pattern: '^[A-Za-z]{3}$' } as const;

const objet = (properties: Record<string, object>, required: string[] = []) =>
  ({ type: 'object', properties, required, additionalProperties: false }) as const;

const SCHEMA_CALCUL_MODELE = objet(
  { fournisseur: texte, modele: texte, tokens: nombrePositif, scenario: texte, zone },
  ['fournisseur', 'modele'],
);
const SCHEMA_CALCUL_LIBRE = objet(
  {
    paramsActifsMd: nombrePositif,
    paramsTotalMd: nombrePositif,
    tokens: nombrePositif,
    pue: { type: 'number', minimum: 1 },
    wueLParKwh: { type: 'number', minimum: 0 },
    zone,
    tokensParSeconde: nombrePositif,
    delaiPremierTokenS: { type: 'number', minimum: 0 },
  },
  ['paramsActifsMd', 'tokens', 'pue', 'wueLParKwh', 'zone'],
);
const SCHEMA_CLASSEMENT = objet({ tokens: nombrePositif, scenario: texte, zone, fournisseur: texte, limite: nombre });

// --- Application -------------------------------------------------------------------

export function creerApp(pool: pg.Pool): FastifyInstance {
  const app = Fastify({ logger: false });

  app.setErrorHandler((erreur, _req, rep) => {
    if (erreur instanceof Introuvable) return rep.code(404).send({ erreur: erreur.message });
    if (erreur instanceof SaisieInvalide || (erreur as { validation?: unknown }).validation) {
      return rep.code(400).send({ erreur: (erreur as Error).message });
    }
    console.error(erreur);
    return rep.code(500).send({ erreur: 'erreur interne' });
  });

  // Mode professeur : préparer une partie, l'essayer, télécharger son fichier.
  app.get('/prof', async (_req, rep) =>
    rep.type('text/html').send(await readFile(new URL('./public/prof.html', import.meta.url), 'utf-8')),
  );
  app.get('/jeu/options', () => optionsDuJeu(pool));
  app.post<{ Body: ConfigurationPartie & { nom?: string } }>('/jeu/pack', async ({ body }, rep) => {
    const pack = await packPersonnalise(pool, body);
    const nom = (body.nom ?? 'partie').normalize('NFKD').replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase();
    return rep.header('Content-Disposition', `attachment; filename="flopsy-${nom}.json"`).send(pack);
  });
  app.post<{ Body: ConfigurationPartie }>('/jeu/simulation', async ({ body }) => simulerStrategies(await packPersonnalise(pool, body)));

  // Page web pour essayer les calculs.
  app.get('/', async (_req, rep) =>
    rep.type('text/html').send(await readFile(new URL('./public/index.html', import.meta.url), 'utf-8')),
  );
  app.get('/sante', async () => ({ ok: (await pool.query('SELECT 1')).rowCount === 1 }));

  // Données.
  app.get('/etapes', () => ETAPES);
  app.get('/sources', () => listerSources(pool));
  app.get('/constantes', () => listerConstantes(pool));
  app.get('/fournisseurs', () => listerFournisseurs(pool));
  app.get('/scenarios', () => listerScenarios(pool));
  app.get('/equivalences', () => listerLignesEquivalences(pool));
  app.get('/mix', () => listerMix(pool));
  app.get('/verifications/mix', () => verificationMix(pool));
  app.get<{ Params: { zone: string } }>('/electricite/:zone', ({ params }) => historiqueElectricite(pool, params.zone));
  app.get<{ Querystring: { fournisseur?: string; recherche?: string } }>(
    '/modeles',
    { schema: { querystring: objet({ fournisseur: texte, recherche: texte }) } },
    ({ query }) => listerModeles(pool, query),
  );
  app.get<{ Params: { fournisseur: string; nom: string } }>('/modeles/:fournisseur/:nom', async ({ params }) =>
    exiger(await lireLigneModele(pool, params.fournisseur, params.nom), `modèle inconnu : ${params.fournisseur}/${params.nom}`),
  );

  // Calculs.
  app.get<{ Querystring: DemandeCalculModele }>('/calculs/modele', { schema: { querystring: SCHEMA_CALCUL_MODELE } },
    ({ query }) => calculerPourModele(pool, query));
  app.post<{ Body: DemandeCalculModele }>('/calculs/modele', { schema: { body: SCHEMA_CALCUL_MODELE } },
    ({ body }) => calculerPourModele(pool, body));
  app.post<{ Body: DemandeCalculLibre }>('/calculs/libre', { schema: { body: SCHEMA_CALCUL_LIBRE } },
    ({ body }) => calculerLibre(pool, body));
  app.get<{ Querystring: DemandeClassement }>('/calculs/classement', { schema: { querystring: SCHEMA_CLASSEMENT } },
    ({ query }) => classerModeles(pool, query));

  return app;
}
