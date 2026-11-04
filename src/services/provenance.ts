/**
 * La provenance de chaque valeur d'entrée d'un calcul : d'où vient le nombre, comment il a été obtenu,
 * et des liens pour le vérifier. La page web s'en sert pour afficher la source au survol de chaque valeur.
 *
 * Les clés sont celles qu'emploient les calculs détaillés de src/calcul/etapes.ts :
 * « paramsActifsMd », « pue », « mix.gwp », ou la clé d'une constante (« regressionEnergie.alpha »).
 */
import type { Fourchette } from '../calcul/types.js';
import type {
  LigneConstante,
  LigneEquivalence,
  LigneFournisseur,
  LigneMix,
  LigneModele,
  LigneScenario,
  LigneSource,
} from '../donnees/lignes.js';

export interface SourceCitee {
  id: string;
  nom: string;
  page: string;
  licence: string;
  recupereLe: string | null;
}

export interface Lien {
  texte: string;
  url: string;
}

export interface ValeurSourcee {
  libelle: string;
  /** null = pas de valeur (ex. vitesse non mesurée). */
  valeur: Fourchette<number | null>;
  unite: string;
  sources: SourceCitee[];
  /** Comment la valeur a été obtenue, en une ou deux phrases. */
  precision: string;
  liens: Lien[];
}

const TECHNOLOGIES: Record<string, string> = {
  coal: 'charbon', gas: 'gaz', oil: 'pétrole', nuclear: 'nucléaire', hydro: 'hydraulique',
  solar: 'solaire', wind: 'éolien', biofuel: 'bioénergie', other_renewables: 'autres renouvelables',
};

const fr = (v: number) => v.toLocaleString('fr-FR', { maximumSignificantDigits: 4 });

