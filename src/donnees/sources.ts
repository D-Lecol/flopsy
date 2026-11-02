/**
 * Les sources publiques des données, et comment les récupérer.
 *
 * Que des API et des jeux de données ouverts, pris à la source (pas les fichiers compilés d'EcoLogits) :
 * Our World in Data, BoaviztAPI (facteurs ADEME), Hugging Face, OpenRouter, Impact CO2 (ADEME) et le
 * tableur public des hypothèses d'EcoLogits. Ce qui n'existe dans aucune source ouverte est dans
 * data/hypotheses.json, avec sa référence.
 *
 * Chaque source est enregistrée telle quelle dans data/brut/ : la transformation se fait ensuite sans réseau.
 * Les API n'ont pas de version : la date de téléchargement et l'empreinte SHA-256 sont dans le manifeste.
 */
import { HYPOTHESES } from './chemins.js';
import { enParallele, json, jsonOuNull, postJson, texte } from './http.js';

export interface Source {
  /** Identifiant, utilisé aussi dans la base (table `sources`). */
  id: string;
  nom: string;
  /** Adresse interrogée (point d'entrée de l'API ou fichier). */
  url: string;
  /** Page à citer (lisible par un humain). */
  page: string;
  licence: string;
  /** Nom du fichier dans data/brut/, ou chemin d'un fichier du projet pour une source locale. */
  fichier: string;
  /** Récupère le contenu ; `lire` donne le contenu brut d'une source récupérée avant celle-ci. Absent = fichier local. */
  recuperer?: (lire: (id: string) => Promise<string>) => Promise<string>;
}

const enJson = (objet: unknown) => JSON.stringify(objet, null, 1);

// — Our World in Data —————————————————————————————————————————————————————————————

const OWID_ENERGIE = 'https://owid-public.owid.io/data/energy/owid-energy-data.csv';

// — Tableur public des hypothèses d'EcoLogits (« supplemental material » de la méthodologie) ———————————

const TABLEUR = 'https://docs.google.com/spreadsheets/d/1XkPTkrGxpwWpIVIxpVvgRJuInSZsqbndTQbFGcHhdd0';
const ONGLET_MODELES = 803926269;
const ONGLET_FOURNISSEURS = 122417664;
const ongletCsv = (gid: number) => `${TABLEUR}/export?format=csv&gid=${gid}`;

// — OpenRouter : catalogue des modèles et vitesses mesurées ——————————————————————————————————

const OPENROUTER = 'https://openrouter.ai/api/v1';

export interface ModeleOpenRouter {
  id: string;
  name: string;
  hugging_face_id: string | null;
  architecture: { input_modalities: string[]; output_modalities: string[] };
}

/** Modèles de texte (on écarte les variantes « :free », « :extended »… qui sont le même modèle). */
export const modelesDeTexte = (contenu: string): ModeleOpenRouter[] =>
  (JSON.parse(contenu) as { data: ModeleOpenRouter[] }).data.filter(
    (m) => !m.id.includes(':') && m.architecture.output_modalities.join() === 'text',
  );

