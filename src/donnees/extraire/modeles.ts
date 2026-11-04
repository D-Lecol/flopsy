/**
 * Les modèles d'IA, construits à partir des sources publiques :
 * - le catalogue : OpenRouter (modèles qui produisent du texte) ;
 * - la taille d'un modèle ouvert : Hugging Face (nombre de paramètres des fichiers safetensors) ;
 *   pour un modèle à experts (MoE), les paramètres actifs sont comptés à partir de son config.json ;
 * - la taille d'un modèle fermé : estimation publiée dans le tableur d'EcoLogits (onglet Models) ;
 * - la vitesse : délai du 1er token et débit médians mesurés par OpenRouter (absents = estimation par la taille).
 * Un modèle sans taille connue est écarté (la liste est dans le rapport de transformation).
 */
import type { CalculExperts, DetailModele, LigneModele } from '../lignes.js';
import { lireCsv } from './csv.js';
import { CHAMPS_CONFIG, modelesDeTexte, type ModeleOpenRouter } from '../sources.js';

type Config = Partial<Record<(typeof CHAMPS_CONFIG)[number], unknown>>;

interface InfoHuggingFace {
  parametres: number | null;
  config: Config | null;
  text_config: Config | null;
}

interface Percentiles {
  p50: number;
}

interface PointDAcces {
  provider_name: string;
  latency_last_30m: Percentiles | null;
  throughput_last_30m: Percentiles | null;
}

type Fourchette = [number, number];

interface Taille {
  architecture: 'dense' | 'moe';
  actifs: Fourchette;
  total: Fourchette;
  /** Vrai si la taille est publiée (Hugging Face), faux si elle est estimée (tableur). */
  publiee: boolean;
  source: string;
  lien: string;
  detail: DetailModele['taille'];
}

// — Tableur : modèles fermés ——————————————————————————————————————————————————————————

/** « 20B-70B », « 540-1800B », « 1760B » → [bas, haut] en milliards. */
export function lireTailleTableur(texte: string): Fourchette {
  const f = /^\s*([\d.]+)B?\s*-\s*([\d.]+)B\s*$/i.exec(texte);
  if (f) return [Number(f[1]), Number(f[2])];
  const v = /^\s*([\d.]+)B\s*$/i.exec(texte);
  if (v) return [Number(v[1]), Number(v[1])];
  throw new Error(`taille illisible dans le tableur : « ${texte} »`);
}

/** Nom comparable entre le tableur et OpenRouter : « Claude-3.5-Sonnet » → « claude-3-5-sonnet ». */
export const normaliser = (nom: string) => nom.trim().toLowerCase().replace(/[._\s]+/g, '-');

/** Corrections de fautes de frappe du tableur. */
const CORRECTIONS: [RegExp, string][] = [[/^clause-/, 'claude-']];

/** Suffixes de version qu'on retire pour retrouver le nom de base (« gemini-3-pro-preview » → « gemini-3-pro »). */
const SUFFIXE = /-(preview|latest|exp|\d{4}-\d{2}-\d{2}|\d{8}|\d{2}-\d{4}|\d{4})$/;

export function variantes(nom: string): string[] {
  const resultat = [normaliser(nom)];
  while (SUFFIXE.test(resultat.at(-1)!)) resultat.push(resultat.at(-1)!.replace(SUFFIXE, ''));
  return resultat;
}

function lireTableur(csv: string): Map<string, Taille> {
  const tailles = new Map<string, Taille>();
  for (const r of lireCsv(csv)) {
    const auteur = { OpenAI: 'openai', Anthropic: 'anthropic', Google: 'google' }[r.Provider?.trim() ?? ''];
    if (!auteur || !r.Model) continue;
    const nom = CORRECTIONS.reduce((n, [motif, par]) => n.replace(motif, par), normaliser(r.Model));
    tailles.set(`${auteur}/${nom}`, {
      architecture: r.Architecture?.trim().toLowerCase() === 'moe' ? 'moe' : 'dense',
      actifs: lireTailleTableur(r['Active parameters'] ?? ''),
      total: lireTailleTableur(r['Total parameters'] ?? ''),
      publiee: false,
      source: 'tableur_modeles',
      lien: 'https://docs.google.com/spreadsheets/d/1XkPTkrGxpwWpIVIxpVvgRJuInSZsqbndTQbFGcHhdd0',
      detail: { source: 'tableur', ligne: r.Model.trim(), misAJour: r['Updated at'] ?? '', notes: r.Notes ?? '' },
    });
  }
  return tailles;
}

// — Hugging Face : modèles ouverts ————————————————————————————————————————————————————————

const nombre = (v: unknown): number | null => {
  const n = Array.isArray(v) ? Math.max(...v.map(Number)) : Number(v);
  return v !== undefined && v !== null && Number.isFinite(n) ? n : null;
};

