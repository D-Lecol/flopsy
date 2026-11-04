/**
 * Construit le pack de données du jeu (voir src/jeu/pack.ts) à partir des données propres
 * et des réglages de game design (data/jeu.json). Aucune valeur d'impact n'est écrite ici :
 * elles viennent toutes des tables sourcées, avec leur provenance.
 */
import { versConstantes, versEquivalence, versMix, versModele } from '../db/conversions.js';
import type { Pack, Palier, Refroidissement, UsageDuJeu } from '../jeu/pack.js';
import { provenanceDesEquivalences, provenanceDuCalcul, type ValeurSourcee } from '../services/provenance.js';
import type { DonneesPropres } from './lignes.js';

export interface ReglagesJson {
  /** Nom de la partie (pour un pack préparé par un professeur). */
  nom?: string;
  duree: { secondesReellesParJour: number; joursParMois: number; moisParPartie: number };
  demande: { requetesParJourAuDepart: number; croissanceParJour: number };
  usages: { id: string; part: number; palierMinimum: Palier; attenteMaxS: number }[];
  modeles: { palier: Palier; fournisseur: string; nom: string; libelle: string }[];
  pays: { zone: string; nom: string }[];
  refroidissements: { id: string; nom: string; fournisseur: string; description: string }[];
  batchs: number[];
  emplacementsDeRacks: number;
  serveursParRack: number;
  reserveEauPiscines: number;
  satisfactionMinimale: number;
  budgetEuro: number;
}

const exiger = <T>(v: T | undefined, quoi: string): T => {
  if (v === undefined) throw new Error(`pack du jeu : ${quoi} introuvable dans les données`);
  return v;
};

/** Les tables utiles au pack (l'historique d'Our World in Data n'en fait pas partie). */
export type DonneesDuPack = Omit<DonneesPropres, 'electricite_owid'>;