const enTetesOpenRouter = (): Record<string, string> =>
  process.env.OPENROUTER_API_KEY ? { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}` } : {};

/** Mesures d'un hébergeur : percentiles (p50, p75…) du délai du 1er token (s) et du débit (tokens/s). */
interface PointDAcces {
  provider_name: string;
  latency_last_30m: Record<string, number> | null;
  throughput_last_30m: Record<string, number> | null;
}

async function vitessesOpenRouter(lire: (id: string) => Promise<string>): Promise<string> {
  const modeles = modelesDeTexte(await lire('openrouter_modeles'));
  const resultats = await enParallele(modeles, 8, async (m) => {
    const r = await jsonOuNull<{ data: { endpoints: PointDAcces[] } }>(`${OPENROUTER}/models/${m.id}/endpoints`, {
      headers: enTetesOpenRouter(),
    });
    const points = (r?.data.endpoints ?? []).map(({ provider_name, latency_last_30m, throughput_last_30m }) => ({
      provider_name,
      latency_last_30m,
      throughput_last_30m,
    }));
    return [m.id, points] as const;
  });
  return enJson(Object.fromEntries(resultats));
}

// — Hugging Face : nombre de paramètres et configuration des modèles ouverts ———————————————————————

/** Champs de config.json utiles pour compter les paramètres actifs d'un modèle à experts (MoE). */
export const CHAMPS_CONFIG = [
  'model_type', 'num_hidden_layers', 'hidden_size', 'intermediate_size', 'moe_intermediate_size',
  'num_local_experts', 'n_routed_experts', 'num_experts', 'num_experts_per_tok', 'num_experts_per_token', 'moe_topk', 'n_shared_experts', 'first_k_dense_replace',
  'decoder_sparse_step', 'mlp_only_layers', 'num_nextn_predict_layers', 'mtp_num_layers',
] as const;

const garderChamps = (config: Record<string, unknown> | null | undefined) =>
  config ? Object.fromEntries(CHAMPS_CONFIG.filter((c) => c in config).map((c) => [c, config[c]])) : null;

async function modelesHuggingFace(lire: (id: string) => Promise<string>): Promise<string> {
  const ids = [...new Set(modelesDeTexte(await lire('openrouter_modeles')).flatMap((m) => m.hugging_face_id ?? []))].sort();
  const resultats = await enParallele(ids, 8, async (id) => {
    const info = await jsonOuNull<{ safetensors?: { total?: number } }>(
      `https://huggingface.co/api/models/${id}?expand%5B%5D=safetensors`,
    );
    const config = await jsonOuNull<Record<string, unknown>>(`https://huggingface.co/${id}/resolve/main/config.json`);
    const texteConfig = (config?.text_config ?? null) as Record<string, unknown> | null;
    return [id, { parametres: info?.safetensors?.total ?? null, config: garderChamps(config), text_config: garderChamps(texteConfig) }] as const;
  });
  return enJson(Object.fromEntries(resultats));
}

// — BoaviztAPI : fabrication du serveur et facteurs de l'électricité par pays (ADEME Base IMPACTS®) ————————

const BOAVIZTA = 'https://api.boavizta.org/v1';
const INSTANCE = { provider: 'aws', instance_type: 'p5.48xlarge' };

interface Facteur {
  value: number;
  status: string;
}

async function boavizta(): Promise<string> {
  const version = await json<string>(`${BOAVIZTA}/utils/version`);
  const zones = Object.values(await json<Record<string, string>>(`${BOAVIZTA}/utils/country_code`)).sort();
  const instance = await postJson<{ impacts: unknown; verbose: Record<string, { impacts?: unknown }> }>(
    `${BOAVIZTA}/cloud/instance?verbose=true&criteria=gwp&criteria=adp&criteria=pe`,
    INSTANCE,
  );
  const facteurs = await enParallele(zones, 8, async (zone) => {
    const r = await postJson<{ verbose: Record<string, Facteur> }>(
      `${BOAVIZTA}/cloud/instance?verbose=true&criteria=adp&criteria=adpf`,
      { ...INSTANCE, usage: { usage_location: zone } },
    );
    const f = (cle: string) => ({ valeur: r.verbose[cle]!.value, statut: r.verbose[cle]!.status });
    return [zone, { adpe: f('adp_factor'), adpf: f('adpf_factor') }] as const;
  });
  return enJson({
    version,
    instance: { ...INSTANCE, impacts: instance.impacts, gpu: instance.verbose['GPU-1'] },
    facteurs: Object.fromEntries(facteurs),
  });
}

// — Impact CO2 (ADEME) : équivalences ——————————————————————————————————————————————————

const IMPACT_CO2 = 'https://impactco2.fr/api/v1';

async function impactCo2(lire: (id: string) => Promise<string>): Promise<string> {
  const { parametres } = JSON.parse(await lire('hypotheses')) as { parametres: { parisNewYorkKm: { valeur: number } } };
  const km = parametres.parisNewYorkKm.valeur;
  return enJson({
    transportParKm: await json(`${IMPACT_CO2}/transport?km=1&displayAll=1`),
    transportParisNewYork: { km, ...(await json<object>(`${IMPACT_CO2}/transport?km=${km}&displayAll=1`)) },
    numerique: await json(`${IMPACT_CO2}/thematiques/ecv/10`),
  });
}