/**
 * Paramètres actifs indiqués dans le nom du modèle, en milliards :
 * « Qwen3-235B-A22B » → 22 ; « Llama-4-Maverick-17B-128E » → 17 (17 milliards actifs, 128 experts).
 */
export const actifsDansLeNom = (nom: string) =>
  nombre(/[-_]A(\d+(?:\.\d+)?)B\b/i.exec(nom)?.[1] ?? /[-_](\d+(?:\.\d+)?)B-\d+E\b/i.exec(nom)?.[1]);

/** Nombre de couches à experts listées explicitement (« 3,4,5,… » ou [3, 4, 5…]), ou null. */
const listeDeCouches = (v: unknown): number | null => {
  const liste = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : null;
  if (!liste) return null;
  const couches = liste.map((x) => (typeof x === 'string' && x.trim() === '' ? NaN : Number(x)));
  // Une liste mal formée (valeur non entière) : on ne s'en sert pas.
  if (couches.length === 0 || !couches.every(Number.isInteger)) return null;
  return new Set(couches).size;
};

/**
 * Paramètres actifs d'un modèle à experts : total moins les experts non utilisés pour un token.
 * Un expert est un bloc SwiGLU (3 matrices hidden × intermediate) ; il y en a (experts − experts actifs)
 * d'inutilisés dans chaque couche à experts. Les couches de prédiction multi-token (MTP), qui ne servent
 * pas à générer, sont comptées comme des couches à experts : leurs experts sont alors tous retirés du compte.
 * Si la config liste elle-même ses couches à experts (`moe_layers_enum`), cette liste fait foi ; ses couches MTP
 * n'y sont pas et restent comptées comme actives (Step-3.5-Flash : 14,4 Md au lieu des ~11 publiés), donc
 * l'impact est un peu surestimé, jamais sous-estimé.
 * Une architecture inhabituelle (calcul impossible) laisse le modèle de côté plutôt que de deviner.
 * Sans config.json (dépôt protégé : `config` vaut null), seul le nom peut annoncer des experts.
 * Renvoie null pour un modèle dense, undefined si on ne sait pas compter.
 */
export function compterActifs(totalMd: number, config: Config | null, nom: string): { actifs: number; calcul: CalculExperts } | null | undefined {
  const parLeNom = () => {
    const dansLeNom = actifsDansLeNom(nom);
    return dansLeNom === null ? undefined : { actifs: dansLeNom, calcul: { methode: 'nom' as const } };
  };
  if (config === null) return parLeNom() ?? null;
  const experts = nombre(config.num_local_experts ?? config.n_routed_experts ?? config.num_experts ?? config.moe_num_experts);
  if (!experts || experts <= 1) {
    // La config parle d'experts sans dire combien : on ne sait pas compter, ce n'est pas pour autant un modèle dense.
    const indiceExperts = config.moe_intermediate_size !== undefined || actifsDansLeNom(nom) !== null;
    return indiceExperts ? parLeNom() : null;
  }
  const actifs = nombre(config.num_experts_per_tok ?? config.num_experts_per_token ?? config.moe_topk ?? config.moe_top_k);
  const couches = nombre(config.num_hidden_layers);
  const largeur = nombre(config.hidden_size);
  const intermediaire = nombre(config.moe_intermediate_size ?? config.intermediate_size);
  if (actifs && couches && largeur && intermediaire) {
    const pas = nombre(config.decoder_sparse_step) ?? 1;
    const sansExperts = (nombre(config.first_k_dense_replace) ?? 0) + (Array.isArray(config.mlp_only_layers) ? config.mlp_only_layers.length : 0);
    const mtp = nombre(config.num_nextn_predict_layers ?? config.mtp_num_layers) ?? 0;
    const couchesExperts = listeDeCouches(config.moe_layers_enum) ?? Math.floor(couches / pas) - sansExperts + mtp;
    const inutilisesMd = (couchesExperts * Math.max(experts - actifs, 0) * 3 * largeur * intermediaire) / 1e9;
    const resultat = totalMd - inutilisesMd;
    if (resultat > 0 && resultat < totalMd) {
      return { actifs: resultat, calcul: { methode: 'config', couchesExperts, experts, expertsActifs: actifs, largeur, intermediaire, inutilisesMd } };
    }
  }
  return parLeNom();
}

/** Le nombre seul de paramètres actifs (voir compterActifs). */
export function parametresActifsMd(totalMd: number, config: Config | null, nom: string): number | null | undefined {
  const r = compterActifs(totalMd, config, nom);
  return r && r.actifs;
}