/** Les adresses citées dans un texte libre (justifications du tableur). */
const liensDuTexte = (texte: string | null): Lien[] =>
  [...new Set(texte?.match(/https?:\/\/[^\s)"]+/g) ?? [])].map((url) => ({ texte: new URL(url).hostname, url }));

const fixe = (v: number | null): Fourchette<number | null> => ({ bas: v, haut: v });

export interface DonneesProvenance {
  sources: LigneSource[];
  modele: LigneModele;
  fournisseur: LigneFournisseur;
  mix: LigneMix;
  constantes: LigneConstante[];
  tokens: number;
  scenario: LigneScenario | null;
}

export function provenanceDuCalcul(d: DonneesProvenance): Record<string, ValeurSourcee> {
  const parId = new Map(d.sources.map((s) => [s.id, s]));
  const citer = (...ids: string[]): SourceCitee[] =>
    ids.flatMap((id) => {
      const s = parId.get(id);
      return s ? [{ id, nom: s.nom, page: s.page, licence: s.licence, recupereLe: s.telecharge_le }] : [];
    });
  const { modele: m, fournisseur: f, mix } = d;
  const resultat: Record<string, ValeurSourcee> = {};

  // — Usage ——————————————————————————————————————————————————————————————
  resultat.tokens = d.scenario
    ? { libelle: 'Tokens générés', valeur: fixe(d.tokens), unite: 'tokens', sources: citer('hypotheses'),
        precision: `Usage type « ${d.scenario.libelle} » du calculateur EcoLogits.`,
        liens: [{ texte: 'calculator.ecologits.ai', url: 'https://calculator.ecologits.ai' }] }
    : { libelle: 'Tokens générés', valeur: fixe(d.tokens), unite: 'tokens', sources: [], precision: 'Valeur saisie.', liens: [] };

  // — Modèle ———————————————————————————————————————————————————————————————
  const taille = m.detail.taille;
  const pageOpenRouter = { texte: `openrouter.ai/${m.fournisseur}/${m.nom}`, url: `https://openrouter.ai/${m.fournisseur}/${m.nom}` };
  if (taille.source === 'huggingface') {
    const depot = { texte: `huggingface.co/${taille.depot}`, url: `https://huggingface.co/${taille.depot}` };
    const config = { texte: 'config.json', url: `https://huggingface.co/${taille.depot}/blob/main/config.json` };
    const total = `${taille.parametres.toLocaleString('fr-FR')} paramètres dans les fichiers safetensors du dépôt ${taille.depot}.`;
    resultat.paramsTotalMd = {
      libelle: 'Paramètres totaux', valeur: { bas: m.params_total_bas, haut: m.params_total_haut }, unite: 'Md',
      sources: citer('huggingface'), precision: total, liens: [depot],
    };
    const e = taille.experts;
    resultat.paramsActifsMd = {
      libelle: 'Paramètres actifs', valeur: { bas: m.params_actifs_bas, haut: m.params_actifs_haut }, unite: 'Md',
      sources: citer('huggingface'),
      precision: !e
        ? taille.configLue === false
          ? 'Modèle supposé dense (tous les paramètres servent à chaque token) : son config.json n’est pas public et son nom n’annonce pas d’experts.'
          : 'Modèle dense : tous les paramètres servent à chaque token.'
        : e.methode === 'nom'
          ? `Modèle à experts : paramètres actifs indiqués dans le nom du modèle (« A…B » ou « …B-…E »)${taille.configLue === false ? ', son config.json n’étant pas public' : ''}.`
          : `Modèle à experts : total − ${e.couchesExperts} couches × (${e.experts} − ${e.expertsActifs}) experts inutilisés × 3 × ${e.largeur} × ${e.intermediaire} = total − ${fr(e.inutilisesMd!)} Md (lu dans config.json).`,
      liens: e ? [depot, config] : [depot],
    };
  } else {
    const tableur = { texte: 'Tableur EcoLogits, onglet Models', url: parId.get('tableur_modeles')?.page ?? '' };
    const precision = `Estimation d’EcoLogits (ligne « ${taille.ligne} », mise à jour le ${taille.misAJour}) : ${taille.notes}`;
    resultat.paramsTotalMd = {
      libelle: 'Paramètres totaux (estimés)', valeur: { bas: m.params_total_bas, haut: m.params_total_haut }, unite: 'Md',
      sources: citer('tableur_modeles'), precision, liens: [tableur],
    };
    resultat.paramsActifsMd = { ...resultat.paramsTotalMd, libelle: 'Paramètres actifs (estimés)', valeur: { bas: m.params_actifs_bas, haut: m.params_actifs_haut } };
  }
  const mesure = m.detail.vitesse;
  resultat.tokensParSeconde = {
    libelle: 'Tokens par seconde', valeur: fixe(m.tokens_par_seconde), unite: 'tokens/s',
    sources: citer(mesure ? 'openrouter_vitesses' : 'openrouter_modeles'),
    precision: mesure
      ? `Médiane (p50) des 30 dernières minutes chez : ${mesure.hebergeurs.join(', ')}.`
      : 'Pas de mesure publiée par OpenRouter : la durée par token est estimée à partir de la taille du modèle (régression ML.ENERGY).',
    liens: [pageOpenRouter],
  };
  resultat.delaiPremierTokenS = {
    libelle: 'Délai du 1er token', valeur: fixe(m.delai_premier_token_s ?? 0), unite: 's',
    sources: citer(mesure ? 'openrouter_vitesses' : 'openrouter_modeles'),
    precision: mesure ? `Médiane (p50) des 30 dernières minutes chez : ${mesure.hebergeurs.join(', ')}.` : 'Pas de mesure publiée par OpenRouter : compté 0 s, comme EcoLogits.',
    liens: [pageOpenRouter],
  };

  // — Datacenter ———————————————————————————————————————————————————————————————
  const reprise = f.configuration_de
    ? `Pas de configuration publiée pour ${f.id} : celle de « ${f.configuration_de} » est reprise (modèle ouvert servi comme sur Hugging Face). `
    : '';
  const tableurFournisseurs = { texte: 'Tableur EcoLogits, onglet Providers', url: parId.get('tableur_fournisseurs')?.page ?? '' };
  resultat.pue = {
    libelle: 'PUE du datacenter', valeur: { bas: f.pue_bas, haut: f.pue_haut }, unite: '',
    sources: citer('tableur_fournisseurs'), precision: reprise + (f.pue_source ?? ''),
    liens: [tableurFournisseurs, ...liensDuTexte(f.pue_source)],
  };
  resultat.wue = {
    libelle: 'Eau consommée sur place (WUE)', valeur: { bas: f.wue_bas, haut: f.wue_haut }, unite: 'L/kWh',
    sources: citer('tableur_fournisseurs'), precision: reprise + (f.wue_source ?? ''),
    liens: [tableurFournisseurs, ...liensDuTexte(f.wue_source)],
  };

  // — Électricité du pays ————————————————————————————————————————————————————————
  const dm = mix.detail;
  const mondial = (oui: boolean) => (oui ? `Pas de donnée pour ${mix.zone} : valeur mondiale (WOR). ` : '');
  const grapher = (indicateur: string) => ({
    texte: `Our World in Data — ${mix.zone}`,
    url: `https://ourworldindata.org/grapher/${indicateur}?tab=chart&country=${dm.gwp.mondial ? 'OWID_WRL' : mix.zone}`,
  });
  resultat['mix.gwp'] = {
    libelle: `CO₂ d’un kWh (${mix.zone})`, valeur: fixe(mix.gwp_kg_par_kwh), unite: 'kgCO2eq/kWh', sources: citer('owid_energie'),
    precision: `${mondial(dm.gwp.mondial)}Intensité carbone de l’électricité (carbon_intensity_elec) en ${dm.gwp.annee} : ${fr(mix.gwp_kg_par_kwh * 1000)} gCO2eq/kWh.`,
    liens: [grapher('carbon-intensity-electricity')],
  };
  const boavizta = (critere: string, champ: string, info: { statutBoavizta: string | null; mondial: boolean }) =>
    `${mondial(info.mondial)}Facteur ${champ} de BoaviztAPI pour ${info.mondial ? 'WOR' : mix.zone}, tiré de l’ADEME Base IMPACTS® (${critere}).`;
  const docBoavizta = { texte: 'doc.api.boavizta.org', url: 'https://doc.api.boavizta.org/' };
  resultat['mix.adpe'] = {
    libelle: `Métaux d’un kWh (${mix.zone})`, valeur: fixe(mix.adpe_kgsb_par_kwh), unite: 'kgSbeq/kWh', sources: citer('boavizta'),
    precision: boavizta('épuisement des ressources minérales', 'adp_factor', dm.adpe), liens: [docBoavizta],
  };
  resultat['mix.pe'] = {
    libelle: `Énergie primaire d’un kWh (${mix.zone})`, valeur: fixe(mix.pe_mj_par_kwh), unite: 'MJ/kWh', sources: citer('boavizta'),
    precision: boavizta('ressources fossiles, ADPf', 'adpf_factor', dm.pe), liens: [docBoavizta],
  };
  const termes = Object.entries(dm.eau.parts)
    .filter(([, part]) => part > 0)
    .sort(([, a], [, b]) => b - a)
    .map(([t, part]) => `${TECHNOLOGIES[t] ?? t} ${fr(part)} % × ${fr(dm.eau.eauParTechnologie[t]!)}`);
  resultat['mix.eau'] = {
    libelle: `Eau pour produire un kWh (${mix.zone})`, valeur: fixe(mix.eau_l_par_kwh), unite: 'L/kWh', sources: citer('owid_energie', 'hypotheses'),
    precision: `${mondial(dm.eau.mondial)}Méthode du WRI : Σ part de la technologie (Our World in Data, ${dm.eau.annee}) × eau consommée par la technologie (Macknick et al. 2012, L/kWh) = ${termes.join(' + ')}.`,
    liens: [
      grapher('share-elec-by-source'),
      { texte: 'Macknick et al. (2012)', url: 'https://iopscience.iop.org/article/10.1088/1748-9326/7/4/045802' },
      { texte: 'Méthode du WRI', url: 'https://www.wri.org/research/guidance-calculating-water-use-embedded-purchased-electricity' },
    ],
  };

  // — Constantes —————————————————————————————————————————————————————————————————
  for (const c of d.constantes) {
    resultat[c.cle] = {
      libelle: c.description, valeur: fixe(c.valeur), unite: c.unite, sources: citer(c.source_id),
      precision: `${c.reference} (${c.nom_origine}).`,
      liens: c.reference_url ? [{ texte: new URL(c.reference_url).hostname, url: c.reference_url }] : [],
    };
  }
  return resultat;
}

/** La provenance de chaque équivalence (« voiture thermique : 0,11 kgCO2eq/km, Impact CO2 »). */
export function provenanceDesEquivalences(lignes: LigneEquivalence[], sources: LigneSource[]): Record<string, ValeurSourcee> {
  const parId = new Map(sources.map((s) => [s.id, s]));
  return Object.fromEntries(
    lignes.map((e) => {
      const s = parId.get(e.source_id);
      return [e.cle, {
        libelle: e.libelle,
        valeur: fixe(e.valeur_origine),
        unite: e.unite_origine,
        sources: s ? [{ id: s.id, nom: s.nom, page: s.page, licence: s.licence, recupereLe: s.telecharge_le }] : [],
        precision: `${e.commentaire}. Calcul : ${e.grandeur === 'energie' ? 'énergie' : e.grandeur === 'gwp' ? 'CO₂' : e.grandeur === 'adpe' ? 'métaux' : 'eau'} ${e.operation === 'diviser' ? '÷' : '×'} ${fr(e.valeur_origine)} ${e.unite_origine}${e.a_grande_echelle ? ', après « si 1 % de la population mondiale le faisait chaque jour pendant un an »' : ''}.`,
        liens: e.reference_url ? [{ texte: new URL(e.reference_url).hostname, url: e.reference_url }] : [],
      } satisfies ValeurSourcee];
    }),
  );
}