// — La liste ——————————————————————————————————————————————————————————————————————————

export const SOURCES: Source[] = [
  {
    id: 'hypotheses',
    nom: 'Hypothèses sans source ouverte (data/hypotheses.json), chacune avec sa référence',
    url: 'data/hypotheses.json',
    page: 'https://ecologits.ai/latest/methodology/llm_inference/',
    licence: 'MPL-2.0 (ce projet) ; méthodologie EcoLogits CC BY-SA 4.0',
    fichier: HYPOTHESES,
  },
  {
    id: 'owid_energie',
    nom: 'Our World in Data — energy-data (électricité par pays et par année)',
    url: OWID_ENERGIE,
    page: 'https://ourworldindata.org/energy',
    licence: 'CC BY 4.0',
    fichier: 'owid-energy-data.csv',
    recuperer: () => texte(OWID_ENERGIE),
  },
  {
    id: 'boavizta',
    nom: 'BoaviztAPI — instance p5.48xlarge et facteurs ADEME Base IMPACTS® par pays',
    url: `${BOAVIZTA}/cloud/instance`,
    page: 'https://doc.api.boavizta.org/',
    licence: 'BoaviztAPI AGPL-3.0 ; facteurs ADEME Base IMPACTS®',
    fichier: 'boavizta.json',
    recuperer: boavizta,
  },
  {
    id: 'tableur_modeles',
    nom: 'Tableur public EcoLogits — taille estimée des modèles fermés (onglet Models)',
    url: ongletCsv(ONGLET_MODELES),
    page: TABLEUR,
    licence: 'CC BY-SA 4.0',
    fichier: 'tableur-modeles.csv',
    recuperer: () => texte(ongletCsv(ONGLET_MODELES)),
  },
  {
    id: 'tableur_fournisseurs',
    nom: 'Tableur public EcoLogits — datacenters des fournisseurs (onglet Providers)',
    url: ongletCsv(ONGLET_FOURNISSEURS),
    page: TABLEUR,
    licence: 'CC BY-SA 4.0',
    fichier: 'tableur-fournisseurs.csv',
    recuperer: () => texte(ongletCsv(ONGLET_FOURNISSEURS)),
  },
  {
    id: 'openrouter_modeles',
    nom: 'OpenRouter — catalogue des modèles',
    url: `${OPENROUTER}/models`,
    page: 'https://openrouter.ai/models',
    licence: 'Conditions d’utilisation OpenRouter',
    fichier: 'openrouter-modeles.json',
    recuperer: () => texte(`${OPENROUTER}/models`),
  },
  {
    id: 'openrouter_vitesses',
    nom: 'OpenRouter — délai du 1er token et débit mesurés (30 dernières minutes)',
    url: `${OPENROUTER}/models/{modele}/endpoints`,
    page: 'https://openrouter.ai/docs/api-reference/list-endpoints-for-a-model',
    licence: 'Conditions d’utilisation OpenRouter',
    fichier: 'openrouter-vitesses.json',
    recuperer: vitessesOpenRouter,
  },
  {
    id: 'huggingface',
    nom: 'Hugging Face — nombre de paramètres (safetensors) et config.json des modèles ouverts',
    url: 'https://huggingface.co/api/models/{modele}',
    page: 'https://huggingface.co/docs/hub/api',
    licence: 'Métadonnées publiques ; licence propre à chaque modèle',
    fichier: 'huggingface.json',
    recuperer: modelesHuggingFace,
  },
  {
    id: 'impactco2',
    nom: 'Impact CO2 (ADEME) — transports et numérique',
    url: IMPACT_CO2,
    page: 'https://impactco2.fr/',
    licence: 'Données ADEME (voir les conditions d’Impact CO2)',
    fichier: 'impactco2.json',
    recuperer: impactCo2,
  },
];

/** Retrouve une source par son identifiant (erreur si elle n'existe pas). */
export function source(id: string): Source {
  const s = SOURCES.find((x) => x.id === id);
  if (!s) throw new Error(`source inconnue : ${id}`);
  return s;
}