export function construirePack(d: DonneesDuPack, r: ReglagesJson): Pack {
  const references: Record<string, ValeurSourcee> = {};
  const citer = (id: string) => {
    const s = exiger(d.sources.find((x) => x.id === id), `source ${id}`);
    return [{ id, nom: s.nom, page: s.page, licence: s.licence, recupereLe: s.telecharge_le }];
  };
  const constantes = versConstantes(d.constantes);
  const fournisseur = (id: string) => exiger(d.fournisseurs.find((f) => f.id === id), `fournisseur ${id}`);
  const mixDe = (zone: string) => exiger(d.mix_electriques.find((m) => m.zone === zone), `mix ${zone}`);
  const provenance = (ligneModele: (typeof d.modeles)[number], zone: string) =>
    provenanceDuCalcul({
      sources: d.sources, modele: ligneModele, fournisseur: fournisseur(ligneModele.fournisseur), mix: mixDe(zone),
      constantes: d.constantes, tokens: 0, scenario: null,
    });

  // Constantes : une seule fois, avec le premier modèle (elles ne dépendent pas du modèle).
  const premier = exiger(d.modeles.find((m) => m.fournisseur === r.modeles[0]!.fournisseur && m.nom === r.modeles[0]!.nom), 'premier modèle');
  const deBase = provenance(premier, r.pays[0]!.zone);
  for (const c of d.constantes) references[c.cle] = deBase[c.cle]!;

  const modeles = r.modeles.map((choix) => {
    const ligne = exiger(d.modeles.find((m) => m.fournisseur === choix.fournisseur && m.nom === choix.nom), `modèle ${choix.fournisseur}/${choix.nom}`);
    const p = provenance(ligne, r.pays[0]!.zone);
    for (const champ of ['paramsActifsMd', 'paramsTotalMd', 'tokensParSeconde', 'delaiPremierTokenS']) {
      references[`modele.${choix.palier}.${champ}`] = p[champ]!;
    }
    // Sans prix publié, les recettes du jeu seraient fausses : on refuse plutôt que de compter 0 $.
    const prixParToken = exiger(ligne.prix_sortie_dollar_par_token ?? undefined, `prix de vente de ${choix.fournisseur}/${choix.nom}`);
    references[`modele.${choix.palier}.prix`] = {
      libelle: `Prix de vente de ${choix.libelle}`, valeur: { bas: prixParToken * 1e6, haut: prixParToken * 1e6 }, unite: '$ par million de tokens',
      sources: citer('openrouter_modeles'), precision: 'Prix d’un million de tokens générés, catalogue OpenRouter.',
      liens: [{ texte: `openrouter.ai/${choix.fournisseur}/${choix.nom}`, url: `https://openrouter.ai/${choix.fournisseur}/${choix.nom}` }],
    };
    return { palier: choix.palier, libelle: choix.libelle, modele: versModele(ligne), prixParTokenDollar: prixParToken };
  });
  const pays = r.pays.map(({ zone, nom }) => {
    // Un pays qui emprunte des valeurs mondiales (faute de données publiées) n'est pas jouable : le jeu dirait
    // « le mix de ce pays » en montrant en partie celui du monde.
    const incompletes = mixDe(zone).valeurs_mondiales;
    if (incompletes.length > 0) throw new Error(`pack du jeu : données incomplètes pour ${nom} (${zone}) : ${incompletes.join(', ')} manquant(s)`);
    const p = provenance(premier, zone);
    for (const critere of ['gwp', 'adpe', 'pe', 'eau']) references[`pays.${zone}.mix.${critere}`] = p[`mix.${critere}`]!;
    const prix = exiger(d.prix_electricite.find((x) => x.zone === zone), `prix de l’électricité de ${zone}`);
    references[`pays.${zone}.prix`] = {
      libelle: `Prix de l’électricité (${nom})`, valeur: { bas: prix.prix_eur_par_kwh, haut: prix.prix_eur_par_kwh }, unite: '€ / kWh',
      sources: citer(prix.source_id),
      precision: zone === 'USA'
        ? `Prix moyen pour l’industrie, ${prix.periode}, converti en euros au taux de la BCE.`
        : `Prix pour une entreprise consommant 20 à 70 GWh par an, hors TVA, ${prix.periode}.`,
      liens: [{ texte: citer(prix.source_id)[0]!.nom.split(' — ')[0]!, url: citer(prix.source_id)[0]!.page }],
    };
    return { zone, nom, mix: versMix(mixDe(zone)), prixElectriciteEuroParKwh: prix.prix_eur_par_kwh };
  });

  const refroidissements: Refroidissement[] = r.refroidissements.map((choix) => {
    const f = fournisseur(choix.fournisseur);
    // La provenance du PUE/WUE vient du fournisseur dont on reprend la moyenne publiée.
    const p = provenanceDuCalcul({ sources: d.sources, modele: premier, fournisseur: f, mix: mixDe(r.pays[0]!.zone), constantes: d.constantes, tokens: 0, scenario: null });
    references[`refroidissement.${choix.id}.pue`] = { ...p.pue!, valeur: { bas: f.pue_haut, haut: f.pue_haut } };
    references[`refroidissement.${choix.id}.wue`] = { ...p.wue!, valeur: { bas: f.wue_haut, haut: f.wue_haut } };
    return { id: choix.id, nom: choix.nom, description: choix.description, pue: f.pue_haut, wueLParKwh: f.wue_haut };
  });

  const usages: UsageDuJeu[] = r.usages.map((u) => {
    const s = exiger(d.scenarios.find((x) => x.id === u.id), `usage ${u.id}`);
    references[`usage.${u.id}`] = {
      libelle: s.libelle, valeur: { bas: s.tokens, haut: s.tokens }, unite: 'tokens générés',
      sources: deBase.tokens!.sources.length ? deBase.tokens!.sources : [],
      precision: `Usage type du calculateur EcoLogits. Sa part de la demande (${Math.round(u.part * 100)} %) et le modèle minimum (${u.palierMinimum}) sont des choix de jeu.`,
      liens: [{ texte: 'calculator.ecologits.ai', url: 'https://calculator.ecologits.ai' }],
    };
    return { id: u.id, libelle: s.libelle, tokens: s.tokens, part: u.part, palierMinimum: u.palierMinimum, attenteMaxS: u.attenteMaxS };
  });

  for (const [cle, v] of Object.entries(provenanceDesEquivalences(d.equivalences, d.sources))) references[`eq.${cle}`] = v;
  const valeur = (cle: string) => exiger(d.constantes.find((c) => c.cle === cle), `constante ${cle}`).valeur;

  const prixGpuDollar = valeur('prix.gpuDollar'), dollarsParEuro = valeur('prix.dollarsParEuro');
  return {
    ...(r.nom ? { nom: r.nom } : {}),
    genereLe: new Date().toISOString(),
    prixGpuEuro: prixGpuDollar / dollarsParEuro,
    constantes,
    modeles,
    pays,
    refroidissements,
    usages,
    equivalences: d.equivalences.map(versEquivalence),
    echelle: { personnes: valeur('echelle.personnes'), jours: valeur('echelle.jours') },
    reglages: {
      ...r.duree,
      ...r.demande,
      batchs: r.batchs,
      emplacementsDeRacks: r.emplacementsDeRacks,
      serveursParRack: r.serveursParRack,
      reserveEauPiscines: r.reserveEauPiscines,
      satisfactionMinimale: r.satisfactionMinimale,
      budgetEuro: r.budgetEuro,
    },
    references,
  };
}