function tailleHuggingFace(id: string, info: InfoHuggingFace | undefined): Taille | undefined {
  if (!info?.parametres) return undefined;
  const totalMd = info.parametres / 1e9;
  // Les deux null : config.json inaccessible (dépôt protégé) ; on ne lit alors que le nom.
  const configLue = info.config != null || info.text_config != null;
  const config = !configLue ? null
    : info.text_config && Object.keys(info.text_config).length > 0 ? { ...info.config, ...info.text_config } : (info.config ?? {});
  const moe = compterActifs(totalMd, config, id);
  if (moe === undefined) return undefined;
  const actifs = moe?.actifs ?? totalMd;
  return {
    architecture: moe ? 'moe' : 'dense',
    actifs: [actifs, actifs],
    total: [totalMd, totalMd],
    publiee: true,
    source: 'huggingface',
    lien: `https://huggingface.co/${id}`,
    detail: { source: 'huggingface', depot: id, parametres: info.parametres, experts: moe?.calcul ?? null, configLue },
  };
}

// — OpenRouter : vitesses ————————————————————————————————————————————————————————————————

const mediane = (valeurs: number[]): number | null => {
  if (valeurs.length === 0) return null;
  const tri = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(tri.length / 2);
  return tri.length % 2 ? tri[milieu]! : (tri[milieu - 1]! + tri[milieu]!) / 2;
};

/** Débit et délai médians : ceux de l'éditeur du modèle s'il est hébergeur, sinon de tous les hébergeurs. */
export function vitesse(auteur: string, points: PointDAcces[] = []): { tps: number | null; ttft: number | null; hebergeurs: string[] } {
  const mesures = points.filter((p) => p.throughput_last_30m?.p50 && p.latency_last_30m?.p50);
  const editeur = mesures.filter((p) => p.provider_name.toLowerCase().replace(/\s/g, '').includes(auteur.replace(/-/g, '')));
  const retenus = editeur.length > 0 ? editeur : mesures;
  return {
    tps: mediane(retenus.map((p) => p.throughput_last_30m!.p50)),
    ttft: mediane(retenus.map((p) => p.latency_last_30m!.p50)),
    hebergeurs: retenus.map((p) => p.provider_name),
  };
}

// — Assemblage ———————————————————————————————————————————————————————————————————————————

/** Prix d'un token généré, en dollars : null s'il est absent, vide, nul ou négatif (« -1 » = tarif variable). */
const prixPublie = (texte: string | undefined): number | null => {
  const prix = texte?.trim() ? Number(texte) : NaN;
  return Number.isFinite(prix) && prix > 0 ? prix : null;
};

export interface ResultatModeles {
  modeles: LigneModele[];
  /** Modèles du catalogue écartés faute de taille connue. */
  ecartes: string[];
}

export function extraireModeles(
  jsonOpenRouter: string,
  jsonHuggingFace: string,
  csvTableur: string,
  jsonVitesses: string,
): ResultatModeles {
  const huggingFace = JSON.parse(jsonHuggingFace) as Record<string, InfoHuggingFace>;
  const vitesses = JSON.parse(jsonVitesses) as Record<string, PointDAcces[]>;
  const tableur = lireTableur(csvTableur);
  const ecartes: string[] = [];

  const taille = (m: ModeleOpenRouter, auteur: string, nom: string): Taille | undefined =>
    (m.hugging_face_id ? tailleHuggingFace(m.hugging_face_id, huggingFace[m.hugging_face_id]) : undefined) ??
    variantes(nom).map((v) => tableur.get(`${auteur}/${v}`)).find(Boolean);

  const modeles = modelesDeTexte(jsonOpenRouter).flatMap((m): LigneModele[] => {
    const [auteur, nom] = m.id.split('/') as [string, string];
    const t = taille(m, auteur, nom);
    if (!t) {
      ecartes.push(m.id);
      return [];
    }
    const { tps, ttft, hebergeurs } = vitesse(auteur, vitesses[m.id]);
    return [{
      fournisseur: auteur,
      nom,
      alias_de: null,
      architecture: t.architecture,
      params_actifs_bas: t.actifs[0],
      params_actifs_haut: t.actifs[1],
      params_total_bas: t.total[0],
      params_total_haut: t.total[1],
      tokens_par_seconde: tps,
      delai_premier_token_s: ttft,
      architecture_publiee: t.publiee,
      multimodal: m.architecture.input_modalities.some((x) => x !== 'text'),
      liens: [`https://openrouter.ai/${m.id}`, t.lien],
      prix_sortie_dollar_par_token: prixPublie(m.pricing?.completion),
      source_id: 'openrouter_modeles',
      sources: ['openrouter_modeles', t.source, ...(tps ? ['openrouter_vitesses'] : [])],
      detail: { taille: t.detail, vitesse: tps ? { hebergeurs } : null },
    }];
  });
  return { modeles, ecartes };
}
