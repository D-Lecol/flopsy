/**
 * L'API HTTP. Les routes « données » lisent la base ; les routes « calculs » appellent
 * src/services/calculs.ts. Les paramètres sont décrits en JSON Schema : Fastify les vérifie
 * et convertit les nombres de l'URL tout seul.
 */
import { readFile } from 'node:fs/promises';
import limiteDeDemandes from '@fastify/rate-limit';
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
import { CSS_POLICES, lirePolice } from './polices.js';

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

/**
 * La forme d'une partie préparée par le professeur. Les bornes des réglages (1 à 12 mois…) sont vérifiées
 * par appliquerConfiguration, avec des messages en français ; ici on refuse seulement ce qui n'a pas la bonne forme.
 */
const modelePalier = objet({ fournisseur: { type: 'string', maxLength: 100 }, nom: { type: 'string', maxLength: 200 }, libelle: { type: 'string', maxLength: 40 } }, ['fournisseur', 'nom']);
const SCHEMA_PARTIE = objet(
  {
    nom: { type: 'string', maxLength: 60 },
    pays: { type: 'array', minItems: 1, maxItems: 6, items: { type: 'string', pattern: '^[A-Z]{3}$' } },
    modeles: objet({ petit: modelePalier, moyen: modelePalier, grand: modelePalier }, ['petit', 'moyen', 'grand']),
    usages: {
      type: 'array', minItems: 1, maxItems: 30,
      items: objet({ id: { type: 'string', pattern: '^[a-z0-9_-]{1,60}$' }, part: nombre, palierMinimum: { enum: ['petit', 'moyen', 'grand'] } }, ['id', 'part', 'palierMinimum']),
    },
    refroidissements: { type: 'array', minItems: 1, maxItems: 10, items: { type: 'string', pattern: '^[a-z0-9_-]{1,40}$' } },
    reglages: objet(Object.fromEntries(
      ['moisParPartie', 'secondesReellesParJour', 'requetesParJourAuDepart', 'croissanceParJour', 'emplacementsDeRacks', 'reserveEauPiscines', 'satisfactionMinimale', 'budgetEuro'].map((c) => [c, nombre]),
    )),
  },
  ['pays', 'modeles'],
);

/** Au plus 300 demandes par minute et par adresse (une classe entière peut partager la même adresse). */
const DEMANDES_PAR_MINUTE = 300;
/** Essayer une partie simule des centaines de journées : au plus 60 par minute et par adresse (toute une classe). */
export const SIMULATIONS_PAR_MINUTE = 60;

/** Entêtes de sécurité de toutes les réponses. Les pages ont leurs scripts et styles dans le HTML (« inline »). */
const ENTETES_SECURITE = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
};

// --- Application -------------------------------------------------------------------

export function creerApp(pool: pg.Pool): FastifyInstance {
  // 64 Ko suffisent largement pour une partie préparée.
  const app = Fastify({
    logger: false,
    bodyLimit: 64 * 1024,
    // Champ inconnu (faute de frappe : « budgetEur ») → 400, au lieu d'être ignoré sans rien dire.
    ajv: { customOptions: { removeAdditional: false } },
    // Seulement derrière un proxy (nginx, Caddy…) : sinon n'importe qui pourrait se faire passer pour une autre adresse.
    trustProxy: process.env.TRUST_PROXY === '1',
  });

  app.setErrorHandler((erreur, _req, rep) => {
    if (erreur instanceof Introuvable) return rep.code(404).send({ erreur: erreur.message });
    if (erreur instanceof SaisieInvalide || (erreur as { validation?: unknown }).validation) {
      return rep.code(400).send({ erreur: (erreur as Error).message });
    }
    // Erreurs de la demande repérées par Fastify ou ses extensions : JSON illisible, corps trop gros, trop de demandes…
    const statut = (erreur as { statusCode?: number }).statusCode;
    if (statut !== undefined && statut >= 400 && statut < 500) return rep.code(statut).send({ erreur: (erreur as Error).message });
    console.error(erreur);
    return rep.code(500).send({ erreur: 'erreur interne' });
  });

  app.addHook('onRequest', async (_req, rep) => {
    rep.headers(ENTETES_SECURITE);
  });

  app.register(limiteDeDemandes, {
    max: DEMANDES_PAR_MINUTE,
    timeWindow: '1 minute',
    errorResponseBuilder: (_req, ctx) =>
      Object.assign(new Error(`trop de demandes : réessayer dans ${Math.ceil(ctx.ttl / 1000)} s`), { statusCode: ctx.statusCode }),
  });

  // Les routes sont déclarées après la limite de demandes, pour qu'elle s'applique à toutes.
  app.register(async (app) => {
    routes(app, pool);
  });
  return app;
}

function routes(app: FastifyInstance, pool: pg.Pool) {
  const uneSimulation = { rateLimit: { max: SIMULATIONS_PAR_MINUTE, timeWindow: '1 minute' } };

  // Polices des pages, servies ici plutôt que par Google Fonts.
  app.get('/polices.css', (_req, rep) => rep.type('text/css').header('Cache-Control', 'public, max-age=86400').send(CSS_POLICES));
  app.get<{ Params: { fichier: string } }>('/polices/:fichier', async ({ params }, rep) => {
    const police = await lirePolice(params.fichier);
    if (!police) throw new Introuvable(`police inconnue : ${params.fichier.slice(0, 40)}`);
    return rep.type('font/woff2').header('Cache-Control', 'public, max-age=604800, immutable').send(police);
  });

  // Mode professeur : préparer une partie, l'essayer, télécharger son fichier.
  app.get('/prof', async (_req, rep) =>
    rep.type('text/html').send(await readFile(new URL('./public/prof.html', import.meta.url), 'utf-8')),
  );
  app.get('/jeu/options', () => optionsDuJeu(pool));
  app.post<{ Body: ConfigurationPartie & { nom?: string } }>('/jeu/pack', { schema: { body: SCHEMA_PARTIE }, config: uneSimulation }, async ({ body }, rep) => {
    const pack = await packPersonnalise(pool, body);
    const nom = (body.nom || 'partie').normalize('NFKD').replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase();
    return rep.header('Content-Disposition', `attachment; filename="flopsy-${nom}.json"`).send(pack);
  });
  app.post<{ Body: ConfigurationPartie }>('/jeu/simulation', { schema: { body: SCHEMA_PARTIE }, config: uneSimulation },
    async ({ body }) => simulerStrategies(await packPersonnalise(pool, body)));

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
}