/**
 * Une partie préparée par un professeur : ce qui change par rapport aux réglages par défaut (data/jeu.json).
 * Tout est facultatif sauf les pays et les modèles.
 */
export interface ConfigurationPartie {
  pays: string[];
  /** `libelle` : le nom affiché dans le jeu (par défaut, le nom technique du modèle). */
  modeles: Record<Palier, { fournisseur: string; nom: string; libelle?: string }>;
  usages?: { id: string; part: number; palierMinimum: Palier }[];
  refroidissements?: string[];
  reglages?: Partial<{
    moisParPartie: number;
    secondesReellesParJour: number;
    requetesParJourAuDepart: number;
    croissanceParJour: number;
    emplacementsDeRacks: number;
    reserveEauPiscines: number;
    satisfactionMinimale: number;
    budgetEuro: number;
  }>;
}

/** Applique une configuration aux réglages par défaut. `nomDuPays(zone)` donne le nom affiché d'un pays. */
export function appliquerConfiguration(defaut: ReglagesJson, c: ConfigurationPartie, nomDuPays: (zone: string) => string): ReglagesJson {
  const erreur = (m: string): never => { throw new Error(`configuration de la partie : ${m}`); };
  const paliers: Palier[] = ['petit', 'moyen', 'grand'];
  const nom = (c as { nom?: unknown }).nom;
  if (nom !== undefined && (typeof nom !== 'string' || nom.length > 60)) erreur('le nom de la partie doit être un texte de 60 caractères au plus');
  if (!Array.isArray(c.pays) || c.pays.length < 1 || c.pays.length > 6) erreur('choisir de 1 à 6 pays');
  // Les codes de pays et les identifiants finissent dans des attributs HTML du jeu : format strict.
  if (c.pays.some((z) => typeof z !== 'string' || !/^[A-Z]{3}$/.test(z))) erreur('un code de pays doit faire 3 lettres majuscules (FRA, USA…)');
  if (new Set(c.pays).size !== c.pays.length) erreur('un pays est choisi deux fois');
  for (const p of paliers) {
    const m = c.modeles?.[p];
    if (typeof m?.fournisseur !== 'string' || typeof m.nom !== 'string' || !m.fournisseur || !m.nom) erreur(`choisir le modèle « ${p} »`);
    if (m!.libelle !== undefined && (typeof m!.libelle !== 'string' || m!.libelle.length > 40)) erreur(`le nom affiché du modèle « ${p} » doit être un texte de 40 caractères au plus`);
  }
  if (c.usages !== undefined) {
    if (!Array.isArray(c.usages) || c.usages.length === 0) erreur('choisir au moins un usage');
    for (const u of c.usages) {
      if (typeof u?.id !== 'string' || !/^[a-z0-9_-]{1,60}$/.test(u.id)) erreur(`identifiant d’usage invalide : ${String(u?.id).slice(0, 20)}`);
      if (typeof u.part !== 'number' || !(u.part >= 0 && u.part <= 1)) erreur(`la part de l’usage « ${u.id} » doit être un nombre entre 0 et 1`);
      if (!paliers.includes(u.palierMinimum)) erreur(`modèle minimum inconnu pour l’usage « ${u.id} » : ${String(u.palierMinimum)}`);
    }
  }
  if (c.refroidissements !== undefined) {
    const connus = new Set(defaut.refroidissements.map((f) => f.id));
    if (!Array.isArray(c.refroidissements) || c.refroidissements.length === 0) erreur('choisir au moins un refroidissement');
    const inconnus = c.refroidissements.filter((id) => !connus.has(id));
    if (inconnus.length > 0) erreur(`refroidissement inconnu : ${inconnus.map(String).join(', ').slice(0, 60)}`);
  }
  const r = c.reglages ?? {};
  const borne = (v: number | undefined, min: number, max: number, nom: string) => {
    if (v !== undefined && !(v >= min && v <= max)) erreur(`${nom} doit être entre ${min} et ${max}`);
    return v;
  };
  borne(r.moisParPartie, 1, 12, 'la durée (mois)');
  borne(r.secondesReellesParJour, 1, 60, 'la durée d’un jour (s)');
  borne(r.requetesParJourAuDepart, 100, 10_000_000, 'la demande de départ');
  borne(r.croissanceParJour, 0, 0.2, 'la croissance par jour');
  borne(r.emplacementsDeRacks, 1, 12, 'le nombre de racks');
  borne(r.reserveEauPiscines, 0.001, 100, 'la réserve d’eau (piscines)');
  borne(r.satisfactionMinimale, 0, 1, 'la satisfaction minimale');
  borne(r.budgetEuro, 100, 100_000_000, 'le budget');
  const usages = c.usages ?? defaut.usages;
  const parts = usages.reduce((s, u) => s + u.part, 0);
  if (Math.abs(parts - 1) > 0.01) erreur(`les parts des usages doivent faire 100 % (actuellement ${Math.round(parts * 100)} %)`);
  return {
    ...defaut,
    duree: {
      ...defaut.duree,
      ...(r.moisParPartie ? { moisParPartie: r.moisParPartie } : {}),
      ...(r.secondesReellesParJour ? { secondesReellesParJour: r.secondesReellesParJour } : {}),
    },
    demande: {
      requetesParJourAuDepart: r.requetesParJourAuDepart ?? defaut.demande.requetesParJourAuDepart,
      croissanceParJour: r.croissanceParJour ?? defaut.demande.croissanceParJour,
    },
    usages: usages.map((u) => ({ ...u, attenteMaxS: defaut.usages.find((x) => x.id === u.id)?.attenteMaxS ?? 600 })),
    modeles: (['petit', 'moyen', 'grand'] as Palier[]).map((palier) => ({ palier, fournisseur: c.modeles[palier].fournisseur, nom: c.modeles[palier].nom, libelle: c.modeles[palier].libelle || c.modeles[palier].nom })),
    pays: c.pays.map((zone) => ({ zone, nom: defaut.pays.find((p) => p.zone === zone)?.nom ?? nomDuPays(zone) })),
    refroidissements: c.refroidissements ? defaut.refroidissements.filter((f) => c.refroidissements!.includes(f.id)) : defaut.refroidissements,
    emplacementsDeRacks: r.emplacementsDeRacks ?? defaut.emplacementsDeRacks,
    reserveEauPiscines: r.reserveEauPiscines ?? defaut.reserveEauPiscines,
    satisfactionMinimale: r.satisfactionMinimale ?? defaut.satisfactionMinimale,
    budgetEuro: r.budgetEuro ?? defaut.budgetEuro,
  };
}
